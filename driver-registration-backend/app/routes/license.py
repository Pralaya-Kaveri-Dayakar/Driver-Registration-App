"""Driving licence routes."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.config.security import get_current_driver
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import license_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/license", tags=["Driving Licence"])


@router.post(
    "/add",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Add driving licence details",
    description="Submits driving licence number, dates (validated against expiry), category, and front/back images.",
)
async def add_license_endpoint(
    licence_number: str = Form(..., min_length=6, max_length=25),
    issuing_state: str = Form(..., min_length=2, max_length=100),
    issue_date: str = Form(..., description="Issue date (YYYY-MM-DD)"),
    expiry_date: str = Form(..., description="Expiry date (YYYY-MM-DD, must be in the future)"),
    licence_category: str = Form(..., description="e.g., LMV, MCWG, TRANS"),
    front_image: UploadFile = File(...),
    back_image: UploadFile = File(...),
    current_user=Depends(get_current_driver),
):
    data = await license_service.add_license(
        current_user=current_user,
        licence_number=licence_number,
        issuing_state=issuing_state,
        issue_date=issue_date,
        expiry_date=expiry_date,
        licence_category=licence_category,
        front_image=front_image,
        back_image=back_image,
    )
    return success_response("Driving licence added successfully and pending verification.", data=data)


@router.get(
    "/details",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get driving licence details",
    description="Returns the authenticated driver's driving licence details and verification status.",
)
def get_license_details_endpoint(current_user=Depends(get_current_driver)):
    data = license_service.get_license_details(current_user)
    return success_response("Driving licence details retrieved successfully.", data=data)


@router.put(
    "/update",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Update driving licence details",
    description="Updates licence fields or images and resets verification status to 'pending'.",
)
async def update_license_endpoint(
    licence_number: Optional[str] = Form(default=None),
    issuing_state: Optional[str] = Form(default=None),
    issue_date: Optional[str] = Form(default=None),
    expiry_date: Optional[str] = Form(default=None),
    licence_category: Optional[str] = Form(default=None),
    front_image: Optional[UploadFile] = File(default=None),
    back_image: Optional[UploadFile] = File(default=None),
    current_user=Depends(get_current_driver),
):
    data = await license_service.update_license(
        current_user=current_user,
        licence_number=licence_number,
        issuing_state=issuing_state,
        issue_date=issue_date,
        expiry_date=expiry_date,
        licence_category=licence_category,
        front_image=front_image,
        back_image=back_image,
    )
    return success_response("Driving licence updated successfully.", data=data)
