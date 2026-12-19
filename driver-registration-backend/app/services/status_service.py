"""Driver registration status computation and progress synchronization service."""

from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status

from app.config.security import utc_now
from app.database.mongodb import get_collection
from app.models.enums import AccountStatus, RegistrationStatus, VerificationStatus

REQUIRED_PERSONAL_FIELDS = (
    "full_name",
    "mobile_number",
    "email",
    "date_of_birth",
    "residential_address",
    "city",
    "state",
    "pin_code",
)


def compute_personal_info_status(driver: Optional[Dict[str, Any]]) -> str:
    """Determine completeness of personal information."""
    if not driver:
        return "not_started"
    missing = [f for f in REQUIRED_PERSONAL_FIELDS if not driver.get(f)]
    return "incomplete" if missing else "completed"


def recompute_driver_registration_status(driver_id: str) -> Dict[str, Any]:
    """Compute section statuses, overall registration status, completion %, and next step."""
    drivers_col = get_collection("drivers")
    driver = drivers_col.find_one({"driver_id": driver_id})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver profile not found.",
        )

    kyc = get_collection("kyc_documents").find_one({"driver_id": driver_id})
    lic = get_collection("driving_licenses").find_one({"driver_id": driver_id})
    veh = get_collection("vehicles").find_one({"driver_id": driver_id})
    bank = get_collection("bank_details").find_one({"driver_id": driver_id})
    prefs = get_collection("work_preferences").find_one({"driver_id": driver_id})

    personal_status = compute_personal_info_status(driver)
    kyc_status = kyc["verification_status"] if kyc else VerificationStatus.NOT_SUBMITTED.value
    license_status = lic["verification_status"] if lic else VerificationStatus.NOT_SUBMITTED.value
    vehicle_status = veh["verification_status"] if veh else VerificationStatus.NOT_SUBMITTED.value
    bank_status = bank["verification_status"] if bank else VerificationStatus.NOT_SUBMITTED.value
    preferences_status = "completed" if prefs else "not_submitted"

    section_statuses = {
        "kyc": kyc_status,
        "license": license_status,
        "vehicle": vehicle_status,
        "bank": bank_status,
    }

    rejection_reasons: Dict[str, str] = {}
    if driver.get("rejection_reason"):
        rejection_reasons["overall"] = driver["rejection_reason"]
    for key, doc in (("kyc", kyc), ("license", lic), ("vehicle", veh), ("bank", bank)):
        if doc and doc.get("verification_status") == VerificationStatus.REJECTED.value and doc.get("rejection_reason"):
            rejection_reasons[key] = doc["rejection_reason"]

    # Determine next recommended step for partial / progressive registration
    next_step: Optional[str] = None
    if personal_status != "completed":
        next_step = "personal_info"
    elif kyc_status in {VerificationStatus.NOT_SUBMITTED.value, VerificationStatus.REJECTED.value}:
        next_step = "kyc_verification"
    elif license_status in {VerificationStatus.NOT_SUBMITTED.value, VerificationStatus.REJECTED.value}:
        next_step = "driving_license"
    elif vehicle_status in {VerificationStatus.NOT_SUBMITTED.value, VerificationStatus.REJECTED.value}:
        next_step = "vehicle_registration"
    elif bank_status in {VerificationStatus.NOT_SUBMITTED.value, VerificationStatus.REJECTED.value}:
        next_step = "bank_details"
    elif preferences_status != "completed":
        next_step = "work_preferences"

    # Compute completion percentage across 6 onboarding steps
    completed_steps = 0
    if personal_status == "completed":
        completed_steps += 1
    if kyc_status != VerificationStatus.NOT_SUBMITTED.value:
        completed_steps += 1
    if license_status != VerificationStatus.NOT_SUBMITTED.value:
        completed_steps += 1
    if vehicle_status != VerificationStatus.NOT_SUBMITTED.value:
        completed_steps += 1
    if bank_status != VerificationStatus.NOT_SUBMITTED.value:
        completed_steps += 1
    if preferences_status == "completed":
        completed_steps += 1
    completion_percentage = round((completed_steps / 6) * 100)

    # Determine overall registration status (respecting explicit admin approval/rejection)
    current_reg_status = driver.get("registration_status", RegistrationStatus.IN_PROGRESS.value)
    all_submitted = (
        personal_status == "completed"
        and all(st != VerificationStatus.NOT_SUBMITTED.value for st in section_statuses.values())
    )
    any_rejected = any(st == VerificationStatus.REJECTED.value for st in section_statuses.values())
    all_verified = (
        personal_status == "completed"
        and all(st == VerificationStatus.VERIFIED.value for st in section_statuses.values())
    )

    if current_reg_status == RegistrationStatus.APPROVED.value and all_verified:
        overall_status = RegistrationStatus.APPROVED.value
    elif current_reg_status == RegistrationStatus.REJECTED.value or any_rejected:
        overall_status = RegistrationStatus.REJECTED.value
    elif all_verified:
        overall_status = RegistrationStatus.UNDER_REVIEW.value
    elif all_submitted:
        overall_status = RegistrationStatus.PENDING_VERIFICATION.value
    elif completed_steps > 0:
        overall_status = RegistrationStatus.IN_PROGRESS.value
    else:
        overall_status = RegistrationStatus.DRAFT.value

    # Persist synchronized status if changed (do not auto-activate account; admin must approve)
    if overall_status != current_reg_status:
        drivers_col.update_one(
            {"driver_id": driver_id},
            {"$set": {"registration_status": overall_status, "updated_at": utc_now()}},
        )

    reviews_cursor = get_collection("admin_reviews").find(
        {"driver_id": driver_id, "decision": "rejected"},
        sort=[("reviewed_at", -1)],
        limit=10,
    )
    rejection_history: List[Dict[str, str]] = [
        {
            "section": r["section"],
            "reason": r.get("rejection_reason", ""),
            "reviewed_at": r["reviewed_at"].isoformat(),
        }
        for r in reviews_cursor
    ]

    return {
        "driver_id": driver_id,
        "personal_info_status": personal_status,
        "kyc_status": kyc_status,
        "license_status": license_status,
        "vehicle_status": vehicle_status,
        "bank_status": bank_status,
        "preferences_status": preferences_status,
        "overall_registration_status": overall_status,
        "completion_percentage": completion_percentage,
        "next_step": next_step,
        "rejection_reasons": rejection_reasons,
        "rejection_history": rejection_history,
        "account_activation_status": driver.get("account_status", AccountStatus.NOT_ACTIVATED.value),
        "payout_enabled": bool(bank.get("payout_enabled", False)) if bank else False,
    }
