from pydantic import BaseModel
from typing import Optional, List

class AlertResponse(BaseModel):
    alert_id: str
    user_id: str
    location: str
    latitude: float
    longitude: float
    predicted_aqi: int
    threshold_breached: int
    breach_magnitude: int
    severity: str  # Critical, Warning, Moderate
    peak_hour: str
    advisory: str
    status: str  # active, dismissed
    created_at: str
    expires_at: Optional[str] = None

class ForecastSummary(BaseModel):
    current_aqi: int
    min_aqi: int
    max_aqi: int
    peak_time: str
    hours_above_threshold: int

class AlertEvaluationResponse(BaseModel):
    status: str  # "alert_triggered" | "all_clear"
    user_id: str
    sensitivity: str
    alert_threshold: int
    location_name: str
    latitude: float
    longitude: float
    forecast_summary: ForecastSummary
    active_alerts: List[AlertResponse]
    historical_count: int
    all_clear_message: Optional[str] = None
