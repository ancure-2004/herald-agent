"""In-process CLI handlers for `herald leads` subcommands."""

from __future__ import annotations

import argparse
import csv
import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.session import Base, SessionLocal, engine
from app.models.entities import Hustle, Lead, OutboxItem, Stage
from app.utils.safety import normalize_phone
from app.utils.slug import slugify


def _ensure_tables() -> None:
    Base.metadata.create_all(bind=engine)


def _serialize_lead(lead: Lead) -> dict[str, Any]:
    return {
        "id": lead.id,
        "hustle_id": lead.hustle_id,
        "stage_id": lead.stage_id,
        "slug": lead.slug,
        "name": lead.name,
        "primary_phone": lead.primary_phone,
        "email": lead.email,
        "locality": lead.locality,
        "city": lead.city,
        "status": lead.status,
        "do_not_contact": bool(lead.do_not_contact),
        "do_not_contact_reason": lead.do_not_contact_reason or "",
        "is_archived": bool(lead.is_archived),
        "created_at": lead.created_at.isoformat() if lead.created_at else None,
    }


def _get_default_hustle_and_stage(db: Session) -> tuple[Hustle, Stage]:
    hustle = db.query(Hustle).order_by(Hustle.id.asc()).first()
    if hustle is None:
        hustle = Hustle(slug="default", name="Default Hustle")
        db.add(hustle)
        db.flush()
    stage = (
        db.query(Stage)
        .filter(Stage.hustle_id == hustle.id)
        .order_by(Stage.order.asc(), Stage.id.asc())
        .first()
    )
    if stage is None:
        stage = Stage(hustle_id=hustle.id, slug="staged", name="Staged", order=0)
        db.add(stage)
        db.flush()
    return hustle, stage


def _make_unique_slug(db: Session, name: str, locality: str = "") -> str:
    base = slugify(f"{name}-{locality}" if locality else name) or "lead"
    slug = base
    counter = 2
    while db.query(Lead.id).filter(Lead.slug == slug).first() is not None:
        slug = f"{base}-{counter}"
        counter += 1
    return slug


def _create_lead_row(
    db: Session,
    *,
    hustle: Hustle,
    stage: Stage,
    name: str,
    norm_phone: str,
    pre_verified: bool,
    email: str | None = None,
    locality: str = "",
    city: str = "Delhi NCR",
    doctor_name: str = "",
    address: str = "",
    do_not_contact: bool = False,
    do_not_contact_reason: str = "",
) -> Lead:
    if do_not_contact:
        status = "DNC"
    elif pre_verified:
        status = "verified_ready"
    else:
        status = "STAGED"

    lead = Lead(
        hustle_id=hustle.id,
        stage_id=stage.id,
        slug=_make_unique_slug(db, name, locality),
        name=name.strip(),
        doctor_name=doctor_name.strip(),
        locality=locality.strip(),
        city=city.strip() or "Delhi NCR",
        address=address.strip(),
        primary_phone=norm_phone,
        phones=[norm_phone],
        email=email.strip() if email else None,
        status=status,
        do_not_contact=do_not_contact,
        do_not_contact_reason=do_not_contact_reason,
    )
    db.add(lead)
    db.flush()
    return lead


def _purge_pending_outbox(db: Session, lead_id: int) -> None:
    items = (
        db.query(OutboxItem)
        .filter(OutboxItem.lead_id == lead_id, OutboxItem.status.in_(("pending_approval", "queued")))
        .all()
    )
    for item in items:
        item.status = "blocked"
        item.error_message = "Cancelled due to Do-Not-Contact flag."


