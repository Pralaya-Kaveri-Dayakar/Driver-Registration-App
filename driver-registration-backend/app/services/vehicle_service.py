"""Vehicle registration, document uploads, and verification status service."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, UploadFile, status
from pymongo.errors import DuplicateKeyError

from app.config.security import utc_now
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.models.enums import FuelType, VehicleOwnership, VehicleType, VerificationStatus
from app.services.driver_service import require_driver_profile
from app.services.status_service import recompute_driver_registration_status
from app.utils.file_handler import (
    ALLOWED_DOCUMENT_MIMES,
    ALLOWED_IMAGE_MIMES,
    DOCUMENT_EXTENSIONS,
    IMAGE_EXTENSIONS,
    build_document_url,
    save_upload_file,
)
from app.utils.serializers import serialize_doc
from app.utils.validators import validate_vehicle_registration


def format_vehicle_response(doc: Dict[str, Any]) -> Dict[str, Any]:
    data = serialize_doc(
        doc,
        exclude=[
            "rc_document_path",
            "insurance_document_path",
            "fitness_certificate_path",
            "permit_document_path",
            "vehicle_photo_paths",
        ],
    )
    if data is not None:
        data["rc_document_url"] = build_document_url(doc.get("rc_document_path"))
        data["insurance_document_url"] = build_document_url(doc.get("insurance_document_path"))
        data["fitness_certificate_url"] = build_document_url(doc.get("fitness_certificate_path"))
        data["permit_document_url"] = build_document_url(doc.get("permit_document_path"))
        data["vehicle_photo_urls"] = [
            url for p in doc.get("vehicle_photo_paths", []) if (url := build_document_url(p))
        ]
    return data


def _validate_manufacturing_year(year: int) -> int:
    current_year = datetime.now(timezone.utc).year
    if year < 1995 or year > current_year + 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"manufacturing_year must be between 1995 and {current_year + 1}.",
        )
    return year


async def add_vehicle(
    current_user: Dict[str, Any],
    vehicle_ownership: VehicleOwnership,
    vehicle_type: VehicleType,
    registration_number: str,
    vehicle_brand: str,
    vehicle_model: str,
    manufacturing_year: int,
    vehicle_colour: str,
    fuel_type: FuelType,
    rc_document: UploadFile,
    insurance_document: UploadFile,
    vehicle_photos: List[UploadFile],
    fitness_certificate: Optional[UploadFile] = None,
    permit_details: Optional[str] = None,
    permit_document: Optional[UploadFile] = None,
) -> Dict[str, Any]:
    """Register a vehicle and its supporting documents for the authenticated driver."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    vehicles_col = get_collection("vehicles")

    if vehicles_col.find_one({"driver_id": driver_id}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vehicle already registered. Use PUT /api/vehicles/update to modify.",
        )

    clean_reg = validate_vehicle_registration(registration_number)
    if vehicles_col.find_one({"registration_number": clean_reg}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This vehicle registration number is already registered with another driver.",
        )

    valid_year = _validate_manufacturing_year(manufacturing_year)

    valid_photos = [p for p in (vehicle_photos or []) if p and p.filename]
    if not valid_photos:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one vehicle photo is required.",
        )
    if len(valid_photos) > 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A maximum of 6 vehicle photos can be uploaded.",
        )

    rc_path = await save_upload_file(
        rc_document, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
    )
    insurance_path = await save_upload_file(
        insurance_document, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
    )
    fitness_path = (
        await save_upload_file(
            fitness_certificate, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
        if fitness_certificate and fitness_certificate.filename
        else None
    )
    permit_doc_path = (
        await save_upload_file(
            permit_document, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
        if permit_document and permit_document.filename
        else None
    )

    photo_paths: List[str] = []
    for photo in valid_photos:
        photo_paths.append(
            await save_upload_file(photo, driver_id, "vehicle_photos", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES)
        )

    doc = with_timestamps(
        {
            "driver_id": driver_id,
            "vehicle_ownership": vehicle_ownership.value,
            "vehicle_type": vehicle_type.value,
            "registration_number": clean_reg,
            "vehicle_brand": vehicle_brand.strip(),
            "vehicle_model": vehicle_model.strip(),
            "manufacturing_year": valid_year,
            "vehicle_colour": vehicle_colour.strip(),
            "fuel_type": fuel_type.value,
            "rc_document_path": rc_path,
            "insurance_document_path": insurance_path,
            "fitness_certificate_path": fitness_path,
            "permit_details": permit_details.strip() if permit_details and permit_details.strip() else None,
            "permit_document_path": permit_doc_path,
            "vehicle_photo_paths": photo_paths,
            "verification_status": VerificationStatus.PENDING.value,
            "rejection_reason": None,
            "verified_by": None,
            "verified_at": None,
        },
        is_new=True,
    )

    try:
        vehicles_col.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate vehicle registration number.",
        ) from exc

    recompute_driver_registration_status(driver_id)
    created = vehicles_col.find_one({"driver_id": driver_id})
    return format_vehicle_response(created)


def get_vehicle_details(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return the authenticated driver's registered vehicle details."""
    driver = require_driver_profile(current_user)
    doc = get_collection("vehicles").find_one({"driver_id": driver["driver_id"]})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehicle details have not been added yet.",
        )
    return format_vehicle_response(doc)


async def update_vehicle(
    current_user: Dict[str, Any],
    vehicle_ownership: Optional[VehicleOwnership] = None,
    vehicle_type: Optional[VehicleType] = None,
    registration_number: Optional[str] = None,
    vehicle_brand: Optional[str] = None,
    vehicle_model: Optional[str] = None,
    manufacturing_year: Optional[int] = None,
    vehicle_colour: Optional[str] = None,
    fuel_type: Optional[FuelType] = None,
    rc_document: Optional[UploadFile] = None,
    insurance_document: Optional[UploadFile] = None,
    fitness_certificate: Optional[UploadFile] = None,
    permit_details: Optional[str] = None,
    permit_document: Optional[UploadFile] = None,
    vehicle_photos: Optional[List[UploadFile]] = None,
) -> Dict[str, Any]:
    """Update vehicle information or documents and reset verification status to pending."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    vehicles_col = get_collection("vehicles")
    existing = vehicles_col.find_one({"driver_id": driver_id})
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehicle record not found. Use POST /api/vehicles/add first.",
        )

    updates: Dict[str, Any] = {}
    if vehicle_ownership is not None:
        updates["vehicle_ownership"] = vehicle_ownership.value
    if vehicle_type is not None:
        updates["vehicle_type"] = vehicle_type.value
    if registration_number is not None and registration_number.strip():
        clean_reg = validate_vehicle_registration(registration_number)
        if vehicles_col.find_one({"registration_number": clean_reg, "driver_id": {"$ne": driver_id}}):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This vehicle registration number is already registered with another driver.",
            )
        updates["registration_number"] = clean_reg
    if vehicle_brand is not None and vehicle_brand.strip():
        updates["vehicle_brand"] = vehicle_brand.strip()
    if vehicle_model is not None and vehicle_model.strip():
        updates["vehicle_model"] = vehicle_model.strip()
    if manufacturing_year is not None:
        updates["manufacturing_year"] = _validate_manufacturing_year(manufacturing_year)
    if vehicle_colour is not None and vehicle_colour.strip():
        updates["vehicle_colour"] = vehicle_colour.strip()
    if fuel_type is not None:
        updates["fuel_type"] = fuel_type.value
    if permit_details is not None:
        updates["permit_details"] = permit_details.strip() or None

    if rc_document and rc_document.filename:
        updates["rc_document_path"] = await save_upload_file(
            rc_document, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
    if insurance_document and insurance_document.filename:
        updates["insurance_document_path"] = await save_upload_file(
            insurance_document, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
    if fitness_certificate and fitness_certificate.filename:
        updates["fitness_certificate_path"] = await save_upload_file(
            fitness_certificate, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
    if permit_document and permit_document.filename:
        updates["permit_document_path"] = await save_upload_file(
            permit_document, driver_id, "vehicle", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )

    valid_photos = [p for p in (vehicle_photos or []) if p and p.filename]
    if valid_photos:
        if len(valid_photos) > 6:
            raise HTTPException(status_code=400, detail="A maximum of 6 vehicle photos can be uploaded.")
        photo_paths = []
        for photo in valid_photos:
            photo_paths.append(
                await save_upload_file(
                    photo, driver_id, "vehicle_photos", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
                )
            )
        updates["vehicle_photo_paths"] = photo_paths

    if not updates:
        return format_vehicle_response(existing)

    updates["verification_status"] = VerificationStatus.PENDING.value
    updates["rejection_reason"] = None
    updates["verified_by"] = None
    updates["verified_at"] = None
    updates["updated_at"] = utc_now()

    vehicles_col.update_one({"driver_id": driver_id}, {"$set": updates})
    recompute_driver_registration_status(driver_id)

    updated = vehicles_col.find_one({"driver_id": driver_id})
    return format_vehicle_response(updated)
