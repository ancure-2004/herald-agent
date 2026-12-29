import os

from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool, StaticPool

from app.core.config import get_settings

settings = get_settings()

db_url = settings.normalized_database_url


def ensure_safe_test_database_url(url: str) -> None:
    """Fail fast if pytest attempts to use a non-test PostgreSQL database."""
    if not os.environ.get("PYTEST_CURRENT_TEST"):
        return
    parsed = make_url(url)
    if parsed.drivername.startswith("sqlite"):
        return
    if parsed.drivername.startswith(("postgresql", "postgres")):
        db_name = parsed.database or ""
        if not db_name.endswith("_test"):
            raise RuntimeError(
                f"Refusing to connect to non-test PostgreSQL database {db_name!r} "
                "while PYTEST_CURRENT_TEST is set. Database name must end with '_test' or use SQLite."
            )


def create_db_engine(db_url: str):
    """Create a configured SQLAlchemy engine for the given database URL."""
    ensure_safe_test_database_url(db_url)
    is_sqlite = db_url.startswith("sqlite")

    if is_sqlite:
        connect_args = {"check_same_thread": False}
        # Use StaticPool for in-memory SQLite, NullPool for file-based SQLite
        is_memory = ":memory:" in db_url or db_url in ("sqlite://", "sqlite:///")
        pool_kwargs = {
            "poolclass": StaticPool if is_memory else NullPool,
        }
    else:
        connect_args = {
            "connect_timeout": 15,
            "keepalives": 1,
            "keepalives_idle": 30,
            "keepalives_interval": 10,
            "keepalives_count": 5,
            "options": "-c statement_timeout=15000 -c idle_in_transaction_session_timeout=30000",
        }
        pool_kwargs = {
            "pool_size": 10,
            "max_overflow": 20,
            "pool_recycle": 300,
        }

    db_engine = create_engine(
        db_url,
        connect_args=connect_args,
        pool_pre_ping=True,
        **pool_kwargs,
    )

    if is_sqlite:

        @event.listens_for(db_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.execute("PRAGMA cache_size=-64000")
            cursor.execute("PRAGMA temp_store=MEMORY")
            cursor.close()

    return db_engine


def create_session_factory(bind_engine):
    """Create a sessionmaker bound to the given engine."""
    return sessionmaker(autocommit=False, autoflush=False, bind=bind_engine)


engine = create_db_engine(db_url)
SessionLocal = create_session_factory(engine)
Base = declarative_base()


def yield_db_session(session_factory=None):
    """Yield a managed SQLAlchemy session, rolling back on unhandled exceptions."""
    factory = session_factory or SessionLocal
    db = factory()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_db():
    """Dependency that yields a managed SQLAlchemy session per request."""
    yield from yield_db_session(SessionLocal)
