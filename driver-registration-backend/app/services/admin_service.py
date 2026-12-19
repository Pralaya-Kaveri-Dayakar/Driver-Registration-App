"""Admin authentication, dashboard analytics, driver filtering, verification, and approval service."""

import math
import re
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status

from app.config.security import (
    create_access_token,
    create_refresh_token,
    utc_now,
    verify_password,
)
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.models.enums import (
    AccountStatus,
    RegistrationStatus,
    ReviewSection,
    UserRole,
    VerificationStatus,
)
from app.schemas.admin import (
    AdminLoginRequest,
    DriverApproveRequest,
    DriverRejectRequest,
    VerificationDecisionRequest,
)
from app.services.bank_service import format_bank_response
from app.services.driver_service import _format_driver_response
from app.services.kyc_service import format_kyc_response
from app.services.license_service import format_license_response
from app.services.status_service import recompute_driver_registration_status
from app.services.vehicle_service import format_vehicle_response
from app.utils.serializers import serialize_doc

SECTION_COLLECTION_MAP = {
    ReviewSection.KYC: ("kyc_documents", "KYC"),
    ReviewSection.LICENSE: ("driving_licenses", "Driving licence"),
    ReviewSection.VEHICLE: ("vehicles", "Vehicle"),
    ReviewSection.BANK: ("bank_details", "Bank details"),
}


def admin_login(payload: AdminLoginRequest) -> Dict[str, Any]:
    """Authenticate an administrator using email and bcrypt-hashed password."""
    users_col = get_collection("users")
    email = payload.email.strip().lower()
    admin = users_col.find_one({"email": email, "role": UserRole.ADMIN.value})

    if not admin or not verify_password(payload.password, admin.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator email or password.",
        )

    if not admin.get("is_enabled", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator account is disabled.",
        )

    admin_id = str(admin["_id"])
    extra_claims = {"email": email, "full_name": admin.get("full_name", "Administrator")}
    access_meta = create_access_token(subject=admin_id, role=UserRole.ADMIN.value, extra_claims=extra_claims)
    refresh_meta = create_refresh_token(subject=admin_id, role=UserRole.ADMIN.value, extra_claims=extra_claims)

    now = utc_now()
    users_col.update_one(
        {"_id": admin["_id"]},
        {
            "$set": {"last_login_at": now, "updated_at": now},
            "$push": {
                "active_refresh_jtis": {
                    "$each": [refresh_meta["jti"]],
                    "$slice": -10,
                }
            },
        },
    )

    return {
        "access_token": access_meta["token"],
        "refresh_token": refresh_meta["token"],
        "token_type": "bearer",
        "expires_in": access_meta["expires_in"],
        "admin": {
            "admin_id": admin_id,
            "email": email,
            "full_name": admin.get("full_name", "Administrator"),
            "role": UserRole.ADMIN.value,
        },
    }


def get_dashboard_stats() -> Dict[str, Any]:
    """Aggregate registration, account activation, and pending verification counts."""
    drivers_col = get_collection("drivers")
    kyc_col = get_collection("kyc_documents")
    lic_col = get_collection("driving_licenses")
    veh_col = get_collection("vehicles")
    bank_col = get_collection("bank_details")

    total_drivers = drivers_col.count_documents({})
    approved_drivers = drivers_col.count_documents({"registration_status": RegistrationStatus.APPROVED.value})
    rejected_drivers = drivers_col.count_documents({"registration_status": RegistrationStatus.REJECTED.value})
    active_drivers = drivers_col.count_documents({"account_status": AccountStatus.ACTIVE.value})
    pending_drivers = drivers_col.count_documents(
        {
            "registration_status": {
                "$in": [
                    RegistrationStatus.DRAFT.value,
                    RegistrationStatus.IN_PROGRESS.value,
                    RegistrationStatus.PENDING_VERIFICATION.value,
                    RegistrationStatus.UNDER_REVIEW.value,
                ]
            }
        }
    )

    return {
        "drivers": {
            "total": total_drivers,
            "pending_or_in_review": pending_drivers,
            "approved": approved_drivers,
            "rejected": rejected_drivers,
            "active_accounts": active_drivers,
        },
        "pending_verifications": {
            "kyc": kyc_col.count_documents({"verification_status": VerificationStatus.PENDING.value}),
            "license": lic_col.count_documents({"verification_status": VerificationStatus.PENDING.value}),
            "vehicle": veh_col.count_documents({"verification_status": VerificationStatus.PENDING.value}),
            "bank": bank_col.count_documents({"verification_status": VerificationStatus.PENDING.value}),
        },
    }


