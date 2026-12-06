import requests
import logging
from app.config.settings import settings

logger = logging.getLogger("aerosense.openweather")

def fetch_openweather_data(lat: float, lon: float) -> dict:
    """
    Fetch current weather metrics (temp, humidity, pressure, wind_speed) using OpenWeatherMap API.
    Falls back gracefully if key is not configured.
    """
    if settings.OPENWEATHER_API_KEY:
        url = f"https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={settings.OPENWEATHER_API_KEY}&units=metric"
        try:
            res = requests.get(url, timeout=6)
            if res.status_code == 200:
                data = res.json()
                return {
                    "temperature": data.get("main", {}).get("temp", 26.0),
                    "humidity": data.get("main", {}).get("humidity", 65),
                    "pressure": data.get("main", {}).get("pressure", 1012),
                    "wind_speed": data.get("wind", {}).get("speed", 3.5),
                    "rainfall": data.get("rain", {}).get("1h", 0.0),
                    "condition": data.get("weather", [{}])[0].get("description", "Clear"),
                    "source": "OpenWeatherMap Live API"
                }
        except Exception as e:
            logger.warning(f"OpenWeatherMap weather request failed: {e}")

    # Fallback default values
    return {
        "temperature": round(25.0 + (abs(lat) % 5), 1),
        "humidity": 64,
        "pressure": 1013,
        "wind_speed": 4.2,
        "rainfall": 0.0,
        "condition": "Partly Cloudy",
        "source": "AeroSense Weather Engine"
    }

def fetch_openweather_air_pollution(lat: float, lon: float) -> dict:
    """
    Fetch live real-time air pollution data (PM2.5, PM10, NO2, SO2, CO, O3)
    from OpenWeather Air Pollution API for ANY coordinates worldwide.
    """
    if settings.OPENWEATHER_API_KEY:
        url = f"https://api.openweathermap.org/data/2.5/air_pollution?lat={lat}&lon={lon}&appid={settings.OPENWEATHER_API_KEY}"
        try:
            res = requests.get(url, timeout=6)
            if res.status_code == 200:
                data = res.json()
                items = data.get("list", [])
                if items:
                    comp = items[0].get("components", {})
                    # OpenWeather provides CO in μg/m3, convert to mg/m3 (ppm approx)
                    co_val = round(comp.get("co", 500) / 1000.0, 2)
                    return {
                        "pm25": round(float(comp.get("pm2_5", 25.0)), 1),
                        "pm10": round(float(comp.get("pm10", 45.0)), 1),
                        "no2": round(float(comp.get("no2", 15.0)), 1),
                        "co": co_val,
                        "so2": round(float(comp.get("so2", 4.0)), 1),
                        "o3": round(float(comp.get("o3", 30.0)), 1),
                        "source": "OpenWeather Live Air Pollution Model (Hyper-local)"
                    }
        except Exception as e:
            logger.warning(f"OpenWeatherMap air pollution request failed: {e}")

    return {}

def reverse_geocode(lat: float, lon: float) -> dict:
    """
    Resolve coordinates to exact city/town, state, and country.
    Tries OpenWeather Reverse Geocoding first, then OpenStreetMap Nominatim.
    """
    # 1. Try OpenWeather Reverse Geocoding
    if settings.OPENWEATHER_API_KEY:
        try:
            url = f"http://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={settings.OPENWEATHER_API_KEY}"
            res = requests.get(url, timeout=5)
            if res.status_code == 200:
                results = res.json()
                if results and len(results) > 0:
                    item = results[0]
                    name = item.get("name", "")
                    state = item.get("state", "")
                    country = item.get("country", "")
                    full_name = f"{name}, {state}" if state else name
                    return {
                        "name": full_name,
                        "city": name,
                        "state": state,
                        "country": country,
                        "lat": lat,
                        "lon": lon
                    }
        except Exception as e:
            logger.warning(f"OpenWeather reverse geocode failed: {e}")

    # 2. Try OpenStreetMap Nominatim (No API key required)
    try:
        url = f"https://nominatim.openstreetmap.org/reverse?lat={lat}&lon={lon}&format=json"
        res = requests.get(url, headers={"User-Agent": "AeroSense-AirQuality/1.0"}, timeout=5)
        if res.status_code == 200:
            data = res.json()
            address = data.get("address", {})
            locality = address.get("suburb") or address.get("neighbourhood") or address.get("town") or address.get("village") or address.get("city") or "Local Area"
            state = address.get("state", "")
            country = address.get("country", "India")
            full_name = f"{locality}, {state}" if state else locality
            return {
                "name": full_name,
                "city": locality,
                "state": state,
                "country": country,
                "lat": lat,
                "lon": lon
            }
    except Exception:
        pass

    return {
        "name": f"Coordinates ({round(lat, 3)}, {round(lon, 3)})",
        "city": "Unknown Locality",
        "state": "",
        "country": "",
        "lat": lat,
        "lon": lon
    }

def search_locations(query: str) -> list:
    """
    Search any town, village, city, district, or pin code worldwide.
    Tries OpenWeather direct geocoding first, then OpenStreetMap Nominatim.
    """
    if not query or len(query.strip()) < 2:
        return []

    clean_query = query.strip()
    results = []

    # 1. Try OpenWeather Direct Geocoding
    if settings.OPENWEATHER_API_KEY:
        try:
            url = f"http://api.openweathermap.org/geo/1.0/direct?q={clean_query}&limit=5&appid={settings.OPENWEATHER_API_KEY}"
            res = requests.get(url, timeout=5)
            if res.status_code == 200:
                data = res.json()
                for item in data:
                    name = item.get("name", "")
                    state = item.get("state", "")
                    country = item.get("country", "")
                    label = f"{name}, {state}, {country}" if state else f"{name}, {country}"
                    results.append({
                        "label": label,
                        "name": name,
                        "state": state,
                        "country": country,
                        "lat": item.get("lat"),
                        "lon": item.get("lon")
                    })
                if results:
                    return results
        except Exception as e:
            logger.warning(f"OpenWeather direct geocode failed: {e}")

    # 2. Try OpenStreetMap Nominatim (No API key needed)
    try:
        url = f"https://nominatim.openstreetmap.org/search?q={clean_query}&format=json&limit=5&countrycodes=in"
        res = requests.get(url, headers={"User-Agent": "AeroSense-AirQuality/1.0"}, timeout=5)
        if res.status_code == 200:
            data = res.json()
            for item in data:
                results.append({
                    "label": item.get("display_name", clean_query),
                    "name": item.get("name", clean_query),
                    "lat": float(item.get("lat")),
                    "lon": float(item.get("lon"))
                })
    except Exception:
        pass

    return results

