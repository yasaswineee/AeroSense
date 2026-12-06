import certifi
from pymongo import MongoClient
from pymongo.database import Database
import logging
from app.config.settings import settings

logger = logging.getLogger("aerosense.db")

_client: MongoClient = None
_db: Database = None

def get_database() -> Database:
    global _client, _db
    if _db is None:
        try:
            _client = MongoClient(
                settings.MONGODB_URL,
                tlsCAFile=certifi.where(),
                serverSelectionTimeoutMS=5000
            )
            _db = _client[settings.DB_NAME]
        except Exception as e:
            logger.warning(f"MongoDB client init exception: {e}")
            _client = None
            _db = None
    return _db

def check_db_connection() -> dict:
    try:
        temp_client = MongoClient(
            settings.MONGODB_URL,
            tlsCAFile=certifi.where(),
            serverSelectionTimeoutMS=3000
        )
        temp_client.admin.command('ping')
        return {"status": "connected", "database": settings.DB_NAME}
    except Exception as e:
        return {"status": "disconnected", "error": f"MongoDB Atlas URL not yet configured or disconnected: {e}", "database": settings.DB_NAME}
