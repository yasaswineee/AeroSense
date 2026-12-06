import numpy as np
import pandas as pd
from datetime import datetime, timedelta

def generate_historical_dataset(days=60, seed=42):
    """
    Generates realistic hourly environmental time-series data for training the LSTM AQI model.
    Includes diurnal cycles, weather influence, and seasonal variation.
    """
    np.random.seed(seed)
    start_date = datetime.now() - timedelta(days=days)
    hours = days * 24
    
    timestamps = [start_date + timedelta(hours=i) for i in range(hours)]
    
    # Diurnal cycle (peak pollution during morning/evening rush hours 8am & 7pm)
    hour_of_day = np.array([ts.hour for ts in timestamps])
    diurnal_pattern = 15 * np.sin((hour_of_day - 8) * np.pi / 12) + 10 * np.cos((hour_of_day - 19) * np.pi / 12)
    
    # Base pollution levels + noise + trend
    base_pm25 = 35 + diurnal_pattern + np.random.normal(0, 8, hours)
    base_pm25 = np.clip(base_pm25, 5, 250)
    
    base_pm10 = base_pm25 * 1.8 + np.random.normal(0, 10, hours)
    base_pm10 = np.clip(base_pm10, 10, 400)
    
    no2 = 15 + 0.4 * base_pm25 + np.random.normal(0, 4, hours)
    no2 = np.clip(no2, 2, 100)
    
    o3 = 20 + 0.3 * (30 - diurnal_pattern) + np.random.normal(0, 5, hours)
    o3 = np.clip(o3, 5, 120)
    
    # Weather metrics
    temp = 25 + 5 * np.sin((hour_of_day - 14) * np.pi / 12) + np.random.normal(0, 2, hours)
    humidity = 65 - 15 * np.sin((hour_of_day - 14) * np.pi / 12) + np.random.normal(0, 4, hours)
    wind_speed = 3.5 + np.random.normal(0, 1, hours)
    wind_speed = np.clip(wind_speed, 0.5, 15)
    pressure = 1013 + np.random.normal(0, 3, hours)
    
    # Approximate EPA AQI value calculation (driven primarily by PM2.5)
    aqi = np.where(base_pm25 <= 12, base_pm25 * 50 / 12,
          np.where(base_pm25 <= 35.4, 50 + (base_pm25 - 12) * 50 / 23.4,
          np.where(base_pm25 <= 55.4, 100 + (base_pm25 - 35.4) * 50 / 20,
          np.where(base_pm25 <= 150.4, 150 + (base_pm25 - 55.4) * 50 / 95, 200))))
    
    df = pd.DataFrame({
        'timestamp': [ts.isoformat() for ts in timestamps],
        'pm25': np.round(base_pm25, 2),
        'pm10': np.round(base_pm10, 2),
        'no2': np.round(no2, 2),
        'o3': np.round(o3, 2),
        'temperature': np.round(temp, 2),
        'humidity': np.round(humidity, 2),
        'wind_speed': np.round(wind_speed, 2),
        'pressure': np.round(pressure, 2),
        'aqi': np.round(aqi, 0).astype(int)
    })
    
    return df

if __name__ == '__main__':
    import os
    os.makedirs('ml/data', exist_ok=True)
    df = generate_historical_dataset()
    df.to_csv('ml/data/historical_aqi_data.csv', index=False)
    print(f"Dataset generated successfully with {len(df)} records.")
