from fastapi import APIRouter, HTTPException, Depends, Header, status
from typing import Optional
from datetime import datetime, timezone
import uuid
import os
import json
from app.config.db import get_database
from app.schemas.user import UserRegister, UserLogin, TokenResponse, UserProfileResponse, UserUpdatePreferences
from app.utils.auth import hash_password, verify_password, create_access_token, decode_access_token

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

# Persistent local fallback store so server reboots never wipe users
USERS_FILE = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../data/users_store.json'))
os.makedirs(os.path.dirname(USERS_FILE), exist_ok=True)

def load_local_users():
    if os.path.exists(USERS_FILE):
        try:
            with open(USERS_FILE, 'r') as f:
                return json.load(f)
        except Exception:
            return {}
    return {}

def save_local_users(store):
    try:
        clean_store = {}
        for k, v in store.items():
            if isinstance(v, dict):
                doc_copy = dict(v)
                doc_copy.pop("_id", None)
                clean_store[k] = doc_copy
            else:
                clean_store[k] = v
        with open(USERS_FILE, 'w') as f:
            json.dump(clean_store, f, indent=2)
    except Exception:
        pass

memory_users_db = load_local_users()

def get_current_user(authorization: str = Header(...)):
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header format")
    token = authorization.split(" ")[1]
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    user = None
    try:
        db = get_database()
        if db is not None:
            user = db.users.find_one({"$or": [{"user_id": payload["sub"]}, {"email": payload.get("email")}]})
            if user:
                user = dict(user)
                user.pop("_id", None)
    except Exception:
        pass
    
    if not user:
        user = memory_users_db.get(payload["sub"]) or memory_users_db.get(payload.get("email"))

    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

def get_optional_current_user(authorization: Optional[str] = Header(None)) -> Optional[dict]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        token = authorization.split(" ")[1]
        payload = decode_access_token(token)
        if not payload or "sub" not in payload:
            return None
        db = get_database()
        if db is not None:
            user = db.users.find_one({"$or": [{"user_id": payload["sub"]}, {"email": payload.get("email")}]})
            if user:
                user = dict(user)
                user.pop("_id", None)
                return user
        return memory_users_db.get(payload["sub"]) or memory_users_db.get(payload.get("email"))
    except Exception:
        return None


@router.post("/register", response_model=TokenResponse)
def register_user(user_data: UserRegister):
    user_email = user_data.email.strip().lower()

    # 1. Prevent duplicate email in local persistent store
    if user_email in memory_users_db:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This email address is already registered. Please log in instead."
        )

    # 2. Prevent duplicate email in MongoDB if reachable
    try:
        db = get_database()
        if db is not None:
            existing = db.users.find_one({"email": user_email})
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This email address is already registered. Please log in instead."
                )
    except HTTPException:
        raise
    except Exception:
        pass

    user_id = f"usr_{uuid.uuid4().hex[:12]}"
    hashed_pwd = hash_password(user_data.password)
    now_iso = datetime.now(timezone.utc).isoformat()

    user_doc = {
        "user_id": user_id,
        "name": user_data.name,
        "email": user_email,
        "password": hashed_pwd,
        "role": "user",
        "sensitivity": user_data.sensitivity or "normal",
        "alert_threshold": user_data.alert_threshold or 100,
        "preferred_location_name": user_data.preferred_location_name or "RGUKT RK Valley, Kadapa",
        "latitude": user_data.latitude if user_data.latitude is not None else 14.3333,
        "longitude": user_data.longitude if user_data.longitude is not None else 78.5333,
        "created_at": now_iso,
        "updated_at": now_iso
    }

    try:
        db = get_database()
        if db is not None:
            doc_to_insert = dict(user_doc)
            db.users.insert_one(doc_to_insert)
    except Exception:
        pass

    # Backup in persistent local store
    memory_users_db[user_id] = user_doc
    memory_users_db[user_email] = user_doc
    save_local_users(memory_users_db)

    token = create_access_token({"sub": user_id, "email": user_doc["email"], "role": user_doc["role"]})
    user_info = {
        "user_id": user_id,
        "name": user_doc["name"],
        "email": user_doc["email"],
        "role": user_doc["role"],
        "sensitivity": user_doc["sensitivity"],
        "alert_threshold": user_doc["alert_threshold"],
        "preferred_location_name": user_doc["preferred_location_name"],
        "latitude": user_doc["latitude"],
        "longitude": user_doc["longitude"]
    }
    return {"access_token": token, "token_type": "bearer", "user": user_info}

@router.post("/login", response_model=TokenResponse)
def login_user(credentials: UserLogin):
    email_clean = credentials.email.lower()
    user = None
    try:
        db = get_database()
        user = db.users.find_one({"email": email_clean})
    except Exception:
        pass

    if not user:
        user = memory_users_db.get(email_clean)

    if not user or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token({"sub": user["user_id"], "email": user["email"], "role": user.get("role", "user")})
    user_info = {
        "user_id": user["user_id"],
        "name": user["name"],
        "email": user["email"],
        "role": user.get("role", "user"),
        "sensitivity": user.get("sensitivity", "normal"),
        "alert_threshold": user.get("alert_threshold", 100),
        "preferred_location_name": user.get("preferred_location_name", "RGUKT RK Valley, Kadapa"),
        "latitude": user.get("latitude", 14.3333),
        "longitude": user.get("longitude", 78.5333)
    }
    return {"access_token": token, "token_type": "bearer", "user": user_info}

@router.get("/me", response_model=UserProfileResponse)
def get_user_profile(current_user: dict = Depends(get_current_user)):
    return {
        "user_id": current_user["user_id"],
        "name": current_user["name"],
        "email": current_user["email"],
        "role": current_user.get("role", "user"),
        "sensitivity": current_user.get("sensitivity", "normal"),
        "alert_threshold": current_user.get("alert_threshold", 100),
        "preferred_location_name": current_user.get("preferred_location_name", "RGUKT RK Valley, Kadapa"),
        "latitude": current_user.get("latitude", 14.3333),
        "longitude": current_user.get("longitude", 78.5333),
        "created_at": current_user.get("created_at", "")
    }

@router.put("/preferences")
def update_user_preferences(prefs: UserUpdatePreferences, current_user: dict = Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    update_data = {"updated_at": now_iso}
    if prefs.sensitivity is not None:
        update_data["sensitivity"] = prefs.sensitivity
    if prefs.alert_threshold is not None:
        update_data["alert_threshold"] = prefs.alert_threshold
    if prefs.preferred_location_name is not None:
        update_data["preferred_location_name"] = prefs.preferred_location_name
    if prefs.latitude is not None:
        update_data["latitude"] = prefs.latitude
    if prefs.longitude is not None:
        update_data["longitude"] = prefs.longitude

    if update_data:
        current_user.update(update_data)
        memory_users_db[current_user["user_id"]] = current_user
        memory_users_db[current_user["email"]] = current_user
        save_local_users(memory_users_db)
        try:
            db = get_database()
            if db is not None:
                res = db.users.update_one(
                    {"$or": [{"user_id": current_user["user_id"]}, {"email": current_user["email"]}]},
                    {"$set": update_data}
                )
                print(f"[MONGODB ATLAS] Preferences saved for {current_user['email']}: {update_data} (matched={res.matched_count}, modified={res.modified_count})")
        except Exception as e:
            print(f"[MONGODB ATLAS ERROR] Failed to save preferences: {e}")

    return {"message": "Preferences updated successfully", "updated": update_data}

