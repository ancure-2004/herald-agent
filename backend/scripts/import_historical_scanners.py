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

import glob
import json
import os
import re
import sys
from typing import Dict

# Add local package site-packages if openpyxl is in ~/.local
LOCAL_SITE = "/home/ancure/.local/lib/python3.14/site-packages"
from scripts.import_historical_utils import normalize_phone, parse_int_safe, sanitize_instagram_handle, slugify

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




def scan_trackers(self) -> None:
    """Scans website-hustle-tracker.xlsx and website hustle tracker/ (Sept, Oct)."""
    if not openpyxl:
        print("[ERROR] openpyxl not available. Skipping Excel trackers.")
        return

    tracker_files = [
        os.path.join(HUSTLE_DIR, "website-hustle-tracker.xlsx"),
        os.path.join(HUSTLE_DIR, "website hustle tracker", "october outreach.xlsx"),
        os.path.join(HUSTLE_DIR, "website hustle tracker", "september outreach.xlsx"),
        os.path.join(HUSTLE_DIR, "website hustle tracker", "october outreach.backup.xlsx"),
    ]

    for file_path in tracker_files:
        if not os.path.exists(file_path):
            continue
        src_name = os.path.basename(file_path)
        try:
            wb = openpyxl.load_workbook(file_path, data_only=True)
            # 1. Lead Pipeline tab
            if "Lead Pipeline" in wb.sheetnames:
                ws = wb["Lead Pipeline"]
                header_map: Dict[str, int] = {}
                for col in range(1, ws.max_column + 1):
                    val = ws.cell(1, col).value
                    if val:
                        header_map[str(val).strip().lower()] = col

                for row in range(2, ws.max_row + 1):
                    name_val = ws.cell(row, header_map.get("business name", 1)).value
                    if not name_val or str(name_val).strip() in ("None", "", "-"):
                        continue
                    name = str(name_val).strip()
                    phone_val = ws.cell(row, header_map.get("phone", 4)).value
                    phone = normalize_phone(phone_val)
                    area_val = ws.cell(row, header_map.get("area/locality", 3)).value
                    ig_web_val = ws.cell(row, header_map.get("instagram/website (if any)", 5)).value
                    owner_val = ws.cell(row, header_map.get("owner name", 6)).value
                    maps_val = ws.cell(row, header_map.get("google maps url", 9)).value
                    score_val = ws.cell(row, header_map.get("lead score", 10)).value
                    status_val = ws.cell(row, header_map.get("status", 11)).value
                    demo_val = ws.cell(row, header_map.get("demo link", 12)).value
                    notes_val = ws.cell(row, header_map.get("notes", 15)).value
                    json_val = ws.cell(row, header_map.get("full details (json)", 16)).value

                    ig_handle = sanitize_instagram_handle(ig_web_val)

                    facts = {}
                    rating = 0.0
                    review_count = 0
                    if json_val:
                        try:
                            j_obj = json.loads(str(json_val))
                            if isinstance(j_obj, dict):
                                for k in ("address", "hours", "place_id", "email"):
                                    if j_obj.get(k):
                                        facts[k] = j_obj[k]
                                rating = float(j_obj.get("rating", 0.0) or 0.0)
                                review_count = parse_int_safe(j_obj.get("review_count", 0))
                        except Exception:
                            pass

                    demo_links = []
                    if demo_val and str(demo_val).startswith("http"):
                        demo_links.append(str(demo_val).strip())

                    rec = {
                        "name": name,
                        "slug": slugify(name),
                        "phone": phone,
                        "doctor_name": str(owner_val).strip() if owner_val and str(owner_val) != "None" else "",
                        "locality": str(area_val).strip() if area_val and str(area_val) != "None" else "",
                        "instagram_handle": ig_handle,
                        "maps_url": str(maps_val).strip() if maps_val and str(maps_val) != "None" else "",
                        "rating": rating,
                        "review_count": review_count,
                        "lead_score": parse_int_safe(score_val),
                        "tracker_status": str(status_val).strip() if status_val else "",
                        "demo_links": demo_links,
                        "facts": facts,
                        "source": f"excel_{src_name}",
                        "is_closed_lost": "closed-lost" in str(status_val).lower() or "lost" in str(notes_val).lower(),
                    }
                    self._merge_lead_record(rec)

            # 2. Outreach Log tab
            if "Outreach Log" in wb.sheetnames:
                ws = wb["Outreach Log"]
                for row in range(2, ws.max_row + 1):
                    bname = ws.cell(row, 1).value
                    if not bname:
                        continue
                    channel = str(ws.cell(row, 2).value or "").strip()
                    outcome = str(ws.cell(row, 9).value or "").strip()
                    response = str(ws.cell(row, 8).value or "").strip()
                    call_outcome = str(ws.cell(row, 7).value or "").strip()

                    slug = slugify(bname)
                    rec = {
                        "name": str(bname).strip(),
                        "slug": slug,
                        "raw_channels": [channel] if channel else [],
                        "source": f"excel_{src_name}_outreach",
                        "is_closed_lost": "closed-lost" in outcome.lower() or "lost" in call_outcome.lower(),
                        "has_replied": response.lower() in ("yes", "replied") or "replied" in outcome.lower(),
                    }
                    self._merge_lead_record(rec)
        except Exception as e:
            print(f"[WARN] Error scanning {file_path}: {e}")

