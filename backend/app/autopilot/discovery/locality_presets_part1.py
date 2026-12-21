from typing import TYPE_CHECKING, Dict

if TYPE_CHECKING:
    from app.autopilot.discovery.localities import Locality


def build_presets_part1(locality_cls: type) -> Dict[str, "Locality"]:
    Locality = locality_cls
    return {
    # =========================================================================
    # NOIDA (15 Micro-Localities) - State: Uttar Pradesh
    # =========================================================================
    "Noida Sector 18": Locality(
        label="Noida Sector 18",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.565, 77.315, 28.575, 77.328),
    ),
    "Noida Sector 50": Locality(
        label="Noida Sector 50",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.575, 77.355, 28.588, 77.370),
    ),
    "Noida Sector 62": Locality(
        label="Noida Sector 62",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.615, 77.355, 28.635, 77.375),
    ),
    "Noida Sector 75": Locality(
        label="Noida Sector 75",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.570, 77.380, 28.580, 77.395),
    ),
    "Noida Sector 76": Locality(
        label="Noida Sector 76",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.560, 77.380, 28.575, 77.395),
    ),
    "Noida Sector 78": Locality(
        label="Noida Sector 78",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.560, 77.395, 28.575, 77.410),
    ),
    "Noida Sector 104": Locality(
        label="Noida Sector 104",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.535, 77.355, 28.550, 77.370),
    ),
    "Noida Sector 137": Locality(
        label="Noida Sector 137",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.505, 77.400, 28.520, 77.415),
    ),
    "Noida Sector 128": Locality(
        label="Noida Sector 128",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.510, 77.355, 28.530, 77.375),
    ),
    "Noida Sector 44": Locality(
        label="Noida Sector 44",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.545, 77.325, 28.560, 77.340),
    ),
    "Noida Sector 29": Locality(
        label="Noida Sector 29",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.565, 77.330, 28.578, 77.345),
    ),
    "Noida Sector 52": Locality(
        label="Noida Sector 52",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.585, 77.360, 28.600, 77.375),
    ),
    "Noida Sector 93": Locality(
        label="Noida Sector 93",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.515, 77.375, 28.530, 77.390),
    ),
    "Noida Sector 135": Locality(
        label="Noida Sector 135",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.485, 77.395, 28.505, 77.415),
    ),
    "Noida Sector 150": Locality(
        label="Noida Sector 150",
        city="Noida",
        state="Uttar Pradesh",
        bbox=(28.430, 77.460, 28.450, 77.485),
    ),

    # =========================================================================
    # GREATER NOIDA (8 Micro-Localities) - State: Uttar Pradesh
    # =========================================================================
    "Greater Noida West": Locality(
        label="Greater Noida West",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.580, 77.420, 28.610, 77.460),
    ),
    "Gaur City 1 Greater Noida": Locality(
        label="Gaur City 1 Greater Noida",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.605, 77.425, 28.620, 77.440),
    ),
    "Gaur City 2 Greater Noida": Locality(
        label="Gaur City 2 Greater Noida",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.605, 77.435, 28.620, 77.450),
    ),
    "Greater Noida Pari Chowk": Locality(
        label="Greater Noida Pari Chowk",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.455, 77.500, 28.470, 77.520),
    ),
    "Greater Noida Alpha 1": Locality(
        label="Greater Noida Alpha 1",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.465, 77.505, 28.480, 77.520),
    ),
    "Greater Noida Beta 1": Locality(
        label="Greater Noida Beta 1",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.475, 77.495, 28.490, 77.510),
    ),
    "Greater Noida Gamma 1": Locality(
        label="Greater Noida Gamma 1",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.480, 77.505, 28.495, 77.520),
    ),
    "Greater Noida Knowledge Park": Locality(
        label="Greater Noida Knowledge Park",
        city="Greater Noida",
        state="Uttar Pradesh",
        bbox=(28.450, 77.480, 28.470, 77.505),
    ),

    # =========================================================================
    # GURUGRAM (25 Micro-Localities) - State: Haryana
    # =========================================================================
    "DLF Phase 1 Gurugram": Locality(
        label="DLF Phase 1 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.470, 77.090, 28.485, 77.108),
    ),
    "DLF Phase 2 Gurugram": Locality(
        label="DLF Phase 2 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.475, 77.075, 28.490, 77.095),
    ),
    "DLF Phase 3 Gurugram": Locality(
        label="DLF Phase 3 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.485, 77.090, 28.505, 77.110),
    ),
    "DLF Phase 4 Gurugram": Locality(
        label="DLF Phase 4 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.460, 77.075, 28.475, 77.090),
    ),
    "DLF Phase 5 Gurugram": Locality(
        label="DLF Phase 5 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.445, 77.085, 28.460, 77.105),
    ),
    "Golf Course Road Gurugram": Locality(
        label="Golf Course Road Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.440, 77.090, 28.465, 77.110),
    ),
    "Golf Course Extension Gurugram": Locality(
        label="Golf Course Extension Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.405, 77.070, 28.425, 77.095),
    ),
    "Sohna Road Gurugram": Locality(
        label="Sohna Road Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.400, 77.030, 28.435, 77.055),
    ),
    "Sushant Lok 1 Gurugram": Locality(
        label="Sushant Lok 1 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.460, 77.070, 28.475, 77.088),
    ),
    "South City 1 Gurugram": Locality(
        label="South City 1 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.455, 77.055, 28.470, 77.070),
    ),
    "South City 2 Gurugram": Locality(
        label="South City 2 Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.415, 77.050, 28.430, 77.068),
    ),
    "Gurugram Sector 14": Locality(
        label="Gurugram Sector 14",
        city="Gurugram",
        state="Haryana",
        bbox=(28.465, 77.035, 28.480, 77.050),
    ),
    "Gurugram Sector 15": Locality(
        label="Gurugram Sector 15",
        city="Gurugram",
        state="Haryana",
        bbox=(28.455, 77.035, 28.470, 77.050),
    ),
    "Gurugram Sector 23": Locality(
        label="Gurugram Sector 23",
        city="Gurugram",
        state="Haryana",
        bbox=(28.500, 77.045, 28.518, 77.065),
    ),
    "Gurugram Sector 31": Locality(
        label="Gurugram Sector 31",
        city="Gurugram",
        state="Haryana",
        bbox=(28.445, 77.045, 28.460, 77.060),
    ),
    "Gurugram Sector 46": Locality(
        label="Gurugram Sector 46",
        city="Gurugram",
        state="Haryana",
        bbox=(28.430, 77.055, 28.445, 77.070),
    ),
    "Gurugram Sector 47": Locality(
        label="Gurugram Sector 47",
        city="Gurugram",
        state="Haryana",
        bbox=(28.420, 77.045, 28.435, 77.060),
    ),
    "Gurugram Sector 49": Locality(
        label="Gurugram Sector 49",
        city="Gurugram",
        state="Haryana",
        bbox=(28.405, 77.045, 28.420, 77.060),
    ),
    "Gurugram Sector 54": Locality(
        label="Gurugram Sector 54",
        city="Gurugram",
        state="Haryana",
        bbox=(28.435, 77.100, 28.450, 77.118),
    ),
    "Gurugram Sector 55": Locality(
        label="Gurugram Sector 55",
        city="Gurugram",
        state="Haryana",
        bbox=(28.425, 77.100, 28.440, 77.118),
    ),
    "Gurugram Sector 56": Locality(
        label="Gurugram Sector 56",
        city="Gurugram",
        state="Haryana",
        bbox=(28.425, 77.090, 28.440, 77.108),
    ),
    "Gurugram Sector 57": Locality(
        label="Gurugram Sector 57",
        city="Gurugram",
        state="Haryana",
        bbox=(28.420, 77.075, 28.435, 77.095),
    ),
    "Gurugram Sector 65": Locality(
        label="Gurugram Sector 65",
        city="Gurugram",
        state="Haryana",
        bbox=(28.395, 77.065, 28.410, 77.085),
    ),
    "Gurugram Sector 82": Locality(
        label="Gurugram Sector 82",
        city="Gurugram",
        state="Haryana",
        bbox=(28.385, 76.955, 28.405, 76.975),
    ),
    "Dwarka Expressway Gurugram": Locality(
        label="Dwarka Expressway Gurugram",
        city="Gurugram",
        state="Haryana",
        bbox=(28.445, 76.970, 28.485, 77.010),
    ),
    }