def _load_import_rows(file_path: Path) -> list[dict[str, Any]]:
    from app.cli import CLIError

    if not file_path.exists():
        raise CLIError(message=f"Import file not found: {file_path}", code="not_found", exit_code=1)
    suffix = file_path.suffix.lower()
    if suffix == ".csv":
        with file_path.open("r", newline="", encoding="utf-8-sig") as fh:
            return [dict(row) for row in csv.DictReader(fh)]
    if suffix == ".json":
        try:
            data = json.loads(file_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise CLIError(message=f"Invalid JSON file: {exc}", code="invalid_file", exit_code=1) from exc
        if isinstance(data, dict) and isinstance(data.get("leads"), list):
            return [row for row in data["leads"] if isinstance(row, dict)]
        if isinstance(data, list):
            return [row for row in data if isinstance(row, dict)]
        raise CLIError(message="JSON import must be a list of lead objects or {\"leads\": [...]}", code="invalid_file", exit_code=1)
    raise CLIError(message=f"Unsupported import format '{suffix}'. Use .csv or .json.", code="invalid_file", exit_code=1)


def _handle_leads_list(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    db = SessionLocal()
    try:
        query = db.query(Lead).filter(Lead.is_archived.is_(False))
        if args.status:
            query = query.filter(func.lower(Lead.status) == args.status.strip().lower())
        leads = query.order_by(Lead.id.desc()).all()
        return {"ok": True, "leads": [_serialize_lead(lead) for lead in leads]}
    finally:
        db.close()


def _handle_leads_show(args: argparse.Namespace) -> dict[str, Any]:
    from app.cli import CLIError

    _ensure_tables()
    db = SessionLocal()
    try:
        lead = db.query(Lead).filter(Lead.id == args.id, Lead.is_archived.is_(False)).first()
        if lead is None:
            raise CLIError(message=f"Lead {args.id} not found", code="not_found", exit_code=1)
        return {"ok": True, "lead": _serialize_lead(lead)}
    finally:
        db.close()


def _handle_leads_add(args: argparse.Namespace) -> dict[str, Any]:
    from app.cli import CLIError

    _ensure_tables()
    name = (args.name or "").strip()
    if not name:
        raise CLIError(message="Lead name is required", code="invalid_arguments", exit_code=2)
    norm_phone = normalize_phone(args.phone)
    if not norm_phone:
        raise CLIError(message="Valid phone number is required", code="invalid_arguments", exit_code=2)

    db = SessionLocal()
    try:
        existing = db.query(Lead).filter(Lead.primary_phone == norm_phone).first()
        if existing is not None:
            if existing.do_not_contact:
                raise CLIError(
                    message=f"Phone {norm_phone} is marked Do-Not-Contact",
                    code="dnc",
                    exit_code=1,
                )
            raise CLIError(
                message=f"Lead with phone {norm_phone} already exists (id={existing.id})",
                code="duplicate",
                exit_code=1,
            )
        hustle, stage = _get_default_hustle_and_stage(db)
        lead = _create_lead_row(
            db,
            hustle=hustle,
            stage=stage,
            name=name,
            norm_phone=norm_phone,
            pre_verified=bool(args.pre_verified),
            email=args.email,
            locality=args.locality or "",
            city=args.city or "Delhi NCR",
        )
        db.commit()
        db.refresh(lead)
        return {"ok": True, "lead": _serialize_lead(lead)}
    finally:
        db.close()


def _handle_leads_import(args: argparse.Namespace) -> dict[str, Any]:
    _ensure_tables()
    rows = _load_import_rows(Path(args.file))
    imported = 0
    skipped_duplicate = 0
    skipped_dnc = 0
    skipped_invalid = 0
    skipped_reasons: list[dict[str, Any]] = []
    seen_phones: set[str] = set()

    db = SessionLocal()
    try:
        hustle, stage = _get_default_hustle_and_stage(db)
        for idx, row in enumerate(rows, start=1):
            name = str(row.get("name") or row.get("business_name") or "").strip()
            raw_phone = str(row.get("phone") or row.get("primary_phone") or "").strip()
            if not name:
                skipped_invalid += 1
                skipped_reasons.append({"row": idx, "reason": "missing_name"})
                continue
            norm_phone = normalize_phone(raw_phone)
            if not norm_phone:
                skipped_invalid += 1
                skipped_reasons.append({"row": idx, "reason": "missing_phone"})
                continue
            if norm_phone in seen_phones:
                skipped_duplicate += 1
                skipped_reasons.append({"row": idx, "reason": "duplicate_phone", "phone": norm_phone})
                continue
            existing = db.query(Lead).filter(Lead.primary_phone == norm_phone).first()
            if existing is not None:
                if existing.do_not_contact:
                    skipped_dnc += 1
                    skipped_reasons.append({"row": idx, "reason": "dnc", "phone": norm_phone})
                else:
                    skipped_duplicate += 1
                    skipped_reasons.append({"row": idx, "reason": "duplicate_phone", "phone": norm_phone})
                continue

            _create_lead_row(
                db,
                hustle=hustle,
                stage=stage,
                name=name,
                norm_phone=norm_phone,
                pre_verified=bool(args.pre_verified),
                email=str(row.get("email")).strip() if row.get("email") else None,
                locality=str(row.get("locality") or ""),
                city=str(row.get("city") or "Delhi NCR"),
                doctor_name=str(row.get("doctor_name") or ""),
                address=str(row.get("address") or ""),
            )
            seen_phones.add(norm_phone)
            imported += 1

        db.commit()
        return {
            "ok": True,
            "imported": imported,
            "skipped_duplicate": skipped_duplicate,
            "skipped_dnc": skipped_dnc,
            "skipped_invalid": skipped_invalid,
            "skipped_reasons": skipped_reasons,
        }
    finally:
        db.close()


def _handle_leads_dnc(args: argparse.Namespace) -> dict[str, Any]:
    from app.cli import CLIError

    _ensure_tables()
    target = (args.id_or_phone or "").strip()
    if not target:
        raise CLIError(message="Lead ID or phone is required", code="invalid_arguments", exit_code=2)

    db = SessionLocal()
    try:
        lead = None
        if target.isdigit():
            lead = db.query(Lead).filter(Lead.id == int(target)).first()
        if lead is None:
            norm_phone = normalize_phone(target)
            if not norm_phone:
                raise CLIError(message=f"Invalid lead ID or phone: {target}", code="invalid_arguments", exit_code=2)
            lead = db.query(Lead).filter(Lead.primary_phone == norm_phone).first()
            if lead is None:
                hustle, stage = _get_default_hustle_and_stage(db)
                lead = _create_lead_row(
                    db,
                    hustle=hustle,
                    stage=stage,
                    name=f"DNC {norm_phone}",
                    norm_phone=norm_phone,
                    pre_verified=False,
                    do_not_contact=True,
                    do_not_contact_reason="Marked DNC via CLI",
                )
            else:
                lead.do_not_contact = True
                lead.do_not_contact_reason = "Marked DNC via CLI"
                lead.status = "DNC"
        else:
            lead.do_not_contact = True
            lead.do_not_contact_reason = "Marked DNC via CLI"
            lead.status = "DNC"

        _purge_pending_outbox(db, lead.id)
        db.commit()
        db.refresh(lead)
        return {"ok": True, "lead": _serialize_lead(lead)}
    finally:
        db.close()


def _handle_leads_update(args: argparse.Namespace) -> dict[str, Any]:
    from app.cli import CLIError

    _ensure_tables()
    db = SessionLocal()
    try:
        lead = db.query(Lead).filter(Lead.id == args.id, Lead.is_archived.is_(False)).first()
        if lead is None:
            raise CLIError(message=f"Lead {args.id} not found", code="not_found", exit_code=1)
        if args.name is not None:
            if not (name := args.name.strip()):
                raise CLIError(message="Lead name cannot be empty", code="invalid_arguments", exit_code=2)
            lead.name = name
        if args.phone is not None:
            if not (norm_phone := normalize_phone(args.phone)):
                raise CLIError(message="Valid phone number is required", code="invalid_arguments", exit_code=2)
            lead.primary_phone = norm_phone
        for arg, attr, nullable in (
            ("status", "status", False), ("email", "email", True),
            ("locality", "locality", False), ("city", "city", False), ("notes", "next_action", False),
        ):
            if (val := getattr(args, arg)) is not None:
                setattr(lead, attr, (val.strip() or None) if nullable else val.strip())
        db.commit()
        db.refresh(lead)
        return {"ok": True, "lead": _serialize_lead(lead)}
    finally:
        db.close()


def _handle_leads_delete(args: argparse.Namespace) -> dict[str, Any]:
    from app.cli import CLIError

    if not args.yes:
        raise CLIError(message="Refusing to delete lead without --yes", code="confirmation_required", exit_code=2)
    _ensure_tables()
    db = SessionLocal()
    try:
        lead = db.query(Lead).filter(Lead.id == args.id, Lead.is_archived.is_(False)).first()
        if lead is None:
            raise CLIError(message=f"Lead {args.id} not found", code="not_found", exit_code=1)
        lead.is_archived = True
        db.commit()
        return {"ok": True, "deleted_id": lead.id, "archived": True}
    finally:
        db.close()


def register_leads_subcommand(
    subparsers: Any,
    add_json_flag: Callable[[argparse.ArgumentParser], None],
) -> None:
    leads = subparsers.add_parser("leads", help="Manage leads")
    leads_sub = leads.add_subparsers(dest="subcommand", required=True)

    leads_list = leads_sub.add_parser("list", help="List leads")
    leads_list.add_argument("--status", default=None, help="Filter by status")
    add_json_flag(leads_list)
    leads_list.set_defaults(handler=_handle_leads_list)

    leads_show = leads_sub.add_parser("show", help="Show a lead by ID")
    leads_show.add_argument("id", type=int, help="Lead ID")
    add_json_flag(leads_show)
    leads_show.set_defaults(handler=_handle_leads_show)

    leads_add = leads_sub.add_parser("add", help="Add a lead")
    leads_add.add_argument("--name", required=True, help="Lead name")
    leads_add.add_argument("--phone", required=True, help="Lead phone number")
    leads_add.add_argument("--email", default=None, help="Lead email")
    leads_add.add_argument("--locality", default="", help="Locality")
    leads_add.add_argument("--city", default="Delhi NCR", help="City")
    leads_add.add_argument(
        "--pre-verified",
        action="store_true",
        help="Mark lead as verified_ready",
    )
    add_json_flag(leads_add)
    leads_add.set_defaults(handler=_handle_leads_add)

    leads_import = leads_sub.add_parser("import", help="Import leads from CSV or JSON")
    leads_import.add_argument("file", help="Path to .csv or .json file")
    leads_import.add_argument(
        "--pre-verified",
        action="store_true",
        help="Mark imported leads as verified_ready",
    )
    add_json_flag(leads_import)
    leads_import.set_defaults(handler=_handle_leads_import)

    leads_dnc = leads_sub.add_parser("dnc", help="Mark a lead or phone as Do-Not-Contact")
    leads_dnc.add_argument("id_or_phone", help="Lead ID or phone number")
    add_json_flag(leads_dnc)
    leads_dnc.set_defaults(handler=_handle_leads_dnc)

    leads_update = leads_sub.add_parser("update", help="Update a lead by ID")
    leads_update.add_argument("id", type=int, help="Lead ID")
    for flag, help_text in (
        ("--status", "New lead status"), ("--name", "New lead name"), ("--phone", "New lead phone number"),
        ("--email", "New lead email"), ("--locality", "New locality"), ("--city", "New city"),
        ("--notes", "Notes / next action"),
    ):
        leads_update.add_argument(flag, default=None, help=help_text)
    add_json_flag(leads_update)
    leads_update.set_defaults(handler=_handle_leads_update)

    leads_delete = leads_sub.add_parser("delete", help="Delete a lead by ID")
    leads_delete.add_argument("id", type=int, help="Lead ID")
    leads_delete.add_argument("--yes", action="store_true", help="Confirm destructive deletion")
    add_json_flag(leads_delete)
    leads_delete.set_defaults(handler=_handle_leads_delete)
