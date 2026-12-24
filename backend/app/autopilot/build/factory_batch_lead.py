import logging
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.orm import Session

from app.autopilot.build.payload import build_canonical_clinic_payload
from app.autopilot.build.self_check import run_self_check_gate
from app.autopilot.research.doctor import extract_doctor_and_degrees
from app.autopilot.research.hours import parse_places_opening_hours
from app.models.entities import Lead, LeadFact, Package

logger = logging.getLogger("personal_os.autopilot.build.factory_service")



def process_staged_leads(
    db: Session,
    staged_leads: List[Lead],
    cancel_token: Any,
    emit: Callable[[str], None],
    batch_id: str,
    base_url: str,
    built_lead_objects: List[Lead],
    failed_leads: List[Dict[str, Any]],
    stage_package_ready_id: Optional[int],
    emit_pipeline_step: Callable[..., Any],
    broadcast_sse: Callable[..., Any],
) -> None:
    for idx, lead in enumerate(staged_leads, 1):
        if cancel_token.is_cancelled:
            emit("[DEMO-FACTORY] Processing halted by cancel token.")
            break

        emit_pipeline_step(
            node_id="node-4",
            step_name="SCAFFOLD",
            status="RUNNING",
            clinic_name=lead.name,
            metrics={
                "processed": idx,
                "total": len(staged_leads),
                "badge_text": f"Scaffolding ({idx}/{len(staged_leads)})",
            },
            payload=[],
        )

        custom_fields = dict(lead.custom_fields or {})
        raw_title = custom_fields.get("raw_maps_title") or lead.name
        doc_name = (lead.doctor_name or "").strip()
        degrees = custom_fields.get("degrees") or ""
        doc_source = custom_fields.get("discovery_source_tier", "Discovery Waterfall")

        # Research Enrichment: If doctor_name missing or empty, extract from raw maps title / facts
        if not doc_name or doc_name == "Our Dental Team":
            for f in lead.facts:
                if f.field == "doctor_name" and f.value:
                    doc_name = f.value
                    doc_source = f.source
                    break

        if not doc_name or doc_name == "Our Dental Team":
            extracted_doc, extracted_deg, extracted_src = extract_doctor_and_degrees(
                clinic_title=raw_title,
                organic_results=[],
                lead_phone=lead.primary_phone or "",
                locality=lead.locality or "",
            )
            if extracted_doc and extracted_doc != "Our Dental Team":
                doc_name = extracted_doc
                degrees = extracted_deg or degrees
                doc_source = extracted_src
            else:
                doc_name = "Our Dental Team"
                doc_source = "Neutral Default"

        # Ensure opening hours are parsed if available
        hours_obj = None
        if "hours_obj" in custom_fields and isinstance(custom_fields["hours_obj"], dict):
            hours_obj = custom_fields["hours_obj"]
        elif "places_hours" in custom_fields and isinstance(custom_fields["places_hours"], dict):
            hours_obj = parse_places_opening_hours(custom_fields["places_hours"])
        elif "opening_hours" in custom_fields:
            raw_h = custom_fields["opening_hours"]
            if isinstance(raw_h, dict):
                hours_obj = raw_h
            elif isinstance(raw_h, str) and raw_h.strip():
                hours_obj = {"verified": False, "notes": raw_h.strip(), "schedule": []}

        if not hours_obj:
            for f in lead.facts:
                if f.field == "operating_hours" and f.value:
                    hours_obj = {"verified": False, "notes": f.value, "schedule": []}
                    break

        if not hours_obj:
            hours_obj = {"verified": False, "notes": "Call to confirm hours", "schedule": []}

        # Rating & reviews
        rating = custom_fields.get("rating")
        review_count = custom_fields.get("review_count")
        if rating is None:
            for f in lead.facts:
                if f.field == "google_rating":
                    rating = f.value
                    break
        if review_count is None:
            for f in lead.facts:
                if f.field == "review_count":
                    review_count = f.value
                    break

        consultation_fee = custom_fields.get(
            "consultation_fee", "Contact the clinic for consultation fees"
        )
        city = lead.city or "Delhi NCR"
        locality = lead.locality or city
        address = lead.address or f"{locality}, {city}"

        # Payload Construction
        payload = build_canonical_clinic_payload(
            slug=lead.slug,
            clinic_name=lead.name,
            doctor_name=doc_name,
            qualifications=degrees,
            locality=locality,
            address=address,
            phone_raw_str=lead.primary_phone or "",
            rating=str(rating) if rating is not None else None,
            review_count=str(review_count) if review_count is not None else None,
            consultation_fee=consultation_fee,
            opening_hours=hours_obj,
            city=city,
        )

        # Quality Self-Check Gate
        verified_sources = [
            custom_fields.get("discovery_source_tier", "Discovery Waterfall"),
            doc_source,
        ]
        gate_passed, gate_report = run_self_check_gate(payload, verified_sources=verified_sources)

        if not gate_passed:
            lead.status = "BUILD_FAILED"
            custom_fields["build_error"] = gate_report
            lead.custom_fields = custom_fields
            db.commit()
            logger.warning(
                "Quality self-check failed for lead #%s ('%s'): %s",
                lead.id,
                lead.name,
                gate_report,
            )
            emit(f"[WARN] Quality self-check failed for lead #{lead.id} ('{lead.name}'): {gate_report}")
            failed_leads.append(
                {
                    "id": lead.id,
                    "slug": lead.slug,
                    "name": lead.name,
                    "phone": lead.primary_phone,
                    "status": "BUILD_FAILED",
                    "reason": gate_report,
                }
            )
            continue

        # Package Creation (or update)
        q_score = 65
        if doc_name and doc_name != "Our Dental Team":
            q_score += 15
        if hours_obj.get("verified"):
            q_score += 10
        if rating and float(str(rating).replace("★", "").strip() or 0) >= 4.5:
            q_score += 10

        if doc_name and doc_name != "Our Dental Team":
            lead.doctor_name = doc_name
            custom_fields["degrees"] = degrees
            has_doc_fact = any(f.field == "doctor_name" for f in lead.facts)
            if not has_doc_fact:
                db.add(
                    LeadFact(
                        lead_id=lead.id,
                        field="doctor_name",
                        value=f"{doc_name} ({degrees})" if degrees else doc_name,
                        source=doc_source,
                        confidence=0.95 if "Verified" in doc_source else 0.85,
                    )
                )

        # Advance lead.stage_id to stage 2 (package_ready)
        lead.stage_id = stage_package_ready_id
        lead.custom_fields = custom_fields
        lead.what_changed_summary = f"Built 3 live designs (/demo/{lead.slug}). Quality score: {q_score}."

        pkg = (
            db.query(Package)
            .filter(Package.lead_id == lead.id)
            .order_by(Package.id.desc())
            .first()
        )
        asset_links = {
            "choice_page": f"{base_url}/demo/{lead.slug}",
            "modern": f"{base_url}/modern/{lead.slug}",
            "premium": f"{base_url}/premium/{lead.slug}",
            "warm": f"{base_url}/warm/{lead.slug}",
        }

        if not pkg:
            pkg = Package(
                lead_id=lead.id,
                version=1,
                asset_links=asset_links,
                video_file_path="",
                video_size_mb=0.0,
                clinic_payload=payload,
                quality_score=q_score,
                self_check_passed=True,
                self_check_report=gate_report,
                status="video_pending",
            )
            db.add(pkg)
        else:
            pkg.asset_links = asset_links
            pkg.clinic_payload = payload
            pkg.quality_score = q_score
            pkg.self_check_passed = True
            pkg.self_check_report = gate_report
            pkg.status = "video_pending"

        db.commit()
        try:
            from app.autopilot.adapters.clinic_engine import ClinicEngineAdapter
            ClinicEngineAdapter().save_clinic_dossier(lead.slug, payload)
        except Exception as _eng_exc:
            logger.warning(f"[BUILD] Failed to write dossier to DENTAL_ENGINE_DIR for '{lead.slug}': {_eng_exc}")
        broadcast_sse("lead_updated", {"lead_id": lead.id, "status": lead.status, "pkg_status": "video_pending"})
        built_lead_objects.append(lead)
        emit(f"[BUILD] ✓ Scaffolding & gate passed for lead #{lead.id}: '{lead.name}'")

    # c) Video Walkthrough Recording
    if built_lead_objects:
        emit(f"[DEMO-FACTORY] Syncing batch.json and recording walkthroughs for {len(built_lead_objects)} clinics...")
        emit_pipeline_step(
            node_id="node-5",
            step_name="WALKTHROUGH",
            status="RUNNING",
            clinic_name="Syncing links & recording walkthroughs...",
            metrics={
                "processed": 0,
                "total": len(built_lead_objects),
                "badge_text": f"Recording (0/{len(built_lead_objects)})",
            },
            payload=[],
        )

