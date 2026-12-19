"""Admin authentication, dashboard, driver review, and approval routes."""

from typing import Optional

from fastapi import APIRouter, Body, Depends, Query

from app.config.security import get_current_admin
from app.models.enums import ReviewSection
from app.schemas.admin import (
    AdminLoginRequest,
    DriverApproveRequest,
    DriverRejectRequest,
    VerificationDecisionRequest,
)
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import admin_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/admin", tags=["Admin Management"])


@router.post(
    "/login",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Administrator login",
    description="Authenticates an admin account with email & password and returns JWT tokens.",
)
def admin_login_endpoint(payload: AdminLoginRequest):
    data = admin_service.admin_login(payload)
    return success_response("Admin login successful.", data=data)


@router.get(
    "/dashboard",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get admin verification dashboard metrics",
    description="Returns counts of total, pending, approved, rejected, active drivers and pending section reviews.",
)
def admin_dashboard_endpoint(current_admin=Depends(get_current_admin)):
    data = admin_service.get_dashboard_stats()
    return success_response("Dashboard statistics retrieved successfully.", data=data)


@router.get(
    "/drivers",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Search and filter registered drivers",
    description="Supports pagination, text search (name/mobile/email/driver_id), and status/city filters.",
)
def admin_list_drivers_endpoint(
    search: Optional[str] = Query(default=None, description="Search by driver_id, name, mobile, or email"),
    registration_status: Optional[str] = Query(default=None),
    account_status: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    kyc_status: Optional[str] = Query(default=None),
    license_status: Optional[str] = Query(default=None),
    vehicle_status: Optional[str] = Query(default=None),
    bank_status: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_admin=Depends(get_current_admin),
):
    data = admin_service.list_drivers(
        search=search,
        registration_status=registration_status,
        account_status=account_status,
        city=city,
        kyc_status=kyc_status,
        license_status=license_status,
        vehicle_status=vehicle_status,
        bank_status=bank_status,
        page=page,
        limit=limit,
    )
    return success_response("Drivers list retrieved successfully.", data=data)


@router.get(
    "/drivers/{driver_id}",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get complete driver dossier",
    description="Returns driver profile, KYC, licence, vehicle, bank (masked), work preferences, and review history.",
)
def admin_driver_detail_endpoint(
    driver_id: str,
    current_admin=Depends(get_current_admin),
):
    data = admin_service.get_driver_full_details(driver_id)
    return success_response("Driver full details retrieved successfully.", data=data)


@router.put(
    "/kyc/{driver_id}/verify",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Verify or reject driver KYC",
)
def verify_kyc_endpoint(
    driver_id: str,
    payload: VerificationDecisionRequest,
    current_admin=Depends(get_current_admin),
):
    data = admin_service.verify_driver_section(driver_id, ReviewSection.KYC, payload, current_admin)
    return success_response(f"Driver KYC marked as {payload.status}.", data=data)


@router.put(
    "/license/{driver_id}/verify",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Verify or reject driver driving licence",
)
def verify_license_endpoint(
    driver_id: str,
    payload: VerificationDecisionRequest,
    current_admin=Depends(get_current_admin),
):
    data = admin_service.verify_driver_section(driver_id, ReviewSection.LICENSE, payload, current_admin)
    return success_response(f"Driver driving licence marked as {payload.status}.", data=data)


@router.put(
    "/vehicle/{driver_id}/verify",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Verify or reject driver vehicle",
)
def verify_vehicle_endpoint(
    driver_id: str,
    payload: VerificationDecisionRequest,
    current_admin=Depends(get_current_admin),
):
    data = admin_service.verify_driver_section(driver_id, ReviewSection.VEHICLE, payload, current_admin)
    return success_response(f"Driver vehicle marked as {payload.status}.", data=data)


@router.put(
    "/bank/{driver_id}/verify",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Verify or reject driver bank details",
    description="Approving bank verification enables payouts for the driver.",
)
def verify_bank_endpoint(
    driver_id: str,
    payload: VerificationDecisionRequest,
    current_admin=Depends(get_current_admin),
):
    data = admin_service.verify_driver_section(driver_id, ReviewSection.BANK, payload, current_admin)
    return success_response(f"Driver bank details marked as {payload.status}.", data=data)


@router.put(
    "/drivers/{driver_id}/approve",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Approve final driver registration",
    description="Activates the driver account only after personal info, KYC, licence, vehicle, and bank are verified.",
)
def approve_driver_endpoint(
    driver_id: str,
    payload: Optional[DriverApproveRequest] = Body(default=None),
    current_admin=Depends(get_current_admin),
):
    req = payload or DriverApproveRequest()
    data = admin_service.approve_driver(driver_id, req, current_admin)
    return success_response("Driver registration approved and account activated.", data=data)


@router.put(
    "/drivers/{driver_id}/reject",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Reject driver registration",
    description="Rejects driver registration with a required rejection reason and keeps account inactive.",
)
def reject_driver_endpoint(
    driver_id: str,
    payload: DriverRejectRequest,
    current_admin=Depends(get_current_admin),
):
    data = admin_service.reject_driver(driver_id, payload, current_admin)
    return success_response("Driver registration rejected.", data=data)
