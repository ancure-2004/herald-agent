from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.session import Base


def utcnow():
    return datetime.now(timezone.utc)


class RunLog(Base):
    """Table 11: runs - A log of each automated run and trace."""

    __tablename__ = "runs"

    id = Column(Integer, primary_key=True, index=True)
    hustle_id = Column(Integer, ForeignKey("hustles.id"), nullable=True, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True)
    job_type = Column(String(100), nullable=False, index=True)
    status = Column(String(50), default="succeeded")
    count_found = Column(Integer, default=0)
    count_passed = Column(Integer, default=0)
    count_dropped = Column(Integer, default=0)
    drop_reasons = Column(JSON, default=dict)
    errors = Column(JSON, default=list)
    trace_logs = Column(JSON, default=list)
    started_at = Column(DateTime(timezone=True), default=utcnow)
    finished_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_runs_hustle_id_job_type", "hustle_id", "job_type"),
        Index("ix_runs_job_type_started_at", "job_type", "started_at"),
        Index("ix_runs_started_at", "started_at"),
    )


class AvailabilityDay(Base):
    """Table 12: availability - The mode of each day (normal, away, off)."""

    __tablename__ = "availability"

    id = Column(Integer, primary_key=True, index=True)
    date_str = Column(String(20), unique=True, nullable=False, index=True)  # YYYY-MM-DD
    mode = Column(String(30), nullable=False, default="normal")  # normal, away, off
    note = Column(String(250), default="")
    source = Column(String(50), default="manual")  # manual, telegram, calendar
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ProblemReport(Base):
    """Trace & Context Brief logger for the Phase 1 'Report a problem' button."""

    __tablename__ = "problem_reports"

    id = Column(Integer, primary_key=True, index=True)
    page = Column(String(200), default="")
    element = Column(String(200), default="")
    user_description = Column(Text, nullable=False)
    lead_id = Column(Integer, nullable=True)
    run_id = Column(Integer, nullable=True)
    context_brief = Column(JSON, default=dict)
    status = Column(String(50), default="open")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Call(Base):
    """Table 13: calls - Raw call logs, AI-structured 5-section notes, and prep briefs."""

    __tablename__ = "calls"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id", ondelete="CASCADE"), nullable=False, index=True)
    raw_text = Column(Text, nullable=False)
    summary = Column(Text, default="")
    interests = Column(JSON, default=list)
    objections = Column(JSON, default=list)
    commitments = Column(JSON, default=list)
    next_steps = Column(JSON, default=list)
    prep_brief = Column(Text, default="")
    duration_seconds = Column(Integer, default=0)
    outcome = Column(String(50), default="completed")
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    lead = relationship("Lead", back_populates="calls")

    __table_args__ = (
        Index("ix_calls_lead_id_created_at", "lead_id", "created_at"),
    )


class TerminalLog(Base):
    """Table 14: terminal_logs - Structured logs for Discovery, Building, and Outreach terminals."""

    __tablename__ = "terminal_logs"

    id = Column(Integer, primary_key=True, index=True)
    service = Column(String(50), nullable=False, index=True)
    level = Column(String(20), default="info", index=True)
    lead_id = Column(Integer, ForeignKey("leads.id", ondelete="SET NULL"), nullable=True, index=True)
    hustle_id = Column(Integer, ForeignKey("hustles.id", ondelete="SET NULL"), nullable=True, index=True)
    message = Column(Text, nullable=False)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)

    lead = relationship("Lead", back_populates="terminal_logs")
    hustle = relationship("Hustle", back_populates="terminal_logs")


class AppSetting(Base):
    """Table 15: app_settings - Durable key/value store for runtime settings (e.g. automation toggle).

    Replaces in-memory globals so server restarts and --reload respect the last saved value.
    """

    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True, nullable=False)
    value = Column(Text, nullable=False, default="")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
