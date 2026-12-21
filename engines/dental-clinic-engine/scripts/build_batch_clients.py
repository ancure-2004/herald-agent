"""
build_batch_30_clients.py
-------------------------
Implements and builds the 30 researched clients (Clients 31 to 60)
into Dental Clinic Engine according to start-implementation skill:
1. Intake from projects/Dental-Clinic-Clients/october/client-<N>-.../research.md.
2. Scaffold and pad the 7 canonical JSON files under data/clinics/<slug>/:
   - clinic.json (concise name, active schedule, verified contact details)
   - claims.json (provenance-backed claims)
   - services.json (exactly 6 services with 2-line descriptions & 4 keyBenefits)
   - faqs.json (exactly 6 FAQs)
   - templates/modern.json (exactly 3 heroMetrics cards)
   - templates/premium.json
   - templates/warm.json
3. Validates with npm run validate.
4. Updates Excel trackers to 'Built / Demo Ready' with live demo links.
5. Emits [Milestone] Client <slug> implementation & build verified.
6. Emits IMPLEMENTATION BATCH COMPLETE upon finish.
"""

import re
import sys
from pathlib import Path

import openpyxl

# Ensure UTF-8 output
if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

ENGINE_DIR = Path(__file__).resolve().parent.parent
DATA_CLINICS = ENGINE_DIR / "data" / "clinics"
PUBLIC_CLINICS = ENGINE_DIR / "public" / "clinics"
SAMPLE_PUBLIC = PUBLIC_CLINICS / "dr-care-cosmo"
MASTER_TRACKER = ENGINE_DIR.parent / "Side hustle (Building Website)" / "website-hustle-tracker.xlsx"

import argparse

parser = argparse.ArgumentParser()
parser.add_argument("--month", type=str, default="october", help="Month folder")
parser.add_argument("--start", type=int, required=True, help="Start client number")
parser.add_argument("--end", type=int, required=True, help="End client number")
args = parser.parse_args()

DOSSIERS_ROOT = ENGINE_DIR.parent / "Dental-Clinic-Clients" / args.month
OCTOBER_TRACKER = ENGINE_DIR.parent / "Side hustle (Building Website)" / "website hustle tracker" / f"{args.month} outreach.xlsx"

