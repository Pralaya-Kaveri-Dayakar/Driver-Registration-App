"""Driver personal profile and registration status schemas."""

from typing import Dict, List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import Gender
from app.utils.validators import normalize_mobile, parse_iso_date, validate_pin_code


class DriverRegisterPayload(BaseModel):
    """Validation schema for driver personal registration fields."""

    full_name: str = Field(..., min_length=2, max_length=120)
    mobile_number: Optional[str] = None
    email: EmailStr
    date_of_birth: str
    gender: Optional[Gender] = None
    residential_address: str = Field(..., min_length=5, max_length=500)
    city: str = Field(..., min_length=2, max_length=100)
    state: str = Field(..., min_length=2, max_length=100)
    pin_code: str
    accepted_terms: bool = True
    accepted_privacy_policy: bool = True
    accepted_code_of_conduct: bool = True
    accepted_safety_guidelines: bool = True

    @field_validator("mobile_number")
    @classmethod
    def check_mobile(cls, value: Optional[str]) -> Optional[str]:
        if value is None or value == "":
            return None
        return normalize_mobile(value)

    @field_validator("date_of_birth")
    @classmethod
    def check_dob(cls, value: str) -> str:
        dob = parse_iso_date(value, "date_of_birth")
        from datetime import date

        today = date.today()
        age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        if age < 18:
            raise ValueError("Driver must be at least 18 years old.")
        if age > 85:
            raise ValueError("Please provide a valid date of birth.")
        return dob.isoformat()

    @field_validator("pin_code")
    @classmethod
    def check_pin(cls, value: str) -> str:
        return validate_pin_code(value)


class DriverProfileResponse(BaseModel):
    driver_id: str
    user_id: str
    full_name: str
    mobile_number: str
    email: EmailStr
    date_of_birth: str
    gender: Optional[str] = None
    profile_photo_url: Optional[str] = None
    residential_address: str
    city: str
    state: str
    pin_code: str
    registration_status: str
    account_status: str
    created_at: str
    updated_at: str


class RegistrationStatusResponse(BaseModel):
    driver_id: str
    personal_info_status: str
    kyc_status: str
    license_status: str
    vehicle_status: str
    bank_status: str
    preferences_status: str
    overall_registration_status: str
    completion_percentage: int
    next_step: Optional[str] = None
    rejection_reasons: Dict[str, str] = Field(default_factory=dict)
    rejection_history: List[Dict[str, str]] = Field(default_factory=list)
    account_activation_status: str
    payout_enabled: bool
