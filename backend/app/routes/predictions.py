import os
import sys
from typing import Optional

# Ensure project root is in Python sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')))

from fastapi import APIRouter, Query
from ml.prediction.predict_service import get_lstm_predictions
from app.services.openaq import fetch_openaq_data
from app.services.aqi_calculator import compute_overall_aqi

router = APIRouter(prefix="/api/predictions", tags=["LSTM Predictions"])

@router.get("/forecast")
def get_aqi_forecast(
    lat: float = Query(28.6139, description="Latitude"),
    lon: float = Query(77.2090, description="Longitude"),
    current_aqi: Optional[int] = Query(None, description="Current AQI baseline")
):
    station_name = "Live Monitoring Station"
    if current_aqi is None or current_aqi <= 0:
        aq_data = fetch_openaq_data(lat, lon)
        aqi_result = compute_overall_aqi(
            pm25=aq_data.get("pm25", 0),
            pm10=aq_data.get("pm10", 0),
            no2=aq_data.get("no2", 0),
            so2=aq_data.get("so2", 0),
            co=aq_data.get("co", 0),
            o3=aq_data.get("o3", 0)
        )
        current_aqi = int(aqi_result.get("aqi", 250))
        station_name = aq_data.get("location_name", "Live Monitoring Station")

    prediction_result = get_lstm_predictions(current_aqi=current_aqi, lat=lat, lon=lon)
    prediction_result["station_name"] = station_name
    return prediction_result

@router.get("/metrics")
def get_model_evaluation_metrics():
    prediction_result = get_lstm_predictions()
    return {
        "status": "trained",
        "model_name": prediction_result["metrics"]["model_name"],
        "architecture": prediction_result["metrics"]["architecture"],
        "evaluation_metrics": {
            "MAE": prediction_result["metrics"]["mae"],
            "RMSE": prediction_result["metrics"]["rmse"],
            "R2_Score": prediction_result["metrics"]["r2"]
        },
        "features": prediction_result["metrics"]["features_used"]
    }
