from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config.db import check_db_connection
from app.routes.auth import router as auth_router
from app.routes.environmental import router as environmental_router
from app.routes.predictions import router as predictions_router
from app.routes.routing import router as routing_router
from app.routes.alerts import router as alerts_router

app = FastAPI(
    title="AeroSense Air Quality API",
    description="AI-Based Air Quality Prediction & Pollution-Aware Route Optimization System",
    version="1.0.0"
)

# CORS configuration for React frontend (Vite default: http://localhost:5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(environmental_router)
app.include_router(predictions_router)
app.include_router(routing_router)
app.include_router(alerts_router)

@app.get("/api/health")
def health_check():
    db_status = check_db_connection()
    return {
        "status": "online",
        "service": "AeroSense Environmental Intelligence API",
        "version": "1.0.0",
        "database": db_status
    }

@app.get("/")
def root():
    return {
        "message": "Welcome to AeroSense Air Quality API. Visit /docs for OpenAPI documentation.",
        "health": "/api/health"
    }
