"""Authentication and OTP Pydantic schemas."""

from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.utils.validators import normalize_mobile


class SendOTPRequest(BaseModel):
    mobile_number: str = Field(
        ...,
        description="Driver mobile number (10-digit Indian mobile or E.164 format).",
        examples=["9876543210"],
    )

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, value: str) -> str:
        return normalize_mobile(value)


class VerifyOTPRequest(BaseModel):
    mobile_number: str = Field(
        ...,
        description="Mobile number that received the OTP.",
        examples=["9876543210"],
    )
    otp: str = Field(
        ...,
        min_length=4,
        max_length=10,
        description="One-time password received via SMS.",
        examples=["123456"],
    )

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, value: str) -> str:
        return normalize_mobile(value)

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.isdigit():
            raise ValueError("OTP must contain only numeric digits.")
        return cleaned


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., description="Valid JWT refresh token.")


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = Field(
        default=None,
        description="Optional refresh token to revoke alongside the current access token.",
    )


class FirebaseVerifyRequest(BaseModel):
    id_token: str = Field(
        ...,
        min_length=20,
        description="Firebase Auth ID token obtained after client-side Phone OTP verification.",
    )
