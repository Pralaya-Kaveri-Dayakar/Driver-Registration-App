"""Authentication routes: OTP send/verify, token refresh, and logout."""

from typing import Optional

from fastapi import APIRouter, Body, Depends

from app.config.security import get_current_user
from app.config.settings import get_settings
from app.schemas.auth import (
    FirebaseVerifyRequest,
    LogoutRequest,
    RefreshTokenRequest,
    SendOTPRequest,
    VerifyOTPRequest,
)
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.services import auth_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/auth", tags=["Authentication & OTP"])


@router.get(
    "/otp-config",
    response_model=APIResponseSchema,
    summary="Get active OTP authentication mode",
    description="Returns whether client-side Firebase Phone Auth is active or standard backend OTP is used.",
)
def otp_config_endpoint():
    settings = get_settings()
    firebase_active = (
        settings.FIREBASE_ENABLED and settings.SMS_PROVIDER.strip().lower() == "firebase"
    )
    return success_response(
        "OTP configuration retrieved.",
        data={
            "provider": "firebase" if firebase_active else settings.SMS_PROVIDER.strip().lower(),
            "firebase_enabled": firebase_active,
            "firebase_project_id": settings.FIREBASE_PROJECT_ID if firebase_active else None,
            "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
        },
    )


@router.post(
    "/firebase-verify",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Verify Firebase Phone Auth ID token and issue JWT tokens",
    description=(
        "Verifies a Firebase ID token issued after SMS OTP verification using Firebase Admin SDK "
        "and returns backend JWT access and refresh tokens."
    ),
)
def firebase_verify_endpoint(payload: FirebaseVerifyRequest):
    data = auth_service.verify_firebase_token(payload.id_token)
    return success_response("Firebase phone authentication verified.", data=data)


@router.post(
    "/send-otp",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Send OTP to driver mobile number",
    description=(
        "Generates a secure random OTP, stores its HMAC hash with expiration in MongoDB, "
        "enforces resend cooldown and rate limits, and dispatches the SMS."
    ),
)
def send_otp_endpoint(payload: SendOTPRequest):
    data = auth_service.send_otp(payload.mobile_number)
    return success_response("OTP sent successfully.", data=data)


@router.post(
    "/verify-otp",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Verify OTP and issue JWT tokens",
    description=(
        "Validates the OTP against expiration and maximum attempts, creates or loads the driver user, "
        "and returns JWT access and refresh tokens."
    ),
)
def verify_otp_endpoint(payload: VerifyOTPRequest):
    data = auth_service.verify_otp(payload.mobile_number, payload.otp)
    return success_response("OTP verified successfully.", data=data)


@router.post(
    "/refresh-token",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Refresh JWT access token",
    description="Validates a JWT refresh token and issues a rotated access and refresh token pair.",
)
def refresh_token_endpoint(payload: RefreshTokenRequest):
    data = auth_service.refresh_auth_tokens(payload.refresh_token)
    return success_response("Token refreshed successfully.", data=data)


@router.post(
    "/logout",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Logout and revoke active tokens",
    description="Revokes the caller's active JWT access token and clears refresh token session(s).",
)
def logout_endpoint(
    payload: Optional[LogoutRequest] = Body(default=None),
    current_user=Depends(get_current_user),
):
    refresh_tok = payload.refresh_token if payload else None
    data = auth_service.logout_user(current_user, refresh_tok)
    return success_response("Logged out successfully.", data=data)
