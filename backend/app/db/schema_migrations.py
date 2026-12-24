import threading
import weakref
from typing import Any, Union

from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.orm import Session

from app.core.logging import logger

_MIGRATION_LOCK = threading.Lock()
_MIGRATED_ENGINES: "weakref.WeakSet[Engine]" = weakref.WeakSet()


def _run_migration_statements(conn: Any, dialect: str, insp: Any) -> None:
    if dialect == "postgresql":
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS app_settings (
                    key VARCHAR(100) PRIMARY KEY,
                    value TEXT NOT NULL DEFAULT '',
                    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );
                ALTER TABLE leads ADD COLUMN IF NOT EXISTS is_test BOOLEAN DEFAULT FALSE;
                ALTER TABLE leads ADD COLUMN IF NOT EXISTS test_run_id VARCHAR(100);
                ALTER TABLE leads ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'STAGED';
                ALTER TABLE leads ADD COLUMN IF NOT EXISTS automation_enabled BOOLEAN DEFAULT TRUE;
                ALTER TABLE leads ADD COLUMN IF NOT EXISTS needs_followup BOOLEAN DEFAULT FALSE;
                ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_followup_at TIMESTAMP WITH TIME ZONE;
                CREATE INDEX IF NOT EXISTS ix_leads_is_test ON leads (is_test);
                CREATE INDEX IF NOT EXISTS ix_leads_test_run_id ON leads (test_run_id);
                CREATE INDEX IF NOT EXISTS ix_leads_status ON leads (status);
                CREATE INDEX IF NOT EXISTS ix_leads_automation_enabled ON leads (automation_enabled);
                CREATE INDEX IF NOT EXISTS ix_leads_needs_followup ON leads (needs_followup);
                CREATE INDEX IF NOT EXISTS ix_leads_next_followup_at ON leads (next_followup_at);
                CREATE INDEX IF NOT EXISTS ix_leads_stage_id_updated_at ON leads (stage_id, updated_at);
                CREATE INDEX IF NOT EXISTS ix_leads_status_updated_at ON leads (status, updated_at);
                CREATE INDEX IF NOT EXISTS ix_leads_created_at ON leads (created_at);
                CREATE INDEX IF NOT EXISTS ix_leads_city ON leads (city);
                CREATE INDEX IF NOT EXISTS ix_leads_city_locality ON leads (city, locality);
                CREATE INDEX IF NOT EXISTS ix_leads_hustle_id_city ON leads (hustle_id, city);
                CREATE INDEX IF NOT EXISTS ix_leads_intent_score_fit_score ON leads (intent_score, fit_score, id);
                ALTER TABLE messages ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(30) DEFAULT 'sent';
                ALTER TABLE messages ADD COLUMN IF NOT EXISTS outbox_id INTEGER;
                CREATE INDEX IF NOT EXISTS ix_messages_delivery_status ON messages (delivery_status);
                CREATE INDEX IF NOT EXISTS ix_messages_outbox_id ON messages (outbox_id);
                CREATE INDEX IF NOT EXISTS ix_messages_lead_id_created_at ON messages (lead_id, created_at);
                CREATE TABLE IF NOT EXISTS calls (
                    id SERIAL PRIMARY KEY,
                    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
                    raw_text TEXT NOT NULL,
                    summary TEXT DEFAULT '',
                    interests JSONB DEFAULT '[]'::jsonb,
                    objections JSONB DEFAULT '[]'::jsonb,
                    commitments JSONB DEFAULT '[]'::jsonb,
                    next_steps JSONB DEFAULT '[]'::jsonb,
                    prep_brief TEXT DEFAULT '',
                    duration_seconds INTEGER DEFAULT 0,
                    outcome VARCHAR(50) DEFAULT 'completed',
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );
                CREATE INDEX IF NOT EXISTS ix_calls_id ON calls (id);
                CREATE INDEX IF NOT EXISTS ix_calls_lead_id ON calls (lead_id);
                CREATE INDEX IF NOT EXISTS ix_calls_created_at ON calls (created_at);
                CREATE INDEX IF NOT EXISTS ix_calls_lead_id_created_at ON calls (lead_id, created_at);
                CREATE TABLE IF NOT EXISTS terminal_logs (
                    id SERIAL PRIMARY KEY,
                    service VARCHAR(50) NOT NULL,
                    level VARCHAR(20) DEFAULT 'info',
                    lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
                    hustle_id INTEGER REFERENCES hustles(id) ON DELETE SET NULL,
                    message TEXT NOT NULL,
                    metadata_json JSONB DEFAULT '{}'::jsonb,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );
                CREATE INDEX IF NOT EXISTS ix_terminal_logs_id ON terminal_logs (id);
                CREATE INDEX IF NOT EXISTS ix_terminal_logs_service ON terminal_logs (service);
                CREATE INDEX IF NOT EXISTS ix_terminal_logs_level ON terminal_logs (level);
                CREATE INDEX IF NOT EXISTS ix_terminal_logs_lead_id ON terminal_logs (lead_id);
                CREATE INDEX IF NOT EXISTS ix_terminal_logs_hustle_id ON terminal_logs (hustle_id);
                CREATE INDEX IF NOT EXISTS ix_terminal_logs_created_at ON terminal_logs (created_at);
                CREATE INDEX IF NOT EXISTS ix_runs_hustle_id_job_type ON runs (hustle_id, job_type);
                CREATE INDEX IF NOT EXISTS ix_runs_job_type_started_at ON runs (job_type, started_at);
                CREATE INDEX IF NOT EXISTS ix_runs_started_at ON runs (started_at);
                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP WITH TIME ZONE;
                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS error_message TEXT DEFAULT '';
                ALTER TABLE jobs ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE;
                UPDATE leads
                SET status = CASE
                    WHEN stage_id = 7 THEN 'WON'
                    WHEN stage_id = 8 THEN 'LOST'
                    WHEN stage_id IN (4, 5, 6) THEN 'CONTACTED'
                    ELSE 'DEMO_READY'
                END
                WHERE (id IN (SELECT lead_id FROM packages) OR stage_id != 1)
                  AND status = 'STAGED';
                """
            )
        )
    elif dialect == "sqlite":
        if insp.has_table("leads"):
            lead_cols = {c["name"] for c in insp.get_columns("leads")}
            if "is_test" not in lead_cols:
                conn.execute(text("ALTER TABLE leads ADD COLUMN is_test BOOLEAN DEFAULT 0"))
            if "test_run_id" not in lead_cols:
                conn.execute(text("ALTER TABLE leads ADD COLUMN test_run_id VARCHAR(100)"))
            if "status" not in lead_cols:
                conn.execute(text("ALTER TABLE leads ADD COLUMN status VARCHAR(50) DEFAULT 'STAGED'"))
            if "automation_enabled" not in lead_cols:
                conn.execute(text("ALTER TABLE leads ADD COLUMN automation_enabled BOOLEAN DEFAULT 1"))
            if "needs_followup" not in lead_cols:
                conn.execute(text("ALTER TABLE leads ADD COLUMN needs_followup BOOLEAN DEFAULT 0"))
            if "next_followup_at" not in lead_cols:
                conn.execute(text("ALTER TABLE leads ADD COLUMN next_followup_at TIMESTAMP"))
            if insp.has_table("packages"):
                conn.execute(
                    text(
                        """
                        UPDATE leads
                        SET status = CASE
                            WHEN stage_id = 7 THEN 'WON'
                            WHEN stage_id = 8 THEN 'LOST'
                            WHEN stage_id IN (4, 5, 6) THEN 'CONTACTED'
                            ELSE 'DEMO_READY'
                        END
                        WHERE (id IN (SELECT lead_id FROM packages) OR stage_id != 1)
                          AND status = 'STAGED'
                        """
                    )
                )
            else:
                conn.execute(
                    text(
                        """
                        UPDATE leads
                        SET status = CASE
                            WHEN stage_id = 7 THEN 'WON'
                            WHEN stage_id = 8 THEN 'LOST'
                            WHEN stage_id IN (4, 5, 6) THEN 'CONTACTED'
                            ELSE 'DEMO_READY'
                        END
                        WHERE stage_id != 1 AND status = 'STAGED'
                        """
                    )
                )
            conn.execute(text("UPDATE leads SET status = 'STAGED' WHERE status IS NULL OR status = ''"))
            if "created_at" in lead_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_created_at ON leads (created_at)"))
            if "city" in lead_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_city ON leads (city)"))
            if "stage_id" in lead_cols and "updated_at" in lead_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_stage_id_updated_at ON leads (stage_id, updated_at)"))
            if "status" in lead_cols and "updated_at" in lead_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_status_updated_at ON leads (status, updated_at)"))
            if "city" in lead_cols and "locality" in lead_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_city_locality ON leads (city, locality)"))
            if "hustle_id" in lead_cols and "city" in lead_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_leads_hustle_id_city ON leads (hustle_id, city)"))
            if "intent_score" in lead_cols and "fit_score" in lead_cols:
                conn.execute(
                    text("CREATE INDEX IF NOT EXISTS ix_leads_intent_score_fit_score ON leads (intent_score, fit_score, id)")
                )
        if insp.has_table("jobs"):
            job_cols = {c["name"] for c in insp.get_columns("jobs")}
            if "locked_until" not in job_cols:
                conn.execute(text("ALTER TABLE jobs ADD COLUMN locked_until TIMESTAMP"))
            if "error_message" not in job_cols:
                conn.execute(text('ALTER TABLE jobs ADD COLUMN error_message TEXT DEFAULT ""'))
            if "completed_at" not in job_cols:
                conn.execute(text("ALTER TABLE jobs ADD COLUMN completed_at TIMESTAMP"))
        if insp.has_table("messages"):
            msg_cols = {c["name"] for c in insp.get_columns("messages")}
            if "delivery_status" not in msg_cols:
                conn.execute(text("ALTER TABLE messages ADD COLUMN delivery_status VARCHAR(30) DEFAULT 'sent'"))
            if "outbox_id" not in msg_cols:
                conn.execute(text("ALTER TABLE messages ADD COLUMN outbox_id INTEGER"))
            if "lead_id" in msg_cols and "created_at" in msg_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_messages_lead_id_created_at ON messages (lead_id, created_at)"))
        if insp.has_table("calls"):
            call_cols = {c["name"] for c in insp.get_columns("calls")}
            if "lead_id" in call_cols and "created_at" in call_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_calls_lead_id_created_at ON calls (lead_id, created_at)"))
        if not insp.has_table("calls"):
            conn.execute(
                text(
                    """
                    CREATE TABLE calls (
                        id INTEGER PRIMARY KEY,
                        lead_id INTEGER NOT NULL,
                        raw_text TEXT NOT NULL,
                        summary TEXT DEFAULT '',
                        interests JSON DEFAULT '[]',
                        objections JSON DEFAULT '[]',
                        commitments JSON DEFAULT '[]',
                        next_steps JSON DEFAULT '[]',
                        prep_brief TEXT DEFAULT '',
                        duration_seconds INTEGER DEFAULT 0,
                        outcome VARCHAR(50) DEFAULT 'completed',
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        FOREIGN KEY(lead_id) REFERENCES leads(id) ON DELETE CASCADE
                    )
                    """
                )
            )
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_calls_id ON calls (id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_calls_lead_id ON calls (lead_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_calls_created_at ON calls (created_at)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_calls_lead_id_created_at ON calls (lead_id, created_at)"))
        if not insp.has_table("app_settings"):
            conn.execute(
                text(
                    """
                    CREATE TABLE app_settings (
                        key VARCHAR(100) PRIMARY KEY,
                        value TEXT NOT NULL DEFAULT '',
                        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    )
                    """
                )
            )
        if not insp.has_table("terminal_logs"):
            conn.execute(
                text(
                    """
                    CREATE TABLE terminal_logs (
                        id INTEGER PRIMARY KEY,
                        service VARCHAR(50) NOT NULL,
                        level VARCHAR(20) DEFAULT 'info',
                        lead_id INTEGER,
                        hustle_id INTEGER,
                        message TEXT NOT NULL,
                        metadata_json JSON DEFAULT '{}',
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        FOREIGN KEY(lead_id) REFERENCES leads(id) ON DELETE SET NULL,
                        FOREIGN KEY(hustle_id) REFERENCES hustles(id) ON DELETE SET NULL
                    )
                    """
                )
            )
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_terminal_logs_id ON terminal_logs (id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_terminal_logs_service ON terminal_logs (service)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_terminal_logs_level ON terminal_logs (level)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_terminal_logs_lead_id ON terminal_logs (lead_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_terminal_logs_hustle_id ON terminal_logs (hustle_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_terminal_logs_created_at ON terminal_logs (created_at)"))
        if insp.has_table("runs"):
            run_cols = {c["name"] for c in insp.get_columns("runs")}
            if "hustle_id" in run_cols and "job_type" in run_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_runs_hustle_id_job_type ON runs (hustle_id, job_type)"))
            if "job_type" in run_cols and "started_at" in run_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_runs_job_type_started_at ON runs (job_type, started_at)"))
            if "started_at" in run_cols:
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_runs_started_at ON runs (started_at)"))

        # Ensure Follow-Up stage exists in stages table
        if insp.has_table("stages"):
            stage_rows = conn.execute(text("SELECT id, hustle_id, slug, \"order\", name FROM stages")).fetchall()
            hustle_ids = {r[1] for r in stage_rows}
            for hid in hustle_ids:
                h_stages = [r for r in stage_rows if r[1] == hid]
                slugs = {r[2] for r in h_stages}
                if "follow_up" not in slugs:
                    contacted = next((r for r in h_stages if r[2] == "contacted"), None)
                    base_order = contacted[3] if contacted else 4
                    # Shift later stages forward
                    conn.execute(
                        text("UPDATE stages SET \"order\" = \"order\" + 1 WHERE hustle_id = :hid AND \"order\" > :base_order"),
                        {"hid": hid, "base_order": base_order},
                    )
                    conn.execute(
                        text(
                            "INSERT INTO stages (hustle_id, slug, name, \"order\", color, is_won, is_lost) "
                            "VALUES (:hid, 'follow_up', '5. Follow-Up', :order, 'violet', 0, 0)"
                        ),
                        {"hid": hid, "order": base_order + 1},
                    )


def ensure_schema_columns(target: Union[Engine, Connection, Session, Any]) -> None:
    """Ensures newly added columns exist in pre-existing tables.

    SQLAlchemy's create_all() only creates missing tables; it never alters existing ones.
    This helper provides lightweight schema migration for both PostgreSQL and SQLite.
    Accepts Engine, Connection, or Session.
    """
    if isinstance(target, Session):
        engine = target.get_bind()
    elif isinstance(target, Connection):
        engine = target.engine
    else:
        engine = target

    with _MIGRATION_LOCK:
        if isinstance(engine, Engine) and engine in _MIGRATED_ENGINES:
            return
        try:
            if isinstance(target, Session):
                conn = target.connection()
                dialect = conn.dialect.name
                insp = inspect(conn)
                _run_migration_statements(target, dialect, insp)
                target.commit()
                target.expire_all()
            elif isinstance(target, Connection):
                dialect = target.dialect.name
                insp = inspect(target)
                _run_migration_statements(target, dialect, insp)
            else:
                dialect = target.dialect.name
                insp = inspect(target)
                if hasattr(target, "begin"):
                    with target.begin() as conn:
                        _run_migration_statements(conn, dialect, insp)
                elif hasattr(target, "connect"):
                    with target.connect() as conn:
                        _run_migration_statements(conn, dialect, insp)
                        conn.commit()
            if isinstance(engine, Engine):
                _MIGRATED_ENGINES.add(engine)
        except Exception as e:
            logger.warning(f"ensure_schema_columns notice: {e}")
