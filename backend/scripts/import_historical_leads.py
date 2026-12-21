# ruff: noqa: E402
#!/usr/bin/env python3
"""
import_historical_leads.py
---------------------------
Scans ALL historical leads across:
  (1) projects/Side hustle (Building Website)/website-hustle-tracker.xlsx
  (2) projects/Side hustle (Building Website)/website hustle tracker/ (Sept, Oct, Master)
  (3) projects/dental-clinic-engine/data/clinics/
  (4) projects/Dental-Clinic-Clients/
  (5) projects/Side hustle (Building Website)/dispatch-cockpit/ + scrapes/ + call logs/

Deduplicates by normalized phone (+91/10-digit) and slug.
Cross-checks contacted status against dispatch-cockpit ground truth:
  - wa_autopilot_state.json
  - wa_daily_log.json
  - email_autopilot_state.json
  - ig_autopilot_state.json
  - ig_daily_log.json
  - call logs/
  - client dispatch_log.md records
(NOT tracker alone).

Classification rules:
  (a) Contacted via WhatsApp/Email/Call -> keep accurate contacted/replied/DNC stage & history.
  (b) Never contacted OR contacted ONLY via Instagram -> set status='STAGED'
      (brand-new uncontacted lead, preserving demo links & research if built, into Lead & LeadFact).

Supports:
  --dry-run : preview counts, classification, and details without writing to DB.
  --apply   : execute upsert into SQLite personal_os.db.
"""

import argparse
import glob
import json
import os
import re
import sys
from typing import Any, Dict, List, Set, Tuple

# Add local package site-packages if openpyxl is in ~/.local
LOCAL_SITE = "/home/ancure/.local/lib/python3.14/site-packages"
from scripts.import_historical_utils import normalize_phone, parse_int_safe, slugify

if os.path.exists(LOCAL_SITE) and LOCAL_SITE not in sys.path:
    sys.path.insert(0, LOCAL_SITE)

try:
    import openpyxl
except ImportError:
    openpyxl = None

# Ensure backend root is on sys.path to import app models
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.database import SessionLocal  # noqa: E402
from app.models import Hustle, Stage  # noqa: E402

PROJECTS_ROOT = os.path.abspath(os.path.join(BACKEND_ROOT, "..", ".."))
HUSTLE_DIR = os.path.join(PROJECTS_ROOT, "Side hustle (Building Website)")
DENTAL_ENGINE_DIR = os.path.join(PROJECTS_ROOT, "dental-clinic-engine")
CLIENTS_DIR = os.path.join(PROJECTS_ROOT, "Dental-Clinic-Clients")




