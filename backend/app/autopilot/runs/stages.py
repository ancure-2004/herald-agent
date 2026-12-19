import logging
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

from app.autopilot.discovery.base import DiscoveryProvider
from app.autopilot.discovery.engine import DiscoveryEngine, DiscoveryRunResult, LeadStore
from app.autopilot.discovery.localities import Locality
from app.autopilot.discovery.waterfall import CandidateStream
from app.autopilot.research.doctor import extract_doctor_and_degrees
from app.autopilot.research.hours import parse_places_opening_hours
from app.autopilot.runs.context import RunContext
from app.autopilot.runs.stage_build import stage_build
from app.autopilot.runs.stage_recording import stage_recording
from app.autopilot.search.base import SearchUnavailable, WebSearchProvider
from app.autopilot.search.ddgs_provider import DDGSSearchProvider
from app.autopilot.search.searxng_provider import SearXNGSearchProvider, SearXNGSession
from app.autopilot.types import Candidate, ResearchedCandidate, VerifiedCandidate
from app.autopilot.utils.address import extract_locality
from app.autopilot.verification.identity import get_existing_db_identities
from app.autopilot.verification.verifier import verify_single_candidate
from app.llm.client import LLMClient, get_llm_client
from app.models import Lead, Stage
from app.services.event_bus import emit_pipeline_step

logger = logging.getLogger("personal_os.autopilot.stages")


def stage_discovery(
    ctx: RunContext,
    locality: Locality,
    query: str,
    providers: Optional[List[DiscoveryProvider]] = None,
    locality_specified: bool = False,
) -> List[Candidate]:
    ctx.emit(f"Step 1/7 [FIND - WATERFALL]: Searching in '{locality.label}' (target={ctx.options.target_count})...")
    emit_pipeline_step(
        node_id="node-1",
        step_name="DISCOVERY",
        status="RUNNING",
        clinic_name=f"Searching: {query}",
        metrics={
            "processed": 0,
            "total": ctx.options.target_count,
            "badge_text": f"Searching ({ctx.options.target_count} target)",
        },
        payload=[],
    )
    stream = CandidateStream(
        query=query,
        locality=locality,
        providers=providers,
        target_count=ctx.options.target_count,
        db=ctx.db,
        testing_mode=ctx.options.testing_mode,
        emit_cb=ctx.emit,
        locality_specified=locality_specified,
    )
    candidates: List[Candidate] = []
    max_candidates = max(20, ctx.options.target_count * 4)
    for c in stream:
        if ctx.check_cancelled() or len(candidates) >= max_candidates:
            break
        candidates.append(c)

    emit_pipeline_step(
        node_id="node-1",
        step_name="DISCOVERY",
        status="SUCCESS",
        clinic_name=f"Discovered {len(candidates)} candidate clinics",
        metrics={"processed": len(candidates), "total": len(candidates), "badge_text": f"✓ {len(candidates)} Found"},
        payload=[
            {"name": c.name, "locality": locality.city, "source": c.source_tier, "status": "DISCOVERED"}
            for c in candidates[:15]
        ],
    )
    return candidates


