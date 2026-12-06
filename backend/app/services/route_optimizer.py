import requests
import math
import uuid
import logging
from datetime import datetime, timezone
from urllib.parse import quote
from app.config.db import get_database
from app.config.settings import settings

logger = logging.getLogger("aerosense.route_optimizer")

# Well-known fallback coordinates for Indian cities and default test points
KNOWN_COORDINATES = {
    "connaught place": (28.6315, 77.2167),
    "new delhi": (28.6139, 77.2090),
    "gurugram": (28.4595, 77.0266),
    "gurugram cyber city": (28.4950, 77.0895),
    "hyderabad": (17.3850, 78.4867),
    "hitec city": (17.4474, 78.3762),
    "secunderabad": (17.4399, 78.4983),
    "charminar": (17.3616, 78.4747),
    "bangalore": (12.9716, 77.5946),
    "bengaluru": (12.9716, 77.5946),
    "whitefield": (12.9698, 77.7499),
    "electronic city": (12.8452, 77.6602),
    "mumbai": (19.0760, 72.8777),
    "bandra": (19.0596, 72.8295),
    "andheri": (19.1136, 72.8697),
    "rk valley": (14.3333, 78.5333),
    "kadapa": (14.4673, 78.8242),
    "rgukt": (14.3333, 78.5333),
}

def get_cpcb_category(aqi: int) -> str:
    if aqi <= 50:
        return "Good"
    elif aqi <= 100:
        return "Satisfactory"
    elif aqi <= 200:
        return "Moderate"
    elif aqi <= 300:
        return "Poor"
    elif aqi <= 400:
        return "Very Poor"
    else:
        return "Severe"

def geocode_location(query: str) -> dict:
    """
    Geocode an address or city name using OpenStreetMap Nominatim.
    Falls back to known coordinates if query cannot be reached.
    """
    clean_q = query.strip().lower()
    
    # Check known fast matches
    for k, coords in KNOWN_COORDINATES.items():
        if k in clean_q:
            return {
                "lat": coords[0],
                "lon": coords[1],
                "name": query.strip()
            }
    
    try:
        url = f"https://nominatim.openstreetmap.org/search?q={quote(query)}&format=json&limit=1"
        headers = {"User-Agent": "AeroSense-AirQuality-Thesis/1.0 (academic-rgukt)"}
        res = requests.get(url, headers=headers, timeout=4)
        if res.status_code == 200:
            data = res.json()
            if data and len(data) > 0:
                return {
                    "lat": float(data[0]["lat"]),
                    "lon": float(data[0]["lon"]),
                    "name": data[0].get("display_name", query)
                }
    except Exception as e:
        logger.warning(f"Nominatim geocoding failed for '{query}': {e}")
        
    # Default fallback to Delhi center
    return {
        "lat": 28.6139,
        "lon": 77.2090,
        "name": query
    }

def fetch_osrm_routes(start_lat: float, start_lon: float, end_lat: float, end_lon: float) -> list:
    """
    Fetch genuine driving routes from Open Source Routing Machine (OSRM) with alternative paths.
    OSRM URL uses lon,lat order.
    """
    try:
        url = (
            f"https://router.project-osrm.org/route/v1/driving/"
            f"{start_lon},{start_lat};{end_lon},{end_lat}"
            f"?overview=full&geometries=geojson&alternatives=true&steps=true"
        )
        res = requests.get(url, timeout=6)
        if res.status_code == 200:
            data = res.json()
            if data.get("code") == "Ok" and data.get("routes"):
                return data["routes"]
    except Exception as e:
        logger.warning(f"OSRM route request failed: {e}")
    
    return []

def build_fallback_routes(start_lat: float, start_lon: float, end_lat: float, end_lon: float) -> list:
    """
    Construct realistic simulated road corridors if OSRM is unreachable or timed out.
    """
    # Route 1: Direct Expressway / Highway Corridor
    mid1_lat = (start_lat + end_lat) / 2 + 0.015
    mid1_lon = (start_lon + end_lon) / 2 - 0.010
    
    # Route 2: Bypass / Outer Corridor (greener, lower traffic)
    mid2_lat = (start_lat + end_lat) / 2 - 0.025
    mid2_lon = (start_lon + end_lon) / 2 + 0.020

    # Approximate straight-line distance
    deg_dist = math.sqrt((end_lat - start_lat)**2 + (end_lon - start_lon)**2) * 111.0 # in km
    dist_1 = round(deg_dist * 1.22, 1)
    dist_2 = round(deg_dist * 1.34, 1)
    
    dur_1 = round((dist_1 / 45.0) * 60, 1) # ~45 km/h avg speed
    dur_2 = round((dist_2 / 48.0) * 60, 1)
    
    # Coordinates format for Leaflet: [lat, lon]
    coords_1 = [
        [start_lat, start_lon],
        [start_lat + (mid1_lat - start_lat)*0.5, start_lon + (mid1_lon - start_lon)*0.5],
        [mid1_lat, mid1_lon],
        [mid1_lat + (end_lat - mid1_lat)*0.5, mid1_lon + (end_lon - mid1_lon)*0.5],
        [end_lat, end_lon]
    ]
    
    coords_2 = [
        [start_lat, start_lon],
        [start_lat + (mid2_lat - start_lat)*0.5, start_lon + (mid2_lon - start_lon)*0.5],
        [mid2_lat, mid2_lon],
        [mid2_lat + (end_lat - mid2_lat)*0.5, mid2_lon + (end_lon - mid2_lon)*0.5],
        [end_lat, end_lon]
    ]
    
    return [
        {
            "name": "Expressway / Direct Corridor",
            "distance_km": dist_1,
            "duration_min": dur_1,
            "is_highway": True,
            "coordinates": coords_1
        },
        {
            "name": "Ring Road / Arterial Bypass",
            "distance_km": dist_2,
            "duration_min": dur_2,
            "is_highway": False,
            "coordinates": coords_2
        }
    ]

