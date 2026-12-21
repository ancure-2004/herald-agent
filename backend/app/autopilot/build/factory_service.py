import logging
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.schema_migrations import ensure_schema_columns
from app.models.entities import Lead

logger = logging.getLogger("personal_os.autopilot.build.factory_service")


def ensure_lead_schema(db: Session) -> None:
    try:
        ensure_schema_columns(db.get_bind())
    except Exception as e:
        logger.debug("ensure_lead_schema migration notice: %s", e)


class DemoFactoryService:
    """
    Dedicated On-Demand Demo Factory Service (Operation B).
    Pulls staged leads FIFO from DB, enriches research, builds 3 live Next.js demo designs,
    runs Quality Self-Check gate, records mobile video walkthroughs, and transitions
    leads to DEMO_READY.
    """

    @classmethod
    def get_staged_count(cls, db: Session, hustle_id: int = 1, testing_mode: bool = False) -> int:
        """Returns the current count of unarchived leads in STAGED status."""
        q = db.query(func.count(Lead.id)).filter(
            Lead.hustle_id == hustle_id,
            Lead.status == "STAGED",
            Lead.is_archived == False,
        )
        if not testing_mode and hasattr(Lead, "is_test"):
            q = q.filter((Lead.is_test == False) | (Lead.is_test == None))  # noqa: E711, E712
        return q.scalar() or 0

    @classmethod
    @classmethod
    def build_batch(
        cls,
        db: Session,
        hustle_id: int = 1,
        count: int = 10,
        batch_id: Optional[str] = None,
        testing_mode: bool = False,
        log_cb: Optional[Callable[[str], None]] = None,
    ) -> Dict[str, Any]:
        from app.autopilot.build.factory_batch import build_batch_impl
        return build_batch_impl(
            db=db, hustle_id=hustle_id, count=count,
            batch_id=batch_id, testing_mode=testing_mode, log_cb=log_cb,
        )

    @classmethod
    def retry_recordings(
        cls,
        db: Session,
        hustle_id: int = 1,
        lead_ids: Optional[List[int]] = None,
        log_cb: Optional[Callable[[str], None]] = None,
    ) -> Dict[str, Any]:
        from app.autopilot.build.factory_retry import retry_recordings_impl
        return retry_recordings_impl(db=db, hustle_id=hustle_id, lead_ids=lead_ids, log_cb=log_cb)
