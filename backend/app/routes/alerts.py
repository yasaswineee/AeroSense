import os
import sys
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, HTTPException, status

# Ensure root in sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')))

from app.routes.auth import get_current_user
from app.config.db import get_database
from ml.prediction.predict_service import get_lstm_predictions
from app.services.openaq import fetch_openaq_data
from app.services.aqi_calculator import compute_overall_aqi
from app.schemas.alert import AlertResponse, AlertEvaluationResponse, ForecastSummary

router = APIRouter(prefix="/api/alerts", tags=["Personalized Pollution Alerts"])

# In-memory alerts store as fallback if MongoDB connection is unavailable
memory_alerts_db = []

@router.get("/evaluate", response_model=AlertEvaluationResponse)
def evaluate_realtime_alerts(
    lat: Optional[float] = Query(None, description="Optional override latitude"),
    lon: Optional[float] = Query(None, description="Optional override longitude"),
    location_name: Optional[str] = Query(None, description="Optional override location name"),
    current_user: dict = Depends(get_current_user)
):
    """
    Evaluates real-time air quality forecasts against the authenticated user's
    configured alert threshold and health sensitivity profile.
    Automatically generates personalized alerts stored in the database.
    """
    user_id = current_user.get("user_id", "usr_unknown")
    sensitivity = current_user.get("sensitivity", "normal")
    threshold = int(current_user.get("alert_threshold", 100))

    # Resolve location: Query params > User preferred location > RGUKT RK Valley fallback
    target_lat = lat if isinstance(lat, (int, float)) else current_user.get("latitude")
    target_lon = lon if isinstance(lon, (int, float)) else current_user.get("longitude")
    target_name = location_name if (isinstance(location_name, str) and location_name.strip()) else current_user.get("preferred_location_name")

    if target_lat is None or not isinstance(target_lat, (int, float)):
        target_lat = 14.3333
    if target_lon is None or not isinstance(target_lon, (int, float)):
        target_lon = 78.5333
    if not target_name:
        target_name = "RGUKT RK Valley, Kadapa"

    # 1. Fetch live baseline observations
    aq_data = fetch_openaq_data(target_lat, target_lon)
    aqi_result = compute_overall_aqi(
        pm25=aq_data.get("pm25", 0),
        pm10=aq_data.get("pm10", 0),
        no2=aq_data.get("no2", 0),
        so2=aq_data.get("so2", 0),
        co=aq_data.get("co", 0),
        o3=aq_data.get("o3", 0)
    )
    current_aqi = int(aqi_result.get("aqi", 65))

    # 2. Run trained LSTM 24-hour predictive trajectory
    lstm_output = get_lstm_predictions(current_aqi=current_aqi, lat=target_lat, lon=target_lon)
    forecast_24h = lstm_output.get("forecast_24h", [])

    if not forecast_24h:
        forecast_aqis = [current_aqi]
        peak_hour_str = "Now"
        peak_aqi = current_aqi
        min_aqi = current_aqi
        hours_above = 1 if current_aqi > threshold else 0
    else:
        forecast_aqis = [f["predicted_aqi"] for f in forecast_24h]
        max_idx = max(range(len(forecast_aqis)), key=lambda i: forecast_aqis[i])
        peak_aqi = forecast_aqis[max_idx]
        min_aqi = min(forecast_aqis)
        peak_hour_str = forecast_24h[max_idx].get("display_time", "Peak Traffic Hours")
        hours_above = sum(1 for aqi in forecast_aqis if aqi > threshold)

    now_iso = datetime.now(timezone.utc).isoformat()
    expires_iso = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()

    db = None
    try:
        db = get_database()
    except Exception:
        pass

    # 3. Check if threshold is breached in the 24h window
    if peak_aqi > threshold:
        breach = peak_aqi - threshold
        
        # Calculate severity
        if peak_aqi >= 200 or breach >= 80:
            severity = "Critical"
        elif peak_aqi >= 140 or breach >= 30:
            severity = "Warning"
        else:
            severity = "Moderate"

        # Formulate tailored health advisory
        if sensitivity == "asthma_respiratory":
            advisory = (
                f"Elevated Respiratory Risk: LSTM forecast indicates AQI reaching {peak_aqi} ({severity}) "
                f"around {peak_hour_str}, breaching your personal threshold of {threshold} by +{breach}. "
                f"High risk of airway irritation. Keep emergency inhalers accessible, seal windows, and run indoor air filtration."
            )
        elif sensitivity == "sensitive":
            advisory = (
                f"Sensitive Group Health Alert: Predicted AQI of {peak_aqi} around {peak_hour_str} exceeds "
                f"your safety limit of {threshold}. Elderly individuals and children should avoid prolonged outdoor exposure "
                f"and reschedule morning/evening exercises to cleaner hours."
            )
        else:
            advisory = (
                f"Pollution Alert: Air quality is projected to peak at AQI {peak_aqi} around {peak_hour_str}, "
                f"surpassing your alert threshold of {threshold}. Consider wearing an N95 respirator during commute hours "
                f"and minimize strenuous outdoor exertion."
            )

        alert_id = f"alt_{uuid.uuid4().hex[:10]}"
        alert_doc = {
            "alert_id": alert_id,
            "user_id": user_id,
            "location": target_name,
            "latitude": target_lat,
            "longitude": target_lon,
            "predicted_aqi": peak_aqi,
            "threshold_breached": threshold,
            "breach_magnitude": breach,
            "severity": severity,
            "peak_hour": peak_hour_str,
            "advisory": advisory,
            "status": "active",
            "timestamp": now_iso,
            "created_at": now_iso,
            "expires_at": expires_iso
        }

        # Save to MongoDB Atlas / in-memory store
        if db is not None:
            try:
                # Dismiss previous active alerts for this user at this location to keep it fresh
                db.alerts.update_many(
                    {"user_id": user_id, "location": target_name, "status": "active"},
                    {"$set": {"status": "superseded"}}
                )
                db.alerts.insert_one(dict(alert_doc))
            except Exception as e:
                print(f"[MONGODB ALERTS ERROR] Failed to save alert: {e}")
                # Fallback to local memory
                for a in memory_alerts_db:
                    if a["user_id"] == user_id and a["location"] == target_name and a["status"] == "active":
                        a["status"] = "superseded"
                memory_alerts_db.append(alert_doc)
        else:
            for a in memory_alerts_db:
                if a["user_id"] == user_id and a["location"] == target_name and a["status"] == "active":
                    a["status"] = "superseded"
            memory_alerts_db.append(alert_doc)

    # 4. Fetch all active alerts for this user
    active_alerts = []
    historical_count = 0
    if db is not None:
        try:
            active_cursor = db.alerts.find({"user_id": user_id, "status": "active"}).sort("created_at", -1)
            for doc in active_cursor:
                doc.pop("_id", None)
                active_alerts.append(AlertResponse(**doc))
            historical_count = db.alerts.count_documents({"user_id": user_id})
        except Exception:
            active_alerts = [AlertResponse(**a) for a in memory_alerts_db if a["user_id"] == user_id and a["status"] == "active"]
            historical_count = len([a for a in memory_alerts_db if a["user_id"] == user_id])
    else:
        active_alerts = [AlertResponse(**a) for a in memory_alerts_db if a["user_id"] == user_id and a["status"] == "active"]
        historical_count = len([a for a in memory_alerts_db if a["user_id"] == user_id])

    summary = ForecastSummary(
        current_aqi=current_aqi,
        min_aqi=min_aqi,
        max_aqi=peak_aqi,
        peak_time=peak_hour_str,
        hours_above_threshold=hours_above
    )

    if peak_aqi > threshold or len(active_alerts) > 0:
        return AlertEvaluationResponse(
            status="alert_triggered",
            user_id=user_id,
            sensitivity=sensitivity,
            alert_threshold=threshold,
            location_name=target_name,
            latitude=target_lat,
            longitude=target_lon,
            forecast_summary=summary,
            active_alerts=active_alerts,
            historical_count=historical_count,
            all_clear_message=None
        )
    else:
        all_clear_msg = (
            f"Air quality at {target_name} is forecasted to stay within safe bounds over the next 24 hours. "
            f"Projected peak AQI is {peak_aqi}, safely below your configured threshold of {threshold} AQI."
        )
        return AlertEvaluationResponse(
            status="all_clear",
            user_id=user_id,
            sensitivity=sensitivity,
            alert_threshold=threshold,
            location_name=target_name,
            latitude=target_lat,
            longitude=target_lon,
            forecast_summary=summary,
            active_alerts=[],
            historical_count=historical_count,
            all_clear_message=all_clear_msg
        )

