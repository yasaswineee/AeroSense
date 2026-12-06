# AeroSense — Air Quality Monitoring, Prediction & Health-Aware Routing System

AeroSense is a full-stack environmental intelligence web application built to monitor real-time air pollution, forecast upcoming air quality trends, map spatial pollution variations, and recommend cleaner commute routes tailored to individual health sensitivities.

---

## Key Features

- **Real-Time Telemetry & CPCB AQI Engine:** Ingests live pollutant concentrations (`PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `O3`) and ambient weather metrics via OpenAQ v3 ground stations and OpenWeatherMap APIs (with automatic fallback), computing official **Indian National AQI (CPCB)** sub-indices.
- **24-Hour AQI Forecasting (LSTM):** Integrates a recurrent **Long Short-Term Memory (LSTM)** model trained on 2,009 daily CPCB records (`14-day` sliding lookback window, achieving **R² = 0.8981**, **MAE = 27.08**, **RMSE = 35.20**) combined with diurnal curve projection to forecast hourly AQI 24 hours ahead.
- **Spatial GIS Pollution Mapping (IDW):** Uses **Inverse Distance Weighting (IDW)** interpolation to turn dispersed monitoring station readings into a continuous **7×7 heatmap surface** and supports click-to-interpolate AQI lookup at any coordinate.
- **Exposure-Aware Route Optimization:** Connects with the **Open Source Routing Machine (OSRM)** and OpenStreetMap Nominatim to evaluate candidate routes, compute segment-level cumulative exposure (`∑ AQI × duration`), and highlight cleaner detour paths.
- **Personalized Clinical Alerts:** Supports **JWT-authenticated user profiles** (`Normal`, `Sensitive`, `Asthma/Respiratory`) with custom AQI thresholds and tailored health advisories persisted in **MongoDB Atlas**.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend Layer (React + Vite + Tailwind CSS)"]
        UI1["Dashboard & Telemetry"]
        UI2["24h LSTM Forecast View"]
        UI3["Spatial GIS Heatmap (Leaflet)"]
        UI4["Route Exposure Analyzer"]
        UI5["Alerts & Profile Settings"]
    end

    subgraph API["Backend Layer (Python + FastAPI + Uvicorn)"]
        Auth["Auth & User Preferences (/api/auth)"]
        Env["CPCB AQI & Spatial IDW (/api/environmental)"]
        Pred["LSTM Forecast Service (/api/predictions)"]
        Route["Route Exposure Optimizer (/api/routes)"]
        Alert["Clinical Alert Engine (/api/alerts)"]
    end

    subgraph Data["Persistence & ML Artifacts"]
        Mongo[("MongoDB Atlas\n(air_quality_db)")]
        Model["Trained LSTM Artifact\n(lstm_aqi_model.pkl)"]
    end

    subgraph External["External Data & Routing Services"]
        OpenAQ["OpenAQ v3 Ground Stations"]
        OpenWeather["OpenWeatherMap API"]
        OSRM["OSRM Public Routing & Nominatim"]
    end

    Client <-->|"REST JSON + JWT"| API
    Auth <--> Mongo
    Env --> Mongo
    Route --> Mongo
    Alert <--> Mongo
    Pred --> Model
    Env <--> OpenAQ
    Env <--> OpenWeather
    Route <--> OSRM
```

---

## Core Flowcharts

### 1. LSTM Model Training & Forecasting Pipeline

```mermaid
flowchart LR
    A["CPCB Dataset\n(india_city_day_aqi.csv)"] --> B["Filter 2,009 Daily\nDelhi Records"]
    B --> C["Impute Sensor Gaps\n(Forward + Backward Fill)"]
    C --> D["MinMax Scaling\n[0, 1] Range"]
    D --> E["14-Day Sliding\nSequence Window"]
    E --> F["80/20 Chronological\nTrain-Test Split"]
    F --> G["Recurrent LSTM Loop\n(32 Hidden Units + Linear Fit)"]
    G --> H["Saved Model Artifact\n(R² = 0.8981, MAE = 27.08)"]
    H --> I["FastAPI /forecast\n(24h Diurnal Trajectory)"]
```

### 2. Health-Aware Route Optimization Flow

```mermaid
flowchart TD
    S["User Enters Origin & Destination"] --> G["Geocode Coordinates via Nominatim"]
    G --> O["Query OSRM for Candidate Driving Routes"]
    O --> D["Split Each Route Polyline into Segments"]
    D --> M["Interpolate Segment Midpoint AQI (IDW)"]
    M --> E["Compute Route Exposure Score:\nE = Sum(Segment AQI × Segment Duration)"]
    E --> C["Compare Routes & Highlight Cleanest Path"]
    C --> R["Display Map Polylines, % Exposure Saved & Advisories"]
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React.js, Vite, Tailwind CSS, Leaflet, React-Leaflet, Recharts, Lucide Icons, Axios |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic, PyJWT, Bcrypt |
| **Machine Learning** | NumPy, Pandas, Custom Recurrent LSTM + MinMaxScaler (`ml/`) |
| **Database** | MongoDB Atlas (`air_quality_db`) with local JSON fallback for user state |
| **External APIs** | OpenAQ v3, OpenWeatherMap, OpenStreetMap Nominatim, OSRM |

---

## Project Structure

```text
AeroSense/
├── backend/
│   ├── app/
│   │   ├── config/          # Settings & MongoDB Atlas connection
│   │   ├── routes/          # FastAPI endpoints (auth, environmental, predictions, routes, alerts)
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── services/        # CPCB calculator, OpenAQ, OpenWeather, IDW spatial & OSRM optimizer
│   │   ├── utils/           # Password hashing & JWT token utilities
│   │   └── main.py          # FastAPI app entrypoint
│   ├── .env.example         # Environment variable template
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── components/      # AppShell layout & navigation
│   │   ├── context/         # AuthContext state management
│   │   ├── pages/           # Dashboard, Predictions, PollutionMap, RouteAnalysis, Alerts, Settings
│   │   └── services/        # Axios API client & location helpers
│   ├── package.json
│   └── vite.config.js
├── ml/
│   ├── data/                # CPCB historical air quality CSV datasets
│   ├── models/              # Trained model artifact (lstm_aqi_model.pkl)
│   ├── prediction/          # Inference & 24h forecast service
│   ├── preprocessing/       # MinMaxScaler & dataset generator
│   └── training/            # LSTM training script (train_lstm.py)
└── .gitignore
```

---

## API Endpoints Overview

| Module | Method | Endpoint | Description |
| :--- | :---: | :--- | :--- |
| **Health** | `GET` | `/api/health` | API & MongoDB Atlas connection status |
| **Auth** | `POST` | `/api/auth/register` | Register user with clinical profile & base coordinates |
| **Auth** | `POST` | `/api/auth/login` | Authenticate user and return JWT bearer token |
| **Auth** | `GET` / `PUT` | `/api/auth/me`, `/api/auth/preferences` | Fetch or update user health sensitivity & threshold |
| **Telemetry** | `GET` | `/api/environmental/current` | Live pollutants, weather & CPCB AQI breakdown |
| **Spatial GIS** | `GET` | `/api/environmental/spatial/stations` | Active monitoring stations & 7×7 IDW heatmap grid |
| **Spatial GIS** | `POST` | `/api/environmental/spatial/interpolate` | On-demand IDW AQI estimation at clicked coordinates |
| **Forecast** | `GET` | `/api/predictions/forecast` | 24-hour hourly AQI forecast & model metrics |
| **Routing** | `POST` / `GET` | `/api/routes/optimize` | Compare candidate routes by AQI exposure score |
| **Alerts** | `GET` | `/api/alerts/evaluate` | Evaluate forecast breaches against user profile |

---

## Local Setup & Installation

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm
- MongoDB Atlas connection string (or local MongoDB instance)

### 1. Clone the Repository
```bash
git clone https://github.com/yasaswineee/AeroSense.git
cd AeroSense
```

### 2. Backend Setup
```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create your `.env` file from the template and add your credentials:
```bash
cp .env.example .env
```

*(Optional)* Retrain the LSTM model:
```bash
python ../ml/training/train_lstm.py
```

Start the FastAPI backend:
```bash
uvicorn app.main:app --reload --port 8000
```
- API Docs (Swagger UI): `http://127.0.0.1:8000/docs`

### 3. Frontend Setup
Open a new terminal in the project root:
```bash
cd frontend
npm install
npm run dev
```
- Web App: `http://localhost:5173`

---

## Author

**M. Yasaswine** (ID: R200055)  
Department of Computer Science and Engineering  
Rajiv Gandhi University of Knowledge Technologies (RGUKT), RK Valley
