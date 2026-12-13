import io
from typing import Any, Dict, List, Optional, Union

from sqlalchemy.orm import Session

from app.core.exceptions import MethodNotAllowedError, NotFoundError, UnprocessableEntityError
from app.models.entities import (
    Lead,
    LeadFact,
    Stage,
)
from app.repositories.hustle_repo import HustleRepository
from app.repositories.lead_repo import LeadRepository
from app.schemas.lead import CompleteTaskRequest, LeadCreate, LeadUpdate
from app.services import lead_workflows
from app.services.cache_manager import get_cache_manager
from app.services.sse_publisher import EventPublisher
from app.utils.safety import (
    assert_active_lead_has_next_step,
    assert_no_duplicate_contact,
    compute_fit_score,
)
from app.utils.slug import slugify

# ---------------------------------------------------------------------------
# Item 13: Stage / Status Single Source of Truth
# ---------------------------------------------------------------------------
# The Lead model carries BOTH a stage_id (FK to stages table, the full pipeline
# position) and a denormalized status string (used by the frontend smart views
# and the outbox safety guard).  Historically these were updated independently,
# leading to drift (e.g. stage='viewed_demo' but status still 'STAGED').
#
# Rule:
#   stage.slug           → lead.status
#   -----------------------  --------------------
#   staged / queued          STAGED
#   contacted                CONTACTED
#   viewed_demo              INTERESTED
#   package_ready            PACKAGE_READY
#   negotiating              NEGOTIATING
#   closed_won / won         WON
#   closed_lost / lost       LOST
#   do_not_contact / dnc     DNC
#   (anything else)          STAGED (safe default)
#
# ALWAYS call sync_lead_stage_and_status() when mutating lead.stage_id so that
# lead.status is never stale.  Do NOT call db.commit() inside this helper —
# the caller owns the transaction.
# ---------------------------------------------------------------------------

_STAGE_SLUG_TO_STATUS: dict = {
    "staged": "STAGED",
    "queued": "STAGED",
    "package_ready": "PACKAGE_READY",
    "contacted": "CONTACTED",
    "viewed_demo": "INTERESTED",
    "negotiating": "NEGOTIATING",
    "closed_won": "WON",
    "won": "WON",
    "closed_lost": "LOST",
    "lost": "LOST",
    "do_not_contact": "DNC",
    "dnc": "DNC",
}


def sync_lead_stage_and_status(db, lead, new_stage) -> None:
    """Item 13: Atomically set lead.stage_id AND lead.status from a Stage object.

    Args:
        db:        SQLAlchemy Session (caller commits).
        lead:      Lead ORM instance to mutate.
        new_stage: Stage ORM instance to move the lead into.

    After this call lead.stage_id == new_stage.id and lead.status is the
    canonical string derived from new_stage.slug.  The caller must still
    call db.commit() (or db.flush()) to persist.
    """
    lead.stage_id = new_stage.id
    slug = (new_stage.slug or "").lower().strip()
    lead.status = _STAGE_SLUG_TO_STATUS.get(slug, "STAGED")


