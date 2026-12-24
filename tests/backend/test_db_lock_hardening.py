from unittest.mock import patch

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import schema_migrations
from app.db.session import create_db_engine


def test_ensure_schema_columns_memoized_per_engine():
    engine = create_db_engine("sqlite:///:memory:")
    with patch.object(
        schema_migrations,
        "_run_migration_statements",
        wraps=schema_migrations._run_migration_statements,
    ) as spy:
        schema_migrations.ensure_schema_columns(engine)
        assert spy.call_count == 1

        # Calling again with the same Engine must not re-run migrations
        schema_migrations.ensure_schema_columns(engine)
        assert spy.call_count == 1

        # Calling with a Connection bound to the same Engine must not re-run migrations
        with engine.connect() as conn:
            schema_migrations.ensure_schema_columns(conn)
        assert spy.call_count == 1

        # Calling with a Session bound to the same Engine must not re-run migrations
        with Session(engine) as session:
            schema_migrations.ensure_schema_columns(session)
        assert spy.call_count == 1


def test_ensure_schema_columns_runs_once_per_distinct_engine():
    engine1 = create_db_engine("sqlite:///:memory:")
    engine2 = create_db_engine("sqlite:///:memory:")
    with patch.object(
        schema_migrations,
        "_run_migration_statements",
        wraps=schema_migrations._run_migration_statements,
    ) as spy:
        schema_migrations.ensure_schema_columns(engine1)
        assert spy.call_count == 1

        schema_migrations.ensure_schema_columns(engine2)
        assert spy.call_count == 2

        schema_migrations.ensure_schema_columns(engine2)
        assert spy.call_count == 2


def test_create_db_engine_postgres_sets_timeouts():
    with patch("app.db.session.create_engine") as mock_create_engine:
        create_db_engine("postgresql://user:pass@localhost:5432/herald")
        mock_create_engine.assert_called_once()
        _, kwargs = mock_create_engine.call_args
        connect_args = kwargs["connect_args"]
        assert "options" in connect_args
        assert "statement_timeout=15000" in connect_args["options"]
        assert "idle_in_transaction_session_timeout=30000" in connect_args["options"]


def test_create_db_engine_sqlite_no_postgres_options():
    with patch("app.db.session.create_engine", wraps=__import__("sqlalchemy").create_engine) as spy:
        engine = create_db_engine("sqlite:///:memory:")
        spy.assert_called_once()
        _, kwargs = spy.call_args
        connect_args = kwargs["connect_args"]
        assert "options" not in connect_args
        assert connect_args == {"check_same_thread": False}

    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1")).scalar()
        assert result == 1
