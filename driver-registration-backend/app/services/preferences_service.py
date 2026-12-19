"""Driver working preferences service."""

from typing import Any, Dict

from fastapi import HTTPException, status

from app.config.security import utc_now
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.schemas.preferences import WorkPreferencesCreate, WorkPreferencesUpdate
from app.services.driver_service import require_driver_profile
from app.services.status_service import recompute_driver_registration_status
from app.utils.serializers import serialize_doc


def add_preferences(current_user: Dict[str, Any], payload: WorkPreferencesCreate) -> Dict[str, Any]:
    """Create work preferences for the authenticated driver."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    prefs_col = get_collection("work_preferences")

    if prefs_col.find_one({"driver_id": driver_id}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Work preferences already exist. Use PUT /api/preferences/update to modify.",
        )

    doc = with_timestamps(
        {
            "driver_id": driver_id,
            "preferred_city": payload.preferred_city.strip(),
            "preferred_working_areas": payload.preferred_working_areas,
            "working_type": payload.working_type.value,
            "preferred_shift": payload.preferred_shift.value,
            "available_days": payload.available_days,
            "preferred_service": payload.preferred_service.value,
            "maximum_working_hours": payload.maximum_working_hours,
            "languages_known": payload.languages_known,
        },
        is_new=True,
    )
    prefs_col.insert_one(doc)
    recompute_driver_registration_status(driver_id)

    created = prefs_col.find_one({"driver_id": driver_id})
    return serialize_doc(created)


def get_preferences(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return the authenticated driver's work preferences."""
    driver = require_driver_profile(current_user)
    doc = get_collection("work_preferences").find_one({"driver_id": driver["driver_id"]})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Work preferences have not been set yet.",
        )
    return serialize_doc(doc)


def update_preferences(current_user: Dict[str, Any], payload: WorkPreferencesUpdate) -> Dict[str, Any]:
    """Update work preferences partially or completely."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    prefs_col = get_collection("work_preferences")
    existing = prefs_col.find_one({"driver_id": driver_id})
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Work preferences record not found. Use POST /api/preferences/add first.",
        )

    raw_updates = payload.model_dump(exclude_none=True)
    updates: Dict[str, Any] = {}
    for key, val in raw_updates.items():
        if hasattr(val, "value"):
            updates[key] = val.value
        elif isinstance(val, str):
            updates[key] = val.strip()
        else:
            updates[key] = val

    if not updates:
        return serialize_doc(existing)

    updates["updated_at"] = utc_now()
    prefs_col.update_one({"driver_id": driver_id}, {"$set": updates})
    recompute_driver_registration_status(driver_id)

    updated = prefs_col.find_one({"driver_id": driver_id})
    return serialize_doc(updated)
