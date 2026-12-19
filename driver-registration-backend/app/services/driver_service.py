"""Driver personal information registration and profile management service."""

from typing import Any, Dict, Optional

from fastapi import HTTPException, UploadFile, status
from pymongo.errors import DuplicateKeyError

from app.config.security import utc_now
from app.database.mongodb import get_collection
from app.models.documents import generate_driver_id, with_timestamps
from app.models.enums import AccountStatus, Gender, RegistrationStatus
from app.schemas.driver import DriverRegisterPayload
from app.utils.file_handler import (
    ALLOWED_IMAGE_MIMES,
    IMAGE_EXTENSIONS,
    build_document_url,
    save_upload_file,
)
from app.utils.serializers import serialize_doc
from app.utils.validators import normalize_mobile, parse_iso_date, validate_pin_code


def _format_driver_response(driver: Dict[str, Any]) -> Dict[str, Any]:
    data = serialize_doc(driver)
    if data is not None:
        data["profile_photo_url"] = build_document_url(driver.get("profile_photo_path"))
    return data


def require_driver_profile(user: Dict[str, Any]) -> Dict[str, Any]:
    """Fetch the driver document for the authenticated user or raise 404."""
    drivers_col = get_collection("drivers")
    driver = drivers_col.find_one({"user_id": user["_id_str"]})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver personal profile not found. Please complete personal registration first.",
        )
    return driver


async def register_driver(
    current_user: Dict[str, Any],
    full_name: str,
    email: str,
    date_of_birth: str,
    residential_address: str,
    city: str,
    state: str,
    pin_code: str,
    mobile_number: Optional[str] = None,
    gender: Optional[Gender] = None,
    profile_photo: Optional[UploadFile] = None,
    accepted_terms: bool = True,
    accepted_privacy_policy: bool = True,
    accepted_code_of_conduct: bool = True,
    accepted_safety_guidelines: bool = True,
) -> Dict[str, Any]:
    """Create a driver profile for the authenticated OTP-verified user."""
    drivers_col = get_collection("drivers")
    user_id = current_user["_id_str"]

    if drivers_col.find_one({"user_id": user_id}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Driver profile already exists for this account. Use PUT /api/drivers/profile to update.",
        )

    auth_mobile = current_user.get("mobile_number")
    if mobile_number:
        normalized_mobile = normalize_mobile(mobile_number)
        if auth_mobile and normalized_mobile != auth_mobile:
            # Check if another driver already owns this mobile number
            if drivers_col.find_one({"mobile_number": normalized_mobile}):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Mobile number is already registered with another driver.",
                )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mobile number must match the OTP-verified phone number.",
            )
    else:
        normalized_mobile = auth_mobile

    if not normalized_mobile:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mobile number is required.",
        )

    # Duplicate mobile / email check
    if drivers_col.find_one({"mobile_number": normalized_mobile}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A driver with this mobile number is already registered.",
        )

    clean_email = email.strip().lower()
    if drivers_col.find_one({"email": clean_email}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A driver with this email address is already registered.",
        )

    validated = DriverRegisterPayload(
        full_name=full_name.strip(),
        mobile_number=normalized_mobile,
        email=clean_email,
        date_of_birth=date_of_birth,
        gender=gender,
        residential_address=residential_address.strip(),
        city=city.strip(),
        state=state.strip(),
        pin_code=pin_code,
        accepted_terms=accepted_terms,
        accepted_privacy_policy=accepted_privacy_policy,
        accepted_code_of_conduct=accepted_code_of_conduct,
        accepted_safety_guidelines=accepted_safety_guidelines,
    )

    driver_id = generate_driver_id()
    photo_path = None
    if profile_photo and profile_photo.filename:
        photo_path = await save_upload_file(
            profile_photo,
            driver_id=driver_id,
            category="profile",
            allowed_extensions=IMAGE_EXTENSIONS,
            allowed_mimes=ALLOWED_IMAGE_MIMES,
        )

    driver_doc = with_timestamps(
        {
            "driver_id": driver_id,
            "user_id": user_id,
            "full_name": validated.full_name,
            "mobile_number": normalized_mobile,
            "email": str(validated.email).lower(),
            "date_of_birth": validated.date_of_birth,
            "gender": validated.gender.value if validated.gender else None,
            "profile_photo_path": photo_path,
            "residential_address": validated.residential_address,
            "city": validated.city,
            "state": validated.state,
            "pin_code": validated.pin_code,
            "declarations": {
                "accepted_terms": validated.accepted_terms,
                "accepted_privacy_policy": validated.accepted_privacy_policy,
                "accepted_code_of_conduct": validated.accepted_code_of_conduct,
                "accepted_safety_guidelines": validated.accepted_safety_guidelines,
            },
            "registration_status": RegistrationStatus.IN_PROGRESS.value,
            "account_status": AccountStatus.NOT_ACTIVATED.value,
            "rejection_reason": None,
            "approved_at": None,
            "approved_by": None,
        },
        is_new=True,
    )

    try:
        drivers_col.insert_one(driver_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate mobile number, email, or driver ID.",
        ) from exc

    get_collection("users").update_one(
        {"_id": current_user["_id"]},
        {"$set": {"driver_id": driver_id, "email": str(validated.email).lower(), "updated_at": utc_now()}},
    )

    created = drivers_col.find_one({"driver_id": driver_id})
    return _format_driver_response(created)


