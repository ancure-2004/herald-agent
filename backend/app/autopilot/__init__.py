"""
Autopilot Package
-----------------
Modularized Autopilot engine providing discovery, verification,
engine adapters, and execution pipelines.
"""

from typing import Any, Callable, Dict, Optional

from sqlalchemy.orm import Session

from app.models import Hustle

from .adapters import (
    BatchRecorderAdapter,
    ClinicEngineAdapter,
    default_clinic_engine,
    default_recorder,
    format_clinic_context,
    generate_whatsapp_pitch,
    get_clean_salutation,
)
from .build.payload import build_canonical_clinic_payload
from .build.self_check import run_self_check_gate
from .config import (
    ALLOWED_CLAIM_SOURCES,
    ALWAYS_BANNED_CLAIMS,
    BANNED_UNLESS_SOURCED_CLAIMS,
    BATCH_JSON_PATH,
    BATCH_RECORDER_DIR,
    CLINICS_DATA_DIR,
    DENTAL_ENGINE_DIR,
    DENTAL_RECORDER_DIR,
    DIRECTORY_DOMAINS,
    ENGINES_DIR,
    FORBIDDEN_MEDICAL_CLAIMS,
    HOSPITAL_CHAIN_STOPWORDS,
    MONOREPO_ROOT,
    PROJECT_ROOT,
    PROJECTS_ROOT,
    SERVICE_CATALOG,
)
from .discovery.google_places import google_place_details, google_places_search
from .discovery.local_pool import (
    load_fallback_candidates_pool,
    playwright_maps_fallback_pool,
)
from .pipelines import (
    DentalPipeline,
    default_dental_pipeline,
)
from .recording.link_verifier import (
    sync_verified_links_to_batch_json,
    verify_live_demo_links,
)
from .recording.walkthrough import record_walkthrough_batch
from .research.doctor import extract_doctor_and_degrees
from .research.entity_match import verify_search_entity_match
from .research.hours import parse_places_opening_hours
from .runs.runner import execute_autopilot_run
from .types import RunOptions
from .utils.address import extract_locality
from .utils.text import clean_clinic_name, generate_clean_slug, short_clinic_name
from .verification.identity import get_existing_db_identities


def run_live_autopilot_discovery(
    db: Session,
    hustle: Hustle,
    target_count: int,
    base_url: str,
    log_cb: Optional[Callable[[str], None]] = None,
    testing_mode: bool = False,
    locality: Optional[str] = None,
    stop_after: Optional[str] = None,
) -> Dict[str, Any]:
    """Run autopilot discovery and build pipeline using RunOptions."""
    opts = RunOptions(
        hustle_id=hustle.id,
        target_count=target_count,
        base_url=base_url,
        testing_mode=testing_mode,
        locality=locality,
        stop_after=stop_after,
    )
    return execute_autopilot_run(db=db, options=opts, hustle=hustle, log_cb=log_cb)

__all__ = [
    # Config & Constants
    "PROJECT_ROOT",
    "PROJECTS_ROOT",
    "MONOREPO_ROOT",
    "ENGINES_DIR",
    "DENTAL_ENGINE_DIR",
    "DENTAL_RECORDER_DIR",
    "BATCH_RECORDER_DIR",
    "BATCH_JSON_PATH",
    "CLINICS_DATA_DIR",
    "DIRECTORY_DOMAINS",
    "HOSPITAL_CHAIN_STOPWORDS",
    "ALWAYS_BANNED_CLAIMS",
    "BANNED_UNLESS_SOURCED_CLAIMS",
    "ALLOWED_CLAIM_SOURCES",
    "FORBIDDEN_MEDICAL_CLAIMS",
    "SERVICE_CATALOG",
    # Orchestrator & Discovery
    "clean_clinic_name",
    "short_clinic_name",
    "extract_locality",
    "generate_clean_slug",
    "verify_search_entity_match",
    "extract_doctor_and_degrees",
    "parse_places_opening_hours",
    "build_canonical_clinic_payload",
    "run_self_check_gate",
    "verify_live_demo_links",
    "sync_verified_links_to_batch_json",
    "record_walkthrough_batch",
    "google_places_search",
    "google_place_details",
    "playwright_maps_fallback_pool",
    "load_fallback_candidates_pool",
    "get_existing_db_identities",
    "run_live_autopilot_discovery",
    # Adapters
    "ClinicEngineAdapter",
    "default_clinic_engine",
    "BatchRecorderAdapter",
    "default_recorder",
    "format_clinic_context",
    "generate_whatsapp_pitch",
    "get_clean_salutation",
    # Pipelines
    "DentalPipeline",
    "default_dental_pipeline",
]
