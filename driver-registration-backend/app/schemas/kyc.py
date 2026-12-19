"""KYC validation and response schemas."""

from typing import Optional

from pydantic import BaseModel, Field

from app.models.enums import IDProofType


class KYCResponse(BaseModel):
    driver_id: str
    id_proof_type: IDProofType
    aadhaar_masked: Optional[str] = None
    pan_masked: Optional[str] = None
    aadhaar_document_url: Optional[str] = None
    pan_document_url: Optional[str] = None
    address_proof_url: Optional[str] = None
    selfie_verification_url: Optional[str] = None
    emergency_contact_name: str
    emergency_contact_number: str
    verification_status: str = Field(..., examples=["pending"])
    rejection_reason: Optional[str] = None
    created_at: str
    updated_at: str