class LeadService:
    @staticmethod
    def list_leads(
        db: Session,
        hustle_id: Optional[int] = None,
        stage_slug: Optional[str] = None,
        smart_view: Optional[str] = None,
        include_archived: bool = False,
        search: Optional[str] = None,
        status: Optional[str] = None,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        cursor: Optional[int] = None,
    ) -> Union[List[Lead], Dict[str, Any]]:
        return LeadRepository.list_leads(
            db=db,
            hustle_id=hustle_id,
            stage_slug=stage_slug,
            smart_view=smart_view,
            include_archived=include_archived,
            search=search,
            status=status,
            limit=limit,
            offset=offset,
            cursor=cursor,
        )

    @staticmethod
    def get_lead(db: Session, lead_id: int) -> Lead:
        lead = LeadRepository.get_by_id(db, lead_id)
        if not lead:
            raise NotFoundError("Lead not found.")
        return lead

    @staticmethod
    def create_lead(db: Session, payload: LeadCreate) -> Lead:
        hustle = HustleRepository.get_by_id(db, payload.hustle_id)
        if not hustle:
            raise NotFoundError("Hustle not found.")

        if payload.stage_id:
            stage = db.query(Stage).filter(Stage.id == payload.stage_id, Stage.hustle_id == hustle.id).first()
        else:
            stage = HustleRepository.get_first_stage(db, hustle.id)
        if not stage:
            raise UnprocessableEntityError("Valid stage not found for hustle.")

        assert_active_lead_has_next_step(
            stage=stage,
            is_archived=False,
            next_action=payload.next_action,
            next_action_due_at=payload.next_action_due_at,
        )

        norm_phone, norm_ig = assert_no_duplicate_contact(
            db=db,
            primary_phone=payload.primary_phone,
            instagram_handle=payload.instagram_handle,
        )

        base_slug = payload.slug or slugify(f"{payload.name}-{payload.locality}")
        slug = base_slug
        counter = 2
        while LeadRepository.get_by_slug(db, slug):
            slug = f"{base_slug}-{counter}"
            counter += 1

        lead = Lead(
            hustle_id=hustle.id,
            stage_id=stage.id,
            slug=slug,
            name=payload.name.strip(),
            doctor_name=payload.doctor_name.strip(),
            locality=payload.locality.strip(),
            city=payload.city.strip(),
            address=payload.address.strip(),
            primary_phone=norm_phone,
            phones=[norm_phone] if norm_phone else [],
            email=payload.email.strip() if payload.email else None,
            instagram_handle=norm_ig,
            preferred_channel=payload.preferred_channel,
            next_action=payload.next_action.strip() if payload.next_action else None,
            next_action_due_at=payload.next_action_due_at,
            custom_fields=payload.custom_fields,
            ai_fields=payload.ai_fields,
            deal_value_inr=payload.deal_value_inr,
            automation_enabled=getattr(payload, "automation_enabled", True),
            needs_followup=getattr(payload, "needs_followup", False),
            what_changed_summary="Lead created manually in CRM.",
        )
        LeadRepository.create(db, lead)

        fact_objs = []
        for f in payload.facts:
            fo = LeadFact(
                lead_id=lead.id,
                field=f.field,
                value=f.value,
                source=f.source,
                confidence=f.confidence,
                verified_by_two_sources=f.verified_by_two_sources,
            )
            fact_objs.append(fo)
        LeadRepository.add_facts(db, fact_objs)

        fit, fit_reasons = compute_fit_score(
            fact_objs,
            bool(lead.doctor_name),
            bool(lead.primary_phone),
            bool(lead.instagram_handle),
            lead.ai_fields or {},
        )
        lead.fit_score = min(100, max(0, int(fit)))
        lead.fit_reasons = fit_reasons

        db.commit()
        db.refresh(lead)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("leads:")
        EventPublisher.publish_lead_created(lead.id, lead.name)
        try:
            from app.services.rag_service import RAGIndexingService
            RAGIndexingService.index_lead(lead)
        except Exception:
            pass
        return lead

    @staticmethod
    def update_lead(db: Session, lead_id: int, payload: LeadUpdate) -> Lead:
        lead = LeadService.get_lead(db, lead_id)
        data = payload.model_dump(exclude_unset=True)

        new_phone = data.get("primary_phone", lead.primary_phone)
        new_ig = data.get("instagram_handle", lead.instagram_handle)
        norm_phone, norm_ig = assert_no_duplicate_contact(
            db=db,
            primary_phone=new_phone,
            instagram_handle=new_ig,
            exclude_lead_id=lead.id,
        )
        if "primary_phone" in data:
            data["primary_phone"] = norm_phone
        if "instagram_handle" in data:
            data["instagram_handle"] = norm_ig

        target_stage_id = data.get("stage_id", lead.stage_id)
        target_stage = db.query(Stage).filter(Stage.id == target_stage_id).first()
        if not target_stage:
            raise UnprocessableEntityError("Target stage not found.")

        target_next_action = data.get("next_action", lead.next_action)
        target_due_at = data.get("next_action_due_at", lead.next_action_due_at)

        assert_active_lead_has_next_step(
            stage=target_stage,
            is_archived=lead.is_archived,
            next_action=target_next_action,
            next_action_due_at=target_due_at,
        )

        # Apply all payload fields first (this may set stage_id directly)
        for k, v in data.items():
            setattr(lead, k, v)

        # Item 13: If the stage changed, sync status via SSOT helper so they
        # never drift.  We re-query in case a payload field overwrote stage_id.
        if "stage_id" in data:
            final_stage = db.query(Stage).filter(Stage.id == lead.stage_id).first() or target_stage
            sync_lead_stage_and_status(db, lead, final_stage)

        if lead.do_not_contact:
            for item in lead.outbox_items:
                if item.status in ("pending_approval", "queued"):
                    item.status = "blocked"
                    item.error_message = "Cancelled due to Do-Not-Contact flag."

        fit, fit_reasons = compute_fit_score(
            lead.facts,
            bool(lead.doctor_name),
            bool(lead.primary_phone),
            bool(lead.instagram_handle),
            lead.ai_fields or {},
        )
        lead.fit_score = min(100, max(0, int(fit)))
        lead.fit_reasons = fit_reasons

        db.commit()
        db.refresh(lead)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("leads:")
        EventPublisher.publish_lead_updated(lead.id, stage_id=lead.stage_id)
        try:
            from app.services.rag_service import RAGIndexingService
            RAGIndexingService.index_lead(lead)
        except Exception:
            pass
        return lead

    @staticmethod
    def complete_task(db: Session, lead_id: int, payload: CompleteTaskRequest) -> Lead:
        lead = LeadService.get_lead(db, lead_id)
        previous_task = lead.next_action or "Task"
        target_stage = lead.stage_rel

        if payload.move_to_stage_id:
            target_stage = db.query(Stage).filter(Stage.id == payload.move_to_stage_id).first()
            if not target_stage:
                raise UnprocessableEntityError("Target stage not found.")
            # Item 13: use SSOT helper to keep stage_id and status in sync
            sync_lead_stage_and_status(db, lead, target_stage)

        if payload.archive:
            lead.is_archived = True
            lead.archive_reason = payload.archive_reason or "Archived on task completion"

        assert_active_lead_has_next_step(
            stage=target_stage,
            is_archived=lead.is_archived,
            next_action=payload.next_action,
            next_action_due_at=payload.next_action_due_at,
        )

        note_text = f"Completed task: '{previous_task}'."
        if payload.completed_note:
            note_text += f" Note: {payload.completed_note}"
        if payload.next_action:
            note_text += f" -> Next step set: '{payload.next_action}'."

        LeadRepository.add_internal_note(db, lead.id, note_text)

        lead.next_action = payload.next_action
        lead.next_action_due_at = payload.next_action_due_at
        lead.what_changed_summary = note_text

        db.commit()
        db.refresh(lead)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("leads:")
        EventPublisher.publish_task_completed(lead.id, next_action=lead.next_action)
        return lead

    @staticmethod
    def delete_lead_blocked() -> None:
        raise MethodNotAllowedError("Leads are never deleted in Herald. Use POST /api/leads/{id}/archive instead.")

    @staticmethod
    def archive_lead(db: Session, lead_id: int, reason: str = "Archived by user") -> Lead:
        lead = LeadService.get_lead(db, lead_id)
        lead.is_archived = True
        lead.archive_reason = reason
        LeadRepository.add_internal_note(db, lead.id, f"Lead archived: {reason}")
        db.commit()
        db.refresh(lead)
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("leads:")
        return lead

    @staticmethod
    def export_csv(db: Session, hustle_id: Optional[int] = None) -> io.StringIO:
        return lead_workflows.export_csv(db, hustle_id)

    @staticmethod
    def get_reply_copilot(db: Session, lead_id: int) -> Dict[str, Any]:
        return lead_workflows.get_reply_copilot(db, lead_id)

    @staticmethod
    def post_call_draft(db: Session, lead_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        return lead_workflows.post_call_draft(db, lead_id, payload)

    @staticmethod
    def find_lead_recording_path(db: Session, lead_id: int) -> Optional[str]:
        return lead_workflows.find_lead_recording_path(db, lead_id)

    @staticmethod
    def get_recording_status(db: Session, lead_id: int) -> Dict[str, Any]:
        return lead_workflows.get_recording_status(db, lead_id)

    @staticmethod
    def auto_transition_unreplied_to_closed_lost(
        db: Session,
        hustle_id: Optional[int] = None,
        dry_run: bool = False,
    ) -> Dict[str, Any]:
        return lead_workflows.auto_transition_unreplied_to_closed_lost(db, hustle_id, dry_run)

    @staticmethod
    def wipe_leads(db: Session) -> Dict[str, Any]:
        archived_count = (
            db.query(Lead)
            .filter(Lead.is_archived.is_(False))
            .update(
                {
                    Lead.is_archived: True,
                    Lead.archive_reason: "Archived via admin wipe",
                },
                synchronize_session=False,
            )
        )
        db.commit()
        get_cache_manager().invalidate_prefix("cockpit:")
        get_cache_manager().invalidate_prefix("leads:")
        get_cache_manager().invalidate_prefix("messages:")
        EventPublisher.publish_leads_wiped()
        return {"status": "clean_slate", "archived_leads": archived_count, "remaining_leads": 0}
