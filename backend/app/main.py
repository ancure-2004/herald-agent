# Item 9: Populate os.environ from .env BEFORE importing any app module that calls
# os.getenv() directly (agents.py, pipeline_service.py, tracking_service.py, etc.).
# config.py also calls load_dotenv, but main.py imports trigger those modules first.
try:
    from pathlib import Path as _Path

    from dotenv import load_dotenv as _load_dotenv
    _load_dotenv(_Path(__file__).resolve().parent.parent / ".env", override=False)
except Exception:
    pass

import asyncio
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import (
    AppException,
    app_exception_handler,
    generic_exception_handler,
    http_exception_handler,
    rate_limit_exceeded_handler,
    validation_exception_handler,
)
from app.core.logging import logger
from app.db.schema_migrations import ensure_schema_columns
from app.db.session import (
    Base,
    SessionLocal,
    create_db_engine,
    create_session_factory,
    engine,
    get_db,
    yield_db_session,
)
from app.middleware.body_size import RequestSizeLimitMiddleware
from app.middleware.etag import ETagMiddleware
from app.middleware.rate_limit import limiter
from app.middleware.request_id import RequestIdMiddleware
from app.middleware.security import SecurityHeadersMiddleware
from app.middleware.timing import TimingMiddleware
from app.seed import seed_initial_data
from app.services.event_bus import emit_terminal_log, set_main_event_loop


def _startup_recover_stuck_runs(db) -> int:
    """Item 10: Mark any RunLog rows still in 'running' status as 'interrupted'.

    These are runs that were alive in a previous server process which crashed or
    was restarted. The JobManager in-memory lock was reset when the process died,
    so these rows are now orphaned — mark them before the new process can start
    new runs so the UI does not permanently show a phantom 'in progress' state.
    Also clears any in-memory autopilot running flags.
    """
    from datetime import datetime, timezone

    from app.models.entities import RunLog
    from app.services.event_bus import set_autopilot_running

    set_autopilot_running(False, run_id=None)

    stuck = db.query(RunLog).filter(RunLog.status == "running").all()
    for run in stuck:
        run.status = "interrupted"
        run.finished_at = run.finished_at or datetime.now(timezone.utc)
        run.errors = (run.errors or []) + ["[startup] marked interrupted — previous process ended without completing this run"]
    if stuck:
        db.commit()
        logger.warning(f"Startup: marked {len(stuck)} stuck run(s) as 'interrupted': ids={[r.id for r in stuck]}")
    return len(stuck)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Production lifespan event manager for application startup and shutdown."""
    settings = get_settings()
    logger.info(f"Starting {settings.PROJECT_NAME} in '{settings.ENVIRONMENT}' environment...")

    # Bind running asyncio loop to SSE event bus
    try:
        loop = asyncio.get_running_loop()
        set_main_event_loop(loop)
    except RuntimeError:
        pass

    app_engine = getattr(app.state, "db_engine", engine)
    app_session_local = getattr(app.state, "session_factory", SessionLocal)

    # Ensure database tables exist
    Base.metadata.create_all(bind=app_engine)
    ensure_schema_columns(app_engine)

    db = app_session_local()
    try:
        # Item 10: Recover stuck 'running' runs from a previous crashed/restarted process
        recovered = _startup_recover_stuck_runs(db)
        if recovered:
            emit_terminal_log("SYSTEM", f"Startup: recovered {recovered} interrupted pipeline run(s).")

        # Item 12: Only seed sample/demo leads when explicitly opted-in via env var.
        # Unconditional seeding wiped real leads on every --reload and obfuscated
        # the stage→status guess logic.  Lookup data (stages, hustles, smart views,
        # objections) is seeded always; demo leads are gated.
        import os as _os
        seed_demo = _os.getenv("SEED_SAMPLE_DATA", "").lower() == "true"
        seed_initial_data(db, include_demo_leads=seed_demo)
        if seed_demo:
            logger.info("SEED_SAMPLE_DATA=true — sample clinic demo leads seeded.")
    except Exception as e:
        logger.warning(f"Initial data seed notice: {e}")
    finally:
        db.close()

    import os as _os

    slack_app_token = _os.getenv("SLACK_APP_TOKEN", "").strip()
    slack_bot_token = _os.getenv("SLACK_BOT_TOKEN", "").strip()
    notification_channel = None
    if slack_app_token and slack_bot_token:
        from app.notifications import SlackNotificationChannel

        notification_channel = SlackNotificationChannel(
            channel_id=_os.getenv("SLACK_CHANNEL_ID", "").strip()
        )
        notification_channel.start()
        app.state.notification_channel = notification_channel
        logger.info("SlackNotificationChannel started via Socket Mode.")

    emit_terminal_log("SYSTEM", f"{settings.PROJECT_NAME} initialized. Layered backend ready.")
    logger.info("Application startup completed successfully.")

    yield

    if notification_channel is not None:
        notification_channel.stop()
        logger.info("SlackNotificationChannel stopped.")

    if app_engine is not engine:
        app_engine.dispose()

    logger.info("Application shutting down...")


def create_app(database_url: str | None = None) -> FastAPI:
    """FastAPI Application Factory."""
    settings = get_settings()

    docs_url = None if settings.is_production else "/docs"
    redoc_url = None if settings.is_production else "/redoc"
    openapi_url = None if settings.is_production else "/openapi.json"

    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.API_V1_STR,
        description="Autopilot-first CRM for service side hustles (layered production-grade backend).",
        docs_url=docs_url,
        redoc_url=redoc_url,
        openapi_url=openapi_url,
        lifespan=lifespan,
    )

    if database_url is not None:
        app_engine = create_db_engine(database_url)
        app_session_local = create_session_factory(app_engine)

        def _override_get_db():
            yield from yield_db_session(app_session_local)

        app.dependency_overrides[get_db] = _override_get_db
    else:
        app_engine = engine
        app_session_local = SessionLocal

    app.state.db_engine = app_engine
    app.state.session_factory = app_session_local

    # Attach slowapi rate limiter to app state
    app.state.limiter = limiter

    # Centralized exception handlers
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)
    app.add_exception_handler(Exception, generic_exception_handler)

    # Middleware Pipeline (evaluated in reverse order of addition)
    # 1. Request ID Middleware (attaches correlation ID first)
    app.add_middleware(RequestIdMiddleware)

    # 2. Timing Middleware (measures full response latency and logs slow requests >100ms)
    app.add_middleware(TimingMiddleware)

    # 3. Security Headers
    app.add_middleware(SecurityHeadersMiddleware)

    # 4. ETag Middleware (computes ETag for cacheable GETs and returns 304 Not Modified)
    app.add_middleware(ETagMiddleware)

    # 5. GZip Compression Middleware (compresses responses >= 500 bytes)
    app.add_middleware(GZipMiddleware, minimum_size=500)

    # 6. Request Body Size Limit (10MB)
    app.add_middleware(RequestSizeLimitMiddleware)

    # 7. Trusted Host Middleware
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=settings.allowed_hosts_list,
    )

    # 8. Strict CORS Middleware
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    # Routers:
    # Standard v1 router under /api/v1
    app.include_router(api_v1_router, prefix="/api/v1")

    # Backward-compatible unversioned router under /api (so existing frontend calls remain 100% operational)
    app.include_router(api_v1_router, prefix="/api")

    @app.get("/", tags=["Root"])
    def root():
        return {
            "name": settings.PROJECT_NAME,
            "version": "1.0.0",
            "environment": settings.ENVIRONMENT,
            "docs": docs_url,
            "health": "/api/health",
        }

    return app


# Default ASGI application instance for Uvicorn
app = create_app()