@router.put("/{alert_id}/dismiss")
def dismiss_alert(alert_id: str, current_user: dict = Depends(get_current_user)):
    """
    Marks an alert as dismissed for the authenticated user.
    """
    user_id = current_user.get("user_id")
    dismissed = False

    try:
        db = get_database()
        if db is not None:
            res = db.alerts.update_one(
                {"alert_id": alert_id, "user_id": user_id},
                {"$set": {"status": "dismissed", "dismissed_at": datetime.now(timezone.utc).isoformat()}}
            )
            if res.modified_count > 0 or res.matched_count > 0:
                dismissed = True
    except Exception:
        pass

    for a in memory_alerts_db:
        if a["alert_id"] == alert_id and a["user_id"] == user_id:
            a["status"] = "dismissed"
            dismissed = True

    if not dismissed:
        raise HTTPException(status_code=404, detail="Alert not found or already dismissed.")

    return {"status": "success", "message": f"Alert {alert_id} dismissed."}

@router.get("/history")
def get_alert_history(current_user: dict = Depends(get_current_user)):
    """
    Returns full alert history for the authenticated user.
    """
    user_id = current_user.get("user_id")
    history = []

    try:
        db = get_database()
        if db is not None:
            cursor = db.alerts.find({"user_id": user_id}).sort("created_at", -1).limit(50)
            for doc in cursor:
                doc.pop("_id", None)
                history.append(doc)
            return {"total": len(history), "alerts": history}
    except Exception:
        pass

    user_alerts = [a for a in memory_alerts_db if a["user_id"] == user_id]
    return {"total": len(user_alerts), "alerts": user_alerts}