def stage_verification(
    ctx: RunContext,
    candidates: List[Candidate],
    locality: Locality,
    search_provider: Optional[WebSearchProvider],
    existing_verified: Optional[List[VerifiedCandidate]] = None,
) -> Tuple[List[VerifiedCandidate], Dict[str, int], List[Dict[str, Any]]]:
    already_count = len(existing_verified or [])
    ctx.emit(
        f"Step 2/7 [VERIFICATION]: Probing candidates for no-website & WhatsApp (target={ctx.options.target_count}, verified={already_count})..."
    )
    emit_pipeline_step(
        node_id="node-2",
        step_name="VERIFICATION",
        status="RUNNING",
        clinic_name="Probing candidates...",
        metrics={
            "processed": already_count,
            "total": ctx.options.target_count,
            "badge_text": f"Probing ({already_count}/{ctx.options.target_count})",
        },
        payload=[],
    )
    seen_phones, seen_names, _ = get_existing_db_identities(ctx.db, ignore_test_leads=not ctx.options.testing_mode)
    if existing_verified:
        for ev in existing_verified:
            seen_phones.add(ev.ten_digit)
            seen_names.add(ev.full_clean_name)

    verified: List[VerifiedCandidate] = []
    drop_counts: Dict[str, int] = {}
    dropped_items: List[Dict[str, Any]] = []

    for idx, c in enumerate(candidates, 1):
        if ctx.check_cancelled() or (already_count + len(verified)) >= ctx.options.target_count:
            break
        emit_pipeline_step(
            node_id="node-2",
            step_name="VERIFICATION",
            status="RUNNING",
            clinic_name=c.name,
            metrics={
                "processed": already_count + len(verified),
                "total": ctx.options.target_count,
                "badge_text": f"Probing ({idx}/{len(candidates)})",
            },
            payload=[{"clinic": c.name, "status": "PROBING", "source": c.source_tier}],
        )
        res, drop_info = verify_single_candidate(
            candidate=c,
            locality=locality,
            seen_phones=seen_phones,
            seen_names=seen_names,
            search_provider=search_provider,
            db=ctx.db,
            testing_mode=ctx.options.testing_mode,
        )
        if res:
            verified.append(res)
            seen_phones.add(res.ten_digit)
            seen_names.add(res.full_clean_name)
            ctx.emit(f"[VERIFY] ✓ '{res.candidate.name}' ({res.norm_phone}) verified: zero official website found.")
        elif drop_info:
            r = drop_info.get("reason", "unknown")
            drop_counts[r] = drop_counts.get(r, 0) + 1
            dropped_items.append(drop_info)
            ctx.emit(f"[DROP] ✗ '{c.name}': {drop_info.get('detail') or r}")

    emit_pipeline_step(
        node_id="node-2",
        step_name="VERIFICATION",
        status="SUCCESS",
        clinic_name=f"{len(verified)} Clinics Passed Verification",
        metrics={
            "processed": len(verified),
            "total": ctx.options.target_count,
            "badge_text": f"✓ {len(verified)} Verified",
        },
        payload=[
            {"clinic": v.clean_name, "domain": None, "verdict": "PASSED_NO_WEBSITE", "phone": v.norm_phone}
            for v in verified[:15]
        ],
    )
    return verified, drop_counts, dropped_items


def stage_research(
    ctx: RunContext,
    verified_candidates: List[VerifiedCandidate],
) -> List[ResearchedCandidate]:
    ctx.emit(
        f"Step 3/7 [DEEP RESEARCH]: Extracting doctor credentials & facts for {len(verified_candidates)} clinics..."
    )
    emit_pipeline_step(
        node_id="node-3",
        step_name="RESEARCH",
        status="RUNNING",
        clinic_name=f"Enriching {len(verified_candidates)} clinics",
        metrics={
            "processed": 0,
            "total": len(verified_candidates),
            "badge_text": f"0/{len(verified_candidates)} Enriched",
        },
        payload=[],
    )
    researched: List[ResearchedCandidate] = []
    for idx, vc in enumerate(verified_candidates, 1):
        if ctx.check_cancelled():
            break
        emit_pipeline_step(
            node_id="node-3",
            step_name="RESEARCH",
            status="RUNNING",
            clinic_name=vc.clean_name,
            metrics={
                "processed": idx,
                "total": len(verified_candidates),
                "badge_text": f"Enriching ({idx}/{len(verified_candidates)})",
            },
            payload=[],
        )
        doc_name, degrees, doc_source = extract_doctor_and_degrees(
            vc.candidate.name,
            vc.organic_results,
            lead_phone=vc.norm_phone,
            locality=vc.locality,
        )
        hours_obj = parse_places_opening_hours(
            vc.candidate.opening_hours if isinstance(vc.candidate.opening_hours, dict) else None
        )
        rc = ResearchedCandidate(
            verified=vc,
            doc_name=doc_name,
            degrees=degrees,
            doc_source=doc_source,
            hours_obj=hours_obj,
            rating=vc.candidate.rating,
            reviews=vc.candidate.review_count,
        )
        researched.append(rc)
        ctx.emit(
            f"Step 3/7 [RESEARCH]: '{vc.clean_name}' -> Doctor: {doc_name} ({degrees or 'No Degree Claim'}, {doc_source})"
        )

    emit_pipeline_step(
        node_id="node-3",
        step_name="RESEARCH",
        status="SUCCESS",
        clinic_name=f"{len(researched)} Clinics Researched",
        metrics={"processed": len(researched), "total": len(researched), "badge_text": f"✓ {len(researched)} Enriched"},
        payload=[
            {"clinic": r.verified.clean_name, "lead_doctor": r.doc_name, "degrees": r.degrees, "source": r.doc_source}
            for r in researched[:15]
        ],
    )
    return researched