def list_drivers(
    search: Optional[str] = None,
    registration_status: Optional[str] = None,
    account_status: Optional[str] = None,
    city: Optional[str] = None,
    kyc_status: Optional[str] = None,
    license_status: Optional[str] = None,
    vehicle_status: Optional[str] = None,
    bank_status: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    """List registered drivers with search, multi-attribute filtering, and pagination."""
    drivers_col = get_collection("drivers")
    query: Dict[str, Any] = {}

    if search and search.strip():
        pattern = re.escape(search.strip())
        regex = {"$regex": pattern, "$options": "i"}
        query["$or"] = [
            {"driver_id": regex},
            {"full_name": regex},
            {"mobile_number": regex},
            {"email": regex},
        ]

    if registration_status:
        query["registration_status"] = registration_status.strip().lower()
    if account_status:
        query["account_status"] = account_status.strip().lower()
    if city:
        query["city"] = {"$regex": f"^{re.escape(city.strip())}$", "$options": "i"}

    # Optional section-level verification status filters
    section_filters = [
        ("kyc_documents", kyc_status),
        ("driving_licenses", license_status),
        ("vehicles", vehicle_status),
        ("bank_details", bank_status),
    ]
    allowed_ids: Optional[set] = None
    for col_name, status_val in section_filters:
        if status_val:
            matching_ids = {
                doc["driver_id"]
                for doc in get_collection(col_name).find(
                    {"verification_status": status_val.strip().lower()},
                    {"driver_id": 1},
                )
            }
            allowed_ids = matching_ids if allowed_ids is None else (allowed_ids & matching_ids)

    if allowed_ids is not None:
        query["driver_id"] = {"$in": list(allowed_ids)}

    total = drivers_col.count_documents(query)
    skip = (page - 1) * limit
    cursor = drivers_col.find(query).sort("created_at", -1).skip(skip).limit(limit)

    kyc_col = get_collection("kyc_documents")
    lic_col = get_collection("driving_licenses")
    veh_col = get_collection("vehicles")
    bank_col = get_collection("bank_details")

    items: List[Dict[str, Any]] = []
    for drv in cursor:
        d_id = drv["driver_id"]
        kyc = kyc_col.find_one({"driver_id": d_id}, {"verification_status": 1})
        lic = lic_col.find_one({"driver_id": d_id}, {"verification_status": 1})
        veh = veh_col.find_one({"driver_id": d_id}, {"verification_status": 1})
        bank = bank_col.find_one({"driver_id": d_id}, {"verification_status": 1, "payout_enabled": 1})

        formatted = _format_driver_response(drv)
        formatted["verification_summary"] = {
            "kyc": kyc["verification_status"] if kyc else VerificationStatus.NOT_SUBMITTED.value,
            "license": lic["verification_status"] if lic else VerificationStatus.NOT_SUBMITTED.value,
            "vehicle": veh["verification_status"] if veh else VerificationStatus.NOT_SUBMITTED.value,
            "bank": bank["verification_status"] if bank else VerificationStatus.NOT_SUBMITTED.value,
            "payout_enabled": bool(bank.get("payout_enabled", False)) if bank else False,
        }
        items.append(formatted)

    return {
        "items": items,
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "total_pages": max(1, math.ceil(total / limit)),
        },
    }


def get_driver_full_details(driver_id: str) -> Dict[str, Any]:
    """Return full aggregated driver details, documents (masked), preferences, and review history."""
    driver = get_collection("drivers").find_one({"driver_id": driver_id})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver '{driver_id}' not found.",
        )

    kyc = get_collection("kyc_documents").find_one({"driver_id": driver_id})
    lic = get_collection("driving_licenses").find_one({"driver_id": driver_id})
    veh = get_collection("vehicles").find_one({"driver_id": driver_id})
    bank = get_collection("bank_details").find_one({"driver_id": driver_id})
    prefs = get_collection("work_preferences").find_one({"driver_id": driver_id})
    reviews = list(
        get_collection("admin_reviews").find({"driver_id": driver_id}).sort("reviewed_at", -1)
    )

    status_summary = recompute_driver_registration_status(driver_id)

    return {
        "driver": _format_driver_response(driver),
        "kyc": format_kyc_response(kyc) if kyc else None,
        "license": format_license_response(lic) if lic else None,
        "vehicle": format_vehicle_response(veh) if veh else None,
        "bank": format_bank_response(bank) if bank else None,
        "work_preferences": serialize_doc(prefs) if prefs else None,
        "registration_status": status_summary,
        "review_history": [serialize_doc(r) for r in reviews],
    }


