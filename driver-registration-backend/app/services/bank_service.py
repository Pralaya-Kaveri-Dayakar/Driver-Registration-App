"""Bank details service with encryption, account masking, IFSC validation, and payout gating."""

from typing import Any, Dict, Optional

from fastapi import HTTPException, UploadFile, status

from app.config.security import encrypt_sensitive, utc_now
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.models.enums import VerificationStatus
from app.services.driver_service import require_driver_profile
from app.services.status_service import recompute_driver_registration_status
from app.utils.file_handler import (
    ALLOWED_DOCUMENT_MIMES,
    DOCUMENT_EXTENSIONS,
    build_document_url,
    save_upload_file,
)
from app.utils.serializers import serialize_doc
from app.utils.validators import (
    mask_account_number,
    validate_bank_account_number,
    validate_ifsc,
    validate_upi_id,
)


def format_bank_response(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Serialize bank document strictly excluding raw/encrypted account numbers."""
    data = serialize_doc(
        doc,
        exclude=["account_number_encrypted", "cancelled_cheque_path"],
    )
    if data is not None:
        data["cancelled_cheque_url"] = build_document_url(doc.get("cancelled_cheque_path"))
    return data


async def add_bank_details(
    current_user: Dict[str, Any],
    account_holder_name: str,
    bank_name: str,
    account_number: str,
    confirm_account_number: str,
    ifsc_code: str,
    cancelled_cheque: UploadFile,
    upi_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Save encrypted bank and payout details with pending verification status."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    bank_col = get_collection("bank_details")

    if bank_col.find_one({"driver_id": driver_id}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bank details already added. Use PUT /api/bank/update to modify.",
        )

    clean_acc = validate_bank_account_number(account_number)
    clean_confirm = validate_bank_account_number(confirm_account_number)
    if clean_acc != clean_confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="account_number and confirm_account_number do not match.",
        )

    clean_ifsc = validate_ifsc(ifsc_code)
    clean_upi = validate_upi_id(upi_id) if upi_id and upi_id.strip() else None

    cheque_path = await save_upload_file(
        cancelled_cheque, driver_id, "bank", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
    )

    doc = with_timestamps(
        {
            "driver_id": driver_id,
            "account_holder_name": account_holder_name.strip(),
            "bank_name": bank_name.strip(),
            "account_number_encrypted": encrypt_sensitive(clean_acc),
            "masked_account_number": mask_account_number(clean_acc),
            "ifsc_code": clean_ifsc,
            "cancelled_cheque_path": cheque_path,
            "upi_id": clean_upi,
            "verification_status": VerificationStatus.PENDING.value,
            "payout_enabled": False,
            "rejection_reason": None,
            "verified_by": None,
            "verified_at": None,
        },
        is_new=True,
    )

    bank_col.insert_one(doc)
    recompute_driver_registration_status(driver_id)

    created = bank_col.find_one({"driver_id": driver_id})
    return format_bank_response(created)


def get_bank_details(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return masked bank details for the authenticated driver."""
    driver = require_driver_profile(current_user)
    doc = get_collection("bank_details").find_one({"driver_id": driver["driver_id"]})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank details have not been added yet.",
        )
    return format_bank_response(doc)


async def update_bank_details(
    current_user: Dict[str, Any],
    account_holder_name: Optional[str] = None,
    bank_name: Optional[str] = None,
    account_number: Optional[str] = None,
    confirm_account_number: Optional[str] = None,
    ifsc_code: Optional[str] = None,
    cancelled_cheque: Optional[UploadFile] = None,
    upi_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Update bank details, re-encrypt account number, and reset payout/verification flags."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    bank_col = get_collection("bank_details")
    existing = bank_col.find_one({"driver_id": driver_id})
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank record not found. Use POST /api/bank/add first.",
        )

    updates: Dict[str, Any] = {}
    if account_holder_name is not None and account_holder_name.strip():
        updates["account_holder_name"] = account_holder_name.strip()
    if bank_name is not None and bank_name.strip():
        updates["bank_name"] = bank_name.strip()

    if account_number is not None and account_number.strip():
        if not confirm_account_number:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="confirm_account_number is required when updating account_number.",
            )
        clean_acc = validate_bank_account_number(account_number)
        clean_confirm = validate_bank_account_number(confirm_account_number)
        if clean_acc != clean_confirm:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="account_number and confirm_account_number do not match.",
            )
        updates["account_number_encrypted"] = encrypt_sensitive(clean_acc)
        updates["masked_account_number"] = mask_account_number(clean_acc)

    if ifsc_code is not None and ifsc_code.strip():
        updates["ifsc_code"] = validate_ifsc(ifsc_code)

    if upi_id is not None:
        updates["upi_id"] = validate_upi_id(upi_id) if upi_id.strip() else None

    if cancelled_cheque and cancelled_cheque.filename:
        updates["cancelled_cheque_path"] = await save_upload_file(
            cancelled_cheque, driver_id, "bank", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )

    if not updates:
        return format_bank_response(existing)

    # Disabling payouts until re-verified by admin
    updates["verification_status"] = VerificationStatus.PENDING.value
    updates["payout_enabled"] = False
    updates["rejection_reason"] = None
    updates["verified_by"] = None
    updates["verified_at"] = None
    updates["updated_at"] = utc_now()

    bank_col.update_one({"driver_id": driver_id}, {"$set": updates})
    recompute_driver_registration_status(driver_id)

    updated = bank_col.find_one({"driver_id": driver_id})
    return format_bank_response(updated)
