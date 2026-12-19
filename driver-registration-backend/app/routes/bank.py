"""Bank and payout details routes."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.config.security import get_current_driver
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import bank_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/bank", tags=["Bank & Payment Details"])


@router.post(
    "/add",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Add bank and payout details",
    description=(
        "Validates account numbers and IFSC format, encrypts account number at rest, "
        "stores cancelled cheque/passbook document, and returns masked account number."
    ),
)
async def add_bank_endpoint(
    account_holder_name: str = Form(..., min_length=2, max_length=120),
    bank_name: str = Form(..., min_length=2, max_length=120),
    account_number: str = Form(..., min_length=9, max_length=18),
    confirm_account_number: str = Form(..., min_length=9, max_length=18),
    ifsc_code: str = Form(..., min_length=11, max_length=11),
    cancelled_cheque: UploadFile = File(..., description="Cancelled cheque or bank passbook copy"),
    upi_id: Optional[str] = Form(default=None),
    current_user=Depends(get_current_driver),
):
    data = await bank_service.add_bank_details(
        current_user=current_user,
        account_holder_name=account_holder_name,
        bank_name=bank_name,
        account_number=account_number,
        confirm_account_number=confirm_account_number,
        ifsc_code=ifsc_code,
        cancelled_cheque=cancelled_cheque,
        upi_id=upi_id,
    )
    return success_response("Bank details added successfully and pending verification.", data=data)


@router.get(
    "/details",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get masked bank details",
    description="Returns driver bank details with masked account number and payout status.",
)
def get_bank_details_endpoint(current_user=Depends(get_current_driver)):
    data = bank_service.get_bank_details(current_user)
    return success_response("Bank details retrieved successfully.", data=data)


@router.put(
    "/update",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Update bank details",
    description="Updates bank fields or cancelled cheque and resets verification and payout flags until re-verified.",
)
async def update_bank_endpoint(
    account_holder_name: Optional[str] = Form(default=None),
    bank_name: Optional[str] = Form(default=None),
    account_number: Optional[str] = Form(default=None),
    confirm_account_number: Optional[str] = Form(default=None),
    ifsc_code: Optional[str] = Form(default=None),
    cancelled_cheque: Optional[UploadFile] = File(default=None),
    upi_id: Optional[str] = Form(default=None),
    current_user=Depends(get_current_driver),
):
    data = await bank_service.update_bank_details(
        current_user=current_user,
        account_holder_name=account_holder_name,
        bank_name=bank_name,
        account_number=account_number,
        confirm_account_number=confirm_account_number,
        ifsc_code=ifsc_code,
        cancelled_cheque=cancelled_cheque,
        upi_id=upi_id,
    )
    return success_response("Bank details updated successfully.", data=data)