# Master Service Catalog (Gold standard clinical copy)
SERVICE_CATALOG = {
    "root-canal": {
        "id": "root-canal-therapy",
        "title": "Rotary Root Canal Therapy",
        "category": "Endodontics",
        "badge": "Tooth Saver",
        "description": "Modern rotary root canal treatment to gently eliminate deep infection and relieve acute toothache while preserving your authentic tooth structure.",
        "keyBenefits": [
            "Instant toothache relief",
            "Micro-precision rotary instruments",
            "Preserves natural tooth root",
            "Comfortable single-sitting protocol"
        ],
        "painScore": "Painless with Local Numbing",
        "recoveryTime": "24 Hours to full comfort",
        "idealFor": "Severe tooth pain, deep decay, heat/cold sensitivity",
        "image": "/images/root-canal-tech.jpg"
    },
    "dental-implants": {
        "id": "dental-implants",
        "title": "Titanium Dental Implant Surgery",
        "category": "Implantology",
        "badge": "Permanent Fix",
        "description": "Restore missing teeth with medical-grade titanium implants that fuse securely with the jawbone for lifetime stability and natural chewing capability.",
        "keyBenefits": [
            "Natural look and authentic feel",
            "Prevents jawbone deterioration",
            "Protects adjacent healthy teeth",
            "Permanent bite restoration"
        ],
        "painScore": "Gentle Local Numbing",
        "recoveryTime": "Immediate return to daily routine",
        "idealFor": "Single or multiple missing teeth, loose denture replacement",
        "image": "/images/operatory-room.jpg"
    },
    "crowns-bridges": {
        "id": "crowns-bridges",
        "title": "Zirconia & Ceramic Dental Crowns",
        "category": "Aesthetic Restorations",
        "badge": "High Durability",
        "description": "Precision-crafted monolithic zirconia and porcelain crowns designed to reinforce weakened teeth and restore natural enamel aesthetics.",
        "keyBenefits": [
            "Color-matched to natural teeth",
            "Exceptional fracture resistance",
            "Restores full chewing power",
            "Long-term tooth protection"
        ],
        "painScore": "Comfortable Fitting",
        "recoveryTime": "Immediate",
        "idealFor": "Cracked teeth, post-RCT reinforcement, cosmetic gaps",
        "image": "/images/smile-transformation.jpg"
    },
    "scaling-polishing": {
        "id": "scaling-polishing",
        "title": "Ultrasonic Scaling & Teeth Polishing",
        "category": "Preventive Care",
        "badge": "Essential Hygiene",
        "description": "Advanced ultrasonic plaque and calculus removal followed by gentle micro-polishing for healthy pink gums, fresh breath, and smooth enamel.",
        "keyBenefits": [
            "Eliminates stubborn tartar",
            "Prevents gum inflammation",
            "Brightens surface stains",
            "Long-lasting fresh breath"
        ],
        "painScore": "Mild Sensitivity Only",
        "recoveryTime": "Immediate",
        "idealFor": "Plaque accumulation, bleeding gums, bad breath",
        "image": "/images/pediatric-care.jpg"
    },
    "teeth-whitening": {
        "id": "teeth-whitening",
        "title": "Professional In-Office Teeth Whitening",
        "category": "Cosmetic Dentistry",
        "badge": "Instant Radiance",
        "description": "Enamel-safe professional brightening treatment that gently lifts deep stains from coffee, tea, and age in a comfortable 45-minute clinical session.",
        "keyBenefits": [
            "Up to 6 shades brighter",
            "Enamel-safe peroxide formulations",
            "Gentle anti-sensitivity pre-treatment",
            "Immediate radiant results"
        ],
        "painScore": "Zero Sensitivity Formula",
        "recoveryTime": "Immediate",
        "idealFor": "Yellowing teeth, coffee/tea stains, pre-event smile boost",
        "image": "/images/smile-transformation.jpg"
    },
    "braces-aligners": {
        "id": "braces-aligners",
        "title": "Clear Aligners & Orthodontic Braces",
        "category": "Orthodontics",
        "badge": "Discreet Alignment",
        "description": "Modern transparent aligners and precision brackets designed to gently guide misaligned teeth into harmonious aesthetic alignment.",
        "keyBenefits": [
            "Virtually invisible aligner trays",
            "Removable for dining and brushing",
            "Predictable digital 3D smile planning",
            "Comfortable gentle tooth movement"
        ],
        "painScore": "Minimal Pressure Only",
        "recoveryTime": "Adaptive comfort in 48 hours",
        "idealFor": "Crowded teeth, spacing gaps, uneven bite alignment",
        "image": "/images/hero-clinic.jpg"
    },
    "atraumatic-extractions": {
        "id": "atraumatic-extractions",
        "title": "Gentle Atraumatic Tooth Extractions",
        "category": "Oral Surgery",
        "badge": "Zero Pinch Protocol",
        "description": "Careful preservation-focused tooth extraction using microsurgical instruments to safeguard adjacent bone architecture and expedite healing.",
        "keyBenefits": [
            "Targeted localized numbing",
            "Minimal bone and gum disturbance",
            "Rapid blood clot formation",
            "Unhurried, gentle clinical approach"
        ],
        "painScore": "Painless with Local Numbing",
        "recoveryTime": "24 - 48 Hours to regular routine",
        "idealFor": "Severely fractured teeth, impacted roots, orthodontic clearance",
        "image": "/images/hero-clinic.jpg"
    },
    "precision-dentures": {
        "id": "precision-dentures",
        "title": "Precision Custom Dentures",
        "category": "Prosthodontics",
        "badge": "Comfort Suction Fit",
        "description": "Custom-molded full and partial dentures engineered for anatomical suction retention and natural lip support for worry-free dining and speaking.",
        "keyBenefits": [
            "Anatomical gum suction fit",
            "Life-like tooth shading",
            "Restores speech clarity",
            "Lightweight biocompatible base"
        ],
        "painScore": "Non-Invasive",
        "recoveryTime": "Instant natural adaptation",
        "idealFor": "Multiple missing teeth, loose older denture replacement",
        "image": "/images/smile-transformation.jpg"
    }
}

