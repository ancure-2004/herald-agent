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

import os
import re
import sys
from typing import Any, Optional

# Add local package site-packages if openpyxl is in ~/.local
LOCAL_SITE = "/home/ancure/.local/lib/python3.14/site-packages"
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


PROJECTS_ROOT = os.path.abspath(os.path.join(BACKEND_ROOT, "..", ".."))
HUSTLE_DIR = os.path.join(PROJECTS_ROOT, "Side hustle (Building Website)")
DENTAL_ENGINE_DIR = os.path.join(PROJECTS_ROOT, "dental-clinic-engine")
CLIENTS_DIR = os.path.join(PROJECTS_ROOT, "Dental-Clinic-Clients")



def sanitize_instagram_handle(val: Any) -> Optional[str]:
    """Extracts and validates a clean Instagram handle, rejecting emails and domains."""
    if not val:
        return None
    s = str(val).strip()
    if not s or s.lower() in ("none", "null", "nan", "-"):
        return None
    # If it's an email address, reject
    if re.search(r"@[\w\.-]+\.(com|in|org|net|edu|io|co)", s, re.IGNORECASE):
        return None
    if "@" in s:
        m = re.search(r"@([A-Za-z0-9_\.]+)", s)
        if m:
            s = m.group(1)
        else:
            return None
    s = s.strip("/").strip()
    # If it's a URL like instagram.com/handle
    if "instagram.com" in s:
        parts = s.split("instagram.com/")
        if len(parts) > 1:
            s = parts[1].split("/")[0].split("?")[0]
    s = s.replace("@", "").strip()
    # Reject common non-handles
    if s.lower() in ("gmail.com", "yahoo.com", "outlook.com", "instagram", "facebook", "website"):
        return None
    if re.match(r"^[A-Za-z0-9_\.]{2,30}$", s) and not s.endswith(".com") and not s.endswith(".in"):
        return s.lower()
    return None


def normalize_phone(phone_str: Any) -> Optional[str]:
    """Normalizes phone numbers to standard 10-digit format for India."""
    if not phone_str:
        return None
    raw = str(phone_str).strip()
    if raw in ("-", "None", "", "nan", "null"):
        return None
    digits = re.sub(r"\D", "", raw)
    if not digits:
        return None
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    elif len(digits) > 10 and digits.startswith("91"):
        digits = digits[2:12]

    if len(digits) == 10 and digits[0] in "6789":
        return digits
    if len(digits) >= 10:
        return digits[-10:]
    return None


def format_e164(phone_10: Optional[str]) -> Optional[str]:
    """Formats 10-digit number as +91XXXXXXXXXX."""
    if not phone_10 or len(phone_10) != 10:
        return None
    return f"+91{phone_10}"


def slugify(text: str) -> str:
    """Generates a clean URL slug."""
    s = re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")
    return s or "clinic"


def parse_int_safe(val: Any) -> int:
    """Safely extracts integer count from strings like '77+', '1,200', etc."""
    if val is None:
        return 0
    if isinstance(val, (int, float)):
        return int(val)
    m = re.search(r"\d+", str(val).replace(",", ""))
    return int(m.group(0)) if m else 0