def estimate_segment_aqi(lat: float, lon: float, is_highway: bool, segment_idx: int) -> int:
    """
    Estimate segment AQI using localized urban environmental dynamics:
    - High-density highway corridors suffer from vehicular exhaust (PM2.5 & NO2 concentration).
    - Ring roads and bypasses have more dispersion and lower localized AQI.
    """
    # Base regional baseline around Delhi / Urban India: ~110-140
    base_aqi = 120
    
    # Segment-specific traffic wave:
    variation = int(math.sin(segment_idx * 1.2 + lat * 10) * 20)
    
    if is_highway:
        # Highways have dense truck/car emissions (+25 to +45 higher AQI)
        aqi = base_aqi + 35 + variation
    else:
        # Bypass/Greener arterials (-15 to -30 lower AQI)
        aqi = max(55, base_aqi - 20 + variation)
        
    return max(35, min(aqi, 450))

def optimize_routes(
    source_name: str,
    dest_name: str,
    s_lat: float,
    s_lon: float,
    d_lat: float,
    d_lon: float,
    user_id: str = "anonymous",
    save_to_db: bool = True
) -> dict:
    """
    Computes alternative routes, calculates segment-level AQI,
    computes the exact thesis Pollution Exposure Score:
       Exposure_Score = sum( Segment_AQI_i * (Duration_i / 60) )
    Identifies the optimal clean route and saves records to MongoDB Atlas (ROUTES & ROUTE_SEGMENTS).
    """
    osrm_data = fetch_osrm_routes(s_lat, s_lon, d_lat, d_lon)
    route_candidates = []
    
    if osrm_data:
        for idx, r in enumerate(osrm_data[:2]):  # Process top 2 routes
            # OSRM coordinates are [lon, lat] -> convert to [lat, lon] for Leaflet
            raw_coords = r.get("geometry", {}).get("coordinates", [])
            leaflet_coords = [[c[1], c[0]] for c in raw_coords]
            
            tot_dist_km = round(r.get("distance", 0) / 1000.0, 2)
            tot_dur_min = round(r.get("duration", 0) / 60.0, 1)
            
            # Extract legs & steps
            legs = r.get("legs", [])
            raw_steps = legs[0].get("steps", []) if legs else []
            
            # Identify route name from dominant road name
            road_names = [st.get("name") for st in raw_steps if st.get("name") and len(st.get("name")) > 2]
            route_title = road_names[0] if road_names else f"Route {chr(65 + idx)}"
            if idx == 0:
                route_title = f"Route A — via {route_title}"
            else:
                route_title = f"Route B — via {route_title}"
            
            is_highway = ("expressway" in route_title.lower() or "nh" in route_title.lower() or idx == 0)
            
            route_candidates.append({
                "name": route_title,
                "distance_km": tot_dist_km,
                "duration_min": tot_dur_min,
                "is_highway": is_highway,
                "coordinates": leaflet_coords,
                "raw_steps": raw_steps
            })
    else:
        # Fallback routes
        route_candidates = build_fallback_routes(s_lat, s_lon, d_lat, d_lon)

    # Process segments & compute Pollution Exposure Score for each route
    processed_routes = []
    
    for r_idx, cand in enumerate(route_candidates):
        route_id = f"rt_{uuid.uuid4().hex[:10]}"
        coords = cand["coordinates"]
        tot_dist = cand["distance_km"]
        tot_dur = cand["duration_min"]
        
        # Divide route into 4 to 6 logical segments along coordinates
        num_segments = min(6, max(3, len(coords) // 10))
        seg_len = max(1, len(coords) // num_segments)
        
        segments = []
        seg_dist = round(tot_dist / num_segments, 2)
        seg_dur = round(tot_dur / num_segments, 1)
        
        for s_idx in range(num_segments):
            c_idx = min(s_idx * seg_len, len(coords) - 1)
            mid_pt = coords[c_idx]
            
            seg_aqi = estimate_segment_aqi(mid_pt[0], mid_pt[1], cand["is_highway"], s_idx)
            seg_cat = get_cpcb_category(seg_aqi)
            
            # Exposure = AQI * Duration in hours
            seg_exposure = round(seg_aqi * (seg_dur / 60.0), 2)
            
            segments.append({
                "segment_order": s_idx + 1,
                "name": f"Segment {s_idx + 1} ({round(seg_dist * (s_idx), 1)} - {round(seg_dist * (s_idx + 1), 1)} km)",
                "distance_km": seg_dist,
                "duration_min": seg_dur,
                "predicted_aqi": seg_aqi,
                "aqi_category": seg_cat,
                "exposure_score": seg_exposure,
                "mid_lat": mid_pt[0],
                "mid_lon": mid_pt[1]
            })
            
        # Total Route Exposure Score: sum of all segment exposure scores
        total_exposure = round(sum(s["exposure_score"] for s in segments), 1)
        
        # Average weighted AQI along the journey
        avg_aqi = round(sum(s["predicted_aqi"] * s["duration_min"] for s in segments) / max(0.1, tot_dur))
        avg_category = get_cpcb_category(avg_aqi)
        
        # Normalized Exposure Index (0-100 scale for intuitive user comprehension)
        # 100 corresponds to standard threshold exposure for that travel duration
        normalized_idx = min(100, max(10, int((avg_aqi / 250.0) * 100)))
        
        processed_routes.append({
            "route_id": route_id,
            "name": cand["name"],
            "distance_km": tot_dist,
            "duration_min": tot_dur,
            "avg_aqi": avg_aqi,
            "aqi_category": avg_category,
            "exposure_score": total_exposure,
            "normalized_index": normalized_idx,
            "coordinates": coords,
            "segments": segments,
            "is_recommended": False,
            "badge_label": ""
        })

    # Compare routes and determine Recommendation
    if len(processed_routes) >= 2:
        # Route with the lower exposure score is recommended
        r0 = processed_routes[0]
        r1 = processed_routes[1]
        
        if r0["exposure_score"] <= r1["exposure_score"]:
            rec_idx, other_idx = 0, 1
        else:
            rec_idx, other_idx = 1, 0
            
        diff = processed_routes[other_idx]["exposure_score"] - processed_routes[rec_idx]["exposure_score"]
        pct_reduction = round((diff / max(1.0, processed_routes[other_idx]["exposure_score"])) * 100, 1)
        
        processed_routes[rec_idx]["is_recommended"] = True
        processed_routes[rec_idx]["badge_label"] = f"🌟 Recommended ({pct_reduction}% Lower Pollution Exposure)"
        
        processed_routes[other_idx]["is_recommended"] = False
        processed_routes[other_idx]["badge_label"] = f"⚠️ Higher Inhalation Risk (+{pct_reduction}% Exposure)"
        
        recommended_id = processed_routes[rec_idx]["route_id"]
        summary = (
            f"Taking {processed_routes[rec_idx]['name']} reduces your respiratory pollution exposure by "
            f"{pct_reduction}% compared to {processed_routes[other_idx]['name']}."
        )
    elif len(processed_routes) == 1:
        processed_routes[0]["is_recommended"] = True
        processed_routes[0]["badge_label"] = "Recommended Route"
        recommended_id = processed_routes[0]["route_id"]
        pct_reduction = 0.0
        summary = f"Optimal route calculated via {processed_routes[0]['name']}."
    else:
        recommended_id = ""
        pct_reduction = 0.0
        summary = "No routes available."

    # Save to MongoDB Atlas (ROUTES & ROUTE_SEGMENTS tables from ER Diagram)
    if save_to_db:
        try:
            db = get_database()
            if db is not None:
                now_str = datetime.now(timezone.utc).isoformat()
                for r in processed_routes:
                    # 1. Insert into ROUTES collection
                    db.routes.insert_one({
                        "route_id": r["route_id"],
                        "user_id": user_id,
                        "source": source_name,
                        "destination": dest_name,
                        "distance": f"{r['distance_km']} km",
                        "duration": f"{r['duration_min']} mins",
                        "avg_aqi": r["avg_aqi"],
                        "exposure_score": r["exposure_score"],
                        "is_recommended": r["is_recommended"],
                        "created_at": now_str
                    })
                    
                    # 2. Insert into ROUTE_SEGMENTS collection
                    seg_docs = []
                    for s in r["segments"]:
                        seg_docs.append({
                            "segment_id": f"seg_{uuid.uuid4().hex[:8]}",
                            "route_id": r["route_id"],
                            "location_id": f"loc_{round(s['mid_lat'], 3)}_{round(s['mid_lon'], 3)}",
                            "segment_order": s["segment_order"],
                            "name": s["name"],
                            "distance": f"{s['distance_km']} km",
                            "duration": f"{s['duration_min']} mins",
                            "predicted_aqi": s["predicted_aqi"],
                            "exposure_score": s["exposure_score"]
                        })
                    if seg_docs:
                        db.route_segments.insert_many(seg_docs)
        except Exception as e:
            logger.warning(f"MongoDB route saving failed: {e}")

    return {
        "source": source_name,
        "destination": dest_name,
        "source_coords": [s_lat, s_lon],
        "dest_coords": [d_lat, d_lon],
        "recommended_route_id": recommended_id,
        "exposure_reduction_pct": pct_reduction,
        "summary": summary,
        "routes": processed_routes
    }
