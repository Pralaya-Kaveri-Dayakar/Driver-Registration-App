"""MongoDB connection manager, collection accessors, index creation, and admin seeding."""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import certifi
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database

from app.config.settings import get_settings

logger = logging.getLogger(__name__)

COLLECTION_NAMES = (
    "users",
    "drivers",
    "otp_verifications",
    "kyc_documents",
    "driving_licenses",
    "vehicles",
    "bank_details",
    "work_preferences",
    "admin_reviews",
)


class MongoDBManager:
    """Manages PyMongo client and database lifecycle."""

    client: Optional[MongoClient] = None
    db: Optional[Database] = None


db_manager = MongoDBManager()


def connect_to_mongo(uri: Optional[str] = None, db_name: Optional[str] = None) -> Database:
    """Initialize MongoDB connection, verify ping, ensure indexes, and seed default admin."""
    settings = get_settings()
    mongo_uri = uri or settings.MONGODB_URI
    database_name = db_name or settings.MONGODB_DB_NAME

    client_kwargs: Dict[str, Any] = {"serverSelectionTimeoutMS": 5000}
    lower_uri = mongo_uri.lower()
    if lower_uri.startswith("mongodb+srv://") or "ssl=true" in lower_uri or "tls=true" in lower_uri:
        client_kwargs["tlsCAFile"] = certifi.where()

    db_manager.client = MongoClient(mongo_uri, **client_kwargs)
    db_manager.client.admin.command("ping")
    db_manager.db = db_manager.client[database_name]

    ensure_indexes(db_manager.db)
    seed_default_admin(db_manager.db)
    logger.info("Connected to MongoDB database: %s", database_name)
    return db_manager.db


def close_mongo_connection() -> None:
    """Close the active MongoDB client connection."""
    if db_manager.client is not None:
        db_manager.client.close()
        db_manager.client = None
        db_manager.db = None
        logger.info("MongoDB connection closed")


def get_database() -> Database:
    """Return the active MongoDB Database instance, connecting lazily if needed."""
    if db_manager.db is None:
        return connect_to_mongo()
    return db_manager.db


def get_collection(name: str) -> Collection:
    """Return a validated MongoDB collection."""
    if name not in COLLECTION_NAMES:
        raise ValueError(f"Unknown collection name: {name}")
    return get_database()[name]


def ensure_indexes(db: Database) -> None:
    """Create indexes across all 9 collections for uniqueness and query performance."""
    # 1. users
    db["users"].create_index([("mobile_number", ASCENDING)], unique=True, sparse=True, name="uq_users_mobile")
    db["users"].create_index([("email", ASCENDING)], unique=True, sparse=True, name="uq_users_email")
    db["users"].create_index([("role", ASCENDING)], name="idx_users_role")

    # 2. drivers
    db["drivers"].create_index([("driver_id", ASCENDING)], unique=True, name="uq_drivers_driver_id")
    db["drivers"].create_index([("user_id", ASCENDING)], unique=True, name="uq_drivers_user_id")
    db["drivers"].create_index([("mobile_number", ASCENDING)], unique=True, name="uq_drivers_mobile")
    db["drivers"].create_index([("email", ASCENDING)], unique=True, sparse=True, name="uq_drivers_email")
    db["drivers"].create_index([("registration_status", ASCENDING)], name="idx_drivers_reg_status")
    db["drivers"].create_index([("account_status", ASCENDING)], name="idx_drivers_acc_status")
    db["drivers"].create_index([("city", ASCENDING)], name="idx_drivers_city")

    # 3. otp_verifications
    db["otp_verifications"].create_index(
        [("mobile_number", ASCENDING), ("created_at", DESCENDING)],
        name="idx_otp_mobile_created",
    )
    db["otp_verifications"].create_index([("expires_at", ASCENDING)], name="idx_otp_expires_at")

    # 4. kyc_documents
    db["kyc_documents"].create_index([("driver_id", ASCENDING)], unique=True, name="uq_kyc_driver_id")
    db["kyc_documents"].create_index([("verification_status", ASCENDING)], name="idx_kyc_status")

    # 5. driving_licenses
    db["driving_licenses"].create_index([("driver_id", ASCENDING)], unique=True, name="uq_license_driver_id")
    db["driving_licenses"].create_index([("licence_number", ASCENDING)], unique=True, name="uq_license_number")
    db["driving_licenses"].create_index([("verification_status", ASCENDING)], name="idx_license_status")

    # 6. vehicles
    db["vehicles"].create_index([("driver_id", ASCENDING)], unique=True, name="uq_vehicle_driver_id")
    db["vehicles"].create_index(
        [("registration_number", ASCENDING)], unique=True, name="uq_vehicle_reg_number"
    )
    db["vehicles"].create_index([("verification_status", ASCENDING)], name="idx_vehicle_status")

    # 7. bank_details
    db["bank_details"].create_index([("driver_id", ASCENDING)], unique=True, name="uq_bank_driver_id")
    db["bank_details"].create_index([("verification_status", ASCENDING)], name="idx_bank_status")

    # 8. work_preferences
    db["work_preferences"].create_index([("driver_id", ASCENDING)], unique=True, name="uq_prefs_driver_id")

    # 9. admin_reviews
    db["admin_reviews"].create_index(
        [("driver_id", ASCENDING), ("reviewed_at", DESCENDING)],
        name="idx_reviews_driver_time",
    )
    db["admin_reviews"].create_index([("section", ASCENDING)], name="idx_reviews_section")


def seed_default_admin(db: Database) -> None:
    """Seed an initial admin account if configured via environment variables and not present."""
    settings = get_settings()
    if not settings.DEFAULT_ADMIN_EMAIL or not settings.DEFAULT_ADMIN_PASSWORD:
        return

    email = settings.DEFAULT_ADMIN_EMAIL.strip().lower()
    existing = db["users"].find_one({"email": email, "role": "admin"})
    if existing:
        return

    # Local import prevents circular dependency during startup
    from app.config.security import hash_password

    now = datetime.now(timezone.utc)
    db["users"].insert_one(
        {
            "email": email,
            "full_name": settings.DEFAULT_ADMIN_NAME,
            "role": "admin",
            "password_hash": hash_password(settings.DEFAULT_ADMIN_PASSWORD),
            "is_verified": True,
            "is_enabled": True,
            "active_refresh_jtis": [],
            "revoked_access_jtis": [],
            "created_at": now,
            "updated_at": now,
        }
    )
    logger.info("Seeded default admin account: %s", email)
