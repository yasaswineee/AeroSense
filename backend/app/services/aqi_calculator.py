def calculate_sub_index(concentration: float, breakpoints: list) -> int:
    for c_low, c_high, i_low, i_high in breakpoints:
        if c_low <= concentration <= c_high:
            return round(((i_high - i_low) / (c_high - c_low)) * (concentration - c_low) + i_low)
    if concentration > breakpoints[-1][1]:
        return 500
    return 0

def get_pm25_aqi(pm25: float) -> int:
    """
    Indian National AQI (CPCB) Breakpoints for PM2.5 (ug/m3)
    """
    breakpoints = [
        (0.0, 30.0, 0, 50),        # Good
        (30.1, 60.0, 51, 100),     # Satisfactory
        (60.1, 90.0, 101, 200),    # Moderate
        (90.1, 120.0, 201, 300),   # Poor
        (120.1, 250.0, 301, 400),  # Very Poor
        (250.1, 500.0, 401, 500),  # Severe
    ]
    return calculate_sub_index(pm25, breakpoints)

def get_pm10_aqi(pm10: float) -> int:
    """
    Indian National AQI (CPCB) Breakpoints for PM10 (ug/m3)
    """
    breakpoints = [
        (0, 50, 0, 50),            # Good
        (51, 100, 51, 100),        # Satisfactory
        (101, 250, 101, 200),      # Moderate
        (251, 350, 201, 300),      # Poor
        (351, 430, 301, 400),      # Very Poor
        (431, 600, 401, 500),      # Severe
    ]
    return calculate_sub_index(pm10, breakpoints)

def get_no2_aqi(no2: float) -> int:
    """
    Indian National AQI (CPCB) Breakpoints for NO2 (ug/m3)
    """
    breakpoints = [
        (0, 40, 0, 50),
        (41, 80, 51, 100),
        (81, 180, 101, 200),
        (181, 280, 201, 300),
        (281, 400, 301, 400),
        (401, 600, 401, 500),
    ]
    return calculate_sub_index(no2, breakpoints)

def get_so2_aqi(so2: float) -> int:
    """
    Indian National AQI (CPCB) Breakpoints for SO2 (ug/m3)
    """
    breakpoints = [
        (0, 40, 0, 50),
        (41, 80, 51, 100),
        (81, 380, 101, 200),
        (381, 800, 201, 300),
        (801, 1600, 301, 400),
        (1601, 2000, 401, 500),
    ]
    return calculate_sub_index(so2, breakpoints)

def get_co_aqi(co: float) -> int:
    """
    Indian National AQI (CPCB) Breakpoints for CO (mg/m3)
    """
    breakpoints = [
        (0.0, 1.0, 0, 50),
        (1.1, 2.0, 51, 100),
        (2.1, 10.0, 101, 200),
        (10.1, 17.0, 201, 300),
        (17.1, 34.0, 301, 400),
        (34.1, 50.0, 401, 500),
    ]
    return calculate_sub_index(co, breakpoints)

def get_o3_aqi(o3: float) -> int:
    """
    Indian National AQI (CPCB) Breakpoints for O3 (ug/m3)
    """
    breakpoints = [
        (0, 50, 0, 50),
        (51, 100, 51, 100),
        (101, 168, 101, 200),
        (169, 208, 201, 300),
        (209, 748, 301, 400),
        (749, 1000, 401, 500),
    ]
    return calculate_sub_index(o3, breakpoints)

def compute_overall_aqi(pm25: float = 0, pm10: float = 0, no2: float = 0, so2: float = 0, co: float = 0, o3: float = 0) -> dict:
    """
    Computes overall Air Quality Index using the official Indian National Air Quality Index (NAQI)
    standard established by the Central Pollution Control Board (CPCB), India.
    """
    sub_aqis = {
        "pm25": get_pm25_aqi(pm25) if pm25 > 0 else 0,
        "pm10": get_pm10_aqi(pm10) if pm10 > 0 else 0,
        "no2": get_no2_aqi(no2) if no2 > 0 else 0,
        "so2": get_so2_aqi(so2) if so2 > 0 else 0,
        "co": get_co_aqi(co) if co > 0 else 0,
        "o3": get_o3_aqi(o3) if o3 > 0 else 0
    }
    overall_aqi = max(sub_aqis.values()) if sub_aqis else 0
    
    # Official Indian CPCB Health Impact Categories
    category = "Good"
    if overall_aqi > 400:
        category = "Severe"
    elif overall_aqi > 300:
        category = "Very Poor"
    elif overall_aqi > 200:
        category = "Poor"
    elif overall_aqi > 100:
        category = "Moderate"
    elif overall_aqi > 50:
        category = "Satisfactory"
        
    return {
        "aqi": overall_aqi,
        "category": category,
        "sub_aqi": sub_aqis
    }
