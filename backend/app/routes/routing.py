from fastapi import APIRouter, Query, Depends, Request
from typing import Optional
from app.schemas.route import RouteOptimizeRequest, RouteOptimizeResponse
from app.services.route_optimizer import geocode_location, optimize_routes
from app.config.db import get_database
from app.routes.auth import get_optional_current_user

router = APIRouter(prefix="/api/routes", tags=["Route Optimization"])

@router.post("/optimize", response_model=RouteOptimizeResponse)
def post_optimize_routes(
    payload: RouteOptimizeRequest,
    current_user: Optional[dict] = Depends(get_optional_current_user)
):
    """
    Calculates alternative routes between source and destination using OpenStreetMap & OSRM,
    computes segment-level AQI exposure, and returns the recommended pollution-minimized route.
    """
    s_lat = payload.source_lat
    s_lon = payload.source_lon
    if s_lat is None or s_lon is None:
        src_geo = geocode_location(payload.source)
        s_lat = src_geo["lat"]
        s_lon = src_geo["lon"]
        source_display = src_geo["name"]
    else:
        source_display = payload.source

    d_lat = payload.dest_lat
    d_lon = payload.dest_lon
    if d_lat is None or d_lon is None:
        dst_geo = geocode_location(payload.destination)
        d_lat = dst_geo["lat"]
        d_lon = dst_geo["lon"]
        dest_display = dst_geo["name"]
    else:
        dest_display = payload.destination

    user_id = current_user.get("user_id") if current_user else "anonymous"

    return optimize_routes(
        source_name=source_display,
        dest_name=dest_display,
        s_lat=s_lat,
        s_lon=s_lon,
        d_lat=d_lat,
        d_lon=d_lon,
        user_id=user_id,
        save_to_db=payload.save
    )

@router.get("/optimize", response_model=RouteOptimizeResponse)
def get_optimize_routes(
    source: str = Query(..., description="Origin location"),
    destination: str = Query(..., description="Destination location"),
    s_lat: Optional[float] = Query(None),
    s_lon: Optional[float] = Query(None),
    d_lat: Optional[float] = Query(None),
    d_lon: Optional[float] = Query(None),
    save: bool = Query(True),
    current_user: Optional[dict] = Depends(get_optional_current_user)
):
    """
    GET version for quick URL-based query or browser inspection.
    """
    if s_lat is None or s_lon is None:
        src_geo = geocode_location(source)
        s_lat = src_geo["lat"]
        s_lon = src_geo["lon"]
        source_display = src_geo["name"]
    else:
        source_display = source

    if d_lat is None or d_lon is None:
        dst_geo = geocode_location(destination)
        d_lat = dst_geo["lat"]
        d_lon = dst_geo["lon"]
        dest_display = dst_geo["name"]
    else:
        dest_display = destination

    user_id = current_user.get("user_id") if current_user else "anonymous"

    return optimize_routes(
        source_name=source_display,
        dest_name=dest_display,
        s_lat=s_lat,
        s_lon=s_lon,
        d_lat=d_lat,
        d_lon=d_lon,
        user_id=user_id,
        save_to_db=save
    )

@router.get("/history")
def get_route_history(
    limit: int = Query(10, le=50),
    current_user: Optional[dict] = Depends(get_optional_current_user)
):
    """
    Retrieves previously evaluated routes from MongoDB Atlas.
    """
    try:
        db = get_database()
        if db is not None:
            query = {}
            if current_user and current_user.get("user_id") != "anonymous":
                query["user_id"] = current_user.get("user_id")
            routes = list(db.routes.find(query, {"_id": 0}).sort("created_at", -1).limit(limit))
            return {"count": len(routes), "routes": routes}
    except Exception:
        pass
    return {"count": 0, "routes": []}
