"""Admin authentication, review, and driver verification schemas."""

from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator


class AdminLoginRequest(BaseModel):
    email: EmailStr = Field(..., examples=["admin@driverapp.com"])
    password: str = Field(..., min_length=6, examples=["ChangeMeAdmin@123"])


class VerificationDecisionRequest(BaseModel):
    status: Literal["verified", "rejected"] = Field(
        ..., description="Verification decision: 'verified' or 'rejected'."
    )
    rejection_reason: Optional[str] = Field(
        default=None,
        max_length=500,
        description="Required when status is 'rejected'.",
        examples=["Uploaded document is blurry and unreadable."],
    )
    notes: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_rejection_reason(self):
        if self.status == "rejected" and (not self.rejection_reason or not self.rejection_reason.strip()):
            raise ValueError("rejection_reason is required when rejecting a section.")
        return self


class DriverRejectRequest(BaseModel):
    rejection_reason: str = Field(
        ...,
        min_length=5,
        max_length=500,
        description="Clear reason for rejecting the driver's registration.",
        examples=["Driving licence expired and KYC address proof mismatch."],
    )
    notes: Optional[str] = Field(default=None, max_length=500)


class DriverApproveRequest(BaseModel):
    notes: Optional[str] = Field(
        default="All documents verified and registration approved.",
        max_length=500,
    )