class _StreamDiscoveryProvider:
    """Adapter wrapping CandidateStream as a DiscoveryEngine DiscoveryProvider."""

    def __init__(self, ctx: RunContext, locality: Locality, query: str) -> None:
        self._ctx = ctx
        self._locality = locality
        self._query = query
        self._exhausted = False

    def fetch_candidates(self, locality: str, category: str, page: int = 0) -> List[Candidate]:
        if self._exhausted or page > 0:
            return []
        self._exhausted = True
        stream = CandidateStream(
            query=self._query,
            locality=self._locality,
            target_count=self._ctx.options.target_count,
            db=self._ctx.db,
            testing_mode=self._ctx.options.testing_mode,
            emit_cb=self._ctx.emit,
        )
        max_candidates = max(20, self._ctx.options.target_count * 4)
        out: List[Candidate] = []
        for c in stream:
            if self._ctx.check_cancelled() or len(out) >= max_candidates:
                break
            out.append(c)
        return out


class _DbLeadStore(LeadStore):
    """LeadStore backed by SQLAlchemy Session."""

    def __init__(self, ctx: RunContext, default_city: str = "Delhi NCR") -> None:
        self._ctx = ctx
        self._default_city = default_city
        stage = (
            ctx.db.query(Stage)
            .filter(Stage.hustle_id == ctx.options.hustle_id)
            .order_by(Stage.order.asc())
            .first()
        )
        self._stage_id = stage.id if stage else 1

    def get_daily_quota_remaining(self) -> int:
        return max(100, self._ctx.options.target_count * 10)

    def is_duplicate(self, candidate: Candidate, normalized_phone: str) -> bool:
        if not normalized_phone:
            return False
        existing = (
            self._ctx.db.query(Lead.id)
            .filter(
                Lead.hustle_id == self._ctx.options.hustle_id,
                Lead.primary_phone == normalized_phone,
            )
            .first()
        )
        return existing is not None

    def _make_slug(self, name: str) -> str:
        base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "lead"
        return f"{base[:80]}-{uuid.uuid4().hex[:6]}"

    def _resolve_locality(self, candidate: Candidate) -> str:
        return (
            candidate.locality
            or extract_locality(candidate.address, default_city=self._default_city)
            or self._default_city
        )

    def save_verified(
        self,
        candidate: Candidate,
        normalized_phone: str,
        proof: Dict[str, Any],
        is_outdated: bool = False,
    ) -> None:
        lead = Lead(
            hustle_id=self._ctx.options.hustle_id,
            stage_id=self._stage_id,
            slug=self._make_slug(candidate.name),
            name=candidate.name,
            primary_phone=normalized_phone or candidate.phone or None,
            locality=self._resolve_locality(candidate),
            status="VERIFIED_READY",
            fit_reasons=[{**proof, "is_outdated": is_outdated}],
            is_test=bool(self._ctx.options.testing_mode),
            test_run_id=(
                str(self._ctx.run_log_id)
                if (self._ctx.options.testing_mode and getattr(self._ctx, "run_log_id", None) is not None)
                else None
            ),
        )
        self._ctx.db.add(lead)
        self._ctx.db.commit()

    def save_rejected(self, candidate: Candidate, reason: str, detail: str = "") -> None:
        lead = Lead(
            hustle_id=self._ctx.options.hustle_id,
            stage_id=self._stage_id,
            slug=self._make_slug(candidate.name),
            name=candidate.name,
            primary_phone=candidate.phone or None,
            locality=self._resolve_locality(candidate),
            status="REJECTED",
            archive_reason=f"{reason}: {detail}" if detail else reason,
        )
        self._ctx.db.add(lead)
        self._ctx.db.commit()


