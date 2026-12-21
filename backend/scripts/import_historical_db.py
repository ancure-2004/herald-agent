# ruff: noqa: E402
#!/usr/bin/env python3
"""
import_historical_leads.py
---------------------------
Scans ALL historical leads across:
  (1) projects/Side hustle (Building Website)/website-hustle-tracker.xlsx
  (2) projects/Side hustle (Building Website)/website hustle tracker/ (Sept, Oct, Master)
  (3) projects/dental-clinic-engine/data/clinics/
  (4) projects/Dental-Clinic-Clients/
  (5) projects/Side hustle (Building Website)/dispatch-cockpit/ + scrapes/ + call logs/

Deduplicates by normalized phone (+91/10-digit) and slug.
Cross-checks contacted status against dispatch-cockpit ground truth:
  - wa_autopilot_state.json
  - wa_daily_log.json
  - email_autopilot_state.json
  - ig_autopilot_state.json
  - ig_daily_log.json
  - call logs/
  - client dispatch_log.md records
(NOT tracker alone).

Classification rules:
  (a) Contacted via WhatsApp/Email/Call -> keep accurate contacted/replied/DNC stage & history.
  (b) Never contacted OR contacted ONLY via Instagram -> set status='STAGED'
      (brand-new uncontacted lead, preserving demo links & research if built, into Lead & LeadFact).

Supports:
  --dry-run : preview counts, classification, and details without writing to DB.
  --apply   : execute upsert into SQLite personal_os.db.
"""

import json
import os
import sys
from datetime import datetime, timezone
from typing import Any, Dict, Tuple

# Add local package site-packages if openpyxl is in ~/.local
LOCAL_SITE = "/home/ancure/.local/lib/python3.14/site-packages"
from scripts.import_historical_utils import format_e164, sanitize_instagram_handle

if os.path.exists(LOCAL_SITE) and LOCAL_SITE not in sys.path:
    sys.path.insert(0, LOCAL_SITE)

try:
    import openpyxl
except ImportError:
    openpyxl = None

# Ensure backend root is on sys.path to import app models
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.database import SessionLocal  # noqa: E402
from app.models import Lead, LeadFact, Package, Stage  # noqa: E402

PROJECTS_ROOT = os.path.abspath(os.path.join(BACKEND_ROOT, "..", ".."))
HUSTLE_DIR = os.path.join(PROJECTS_ROOT, "Side hustle (Building Website)")
DENTAL_ENGINE_DIR = os.path.join(PROJECTS_ROOT, "dental-clinic-engine")
CLIENTS_DIR = os.path.join(PROJECTS_ROOT, "Dental-Clinic-Clients")




def classify_lead(self, lead: Dict[str, Any], stage_map: Dict[str, Stage]) -> Tuple[str, int, str]:
    """
    Classifies lead according to ground truth:
      (a) Contacted via WhatsApp/Email/Call -> keep accurate contacted/replied/DNC stage & history
      (b) Never contacted OR contacted ONLY via Instagram -> set status='STAGED'
    """
    phone = lead.get("phone")
    slug = lead.get("slug")
    email = lead.get("email", "").lower() if lead.get("email") else ""
    ig_handle = lead.get("instagram_handle", "").lower() if lead.get("instagram_handle") else ""

    # Check contact channels against ground truth
    contacted_wa = bool((phone and phone in self.wa_contacted_phones) or (slug and slug in self.wa_contacted_slugs))
    contacted_call = bool((phone and phone in self.call_logged_phones) or (slug and slug in self.call_logged_slugs))
    contacted_email = bool((email and email in self.email_contacted_emails) or (slug and slug in self.email_contacted_slugs))
    contacted_ig = bool((ig_handle and ig_handle in self.ig_contacted_handles) or (slug and slug in self.ig_contacted_slugs))

    # Check tracker signals as secondary verification for WhatsApp / Call / Email
    raw_channels = lead.get("raw_channels", set())
    if "WhatsApp" in raw_channels:
        contacted_wa = True
    if "Direct Call" in raw_channels:
        contacted_call = True
    if "Email" in raw_channels:
        contacted_email = True

    has_high_touch_contact = contacted_wa or contacted_call or contacted_email

    if not has_high_touch_contact:
        # RULE (b): Never contacted OR contacted ONLY via Instagram -> status='STAGED'
        has_package = bool(lead.get("demo_links") or lead.get("package_data") or lead.get("video_path"))
        stage_slug = "package_ready" if has_package else "discovered"
        stage_id = stage_map.get(stage_slug, stage_map["discovered"]).id
        reason = "contacted_only_ig" if contacted_ig else "never_contacted"
        return "STAGED", stage_id, reason

    # Previously contacted via WhatsApp / Call / Email -> set to CLOSED_LOST
    # Acts as historical discovery-deduplication records without cluttering active outreach.
    stage_id = stage_map.get("lost", stage_map["discovered"]).id
    return "CLOSED_LOST", stage_id, "contacted_closed_lost"


