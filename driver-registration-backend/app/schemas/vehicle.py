"""Vehicle registration response schemas."""

from typing import List, Optional

from pydantic import BaseModel, Field


class VehicleResponse(BaseModel):
    driver_id: str
    vehicle_ownership: str
    vehicle_type: str
    registration_number: str
    vehicle_brand: str
    vehicle_model: str
    manufacturing_year: int
    vehicle_colour: str
    fuel_type: str
    rc_document_url: Optional[str] = None
    insurance_document_url: Optional[str] = None
    fitness_certificate_url: Optional[str] = None
    permit_details: Optional[str] = None
    permit_document_url: Optional[str] = None
    vehicle_photo_urls: List[str] = Field(default_factory=list)
    verification_status: str
    rejection_reason: Optional[str] = None
    created_at: str
    updated_at: str
