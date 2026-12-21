from typing import TYPE_CHECKING, Dict

if TYPE_CHECKING:
    from app.autopilot.discovery.localities import Locality


def build_presets_part2(locality_cls: type) -> Dict[str, "Locality"]:
    Locality = locality_cls
    return {

    # =========================================================================
    # GHAZIABAD (8 Micro-Localities) - State: Uttar Pradesh
    # =========================================================================
    "Indirapuram Ghaziabad": Locality(
        label="Indirapuram Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.630, 77.360, 28.655, 77.385),
    ),
    "Ahinsa Khand Indirapuram": Locality(
        label="Ahinsa Khand Indirapuram",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.635, 77.370, 28.648, 77.385),
    ),
    "Vaishali Ghaziabad": Locality(
        label="Vaishali Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.635, 77.330, 28.655, 77.350),
    ),
    "Vasundhara Ghaziabad": Locality(
        label="Vasundhara Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.650, 77.360, 28.670, 77.385),
    ),
    "Kaushambi Ghaziabad": Locality(
        label="Kaushambi Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.635, 77.315, 28.650, 77.330),
    ),
    "Raj Nagar Ghaziabad": Locality(
        label="Raj Nagar Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.675, 77.430, 28.695, 77.455),
    ),
    "Raj Nagar Extension Ghaziabad": Locality(
        label="Raj Nagar Extension Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.700, 77.410, 28.725, 77.435),
    ),
    "Crossings Republik Ghaziabad": Locality(
        label="Crossings Republik Ghaziabad",
        city="Ghaziabad",
        state="Uttar Pradesh",
        bbox=(28.620, 77.430, 28.640, 77.455),
    ),

    # =========================================================================
    # FARIDABAD (8 Micro-Localities) - State: Haryana
    # =========================================================================
    "Faridabad Sector 15": Locality(
        label="Faridabad Sector 15",
        city="Faridabad",
        state="Haryana",
        bbox=(28.405, 77.315, 28.420, 77.330),
    ),
    "Faridabad Sector 16": Locality(
        label="Faridabad Sector 16",
        city="Faridabad",
        state="Haryana",
        bbox=(28.405, 77.325, 28.420, 77.340),
    ),
    "Faridabad Sector 21C": Locality(
        label="Faridabad Sector 21C",
        city="Faridabad",
        state="Haryana",
        bbox=(28.420, 77.295, 28.435, 77.310),
    ),
    "Faridabad NIT": Locality(
        label="Faridabad NIT",
        city="Faridabad",
        state="Haryana",
        bbox=(28.385, 77.290, 28.405, 77.315),
    ),
    "Faridabad Greenfield": Locality(
        label="Faridabad Greenfield",
        city="Faridabad",
        state="Haryana",
        bbox=(28.440, 77.295, 28.455, 77.310),
    ),
    "Faridabad Sector 14": Locality(
        label="Faridabad Sector 14",
        city="Faridabad",
        state="Haryana",
        bbox=(28.395, 77.315, 28.410, 77.330),
    ),
    "Faridabad Sector 28": Locality(
        label="Faridabad Sector 28",
        city="Faridabad",
        state="Haryana",
        bbox=(28.430, 77.310, 28.445, 77.325),
    ),
    "Faridabad Sector 86": Locality(
        label="Faridabad Sector 86",
        city="Faridabad",
        state="Haryana",
        bbox=(28.400, 77.350, 28.420, 77.370),
    ),

    # =========================================================================
    # DELHI (36 Micro-Localities) - State: Delhi
    # =========================================================================
    # South Delhi (14)
    "Saket Delhi": Locality(
        label="Saket Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.515, 77.200, 28.535, 77.220),
    ),
    "South Extension": Locality(
        label="South Extension",
        city="Delhi",
        state="Delhi",
        bbox=(28.565, 77.215, 28.580, 77.230),
    ),
    "South Extension Part 2": Locality(
        label="South Extension Part 2",
        city="Delhi",
        state="Delhi",
        bbox=(28.560, 77.215, 28.575, 77.230),
    ),
    "Greater Kailash 1": Locality(
        label="Greater Kailash 1",
        city="Delhi",
        state="Delhi",
        bbox=(28.545, 77.230, 28.560, 77.250),
    ),
    "Greater Kailash 2": Locality(
        label="Greater Kailash 2",
        city="Delhi",
        state="Delhi",
        bbox=(28.530, 77.235, 28.545, 77.255),
    ),
    "Hauz Khas Delhi": Locality(
        label="Hauz Khas Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.545, 77.195, 28.560, 77.215),
    ),
    "Green Park Delhi": Locality(
        label="Green Park Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.555, 77.195, 28.570, 77.215),
    ),
    "Defence Colony Delhi": Locality(
        label="Defence Colony Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.565, 77.225, 28.580, 77.240),
    ),
    "Lajpat Nagar Delhi": Locality(
        label="Lajpat Nagar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.560, 77.235, 28.580, 77.255),
    ),
    "Vasant Vihar Delhi": Locality(
        label="Vasant Vihar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.550, 77.150, 28.570, 77.170),
    ),
    "Vasant Kunj Delhi": Locality(
        label="Vasant Kunj Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.515, 77.140, 28.540, 77.170),
    ),
    "Safdarjung Enclave Delhi": Locality(
        label="Safdarjung Enclave Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.555, 77.185, 28.570, 77.205),
    ),
    "Malviya Nagar Delhi": Locality(
        label="Malviya Nagar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.525, 77.200, 28.540, 77.220),
    ),
    "CR Park Delhi": Locality(
        label="CR Park Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.535, 77.245, 28.550, 77.260),
    ),

    # Central / New Delhi (3)
    "Connaught Place Delhi": Locality(
        label="Connaught Place Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.625, 77.210, 28.638, 77.226),
    ),
    "Karol Bagh Delhi": Locality(
        label="Karol Bagh Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.645, 77.180, 28.660, 77.200),
    ),
    "Chanakyapuri Delhi": Locality(
        label="Chanakyapuri Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.585, 77.170, 28.605, 77.195),
    ),

    # East Delhi (6)
    "Mayur Vihar Phase 1": Locality(
        label="Mayur Vihar Phase 1",
        city="Delhi",
        state="Delhi",
        bbox=(28.595, 77.290, 28.615, 77.310),
    ),
    "Mayur Vihar Phase 2": Locality(
        label="Mayur Vihar Phase 2",
        city="Delhi",
        state="Delhi",
        bbox=(28.610, 77.300, 28.625, 77.320),
    ),
    "Preet Vihar Delhi": Locality(
        label="Preet Vihar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.635, 77.285, 28.650, 77.300),
    ),
    "Laxmi Nagar Delhi": Locality(
        label="Laxmi Nagar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.625, 77.270, 28.640, 77.290),
    ),
    "Anand Vihar Delhi": Locality(
        label="Anand Vihar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.645, 77.305, 28.660, 77.325),
    ),
    "Krishna Nagar Delhi": Locality(
        label="Krishna Nagar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.650, 77.275, 28.665, 77.295),
    ),

    # West Delhi (8)
    "Punjabi Bagh Delhi": Locality(
        label="Punjabi Bagh Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.660, 77.120, 28.680, 77.140),
    ),
    "Rajouri Garden Delhi": Locality(
        label="Rajouri Garden Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.640, 77.110, 28.660, 77.130),
    ),
    "Janakpuri Delhi": Locality(
        label="Janakpuri Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.615, 77.075, 28.635, 77.095),
    ),
    "Paschim Vihar Delhi": Locality(
        label="Paschim Vihar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.660, 77.085, 28.680, 77.110),
    ),
    "Patel Nagar Delhi": Locality(
        label="Patel Nagar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.645, 77.155, 28.660, 77.175),
    ),
    "Dwarka Sector 6": Locality(
        label="Dwarka Sector 6",
        city="Delhi",
        state="Delhi",
        bbox=(28.575, 77.050, 28.590, 77.068),
    ),
    "Dwarka Sector 10": Locality(
        label="Dwarka Sector 10",
        city="Delhi",
        state="Delhi",
        bbox=(28.575, 77.040, 28.590, 77.058),
    ),
    "Dwarka Sector 12": Locality(
        label="Dwarka Sector 12",
        city="Delhi",
        state="Delhi",
        bbox=(28.585, 77.030, 28.600, 77.048),
    ),

    # North / North-West Delhi (5)
    "Pitampura Delhi": Locality(
        label="Pitampura Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.690, 77.120, 28.710, 77.145),
    ),
    "Rohini Sector 7": Locality(
        label="Rohini Sector 7",
        city="Delhi",
        state="Delhi",
        bbox=(28.705, 77.110, 28.720, 77.130),
    ),
    "Rohini Sector 8": Locality(
        label="Rohini Sector 8",
        city="Delhi",
        state="Delhi",
        bbox=(28.705, 77.115, 28.720, 77.135),
    ),
    "Model Town Delhi": Locality(
        label="Model Town Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.695, 77.180, 28.715, 77.200),
    ),
    "Ashok Vihar Delhi": Locality(
        label="Ashok Vihar Delhi",
        city="Delhi",
        state="Delhi",
        bbox=(28.685, 77.165, 28.700, 77.185),
    ),
}