def get_driver_profile(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return the authenticated driver's personal profile."""
    driver = require_driver_profile(current_user)
    return _format_driver_response(driver)


async def update_driver_profile(
    current_user: Dict[str, Any],
    full_name: Optional[str] = None,
    email: Optional[str] = None,
    date_of_birth: Optional[str] = None,
    gender: Optional[Gender] = None,
    residential_address: Optional[str] = None,
    city: Optional[str] = None,
    state: Optional[str] = None,
    pin_code: Optional[str] = None,
    profile_photo: Optional[UploadFile] = None,
) -> Dict[str, Any]:
    """Partially update the authenticated driver's profile."""
    drivers_col = get_collection("drivers")
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    updates: Dict[str, Any] = {}

    if full_name is not None and full_name.strip():
        if len(full_name.strip()) < 2:
            raise HTTPException(status_code=400, detail="Full name must be at least 2 characters.")
        updates["full_name"] = full_name.strip()

    if email is not None and email.strip():
        clean_email = email.strip().lower()
        existing_email = drivers_col.find_one({"email": clean_email, "driver_id": {"$ne": driver_id}})
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Email address is already in use by another driver.",
            )
        from pydantic import TypeAdapter, EmailStr

        TypeAdapter(EmailStr).validate_python(clean_email)
        updates["email"] = clean_email

    if date_of_birth is not None and date_of_birth.strip():
        dob = parse_iso_date(date_of_birth, "date_of_birth")
        from datetime import date

        today = date.today()
        age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        if age < 18 or age > 85:
            raise HTTPException(status_code=400, detail="Driver must be between 18 and 85 years old.")
        updates["date_of_birth"] = dob.isoformat()

    if gender is not None:
        updates["gender"] = gender.value

    if residential_address is not None and residential_address.strip():
        updates["residential_address"] = residential_address.strip()

    if city is not None and city.strip():
        updates["city"] = city.strip()

    if state is not None and state.strip():
        updates["state"] = state.strip()

    if pin_code is not None and pin_code.strip():
        updates["pin_code"] = validate_pin_code(pin_code)

    if profile_photo and profile_photo.filename:
        updates["profile_photo_path"] = await save_upload_file(
            profile_photo,
            driver_id=driver_id,
            category="profile",
            allowed_extensions=IMAGE_EXTENSIONS,
            allowed_mimes=ALLOWED_IMAGE_MIMES,
        )

    if not updates:
        return _format_driver_response(driver)

    updates["updated_at"] = utc_now()
    drivers_col.update_one({"driver_id": driver_id}, {"$set": updates})
    updated = drivers_col.find_one({"driver_id": driver_id})
    return _format_driver_response(updated)


def get_driver_by_id(driver_id: str, current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Fetch a driver profile by driver_id. Allowed for the owning driver or an admin."""
    driver = get_collection("drivers").find_one({"driver_id": driver_id})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver '{driver_id}' not found.",
        )

    if current_user.get("role") != "admin" and driver.get("user_id") != current_user["_id_str"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access another driver's profile.",
        )

    return _format_driver_response(driver)
