"""Vehicle registration routes."""

from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.config.security import get_current_driver
from app.models.enums import FuelType, VehicleOwnership, VehicleType
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import vehicle_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/vehicles", tags=["Vehicle Registration"])


@router.post(
    "/add",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Register driver vehicle",
    description="Adds vehicle specifications, RC, insurance, optional fitness/permit documents, and vehicle photos.",
)
async def add_vehicle_endpoint(
    vehicle_ownership: VehicleOwnership = Form(...),
    vehicle_type: VehicleType = Form(...),
    registration_number: str = Form(..., min_length=5, max_length=15),
    vehicle_brand: str = Form(..., min_length=2, max_length=80),
    vehicle_model: str = Form(..., min_length=1, max_length=80),
    manufacturing_year: int = Form(..., ge=1995, le=2030),
    vehicle_colour: str = Form(..., min_length=2, max_length=50),
    fuel_type: FuelType = Form(...),
    rc_document: UploadFile = File(...),
    insurance_document: UploadFile = File(...),
    vehicle_photos: List[UploadFile] = File(...),
    fitness_certificate: Optional[UploadFile] = File(default=None),
    permit_details: Optional[str] = Form(default=None),
    permit_document: Optional[UploadFile] = File(default=None),
    current_user=Depends(get_current_driver),
):
    data = await vehicle_service.add_vehicle(
        current_user=current_user,
        vehicle_ownership=vehicle_ownership,
        vehicle_type=vehicle_type,
        registration_number=registration_number,
        vehicle_brand=vehicle_brand,
        vehicle_model=vehicle_model,
        manufacturing_year=manufacturing_year,
        vehicle_colour=vehicle_colour,
        fuel_type=fuel_type,
        rc_document=rc_document,
        insurance_document=insurance_document,
        vehicle_photos=vehicle_photos,
        fitness_certificate=fitness_certificate,
        permit_details=permit_details,
        permit_document=permit_document,
    )
    return success_response("Vehicle registered successfully and pending verification.", data=data)


@router.get(
    "/details",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get registered vehicle details",
    description="Returns the authenticated driver's registered vehicle details and document URLs.",
)
def get_vehicle_details_endpoint(current_user=Depends(get_current_driver)):
    data = vehicle_service.get_vehicle_details(current_user)
    return success_response("Vehicle details retrieved successfully.", data=data)


@router.put(
    "/update",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Update vehicle details or documents",
    description="Updates vehicle details or replaces uploaded documents and resets verification status to 'pending'.",
)
async def update_vehicle_endpoint(
    vehicle_ownership: Optional[VehicleOwnership] = Form(default=None),
    vehicle_type: Optional[VehicleType] = Form(default=None),
    registration_number: Optional[str] = Form(default=None),
    vehicle_brand: Optional[str] = Form(default=None),
    vehicle_model: Optional[str] = Form(default=None),
    manufacturing_year: Optional[int] = Form(default=None),
    vehicle_colour: Optional[str] = Form(default=None),
    fuel_type: Optional[FuelType] = Form(default=None),
    rc_document: Optional[UploadFile] = File(default=None),
    insurance_document: Optional[UploadFile] = File(default=None),
    fitness_certificate: Optional[UploadFile] = File(default=None),
    permit_details: Optional[str] = Form(default=None),
    permit_document: Optional[UploadFile] = File(default=None),
    vehicle_photos: Optional[List[UploadFile]] = File(default=None),
    current_user=Depends(get_current_driver),
):
    data = await vehicle_service.update_vehicle(
        current_user=current_user,
        vehicle_ownership=vehicle_ownership,
        vehicle_type=vehicle_type,
        registration_number=registration_number,
        vehicle_brand=vehicle_brand,
        vehicle_model=vehicle_model,
        manufacturing_year=manufacturing_year,
        vehicle_colour=vehicle_colour,
        fuel_type=fuel_type,
        rc_document=rc_document,
        insurance_document=insurance_document,
        fitness_certificate=fitness_certificate,
        permit_details=permit_details,
        permit_document=permit_document,
        vehicle_photos=vehicle_photos,
    )
    return success_response("Vehicle details updated successfully.", data=data)