DEFAULT_PADDED_KEYS = [
    "root-canal",
    "dental-implants",
    "crowns-bridges",
    "scaling-polishing",
    "teeth-whitening",
    "atraumatic-extractions"
]

def map_raw_service_to_key(svc_name):
    low = svc_name.lower()
    if "root canal" in low or "rct" in low:
        return "root-canal"
    elif "implant" in low:
        return "dental-implants"
    elif "crown" in low or "bridge" in low or "zirconia" in low:
        return "crowns-bridges"
    elif "scale" in low or "cleaning" in low or "polish" in low:
        return "scaling-polishing"
    elif "whiten" in low:
        return "teeth-whitening"
    elif "brace" in low or "aligner" in low or "invisalign" in low or "orthodontic" in low:
        return "braces-aligners"
    elif "extraction" in low or "tooth removal" in low:
        return "atraumatic-extractions"
    elif "denture" in low:
        return "precision-dentures"
    return None

def clean_concise_name(name):
    n = re.sub(r'\(.*?\)', '', name)
    n = re.split(r'[-–—|:]', n)[0].strip()
    n = re.sub(r'\s+by\s+Dr\..*$', '', n, flags=re.IGNORECASE).strip()
    n = re.sub(r'\s+near\s+.*$', '', n, flags=re.IGNORECASE).strip()
    return n

def condense_short_name(name: str) -> str:
    """
    Intelligently condenses clinic name down to <= 20 characters for the navbar logo.
    Example: 'Bhagwati Dental Care and Implant Center' -> 'Bhagwati Dental Care' (<= 20 chars).
    """
    cleaned = clean_concise_name(name)
    if len(cleaned) <= 20:
        return cleaned

    # 1. Split on connectors: '&', 'and', 'with', 'plus', '+', '/'
    parts = re.split(r'\s+(?:and|&|\+|plus|with|\/)\s+', cleaned, flags=re.IGNORECASE)
    if len(parts) > 1 and len(parts[0].strip()) <= 20 and len(parts[0].strip()) >= 5:
        return parts[0].strip()

    # 2. Strip redundant words from the end/middle if too long
    condensed = cleaned
    patterns_to_strip = [
        r'\s+(?:and|&)\s+Implant\s+(?:Centre|Center|Clinic)$',
        r'\s+(?:and|&)\s+Aesthetic\s+(?:Centre|Center|Clinic)$',
        r'\s+Implant\s+(?:Centre|Center|Clinic)$',
        r'\s+Aesthetic\s+(?:Centre|Center|Clinic)$',
        r'\s+Multispeciality\s+Dental\s+Clinic$',
        r'\s+Multi-speciality\s+Dental\s+Clinic$',
        r'\s+Multispeciality\s+Clinic$',
        r'\s+Multispeciality\s+',
        r'\s+Dental\s+Clinic$',
        r'\s+Dental\s+Centre$',
        r'\s+Dental\s+Center$',
        r'\s+Dental\s+Care$',
        r'\s+Clinic$',
        r'\s+Centre$',
        r'\s+Center$',
    ]
    for pat in patterns_to_strip:
        condensed = re.sub(pat, '', condensed, flags=re.IGNORECASE).strip()
        if len(condensed) <= 20:
            return condensed

    # 3. If still > 20, take whole words up to 20 chars
    words = condensed.split()
    accum = []
    for w in words:
        candidate = " ".join(accum + [w])
        if len(candidate) <= 20:
            accum.append(w)
        else:
            break
    if accum:
        return " ".join(accum)

    # 4. Hard fallback clamp
    return condensed[:20].strip()

