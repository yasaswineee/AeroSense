from pydantic import BaseModel, Field
from typing import Optional, List, Any

class RouteOptimizeRequest(BaseModel):
    source: str = Field(..., description="Source location name or address")
    destination: str = Field(..., description="Destination location name or address")
    source_lat: Optional[float] = None
    source_lon: Optional[float] = None
    dest_lat: Optional[float] = None
    dest_lon: Optional[float] = None
    save: Optional[bool] = True

class SegmentItem(BaseModel):
    segment_order: int
    name: str
    distance_km: float
    duration_min: float
    predicted_aqi: int
    aqi_category: str
    exposure_score: float
    mid_lat: float
    mid_lon: float

class RouteOption(BaseModel):
    route_id: str
    name: str
    distance_km: float
    duration_min: float
    avg_aqi: int
    aqi_category: str
    exposure_score: float
    normalized_index: int
    is_recommended: bool
    badge_label: str
    coordinates: List[List[float]]  # List of [lat, lon] for Leaflet
    segments: List[SegmentItem]

class RouteOptimizeResponse(BaseModel):
    source: str
    destination: str
    source_coords: List[float]
    dest_coords: List[float]
    recommended_route_id: str
    exposure_reduction_pct: float
    summary: str
    routes: List[RouteOption]