def verify_driver_section(
    driver_id: str,
    section: ReviewSection,
    decision: VerificationDecisionRequest,
    admin_user: Dict[str, Any],
) -> Dict[str, Any]:
    """Approve or reject an individual verification section (kyc, license, vehicle, bank)."""
    driver = get_collection("drivers").find_one({"driver_id": driver_id})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver '{driver_id}' not found.",
        )

    col_name, label = SECTION_COLLECTION_MAP[section]
    section_col = get_collection(col_name)
    record = section_col.find_one({"driver_id": driver_id})
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{label} details have not been submitted by driver '{driver_id}'.",
        )

    now = utc_now()
    admin_id = admin_user["_id_str"]
    rejection_reason = decision.rejection_reason.strip() if decision.status == "rejected" and decision.rejection_reason else None

    update_fields: Dict[str, Any] = {
        "verification_status": decision.status,
        "rejection_reason": rejection_reason,
        "verified_by": admin_id,
        "verified_at": now,
        "updated_at": now,
    }
    if section == ReviewSection.BANK:
        update_fields["payout_enabled"] = decision.status == VerificationStatus.VERIFIED.value

    section_col.update_one({"driver_id": driver_id}, {"$set": update_fields})

    # If a section is rejected while driver was previously approved, deactivate account
    if decision.status == VerificationStatus.REJECTED.value:
        get_collection("drivers").update_one(
            {"driver_id": driver_id},
            {
                "$set": {
                    "account_status": AccountStatus.NOT_ACTIVATED.value,
                    "registration_status": RegistrationStatus.REJECTED.value,
                    "updated_at": now,
                }
            },
        )

    get_collection("admin_reviews").insert_one(
        with_timestamps(
            {
                "driver_id": driver_id,
                "section": section.value,
                "decision": decision.status,
                "rejection_reason": rejection_reason,
                "notes": decision.notes,
                "admin_id": admin_id,
                "admin_email": admin_user.get("email"),
                "reviewed_at": now,
            },
            is_new=True,
        )
    )

    updated_status = recompute_driver_registration_status(driver_id)
    updated_record = section_col.find_one({"driver_id": driver_id})
    serializer_map = {
        ReviewSection.KYC: format_kyc_response,
        ReviewSection.LICENSE: format_license_response,
        ReviewSection.VEHICLE: format_vehicle_response,
        ReviewSection.BANK: format_bank_response,
    }

    return {
        "section": section.value,
        "record": serializer_map[section](updated_record),
        "registration_status": updated_status,
    }


def approve_driver(
    driver_id: str,
    payload: DriverApproveRequest,
    admin_user: Dict[str, Any],
) -> Dict[str, Any]:
    """Approve final driver registration and activate account only if all required checks are verified."""
    drivers_col = get_collection("drivers")
    driver = drivers_col.find_one({"driver_id": driver_id})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver '{driver_id}' not found.",
        )

    status_summary = recompute_driver_registration_status(driver_id)
    unverified = []
    if status_summary["personal_info_status"] != "completed":
        unverified.append(f"personal_info ({status_summary['personal_info_status']})")
    for key in ("kyc", "license", "vehicle", "bank"):
        sec_status = status_summary[f"{key}_status"]
        if sec_status != VerificationStatus.VERIFIED.value:
            unverified.append(f"{key} ({sec_status})")

    if unverified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Cannot approve driver registration until all required sections are verified: "
                + ", ".join(unverified)
            ),
        )

    now = utc_now()
    admin_id = admin_user["_id_str"]
    drivers_col.update_one(
        {"driver_id": driver_id},
        {
            "$set": {
                "registration_status": RegistrationStatus.APPROVED.value,
                "account_status": AccountStatus.ACTIVE.value,
                "rejection_reason": None,
                "approved_at": now,
                "approved_by": admin_id,
                "updated_at": now,
            }
        },
    )

    get_collection("admin_reviews").insert_one(
        with_timestamps(
            {
                "driver_id": driver_id,
                "section": ReviewSection.DRIVER_APPROVAL.value,
                "decision": "approved",
                "rejection_reason": None,
                "notes": payload.notes,
                "admin_id": admin_id,
                "admin_email": admin_user.get("email"),
                "reviewed_at": now,
            },
            is_new=True,
        )
    )

    return get_driver_full_details(driver_id)


def reject_driver(
    driver_id: str,
    payload: DriverRejectRequest,
    admin_user: Dict[str, Any],
) -> Dict[str, Any]:
    """Reject a driver's registration with an explicit rejection reason."""
    drivers_col = get_collection("drivers")
    driver = drivers_col.find_one({"driver_id": driver_id})
    if not driver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Driver '{driver_id}' not found.",
        )

    now = utc_now()
    admin_id = admin_user["_id_str"]
    reason = payload.rejection_reason.strip()

    drivers_col.update_one(
        {"driver_id": driver_id},
        {
            "$set": {
                "registration_status": RegistrationStatus.REJECTED.value,
                "account_status": AccountStatus.INACTIVE.value,
                "rejection_reason": reason,
                "approved_at": None,
                "approved_by": None,
                "updated_at": now,
            }
        },
    )

    get_collection("admin_reviews").insert_one(
        with_timestamps(
            {
                "driver_id": driver_id,
                "section": ReviewSection.DRIVER_APPROVAL.value,
                "decision": "rejected",
                "rejection_reason": reason,
                "notes": payload.notes,
                "admin_id": admin_id,
                "admin_email": admin_user.get("email"),
                "reviewed_at": now,
            },
            is_new=True,
        )
    )

    return get_driver_full_details(driver_id)