from build_batch_client_worker import build_single_client  # noqa: E402


def update_trackers_to_built(results_list):
    print("\nUpdating Excel Trackers to Status = 'Built / Demo Ready'...")

    # Create a matching function to find a result by name
    def find_result_for_name(name):
        if not name:
            return None
        name_clean = re.sub(r'[^a-z0-9]', '', str(name).lower())
        for r in results_list:
            r_name_clean = re.sub(r'[^a-z0-9]', '', r["clinic_name"].lower())
            # Check if one is a substring of the other to be safe
            if name_clean in r_name_clean or r_name_clean in name_clean:
                return r
            # Also try matching slug
            r_slug_clean = re.sub(r'[^a-z0-9]', '', r["slug"].lower())
            if name_clean in r_slug_clean or r_slug_clean in name_clean:
                return r
        return None

    # 1. October Outreach Tracker
    if OCTOBER_TRACKER.exists():
        wb_oct = openpyxl.load_workbook(OCTOBER_TRACKER)
        ws_oct = wb_oct["Lead Pipeline"]

        for r in range(2, ws_oct.max_row + 1):
            c_val = ws_oct.cell(row=r, column=1).value
            res = find_result_for_name(c_val)
            if res:
                ws_oct.cell(row=r, column=12, value="Built / Demo Ready") # Status
                ws_oct.cell(row=r, column=13, value=res["demo_url"])      # Demo Link
                notes_val = str(ws_oct.cell(row=r, column=16).value or "")
                ws_oct.cell(row=r, column=16, value=f"{notes_val} | Built: {res['template']} template ({res['slug']})")

        wb_oct.save(OCTOBER_TRACKER)
        print(f"  -> Updated {OCTOBER_TRACKER} dynamically.")

    # 2. Master Tracker
    if MASTER_TRACKER.exists():
        wb_m = openpyxl.load_workbook(MASTER_TRACKER)
        ws_m = wb_m["Lead Pipeline"]

        for r in range(2, ws_m.max_row + 1):
            c_val = ws_m.cell(row=r, column=1).value
            res = find_result_for_name(c_val)
            if res:
                ws_m.cell(row=r, column=11, value="Built / Demo Ready") # Status
                ws_m.cell(row=r, column=12, value=res["demo_url"])      # Demo Link

        wb_m.save(MASTER_TRACKER)
        print(f"  -> Updated {MASTER_TRACKER} dynamically.")

def main():
    print("=" * 70)
    print("  IMPLEMENTING BATCH OF 30 CLIENTS (CLIENTS 31 TO 60)")
    print("=" * 70)

    client_dirs = sorted([d for d in DOSSIERS_ROOT.iterdir() if d.is_dir() and d.name.startswith("client-")],
                         key=lambda p: int(re.match(r'client-(\d+)-', p.name).group(1)) if re.match(r'client-(\d+)-', p.name) else 0)

    target_dirs = [d for d in client_dirs if args.start <= int(re.match(r'client-(\d+)-', d.name).group(1)) <= args.end]
    print(f"Found {len(target_dirs)} client dossiers to implement.\n")

    results = []
    for d in target_dirs:
        m = re.match(r'client-(\d+)-', d.name)
        c_num = int(m.group(1))

        res = build_single_client(c_num, d)
        if res:
            results.append(res)
            # Milestone Heartbeat
            print(f"[Milestone] Client {res['slug']} implementation & build verified (Dr: {res['doctor']}, Template: {res['template']})")
            sys.stdout.flush()

    print(f"\nSuccessfully created canonical data layers for all {len(results)} clinics.")

    # Update Trackers
    update_trackers_to_built(results)

    print("\n" + "=" * 70)
    print("  BATCH IMPLEMENTATION COMPLETE")
    print("=" * 70)

if __name__ == "__main__":
    main()
