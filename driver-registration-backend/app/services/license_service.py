"""Driving licence registration, expiry validation, and document management service."""

from datetime import date
from typing import Any, Dict, Optional

from fastapi import HTTPException, UploadFile, status
from pymongo.errors import DuplicateKeyError

from app.config.security import utc_now
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.models.enums import VerificationStatus
from app.services.driver_service import require_driver_profile
from app.services.status_service import recompute_driver_registration_status
from app.utils.file_handler import (
    ALLOWED_IMAGE_MIMES,
    IMAGE_EXTENSIONS,
    build_document_url,
    save_upload_file,
)
from app.utils.serializers import serialize_doc
from app.utils.validators import parse_iso_date, validate_licence_number


def format_license_response(doc: Dict[str, Any]) -> Dict[str, Any]:
    data = serialize_doc(doc, exclude=["front_image_path", "back_image_path"])
    if data is not None:
        data["front_image_url"] = build_document_url(doc.get("front_image_path"))
        data["back_image_url"] = build_document_url(doc.get("back_image_path"))
    return data


def _validate_licence_dates(issue_dt: date, expiry_dt: date) -> None:
    today = date.today()
    if issue_dt > today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Licence issue_date cannot be in the future.",
        )
    if expiry_dt <= today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Driving licence has expired. A valid future expiry_date is required.",
        )
    if expiry_dt <= issue_dt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Licence expiry_date must be later than issue_date.",
        )


async def add_license(
    current_user: Dict[str, Any],
    licence_number: str,
    issuing_state: str,
    issue_date: str,
    expiry_date: str,
    licence_category: str,
    front_image: UploadFile,
    back_image: UploadFile,
) -> Dict[str, Any]:
    """Add driving licence details and front/back images for the authenticated driver."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    lic_col = get_collection("driving_licenses")

    if lic_col.find_one({"driver_id": driver_id}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Driving licence already added. Use PUT /api/license/update to modify.",
        )

    clean_licence = validate_licence_number(licence_number)
    if lic_col.find_one({"licence_number": clean_licence}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This driving licence number is already registered with another driver.",
        )

    issue_dt = parse_iso_date(issue_date, "issue_date")
    expiry_dt = parse_iso_date(expiry_date, "expiry_date")
    _validate_licence_dates(issue_dt, expiry_dt)

    front_path = await save_upload_file(
        front_image, driver_id, "license", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
    )
    back_path = await save_upload_file(
        back_image, driver_id, "license", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
    )

    doc = with_timestamps(
        {
            "driver_id": driver_id,
            "licence_number": clean_licence,
            "issuing_state": issuing_state.strip(),
            "issue_date": issue_dt.isoformat(),
            "expiry_date": expiry_dt.isoformat(),
            "licence_category": licence_category.strip().upper(),
            "front_image_path": front_path,
            "back_image_path": back_path,
            "verification_status": VerificationStatus.PENDING.value,
            "rejection_reason": None,
            "verified_by": None,
            "verified_at": None,
        },
        is_new=True,
    )

    try:
        lic_col.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate driving licence number.",
        ) from exc

    recompute_driver_registration_status(driver_id)
    created = lic_col.find_one({"driver_id": driver_id})
    return format_license_response(created)


def get_license_details(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return the authenticated driver's driving licence details."""
    driver = require_driver_profile(current_user)
    doc = get_collection("driving_licenses").find_one({"driver_id": driver["driver_id"]})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driving licence details have not been added yet.",
        )
    return format_license_response(doc)


async def update_license(
    current_user: Dict[str, Any],
    licence_number: Optional[str] = None,
    issuing_state: Optional[str] = None,
    issue_date: Optional[str] = None,
    expiry_date: Optional[str] = None,
    licence_category: Optional[str] = None,
    front_image: Optional[UploadFile] = None,
    back_image: Optional[UploadFile] = None,
) -> Dict[str, Any]:
    """Update driving licence details and reset verification status to pending."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    lic_col = get_collection("driving_licenses")
    existing = lic_col.find_one({"driver_id": driver_id})
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driving licence record not found. Use POST /api/license/add first.",
        )

    updates: Dict[str, Any] = {}
    if licence_number is not None and licence_number.strip():
        clean_licence = validate_licence_number(licence_number)
        if lic_col.find_one({"licence_number": clean_licence, "driver_id": {"$ne": driver_id}}):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This driving licence number is already registered with another driver.",
            )
        updates["licence_number"] = clean_licence

    if issuing_state is not None and issuing_state.strip():
        updates["issuing_state"] = issuing_state.strip()

    if licence_category is not None and licence_category.strip():
        updates["licence_category"] = licence_category.strip().upper()

    issue_dt = parse_iso_date(issue_date, "issue_date") if issue_date else parse_iso_date(existing["issue_date"])
    expiry_dt = (
        parse_iso_date(expiry_date, "expiry_date") if expiry_date else parse_iso_date(existing["expiry_date"])
    )
    if issue_date or expiry_date:
        _validate_licence_dates(issue_dt, expiry_dt)
        updates["issue_date"] = issue_dt.isoformat()
        updates["expiry_date"] = expiry_dt.isoformat()

    if front_image and front_image.filename:
        updates["front_image_path"] = await save_upload_file(
            front_image, driver_id, "license", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
        )
    if back_image and back_image.filename:
        updates["back_image_path"] = await save_upload_file(
            back_image, driver_id, "license", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
        )

    if not updates:
        return format_license_response(existing)

    updates["verification_status"] = VerificationStatus.PENDING.value
    updates["rejection_reason"] = None
    updates["verified_by"] = None
    updates["verified_at"] = None
    updates["updated_at"] = utc_now()

    lic_col.update_one({"driver_id": driver_id}, {"$set": updates})
    recompute_driver_registration_status(driver_id)

    updated = lic_col.find_one({"driver_id": driver_id})
    return format_license_response(updated)
