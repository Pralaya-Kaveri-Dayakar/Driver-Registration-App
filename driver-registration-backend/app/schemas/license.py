"""Driving licence validation and response schemas."""

from typing import Optional

from pydantic import BaseModel, Field


class LicenseResponse(BaseModel):
    driver_id: str
    licence_number: str
    issuing_state: str
    issue_date: str
    expiry_date: str
    licence_category: str
    front_image_url: Optional[str] = None
    back_image_url: Optional[str] = None
    verification_status: str = Field(..., examples=["pending"])
    rejection_reason: Optional[str] = None
    created_at: str
    updated_at: str