def scan_dental_clinic_engine(self) -> None:
    """Scans dental-clinic-engine/data/clinics/*."""
    clinics_base = os.path.join(DENTAL_ENGINE_DIR, "data", "clinics")
    if not os.path.exists(clinics_base):
        return

    for clinic_dir in glob.glob(os.path.join(clinics_base, "*")):
        if not os.path.isdir(clinic_dir):
            continue
        clinic_json_path = os.path.join(clinic_dir, "clinic.json")
        if not os.path.exists(clinic_json_path):
            continue

        try:
            with open(clinic_json_path, "r", encoding="utf-8") as f:
                content = f.read().strip()
                if not content or content.startswith("\x00"):
                    continue
                cdata = json.loads(content)

            slug = cdata.get("slug") or os.path.basename(clinic_dir)
            name = cdata.get("clinicName") or cdata.get("shortName") or slug
            phone = normalize_phone(cdata.get("phone") or cdata.get("phoneRaw") or cdata.get("whatsapp"))
            doctor = cdata.get("doctor", {})
            doc_name = doctor.get("name", "") if isinstance(doctor, dict) else str(doctor)

            demo_links = [
                f"/modern/{slug}",
                f"/premium/{slug}",
                f"/warm/{slug}",
                f"/demo/{slug}",
            ]

            facts = {
                "area": cdata.get("area", ""),
                "address": cdata.get("address", ""),
                "landmark": cdata.get("landmark", ""),
                "rating": float(cdata.get("rating", 0.0) or 0.0),
                "review_count": parse_int_safe(cdata.get("reviewCount")),
                "consultation_fee": cdata.get("consultationFee", ""),
                "hours": cdata.get("hours", {}),
                "doctors": cdata.get("doctors", []),
            }

            for fname in ("claims.json", "faqs.json", "services.json"):
                fpath = os.path.join(clinic_dir, fname)
                if os.path.exists(fpath):
                    try:
                        with open(fpath, "r", encoding="utf-8") as sfp:
                            facts[fname.replace(".json", "")] = json.load(sfp)
                    except Exception:
                        pass

            rec = {
                "name": name,
                "slug": slug,
                "phone": phone,
                "doctor_name": doc_name,
                "locality": cdata.get("area", ""),
                "address": cdata.get("address", ""),
                "rating": float(cdata.get("rating", 0.0) or 0.0),
                "review_count": parse_int_safe(cdata.get("reviewCount")),
                "demo_links": demo_links,
                "package_data": cdata,
                "facts": facts,
                "source": "dental_clinic_engine",
            }
            self._merge_lead_record(rec)
        except Exception as e:
            print(f"[WARN] Error scanning clinic {clinic_dir}: {e}")

