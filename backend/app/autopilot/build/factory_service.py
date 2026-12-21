import logging
from typing import Any, Dict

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
    validates self-check gates, records MP4 walkthroughs, and advances leads to DEMO_READY.
    """

    @classmethod
    def get_staged_count(cls, db: Session, hustle_id: int = 1, testing_mode: bool = False) -> int:
        ensure_lead_schema(db)
        q = db.query(Lead).filter(Lead.hustle_id == hustle_id, Lead.status == "STAGED")
        if not testing_mode:
            q = q.filter(Lead.is_test == False)  # noqa: E712
        return q.count()

    @classmethod
    def build_batch(cls, *args: Any, **kwargs: Any) -> Dict[str, Any]:
        from app.autopilot.build.factory_batch import build_batch_impl
        return build_batch_impl(*args, **kwargs)

    @classmethod
    def retry_recordings(cls, *args: Any, **kwargs: Any) -> Dict[str, Any]:
        from app.autopilot.build.factory_retry import retry_recordings_impl
        return retry_recordings_impl(*args, **kwargs)