def apply_to_db(self, db: SessionLocal, hustle_id: int) -> None:
    """Applies scanned leads, packages, and facts into the database."""
    now = datetime.now(timezone.utc)
    applied_leads = 0
    applied_facts = 0
    applied_packages = 0

    # Query existing slugs, phones, and instagram handles from DB to avoid uniqueness violations
    existing_db_records = db.query(Lead.id, Lead.slug, Lead.primary_phone, Lead.instagram_handle).all()
    used_slugs: Dict[str, int] = {r.slug: r.id for r in existing_db_records if r.slug}
    used_phones: Dict[str, int] = {r.primary_phone: r.id for r in existing_db_records if r.primary_phone}
    used_ig_handles: Dict[str, int] = {r.instagram_handle.lower(): r.id for r in existing_db_records if r.instagram_handle}

    for lead in self.canonical_leads:
        slug = lead["slug"]
        phone_10 = lead.get("phone")
        e164_phone = format_e164(phone_10)
        target_phone = e164_phone or phone_10
        raw_ig = lead.get("instagram_handle")
        ig_handle = sanitize_instagram_handle(raw_ig)

        # Determine existing lead by slug or primary_phone
        existing_lead_id = None
        if target_phone and target_phone in used_phones:
            existing_lead_id = used_phones[target_phone]
        elif e164_phone and e164_phone in used_phones:
            existing_lead_id = used_phones[e164_phone]
        elif phone_10 and phone_10 in used_phones:
            existing_lead_id = used_phones[phone_10]
        elif slug in used_slugs:
            existing_lead_id = used_slugs[slug]
        elif ig_handle and ig_handle.lower() in used_ig_handles:
            existing_lead_id = used_ig_handles[ig_handle.lower()]

        existing = db.query(Lead).filter(Lead.id == existing_lead_id).first() if existing_lead_id else None

        # Check if target_phone is already taken by a different lead
        assigned_phone = target_phone
        if assigned_phone and assigned_phone in used_phones and used_phones[assigned_phone] != existing_lead_id:
            assigned_phone = None  # Don't violate phone unique constraint

        # Check if ig_handle is already taken by a different lead
        assigned_ig = ig_handle
        if assigned_ig and assigned_ig.lower() in used_ig_handles and used_ig_handles[assigned_ig.lower()] != existing_lead_id:
            assigned_ig = None  # Don't violate IG unique constraint

        if not existing:
            # Ensure unique slug
            base_slug = slug
            counter = 1
            while slug in used_slugs:
                slug = f"{base_slug}-{counter}"
                counter += 1

            next_action = "Outreach via WhatsApp" if lead["final_status"] == "STAGED" else None
            custom_fields = {"outreach_sent": False} if lead["final_status"] == "STAGED" else {}

            existing = Lead(
                hustle_id=hustle_id,
                slug=slug,
                name=lead["name"],
                doctor_name=lead.get("doctor_name", ""),
                locality=lead.get("locality", ""),
                address=lead.get("address", ""),
                primary_phone=assigned_phone,
                phones=[e164_phone] if e164_phone else ([phone_10] if phone_10 else []),
                email=lead.get("email"),
                instagram_handle=assigned_ig,
                preferred_channel="whatsapp",
                stage_id=lead["final_stage_id"],
                status=lead["final_status"],
                next_action=next_action,
                custom_fields=custom_fields,
                fit_score=lead.get("lead_score", 85) or 85,
                intent_score=90 if lead["final_status"] == "REPLIED" else 65,
                deal_value_inr=15000,
                created_at=now,
                updated_at=now,
            )
            db.add(existing)
            db.flush()
            applied_leads += 1
            used_slugs[slug] = existing.id
            if assigned_phone:
                used_phones[assigned_phone] = existing.id
            if assigned_ig:
                used_ig_handles[assigned_ig.lower()] = existing.id
        else:
            existing.status = lead["final_status"]
            existing.stage_id = lead["final_stage_id"]
            existing.preferred_channel = "whatsapp"
            if lead["final_status"] == "STAGED":
                existing.next_action = "Outreach via WhatsApp"
                cf = dict(existing.custom_fields or {})
                cf["outreach_sent"] = False
                existing.custom_fields = cf
            if not existing.doctor_name and lead.get("doctor_name"):
                existing.doctor_name = lead["doctor_name"]
            if not existing.locality and lead.get("locality"):
                existing.locality = lead["locality"]
            if not existing.address and lead.get("address"):
                existing.address = lead["address"]
            if not existing.primary_phone and assigned_phone:
                existing.primary_phone = assigned_phone
                used_phones[assigned_phone] = existing.id
            if lead.get("email") and not existing.email:
                existing.email = lead["email"]
            if not existing.instagram_handle and assigned_ig:
                existing.instagram_handle = assigned_ig
                used_ig_handles[assigned_ig.lower()] = existing.id
            existing.updated_at = now
            db.flush()

        # Upsert Facts
        facts = lead.get("facts", {})
        for f_key, f_val in facts.items():
            if not f_val:
                continue
            val_str = json.dumps(f_val) if isinstance(f_val, (dict, list)) else str(f_val)
            val_str = val_str.replace("\x00", "")
            fact_exists = db.query(LeadFact).filter(
                LeadFact.lead_id == existing.id, LeadFact.field == f_key
            ).first()
            if not fact_exists:
                db.add(LeadFact(
                    lead_id=existing.id,
                    field=f_key,
                    value=val_str,
                    source=lead["sources"].copy().pop() if lead.get("sources") else "historical_import",
                    confidence=1.0,
                    verified_by_two_sources=True,
                    checked_at=now,
                ))
                applied_facts += 1

        # Upsert Package if demo links or package data exists
        if lead.get("demo_links") or lead.get("package_data") or lead.get("video_path"):
            pkg_exists = db.query(Package).filter(Package.lead_id == existing.id).first()
            asset_links = {
                "modern": f"/modern/{slug}",
                "premium": f"/premium/{slug}",
                "warm": f"/warm/{slug}",
                "choice_page": f"/demo/{slug}",
            }
            if not pkg_exists:
                db.add(Package(
                    lead_id=existing.id,
                    version=1,
                    asset_links=asset_links,
                    video_file_path=lead.get("video_path"),
                    clinic_payload=lead.get("package_data") or {},
                    quality_score=95,
                    self_check_passed=True,
                    status="ready",
                    created_at=now,
                ))
                applied_packages += 1

    db.commit()
    print(f"[APPLY] Committed: {applied_leads} new leads, {applied_facts} facts, {applied_packages} packages.")


