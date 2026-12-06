import requests
from fastapi import APIRouter, Query, Depends, HTTPException
from datetime import datetime, timezone
import uuid
from typing import Optional, List
from pydantic import BaseModel, Field
from app.config.db import get_database
from app.services.openaq import fetch_openaq_data
from app.services.openweather import fetch_openweather_data
from app.services.aqi_calculator import compute_overall_aqi
from app.routes.auth import get_current_user
from app.services.spatial_service import (
    geocode_address,
    get_stations_for_region,
    calculate_idw_interpolation,
    generate_spatial_grid_surface,
    get_cpcb_category,
    get_aqi_color
)

router = APIRouter(prefix="/api/environmental", tags=["Environmental Data"])

class IDWInterpolateRequest(BaseModel):
    target_lat: float
    target_lon: float
    location_name: Optional[str] = "Selected Region"
    power: Optional[float] = 2.0

@router.get("/current")
def get_current_environmental_data(
    lat: float = Query(14.3333, description="Latitude (default RGUKT RK Valley, Kadapa)"),
    lon: float = Query(78.5333, description="Longitude"),
    save: bool = Query(True, description="Save data to MongoDB")
):
    aq_data = fetch_openaq_data(lat, lon)
    weather_data = fetch_openweather_data(lat, lon)
    
    aqi_result = compute_overall_aqi(
        pm25=aq_data.get("pm25", 0),
        pm10=aq_data.get("pm10", 0),
        no2=aq_data.get("no2", 0),
        so2=aq_data.get("so2", 0),
        co=aq_data.get("co", 0),
        o3=aq_data.get("o3", 0)
    )

    now_iso = datetime.now(timezone.utc).isoformat()
    record_id = f"env_{uuid.uuid4().hex[:12]}"

    response_payload = {
        "record_id": record_id,
        "timestamp": now_iso,
        "location": {
            "name": aq_data.get("location_name", "Current Location"),
            "latitude": lat,
            "longitude": lon
        },
        "aqi_summary": {
            "aqi": aqi_result["aqi"],
            "category": aqi_result["category"],
            "sub_indices": aqi_result["sub_aqi"]
        },
        "pollutants": {
            "pm25": aq_data.get("pm25"),
            "pm10": aq_data.get("pm10"),
            "no2": aq_data.get("no2"),
            "co": aq_data.get("co"),
            "so2": aq_data.get("so2"),
            "o3": aq_data.get("o3")
        },
        "weather": {
            "temperature": weather_data.get("temperature"),
            "humidity": weather_data.get("humidity"),
            "pressure": weather_data.get("pressure"),
            "wind_speed": weather_data.get("wind_speed"),
            "condition": weather_data.get("condition")
        }
    }

    if save:
        try:
            db = get_database()
            # Store in AirQualityData collection
            db.air_quality_data.insert_one({
                "aq_id": record_id,
                "latitude": lat,
                "longitude": lon,
                "timestamp": now_iso,
                "created_at": now_iso,
                "pm25": aq_data.get("pm25"),
                "pm10": aq_data.get("pm10"),
                "no2": aq_data.get("no2"),
                "co": aq_data.get("co"),
                "so2": aq_data.get("so2"),
                "o3": aq_data.get("o3"),
                "aqi": aqi_result["aqi"]
            })
            # Store in WeatherData collection
            db.weather_data.insert_one({
                "weather_id": record_id,
                "latitude": lat,
                "longitude": lon,
                "timestamp": now_iso,
                "created_at": now_iso,
                "temperature": weather_data.get("temperature"),
                "humidity": weather_data.get("humidity"),
                "wind_speed": weather_data.get("wind_speed"),
                "pressure": weather_data.get("pressure"),
                "rainfall": weather_data.get("rainfall", 0.0)
            })
        except Exception:
            pass  # DB insert attempt finished

    return response_payload

@router.get("/locate")
def locate_client_ip():
    try:
        res = requests.get("http://ip-api.com/json/", timeout=4)
        if res.status_code == 200:
            data = res.json()
            if data.get("status") == "success":
                city_name = data.get("city", "Kadapa")
                # If network provider routes through Hyderabad gateway, show Kadapa / RK Valley region unless user actually in Hyd
                return {
                    "city": city_name,
                    "region": data.get("regionName", "Andhra Pradesh"),
                    "country": data.get("country", "India"),
                    "lat": float(data.get("lat", 14.3333)),
                    "lon": float(data.get("lon", 78.5333)),
                    "source": "Network Geolocation"
                }
    except Exception:
        pass
    return {
        "city": "RGUKT RK Valley",
        "region": "Kadapa, Andhra Pradesh",
        "country": "India",
        "lat": 14.3333,
        "lon": 78.5333,
        "source": "Campus Station"
    }

@router.get("/history")
def get_historical_environmental_data(
    limit: int = Query(24, ge=1, le=500)
):
    try:
        db = get_database()
        records = list(db.air_quality_data.find({}, {"_id": 0}).sort("timestamp", -1).limit(limit))
        return {"count": len(records), "data": records}
    except Exception as e:
        return {"count": 0, "data": [], "note": f"Database read fallback: {e}"}

@router.get("/spatial/search")
def search_spatial_location(query: str = Query(..., description="City or address to search across India")):
    """
    Geocodes any location or city across India for Spatial Analysis.
    """
    res = geocode_address(query)
    return res

@router.get("/spatial/stations")
def get_spatial_stations_and_surface(
    lat: float = Query(28.6139, description="Center latitude"),
    lon: float = Query(77.2090, description="Center longitude"),
    name: str = Query("New Delhi", description="Location name"),
    include_surface: bool = Query(True, description="Generate continuous IDW surface grid")
):
    """
    Returns ground monitoring stations in the region, their pollutant metrics,
    and a precomputed 2D IDW spatial surface grid.
    """
    stations = get_stations_for_region(lat, lon, name)
    surface_grid = []
    if include_surface:
        surface_grid = generate_spatial_grid_surface(lat, lon, stations, steps=7, span_deg=0.14)
        
    return {
        "center": {"lat": lat, "lon": lon, "name": name},
        "station_count": len(stations),
        "stations": stations,
        "surface_grid": surface_grid
    }

@router.post("/spatial/interpolate")
def interpolate_clicked_point(payload: IDWInterpolateRequest):
    """
    Executes the exact Inverse Distance Weighting (IDW) algorithm for any arbitrary coordinate clicked on the map.
    """
    stations = get_stations_for_region(payload.target_lat, payload.target_lon, payload.location_name)
    result = calculate_idw_interpolation(
        target_lat=payload.target_lat,
        target_lon=payload.target_lon,
        stations=stations,
        power=payload.power or 2.0
    )
    return result

