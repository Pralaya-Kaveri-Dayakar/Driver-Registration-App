"""Bank and payment details response schemas."""

from typing import Optional

from pydantic import BaseModel, Field


class BankDetailsResponse(BaseModel):
    driver_id: str
    account_holder_name: str
    bank_name: str
    masked_account_number: str = Field(..., examples=["XXXXXX1234"])
    ifsc_code: str
    cancelled_cheque_url: Optional[str] = None
    upi_id: Optional[str] = None
    verification_status: str
    payout_enabled: bool = False
    rejection_reason: Optional[str] = None
    created_at: str
    updated_at: str
