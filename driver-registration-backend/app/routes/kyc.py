"""KYC verification routes."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.config.security import get_current_driver
from app.models.enums import IDProofType
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import kyc_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/kyc", tags=["KYC Verification"])


@router.post(
    "/upload",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Upload KYC documents",
    description=(
        "Uploads identity proof, address proof, selfie verification, and emergency contact details. "
        "Sensitive numbers are encrypted at rest and masked in responses. Verification status starts as 'pending'."
    ),
)
async def upload_kyc_endpoint(
    id_proof_type: IDProofType = Form(...),
    emergency_contact_name: str = Form(..., min_length=2, max_length=120),
    emergency_contact_number: str = Form(...),
    aadhaar_number: Optional[str] = Form(default=None),
    pan_number: Optional[str] = Form(default=None),
    aadhaar_document: Optional[UploadFile] = File(default=None),
    pan_document: Optional[UploadFile] = File(default=None),
    address_proof: UploadFile = File(...),
    selfie_verification: UploadFile = File(...),
    current_user=Depends(get_current_driver),
):
    data = await kyc_service.upload_kyc(
        current_user=current_user,
        id_proof_type=id_proof_type,
        emergency_contact_name=emergency_contact_name,
        emergency_contact_number=emergency_contact_number,
        aadhaar_number=aadhaar_number,
        pan_number=pan_number,
        aadhaar_document=aadhaar_document,
        pan_document=pan_document,
        address_proof=address_proof,
        selfie_verification=selfie_verification,
    )
    return success_response("KYC documents uploaded successfully and pending verification.", data=data)


@router.get(
    "/status",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get KYC verification status",
    description="Returns masked KYC details, document URLs, and current verification status.",
)
def get_kyc_status_endpoint(current_user=Depends(get_current_driver)):
    data = kyc_service.get_kyc_status(current_user)
    return success_response("KYC status retrieved successfully.", data=data)


@router.put(
    "/update",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Update KYC details or documents",
    description="Updates KYC fields or replaces uploaded documents and resets verification status to 'pending'.",
)
async def update_kyc_endpoint(
    id_proof_type: Optional[IDProofType] = Form(default=None),
    aadhaar_number: Optional[str] = Form(default=None),
    pan_number: Optional[str] = Form(default=None),
    emergency_contact_name: Optional[str] = Form(default=None),
    emergency_contact_number: Optional[str] = Form(default=None),
    aadhaar_document: Optional[UploadFile] = File(default=None),
    pan_document: Optional[UploadFile] = File(default=None),
    address_proof: Optional[UploadFile] = File(default=None),
    selfie_verification: Optional[UploadFile] = File(default=None),
    current_user=Depends(get_current_driver),
):
    data = await kyc_service.update_kyc(
        current_user=current_user,
        id_proof_type=id_proof_type,
        aadhaar_number=aadhaar_number,
        pan_number=pan_number,
        emergency_contact_name=emergency_contact_name,
        emergency_contact_number=emergency_contact_number,
        aadhaar_document=aadhaar_document,
        pan_document=pan_document,
        address_proof=address_proof,
        selfie_verification=selfie_verification,
    )
    return success_response("KYC details updated successfully and queued for re-verification.", data=data)