class HistoricalLeadScanner:
    def __init__(self, dry_run: bool = True):
        self.dry_run = dry_run
        self.wa_contacted_phones: Set[str] = set()
        self.wa_contacted_slugs: Set[str] = set()
        self.email_contacted_emails: Set[str] = set()
        self.email_contacted_slugs: Set[str] = set()
        self.call_logged_phones: Set[str] = set()
        self.call_logged_slugs: Set[str] = set()
        self.ig_contacted_handles: Set[str] = set()
        self.ig_contacted_slugs: Set[str] = set()

        # Master candidate registry keyed by canonical identifier: phone or slug
        self.leads_by_phone: Dict[str, Dict[str, Any]] = {}
        self.leads_by_slug: Dict[str, Dict[str, Any]] = {}
        self.canonical_leads: List[Dict[str, Any]] = []

    def load_ground_truth(self) -> None:
        """Loads ground truth from dispatch-cockpit state files, call logs, and client dispatch logs."""
        dp_dir = os.path.join(HUSTLE_DIR, "dispatch-cockpit")

        # 1. WhatsApp ground truth
        wa_daily_path = os.path.join(dp_dir, "wa_daily_log.json")
        if os.path.exists(wa_daily_path):
            try:
                with open(wa_daily_path, "r", encoding="utf-8") as f:
                    wa_data = json.load(f)
                    for day_key, val in wa_data.items():
                        targets = val.get("targets", [])
                        for t in targets:
                            p = normalize_phone(t.get("phone"))
                            if p:
                                self.wa_contacted_phones.add(p)
                            n = t.get("name")
                            if n:
                                self.wa_contacted_slugs.add(slugify(n))
            except Exception as e:
                print(f"[WARN] Error reading wa_daily_log.json: {e}")

        wa_state_path = os.path.join(dp_dir, "wa_autopilot_state.json")
        if os.path.exists(wa_state_path):
            try:
                with open(wa_state_path, "r", encoding="utf-8") as f:
                    wa_st = json.load(f)
                    for line in wa_st.get("logs", []):
                        matches = re.findall(r"(?:91|\+91)?([6789]\d{9})", line)
                        for m in matches:
                            self.wa_contacted_phones.add(m)
            except Exception as e:
                print(f"[WARN] Error reading wa_autopilot_state.json: {e}")

        # 2. Email ground truth
        email_state_path = os.path.join(dp_dir, "email_autopilot_state.json")
        if os.path.exists(email_state_path):
            try:
                with open(email_state_path, "r", encoding="utf-8") as f:
                    em_st = json.load(f)
                    for line in em_st.get("logs", []):
                        em_match = re.findall(r"[\w\.-]+@[\w\.-]+\.\w+", line)
                        for em in em_match:
                            self.email_contacted_emails.add(em.lower())
            except Exception as e:
                print(f"[WARN] Error reading email_autopilot_state.json: {e}")

        # 3. Call logs ground truth
        call_logs_dir = os.path.join(HUSTLE_DIR, "call logs")
        if os.path.exists(call_logs_dir):
            for file_path in glob.glob(os.path.join(call_logs_dir, "*.txt")):
                try:
                    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                        for line in f:
                            p_match = re.search(r"Phone:\s*([^\n\r]+)", line, re.IGNORECASE)
                            if p_match:
                                digits = re.sub(r"\D", "", p_match.group(1))
                                if len(digits) >= 10:
                                    self.call_logged_phones.add(digits[-10:])
                            for m in re.finditer(r"(?:(?:\+?91|0)?([6789]\d{9}))\b", line):
                                self.call_logged_phones.add(m.group(1))
                            m_name = re.match(r"^\d+\.\s+([^(—\-]+)", line.strip())
                            if m_name:
                                self.call_logged_slugs.add(slugify(m_name.group(1).strip()))
                except Exception as e:
                    print(f"[WARN] Error reading call log {file_path}: {e}")

        # 4. Instagram ground truth
        ig_daily_path = os.path.join(dp_dir, "ig_daily_log.json")
        if os.path.exists(ig_daily_path):
            try:
                with open(ig_daily_path, "r", encoding="utf-8") as f:
                    ig_data = json.load(f)
                    for day_key, day_val in ig_data.items():
                        for subkey in ("sends", "a", "b"):
                            items = []
                            if subkey in day_val:
                                sub = day_val[subkey]
                                if isinstance(sub, dict):
                                    items = sub.get("sends", [])
                                elif isinstance(sub, list):
                                    items = sub
                            for item in items:
                                handle = item.get("handle")
                                if handle:
                                    self.ig_contacted_handles.add(handle.lower().replace("@", ""))
                                name = item.get("name")
                                if name:
                                    self.ig_contacted_slugs.add(slugify(name))
            except Exception as e:
                print(f"[WARN] Error reading ig_daily_log.json: {e}")

        # 5. Client dispatch_log.md records (ground truth of executed dispatches)
        for month_folder in ("september", "october"):
            folder_path = os.path.join(CLIENTS_DIR, month_folder)
            if not os.path.exists(folder_path):
                continue
            for client_dir in glob.glob(os.path.join(folder_path, "client-*")):
                dlog_file = os.path.join(client_dir, "dispatch_log.md")
                if os.path.exists(dlog_file):
                    try:
                        folder_name = os.path.basename(client_dir)
                        clean_name = re.sub(r"^client-\d+-", "", folder_name).replace("-", " ")
                        c_slug = slugify(clean_name)
                        with open(dlog_file, "r", encoding="utf-8", errors="ignore") as dfp:
                            dlog_content = dfp.read()
                            if "WhatsApp" in dlog_content:
                                self.wa_contacted_slugs.add(c_slug)
                            if "Instagram" in dlog_content:
                                self.ig_contacted_slugs.add(c_slug)
                            if "Email" in dlog_content:
                                self.email_contacted_slugs.add(c_slug)
                    except Exception:
                        pass

        print(f"[Ground Truth] WA Contacted: {len(self.wa_contacted_phones)} phones, {len(self.wa_contacted_slugs)} slugs")
        print(f"[Ground Truth] Call Logged: {len(self.call_logged_phones)} phones, {len(self.call_logged_slugs)} slugs")
        print(f"[Ground Truth] Email Contacted: {len(self.email_contacted_emails)} emails, {len(self.email_contacted_slugs)} slugs")
        print(f"[Ground Truth] IG Contacted: {len(self.ig_contacted_handles)} handles, {len(self.ig_contacted_slugs)} slugs")

    def _merge_lead_record(self, record: Dict[str, Any]) -> None:
        """Merges a candidate lead into the unified registry."""
        phone = record.get("phone")
        slug = record.get("slug")
        name = record.get("name") or "Dental Clinic"

        existing = None
        if phone and phone in self.leads_by_phone:
            existing = self.leads_by_phone[phone]
        elif slug and slug in self.leads_by_slug:
            existing = self.leads_by_slug[slug]

        if not existing:
            lead_entry = {
                "name": name,
                "slug": slug or slugify(name),
                "phone": phone,
                "phones": [phone] if phone else [],
                "doctor_name": record.get("doctor_name", ""),
                "locality": record.get("locality", ""),
                "address": record.get("address", ""),
                "city": record.get("city", "Delhi NCR"),
                "email": record.get("email"),
                "instagram_handle": record.get("instagram_handle"),
                "maps_url": record.get("maps_url", ""),
                "rating": float(record.get("rating", 0.0) or 0.0),
                "review_count": parse_int_safe(record.get("review_count", 0)),
                "lead_score": parse_int_safe(record.get("lead_score", 0)),
                "tracker_status": record.get("tracker_status", ""),
                "demo_links": list(record.get("demo_links", [])),
                "video_path": record.get("video_path"),
                "facts": dict(record.get("facts", {})),
                "package_data": record.get("package_data"),
                "sources": {record.get("source", "unknown")},
                "raw_channels": set(record.get("raw_channels", [])),
                "is_dnc": bool(record.get("is_dnc", False)),
                "is_closed_lost": bool(record.get("is_closed_lost", False)),
                "has_replied": bool(record.get("has_replied", False)),
            }
            if phone:
                self.leads_by_phone[phone] = lead_entry
            if lead_entry["slug"]:
                self.leads_by_slug[lead_entry["slug"]] = lead_entry
            self.canonical_leads.append(lead_entry)
        else:
            if not existing["doctor_name"] and record.get("doctor_name"):
                existing["doctor_name"] = record["doctor_name"]
            if not existing["locality"] and record.get("locality"):
                existing["locality"] = record["locality"]
            if not existing["address"] and record.get("address"):
                existing["address"] = record["address"]
            if not existing["email"] and record.get("email"):
                existing["email"] = record["email"]
            if not existing["instagram_handle"] and record.get("instagram_handle"):
                existing["instagram_handle"] = record["instagram_handle"]
            if not existing["maps_url"] and record.get("maps_url"):
                existing["maps_url"] = record["maps_url"]
            if record.get("rating"):
                existing["rating"] = max(existing.get("rating", 0.0), float(record["rating"]))
            if record.get("review_count"):
                existing["review_count"] = max(existing.get("review_count", 0), parse_int_safe(record["review_count"]))
            if record.get("lead_score"):
                existing["lead_score"] = max(existing.get("lead_score", 0), parse_int_safe(record["lead_score"]))
            if phone and phone not in existing["phones"]:
                existing["phones"].append(phone)
            if not existing["phone"] and phone:
                existing["phone"] = phone
                self.leads_by_phone[phone] = existing
            if record.get("demo_links"):
                for dl in record["demo_links"]:
                    if dl and dl not in existing["demo_links"]:
                        existing["demo_links"].append(dl)
            if record.get("video_path") and not existing.get("video_path"):
                existing["video_path"] = record["video_path"]
            if record.get("facts"):
                existing["facts"].update(record["facts"])
            if record.get("package_data") and not existing.get("package_data"):
                existing["package_data"] = record["package_data"]
            if record.get("source"):
                existing["sources"].add(record["source"])
            if record.get("raw_channels"):
                existing["raw_channels"].update(record["raw_channels"])
            if record.get("is_dnc"):
                existing["is_dnc"] = True
            if record.get("is_closed_lost"):
                existing["is_closed_lost"] = True
            if record.get("has_replied"):
                existing["has_replied"] = True
            if record.get("tracker_status") and not existing.get("tracker_status"):
                existing["tracker_status"] = record["tracker_status"]

    def scan_trackers(self) -> None:
        from scripts.import_historical_scanners import scan_trackers
        scan_trackers(self)

    def scan_dental_clinic_engine(self) -> None:
        from scripts.import_historical_scanners import scan_dental_clinic_engine
        scan_dental_clinic_engine(self)

    def scan_dental_clinic_clients(self) -> None:
        from scripts.import_historical_scanners import scan_dental_clinic_clients
        scan_dental_clinic_clients(self)

    def scan_scrapes_and_dispatch(self) -> None:
        from scripts.import_historical_scanners import scan_scrapes_and_dispatch
        scan_scrapes_and_dispatch(self)

    def classify_lead(self, lead: Dict[str, Any], stage_map: Dict[str, Stage]) -> Tuple[str, int, str]:
        from scripts.import_historical_db import classify_lead
        return classify_lead(self, lead, stage_map)

    def apply_to_db(self, db: SessionLocal, hustle_id: int) -> None:
        from scripts.import_historical_db import apply_to_db
        apply_to_db(self, db, hustle_id)

    def run(self) -> Dict[str, Any]:
        """Runs the historical scan and classification."""
        print("=" * 60)
        print("STARTING HISTORICAL LEADS SCAN & CLASSIFICATION")
        print("=" * 60)

        self.load_ground_truth()
        print("\nScanning Trackers...")
        self.scan_trackers()
        print(f"  -> Canonical leads so far: {len(self.canonical_leads)}")

        print("\nScanning Dental Clinic Engine...")
        self.scan_dental_clinic_engine()
        print(f"  -> Canonical leads so far: {len(self.canonical_leads)}")

        print("\nScanning Dental Clinic Clients (Dossiers & Videos)...")
        self.scan_dental_clinic_clients()
        print(f"  -> Canonical leads so far: {len(self.canonical_leads)}")

        print("\nScanning Scrapes & Dispatch Cockpit...")
        self.scan_scrapes_and_dispatch()
        print(f"  -> Total deduplicated leads: {len(self.canonical_leads)}")

        db = SessionLocal()
        hustle = db.query(Hustle).filter(Hustle.slug == "dental-clinics").first()
        if not hustle:
            print("[ERROR] 'dental-clinics' hustle not found in database! Please initialize seed data.")
            db.close()
            return {}

        stages = db.query(Stage).filter(Stage.hustle_id == hustle.id).all()
        stage_map = {s.slug: s for s in stages}

        counts = {
            "total_scanned": len(self.canonical_leads),
            "staged_new": 0,
            "staged_only_ig": 0,
            "contacted_active": 0,
            "replied": 0,
            "closed_lost": 0,
            "dnc": 0,
            "packages_preserved": 0,
            "facts_preserved": 0,
        }

        for lead in self.canonical_leads:
            status, stage_id, reason = self.classify_lead(lead, stage_map)
            lead["final_status"] = status
            lead["final_stage_id"] = stage_id
            lead["classification_reason"] = reason

            if status == "STAGED":
                if reason == "contacted_only_ig":
                    counts["staged_only_ig"] += 1
                else:
                    counts["staged_new"] += 1
            elif status == "CONTACTED":
                counts["contacted_active"] += 1
            elif status == "REPLIED":
                counts["replied"] += 1
            elif status == "CLOSED_LOST":
                counts["closed_lost"] += 1
            elif status == "DNC":
                counts["dnc"] += 1

            if lead.get("demo_links") or lead.get("package_data") or lead.get("video_path"):
                counts["packages_preserved"] += 1
            if lead.get("facts"):
                counts["facts_preserved"] += 1

        print("\n" + "=" * 60)
        print("CLASSIFICATION SUMMARY")
        print("=" * 60)
        print(f"Total Unique Leads Scanned: {counts['total_scanned']}")
        print(f"  - STAGED (Brand-new, never contacted): {counts['staged_new']}")
        print(f"  - STAGED (Contacted ONLY via Instagram - treated as fresh): {counts['staged_only_ig']}")
        print(f"  - Total Fresh STAGED Leads: {counts['staged_new'] + counts['staged_only_ig']}")
        print(f"  - CONTACTED (WhatsApp/Call active outreach): {counts['contacted_active']}")
        print(f"  - REPLIED / WARM: {counts['replied']}")
        print(f"  - CLOSED / LOST: {counts['closed_lost']}")
        print(f"  - DNC (Do Not Contact): {counts['dnc']}")
        print(f"Preserved Demo Packages: {counts['packages_preserved']}")
        print(f"Preserved Research Facts: {counts['facts_preserved']}")
        print("=" * 60)

        if not self.dry_run:
            print("\n[APPLY] Upserting historical leads into personal_os.db...")
            self.apply_to_db(db, hustle.id)
            print("[APPLY] Complete!")
        else:
            print("\n[DRY RUN] Completed without database writes. Use --apply to commit changes.")

        db.close()
        return counts

def main():
    parser = argparse.ArgumentParser(description="Scan and import historical leads into PersonalOS & CRM.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--dry-run", action="store_true", help="Perform scan and preview classification counts without database writes.")
    group.add_argument("--apply", action="store_true", help="Apply historical leads import into personal_os.db.")

    args = parser.parse_args()
    scanner = HistoricalLeadScanner(dry_run=args.dry_run)
    scanner.run()


if __name__ == "__main__":
    main()
