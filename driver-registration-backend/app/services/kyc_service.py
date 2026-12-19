"""KYC verification document upload, encryption, masking, and status service."""

from typing import Any, Dict, Optional

from fastapi import HTTPException, UploadFile, status

from app.config.security import encrypt_sensitive, utc_now
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.models.enums import IDProofType, VerificationStatus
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
from app.utils.validators import (
    mask_aadhaar,
    mask_pan,
    normalize_mobile,
    validate_aadhaar,
    validate_pan,
)


def format_kyc_response(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Serialize KYC document without exposing encrypted/raw Aadhaar or PAN numbers."""
    data = serialize_doc(
        doc,
        exclude=[
            "aadhaar_encrypted",
            "pan_encrypted",
            "aadhaar_document_path",
            "pan_document_path",
            "address_proof_path",
            "selfie_verification_path",
        ],
    )
    if data is not None:
        data["aadhaar_document_url"] = build_document_url(doc.get("aadhaar_document_path"))
        data["pan_document_url"] = build_document_url(doc.get("pan_document_path"))
        data["address_proof_url"] = build_document_url(doc.get("address_proof_path"))
        data["selfie_verification_url"] = build_document_url(doc.get("selfie_verification_path"))
    return data


async def upload_kyc(
    current_user: Dict[str, Any],
    id_proof_type: IDProofType,
    emergency_contact_name: str,
    emergency_contact_number: str,
    aadhaar_number: Optional[str] = None,
    pan_number: Optional[str] = None,
    aadhaar_document: Optional[UploadFile] = None,
    pan_document: Optional[UploadFile] = None,
    address_proof: Optional[UploadFile] = None,
    selfie_verification: Optional[UploadFile] = None,
) -> Dict[str, Any]:
    """Upload initial KYC identity and address verification documents."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    kyc_col = get_collection("kyc_documents")

    if kyc_col.find_one({"driver_id": driver_id}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="KYC documents already submitted. Use PUT /api/kyc/update to modify.",
        )

    if id_proof_type == IDProofType.AADHAAR:
        if not aadhaar_number:
            raise HTTPException(status_code=400, detail="aadhaar_number is required when id_proof_type is aadhaar.")
        if not aadhaar_document or not aadhaar_document.filename:
            raise HTTPException(status_code=400, detail="aadhaar_document upload is required for Aadhaar KYC.")

    if id_proof_type == IDProofType.PAN:
        if not pan_number:
            raise HTTPException(status_code=400, detail="pan_number is required when id_proof_type is pan.")
        if not pan_document or not pan_document.filename:
            raise HTTPException(status_code=400, detail="pan_document upload is required for PAN KYC.")

    if not address_proof or not address_proof.filename:
        raise HTTPException(status_code=400, detail="address_proof document is required.")
    if not selfie_verification or not selfie_verification.filename:
        raise HTTPException(status_code=400, detail="selfie_verification photo is required.")

    clean_aadhaar = validate_aadhaar(aadhaar_number) if aadhaar_number else None
    clean_pan = validate_pan(pan_number) if pan_number else None
    clean_emergency_name = emergency_contact_name.strip()
    if len(clean_emergency_name) < 2:
        raise HTTPException(status_code=400, detail="emergency_contact_name must be at least 2 characters.")
    clean_emergency_mobile = normalize_mobile(emergency_contact_number)

    aadhaar_path = (
        await save_upload_file(aadhaar_document, driver_id, "kyc", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES)
        if aadhaar_document and aadhaar_document.filename
        else None
    )
    pan_path = (
        await save_upload_file(pan_document, driver_id, "kyc", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES)
        if pan_document and pan_document.filename
        else None
    )
    address_path = await save_upload_file(
        address_proof, driver_id, "kyc", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
    )
    selfie_path = await save_upload_file(
        selfie_verification, driver_id, "kyc", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
    )

    kyc_doc = with_timestamps(
        {
            "driver_id": driver_id,
            "id_proof_type": id_proof_type.value,
            "aadhaar_encrypted": encrypt_sensitive(clean_aadhaar) if clean_aadhaar else None,
            "aadhaar_masked": mask_aadhaar(clean_aadhaar) if clean_aadhaar else None,
            "pan_encrypted": encrypt_sensitive(clean_pan) if clean_pan else None,
            "pan_masked": mask_pan(clean_pan) if clean_pan else None,
            "aadhaar_document_path": aadhaar_path,
            "pan_document_path": pan_path,
            "address_proof_path": address_path,
            "selfie_verification_path": selfie_path,
            "emergency_contact_name": clean_emergency_name,
            "emergency_contact_number": clean_emergency_mobile,
            "verification_status": VerificationStatus.PENDING.value,
            "rejection_reason": None,
            "verified_by": None,
            "verified_at": None,
        },
        is_new=True,
    )
    kyc_col.insert_one(kyc_doc)
    recompute_driver_registration_status(driver_id)

    created = kyc_col.find_one({"driver_id": driver_id})
    return format_kyc_response(created)


def get_kyc_status(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return KYC verification details and status for the authenticated driver."""
    driver = require_driver_profile(current_user)
    doc = get_collection("kyc_documents").find_one({"driver_id": driver["driver_id"]})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KYC documents have not been submitted yet.",
        )
    return format_kyc_response(doc)


async def update_kyc(
    current_user: Dict[str, Any],
    id_proof_type: Optional[IDProofType] = None,
    aadhaar_number: Optional[str] = None,
    pan_number: Optional[str] = None,
    emergency_contact_name: Optional[str] = None,
    emergency_contact_number: Optional[str] = None,
    aadhaar_document: Optional[UploadFile] = None,
    pan_document: Optional[UploadFile] = None,
    address_proof: Optional[UploadFile] = None,
    selfie_verification: Optional[UploadFile] = None,
) -> Dict[str, Any]:
    """Update KYC details or re-upload documents; resets verification status to pending."""
    driver = require_driver_profile(current_user)
    driver_id = driver["driver_id"]
    kyc_col = get_collection("kyc_documents")
    existing = kyc_col.find_one({"driver_id": driver_id})
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="KYC record not found. Submit initial KYC using POST /api/kyc/upload.",
        )

    updates: Dict[str, Any] = {}
    if id_proof_type is not None:
        updates["id_proof_type"] = id_proof_type.value
    if aadhaar_number is not None and aadhaar_number.strip():
        clean_aadhaar = validate_aadhaar(aadhaar_number)
        updates["aadhaar_encrypted"] = encrypt_sensitive(clean_aadhaar)
        updates["aadhaar_masked"] = mask_aadhaar(clean_aadhaar)
    if pan_number is not None and pan_number.strip():
        clean_pan = validate_pan(pan_number)
        updates["pan_encrypted"] = encrypt_sensitive(clean_pan)
        updates["pan_masked"] = mask_pan(clean_pan)
    if emergency_contact_name is not None and emergency_contact_name.strip():
        if len(emergency_contact_name.strip()) < 2:
            raise HTTPException(status_code=400, detail="emergency_contact_name must be at least 2 characters.")
        updates["emergency_contact_name"] = emergency_contact_name.strip()
    if emergency_contact_number is not None and emergency_contact_number.strip():
        updates["emergency_contact_number"] = normalize_mobile(emergency_contact_number)

    if aadhaar_document and aadhaar_document.filename:
        updates["aadhaar_document_path"] = await save_upload_file(
            aadhaar_document, driver_id, "kyc", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
    if pan_document and pan_document.filename:
        updates["pan_document_path"] = await save_upload_file(
            pan_document, driver_id, "kyc", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
    if address_proof and address_proof.filename:
        updates["address_proof_path"] = await save_upload_file(
            address_proof, driver_id, "kyc", DOCUMENT_EXTENSIONS, ALLOWED_DOCUMENT_MIMES
        )
    if selfie_verification and selfie_verification.filename:
        updates["selfie_verification_path"] = await save_upload_file(
            selfie_verification, driver_id, "kyc", IMAGE_EXTENSIONS, ALLOWED_IMAGE_MIMES
        )

    if not updates:
        return format_kyc_response(existing)

    # Re-submission always requires fresh admin verification
    updates["verification_status"] = VerificationStatus.PENDING.value
    updates["rejection_reason"] = None
    updates["verified_by"] = None
    updates["verified_at"] = None
    updates["updated_at"] = utc_now()

    kyc_col.update_one({"driver_id": driver_id}, {"$set": updates})
    recompute_driver_registration_status(driver_id)

    updated = kyc_col.find_one({"driver_id": driver_id})
    return format_kyc_response(updated)
