from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6)
    sensitivity: Optional[str] = "normal"  # normal, sensitive, asthma_respiratory
    alert_threshold: Optional[int] = 100
    preferred_location_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict

class UserProfileResponse(BaseModel):
    user_id: str
    name: str
    email: EmailStr
    role: str = "user"
    sensitivity: str = "normal"
    alert_threshold: int = 100
    preferred_location_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    created_at: str

class UserUpdatePreferences(BaseModel):
    sensitivity: Optional[str] = None
    alert_threshold: Optional[int] = None
    preferred_location_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