def _build_discovery_provider(ctx: RunContext, locality: Locality, query: str) -> Any:
    return _StreamDiscoveryProvider(ctx, locality, query)


class _DdgsWebSearchAdapter:
    """Adapt DDGSSearchProvider (max_results) to DiscoveryEngine's WebSearchProvider (num_results)."""

    def __init__(self, ctx: RunContext) -> None:
        self._ctx = ctx
        self._provider = DDGSSearchProvider()

    def search(self, query: str, num_results: int = 5) -> List[Dict[str, Any]]:
        return self._provider.search(
            query,
            max_results=num_results,
            db=self._ctx.db,
            testing_mode=self._ctx.options.testing_mode,
        )


class _SearXNGWebSearchAdapter:
    """Use SearXNGSearchProvider as primary WebSearchProvider, falling back to DDGSSearchProvider on SearchUnavailable."""

    def __init__(self, ctx: RunContext) -> None:
        self._primary = SearXNGSearchProvider()
        self._fallback = _DdgsWebSearchAdapter(ctx)

    def search(self, query: str, num_results: int = 5) -> List[Dict[str, Any]]:
        try:
            return self._primary.search(query, num_results=num_results)
        except SearchUnavailable as exc:
            logger.warning("SearXNG unavailable (%s); falling back to DDGSSearchProvider", exc)
            return self._fallback.search(query, num_results=num_results)


def _build_web_search_provider(ctx: RunContext) -> Any:
    return _SearXNGWebSearchAdapter(ctx)


def _build_llm_client() -> LLMClient:
    from app.llm.client import FakeLLMClient, LLMConfigError

    try:
        return get_llm_client()
    except LLMConfigError as exc:
        logger.warning("LLM provider not configured (%s); falling back to FakeLLMClient", exc)
        return FakeLLMClient()


def stage_discovery_and_verify(
    ctx: RunContext,
    locality: Locality,
    query: str,
) -> DiscoveryRunResult:
    """Delegate discovery + Stage 1/2 verification to DiscoveryEngine."""
    provider = _build_discovery_provider(ctx, locality, query)
    llm_client = _build_llm_client()
    lead_store = _DbLeadStore(ctx, default_city=locality.city)

    def _run_with_search(web_search_provider: Any) -> DiscoveryRunResult:
        engine = DiscoveryEngine(
            discovery_provider=provider,
            web_search_provider=web_search_provider,
            llm_client=llm_client,
            lead_store=lead_store,
        )
        return engine.run(
            locality=locality.label,
            category=query,
            target_count=ctx.options.target_count,
        )

    session = SearXNGSession()
    try:
        entered = session.__enter__()
    except SearchUnavailable as exc:
        logger.warning("SearXNG session unavailable (%s); falling back to DDGSSearchProvider", exc)
        return _run_with_search(_DdgsWebSearchAdapter(ctx))

    try:
        return _run_with_search(_build_web_search_provider(ctx))
    finally:
        session.__exit__(None, None, None) if entered is session else None


__all__ = [
    "stage_discovery",
    "stage_verification",
    "stage_discovery_and_verify",
    "stage_research",
    "stage_build",
    "stage_recording",
]
