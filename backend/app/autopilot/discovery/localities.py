import logging
import time
import urllib.parse
from dataclasses import dataclass
from typing import Dict, Optional, Tuple

import httpx

from app.autopilot.discovery.locality_presets_part1 import build_presets_part1
from app.autopilot.discovery.locality_presets_part2 import build_presets_part2
from app.autopilot.settings import get_autopilot_settings

logger = logging.getLogger("personal_os.autopilot.localities")



@dataclass(frozen=True)
class Locality:
    label: str
    city: str
    state: str
    bbox: Tuple[float, float, float, float]  # (south, west, north, east)



_NOMINATIM_CACHE: Dict[str, Locality] = {}

LOCALITY_PRESETS: Dict[str, Locality] = {
    **build_presets_part1(Locality),
    **build_presets_part2(Locality),
}

_LAST_NOMINATIM_CALL_TS: float = 0.0
_CURRENT_PRESET_INDEX = 0


def get_next_preset_locality() -> Locality:
    """Returns the next locality in the preset rotation so autopilot never repeats or stalls."""
    global _CURRENT_PRESET_INDEX
    keys = list(LOCALITY_PRESETS.keys())
    key = keys[_CURRENT_PRESET_INDEX % len(keys)]
    _CURRENT_PRESET_INDEX = (_CURRENT_PRESET_INDEX + 1) % len(keys)
    return LOCALITY_PRESETS[key]


def resolve_locality(raw_input: Optional[str]) -> Locality:
    """
    Resolves a locality label to a Locality object with city, state and bounding box.
    First checks exact presets; falls back to preset rotation or Nominatim OSM geocoding.
    """
    global _LAST_NOMINATIM_CALL_TS
    if not raw_input or not raw_input.strip():
        # Rotate through presets automatically
        return get_next_preset_locality()

    norm_key = raw_input.strip()
    if norm_key in LOCALITY_PRESETS:
        return LOCALITY_PRESETS[norm_key]

    # Check case-insensitive preset match
    for k, v in LOCALITY_PRESETS.items():
        if k.lower() == norm_key.lower():
            return v

    # Support zone/city prefixes (e.g. "South Delhi / Saket", "West Delhi / Rajouri Garden", "Delhi NCR / Noida")
    if "/" in norm_key:
        sub_key = norm_key.split("/")[-1].strip().lower()
        for k, v in LOCALITY_PRESETS.items():
            k_low = k.lower()
            if k_low == sub_key or k_low.startswith(sub_key) or sub_key in k_low:
                return v

    # Support matching without city suffix or partial token match (e.g. "Saket", "Rajouri Garden")
    norm_lower = norm_key.lower()
    for k, v in LOCALITY_PRESETS.items():
        k_lower = k.lower()
        clean_k = (
            k_lower.replace(" delhi", "")
            .replace(" gurugram", "")
            .replace(" ghaziabad", "")
            .replace(" noida", "")
            .strip()
        )
        if norm_lower == clean_k or norm_lower in clean_k.split():
            return v

    for k, v in LOCALITY_PRESETS.items():
        if norm_lower in k.lower():
            return v

    if norm_key in _NOMINATIM_CACHE:
        return _NOMINATIM_CACHE[norm_key]

    # Rate limit Nominatim (max 1 req/s)
    now = time.time()
    elapsed = now - _LAST_NOMINATIM_CALL_TS
    if elapsed < 1.0:
        time.sleep(1.0 - elapsed)
    _LAST_NOMINATIM_CALL_TS = time.time()

    settings = get_autopilot_settings()
    encoded = urllib.parse.quote(norm_key)
    url = f"https://nominatim.openstreetmap.org/search?q={encoded}&format=json&limit=1"

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(url, headers={"User-Agent": settings.contact_user_agent})
            if resp.status_code == 200:
                data = resp.json()
                if data and isinstance(data, list) and len(data) > 0:
                    item = data[0]
                    bb = item.get("boundingbox", [])
                    if len(bb) == 4:
                        # Nominatim returns [south, north, west, east]
                        south, north, west, east = (
                            float(bb[0]),
                            float(bb[1]),
                            float(bb[2]),
                            float(bb[3]),
                        )
                        disp_name = item.get("display_name", "")
                        city_part = norm_key.split("/")[0].split(",")[0].strip()
                        loc = Locality(
                            label=norm_key,
                            city=city_part,
                            state=disp_name.split(",")[-2].strip() if "," in disp_name else "Delhi",
                            bbox=(south, west, north, east),
                        )
                        _NOMINATIM_CACHE[norm_key] = loc
                        return loc
    except Exception as e:
        logger.warning("Nominatim resolution failed for '%s': %s", norm_key, e)

    # Safe fallback
    fallback = Locality(
        label=norm_key,
        city=norm_key.split("/")[0].split(",")[0].strip(),
        state="Delhi",
        bbox=(28.40, 76.80, 28.90, 77.40),
    )
    _NOMINATIM_CACHE[norm_key] = fallback
    return fallback
