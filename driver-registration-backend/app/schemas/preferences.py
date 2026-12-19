"""Work preferences schemas."""

from typing import List, Optional

from pydantic import BaseModel, Field, field_validator

from app.models.enums import PreferredService, PreferredShift, WorkingType

VALID_DAYS = {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}


class WorkPreferencesCreate(BaseModel):
    preferred_city: str = Field(..., min_length=2, max_length=100, examples=["Bengaluru"])
    preferred_working_areas: List[str] = Field(
        ..., min_length=1, examples=[["Koramangala", "Indiranagar", "HSR Layout"]]
    )
    working_type: WorkingType = Field(..., examples=[WorkingType.FULL_TIME])
    preferred_shift: PreferredShift = Field(..., examples=[PreferredShift.FLEXIBLE])
    available_days: List[str] = Field(
        ..., min_length=1, examples=[["monday", "tuesday", "wednesday", "thursday", "friday"]]
    )
    preferred_service: PreferredService = Field(..., examples=[PreferredService.PASSENGER])
    maximum_working_hours: int = Field(..., ge=1, le=16, examples=[10])
    languages_known: List[str] = Field(..., min_length=1, examples=[["English", "Kannada", "Hindi"]])

    @field_validator("preferred_working_areas", "languages_known")
    @classmethod
    def clean_non_empty_list(cls, values: List[str]) -> List[str]:
        cleaned = [v.strip() for v in values if v and v.strip()]
        if not cleaned:
            raise ValueError("List must contain at least one valid non-empty value.")
        return list(dict.fromkeys(cleaned))

    @field_validator("available_days")
    @classmethod
    def validate_days(cls, values: List[str]) -> List[str]:
        cleaned = [v.strip().lower() for v in values if v and v.strip()]
        invalid = [d for d in cleaned if d not in VALID_DAYS]
        if invalid:
            raise ValueError(f"Invalid day(s): {', '.join(invalid)}. Must be weekday names.")
        if not cleaned:
            raise ValueError("At least one available day is required.")
        return list(dict.fromkeys(cleaned))


class WorkPreferencesUpdate(BaseModel):
    preferred_city: Optional[str] = Field(default=None, min_length=2, max_length=100)
    preferred_working_areas: Optional[List[str]] = None
    working_type: Optional[WorkingType] = None
    preferred_shift: Optional[PreferredShift] = None
    available_days: Optional[List[str]] = None
    preferred_service: Optional[PreferredService] = None
    maximum_working_hours: Optional[int] = Field(default=None, ge=1, le=16)
    languages_known: Optional[List[str]] = None

    @field_validator("preferred_working_areas", "languages_known")
    @classmethod
    def clean_non_empty_list(cls, values: Optional[List[str]]) -> Optional[List[str]]:
        if values is None:
            return None
        cleaned = [v.strip() for v in values if v and v.strip()]
        if not cleaned:
            raise ValueError("List must contain at least one valid non-empty value.")
        return list(dict.fromkeys(cleaned))

    @field_validator("available_days")
    @classmethod
    def validate_days(cls, values: Optional[List[str]]) -> Optional[List[str]]:
        if values is None:
            return None
        cleaned = [v.strip().lower() for v in values if v and v.strip()]
        invalid = [d for d in cleaned if d not in VALID_DAYS]
        if invalid:
            raise ValueError(f"Invalid day(s): {', '.join(invalid)}.")
        if not cleaned:
            raise ValueError("At least one available day is required.")
        return list(dict.fromkeys(cleaned))
