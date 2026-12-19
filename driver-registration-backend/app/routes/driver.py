"""Driver personal information and registration status routes."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.config.security import get_current_driver, get_current_user
from app.database.mongodb import get_collection
from app.models.enums import Gender
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import driver_service, status_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/drivers", tags=["Driver Personal Information & Status"])


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Register driver personal information",
    description=(
        "Creates the driver profile with personal details, address, declarations, and optional profile photo. "
        "Requires an authenticated OTP-verified driver JWT."
    ),
)
async def register_driver_endpoint(
    full_name: str = Form(..., min_length=2, max_length=120, description="Full name as per government ID"),
    email: str = Form(..., description="Valid email address"),
    date_of_birth: str = Form(..., description="Date of birth (YYYY-MM-DD)"),
    residential_address: str = Form(..., min_length=5, max_length=500),
    city: str = Form(..., min_length=2, max_length=100),
    state: str = Form(..., min_length=2, max_length=100),
    pin_code: str = Form(..., description="6-digit PIN code"),
    mobile_number: Optional[str] = Form(default=None, description="Optional; must match OTP-verified number"),
    gender: Optional[Gender] = Form(default=None),
    accepted_terms: bool = Form(default=True),
    accepted_privacy_policy: bool = Form(default=True),
    accepted_code_of_conduct: bool = Form(default=True),
    accepted_safety_guidelines: bool = Form(default=True),
    profile_photo: Optional[UploadFile] = File(default=None),
    current_user=Depends(get_current_driver),
):
    data = await driver_service.register_driver(
        current_user=current_user,
        full_name=full_name,
        email=email,
        date_of_birth=date_of_birth,
        residential_address=residential_address,
        city=city,
        state=state,
        pin_code=pin_code,
        mobile_number=mobile_number,
        gender=gender,
        profile_photo=profile_photo,
        accepted_terms=accepted_terms,
        accepted_privacy_policy=accepted_privacy_policy,
        accepted_code_of_conduct=accepted_code_of_conduct,
        accepted_safety_guidelines=accepted_safety_guidelines,
    )
    return success_response("Driver personal profile registered successfully.", data=data)


@router.get(
    "/profile",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get authenticated driver profile",
    description="Returns the logged-in driver's personal profile details.",
)
def get_driver_profile_endpoint(current_user=Depends(get_current_driver)):
    data = driver_service.get_driver_profile(current_user)
    return success_response("Driver profile retrieved successfully.", data=data)


@router.put(
    "/profile",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Update authenticated driver profile",
    description="Supports partial updates to driver personal information and profile photo.",
)
async def update_driver_profile_endpoint(
    full_name: Optional[str] = Form(default=None),
    email: Optional[str] = Form(default=None),
    date_of_birth: Optional[str] = Form(default=None),
    gender: Optional[Gender] = Form(default=None),
    residential_address: Optional[str] = Form(default=None),
    city: Optional[str] = Form(default=None),
    state: Optional[str] = Form(default=None),
    pin_code: Optional[str] = Form(default=None),
    profile_photo: Optional[UploadFile] = File(default=None),
    current_user=Depends(get_current_driver),
):
    data = await driver_service.update_driver_profile(
        current_user=current_user,
        full_name=full_name,
        email=email,
        date_of_birth=date_of_birth,
        gender=gender,
        residential_address=residential_address,
        city=city,
        state=state,
        pin_code=pin_code,
        profile_photo=profile_photo,
    )
    return success_response("Driver profile updated successfully.", data=data)


@router.get(
    "/registration-status",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get driver onboarding & verification status",
    description=(
        "Returns status of personal info, KYC, driving licence, vehicle, bank details, "
        "work preferences, rejection reasons, completion percentage, and account activation state."
    ),
)
def get_registration_status_endpoint(current_user=Depends(get_current_driver)):
    driver = get_collection("drivers").find_one({"user_id": current_user["_id_str"]})
    if not driver:
        draft_status = {
            "driver_id": None,
            "personal_info_status": "not_started",
            "kyc_status": "not_submitted",
            "license_status": "not_submitted",
            "vehicle_status": "not_submitted",
            "bank_status": "not_submitted",
            "preferences_status": "not_submitted",
            "overall_registration_status": "draft",
            "completion_percentage": 0,
            "next_step": "personal_info",
            "rejection_reasons": {},
            "rejection_history": [],
            "account_activation_status": "not_activated",
            "payout_enabled": False,
        }
        return success_response("Registration status retrieved successfully.", data=draft_status)

    data = status_service.recompute_driver_registration_status(driver["driver_id"])
    return success_response("Registration status retrieved successfully.", data=data)


@router.get(
    "/{driver_id}",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get driver profile by driver ID",
    description="Fetches a specific driver's personal profile. Accessible only by the owning driver or an admin.",
)
def get_driver_by_id_endpoint(driver_id: str, current_user=Depends(get_current_user)):
    data = driver_service.get_driver_by_id(driver_id, current_user)
    return success_response("Driver details retrieved successfully.", data=data)