def scan_dental_clinic_clients(self) -> None:
    """Scans Dental-Clinic-Clients (september & october)."""
    for month_folder in ("september", "october"):
        folder_path = os.path.join(CLIENTS_DIR, month_folder)
        if not os.path.exists(folder_path):
            continue

        for client_dir in glob.glob(os.path.join(folder_path, "client-*")):
            if not os.path.isdir(client_dir):
                continue

            folder_name = os.path.basename(client_dir)
            clean_name = re.sub(r"^client-\d+-", "", folder_name).replace("-", " ")

            video_files = glob.glob(os.path.join(client_dir, "*.mp4"))
            video_path = video_files[0] if video_files else None

            research_path = os.path.join(client_dir, "research.md")
            phone = None
            locality = ""
            address = ""
            doctor_name = ""
            facts = {}

            if os.path.exists(research_path):
                try:
                    with open(research_path, "r", encoding="utf-8", errors="ignore") as f:
                        r_text = f.read().replace("\x00", "")
                        p_match = re.search(r"Phone:\s*([^\n|]+)", r_text)
                        if p_match:
                            phone = normalize_phone(p_match.group(1))
                        a_match = re.search(r"Address:\s*([^\n]+)", r_text)
                        if a_match:
                            address = a_match.group(1).strip()
                        l_match = re.search(r"Area/Locality:\s*([^\n]+)", r_text)
                        if l_match:
                            locality = l_match.group(1).strip()
                        d_match = re.search(r"(?:Doctor|Owner)(?:\s*name)?:\s*([^\n]+)", r_text, re.IGNORECASE)
                        if d_match:
                            doctor_name = d_match.group(1).strip()
                        facts["dossier_text"] = r_text[:500]
                except Exception:
                    pass

            rec = {
                "name": clean_name,
                "slug": slugify(clean_name),
                "phone": phone,
                "doctor_name": doctor_name,
                "locality": locality,
                "address": address,
                "video_path": video_path,
                "facts": facts,
                "source": f"clients_{month_folder}",
            }
            self._merge_lead_record(rec)

def scan_scrapes_and_dispatch(self) -> None:
    """Scans scrapes/ and dispatch-cockpit candidate/manifest files."""
    # 1. Scrapes
    scrapes_dir = os.path.join(HUSTLE_DIR, "scrapes")
    if os.path.exists(scrapes_dir):
        l30_path = os.path.join(scrapes_dir, "leads_30_batch.json")
        if os.path.exists(l30_path):
            try:
                with open(l30_path, "r", encoding="utf-8") as f:
                    for item in json.load(f):
                        name = item.get("Business Name") or item.get("name")
                        if name:
                            self._merge_lead_record({
                                "name": name,
                                "slug": slugify(name),
                                "phone": normalize_phone(item.get("Phone") or item.get("phone")),
                                "locality": item.get("Area/Locality") or item.get("locality", ""),
                                "rating": float(item.get("Google Rating") or item.get("rating") or 0.0),
                                "review_count": parse_int_safe(item.get("Review Count") or item.get("review_count")),
                                "source": "scrapes_leads_30_batch",
                            })
            except Exception as e:
                print(f"[WARN] Error reading leads_30_batch.json: {e}")

        eig_path = os.path.join(scrapes_dir, "enriched_ig_leads.json")
        if os.path.exists(eig_path):
            try:
                with open(eig_path, "r", encoding="utf-8") as f:
                    for item in json.load(f):
                        name = item.get("business_name")
                        if name:
                            self._merge_lead_record({
                                "name": name,
                                "slug": slugify(name),
                                "phone": normalize_phone(item.get("phone")),
                                "email": item.get("email"),
                                "instagram_handle": sanitize_instagram_handle(item.get("ig_handle")),
                                "locality": item.get("area", ""),
                                "source": "scrapes_enriched_ig",
                            })
            except Exception as e:
                print(f"[WARN] Error reading enriched_ig_leads.json: {e}")

    # 2. Dispatch cockpit manifests / batches
    dp_dir = os.path.join(HUSTLE_DIR, "dispatch-cockpit")
    for bfile in glob.glob(os.path.join(dp_dir, "batch_*.json")):
        try:
            with open(bfile, "r", encoding="utf-8") as f:
                content = json.load(f)
                items = content if isinstance(content, list) else content.get("clinics", [])
                if isinstance(items, list):
                    for item in items:
                        if isinstance(item, dict):
                            name = item.get("name") or item.get("clinicName")
                            if name:
                                self._merge_lead_record({
                                    "name": name,
                                    "slug": slugify(name),
                                    "phone": normalize_phone(item.get("phone") or item.get("whatsapp")),
                                    "locality": item.get("area") or item.get("locality", ""),
                                    "source": f"cockpit_{os.path.basename(bfile)}",
                                })
        except Exception:
            pass

