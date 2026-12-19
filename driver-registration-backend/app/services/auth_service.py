"""OTP authentication, JWT issuance, token rotation, and logout service."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from bson import ObjectId
from fastapi import HTTPException, status

from app.config.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    generate_secure_otp,
    hash_otp,
    utc_now,
    verify_otp_hash,
)
from app.config.settings import get_settings
from app.database.mongodb import get_collection
from app.models.documents import with_timestamps
from app.models.enums import UserRole
from app.utils.firebase_auth import verify_firebase_id_token
from app.utils.sms import send_otp_sms
from app.utils.validators import normalize_mobile


def _ensure_utc(dt: datetime) -> datetime:
    """Normalize naive datetimes returned by PyMongo to UTC-aware."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def send_otp(mobile_number: str) -> Dict[str, Any]:
    """Generate, persist, rate-limit, and dispatch an OTP for a mobile number."""
    settings = get_settings()
    if settings.SMS_PROVIDER.strip().lower() == "firebase" and settings.FIREBASE_ENABLED:
        return {
            "mobile_number": mobile_number,
            "mode": "firebase",
            "expires_in_seconds": settings.OTP_EXPIRE_SECONDS,
            "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
            "sms_delivery": "firebase_client",
        }

    otp_col = get_collection("otp_verifications")
    now = utc_now()

    # 1. Rate limiting across sliding window
    window_start = now - timedelta(seconds=settings.OTP_RATE_LIMIT_WINDOW_SECONDS)
    recent_count = otp_col.count_documents(
        {
            "mobile_number": mobile_number,
            "created_at": {"$gte": window_start},
        }
    )
    if recent_count >= settings.OTP_RATE_LIMIT_MAX_REQUESTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"OTP rate limit exceeded. Maximum {settings.OTP_RATE_LIMIT_MAX_REQUESTS} "
                f"requests allowed per {settings.OTP_RATE_LIMIT_WINDOW_SECONDS // 60} minutes."
            ),
        )

    # 2. Resend cooldown check
    latest_otp = otp_col.find_one(
        {"mobile_number": mobile_number},
        sort=[("created_at", -1)],
    )
    if latest_otp:
        last_created = _ensure_utc(latest_otp["created_at"])
        elapsed = (now - last_created).total_seconds()
        if elapsed < settings.OTP_RESEND_COOLDOWN_SECONDS:
            retry_after = int(settings.OTP_RESEND_COOLDOWN_SECONDS - elapsed) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {retry_after} second(s) before requesting a new OTP.",
                headers={"Retry-After": str(retry_after)},
            )

    # 3. Generate OTP (supports explicit dev test code strictly outside production)
    if settings.is_dev_otp_enabled and settings.OTP_DEV_TEST_CODE:
        otp_code = settings.OTP_DEV_TEST_CODE.strip()
    else:
        otp_code = generate_secure_otp(settings.OTP_LENGTH)

    expires_at = now + timedelta(seconds=settings.OTP_EXPIRE_SECONDS)

    # Invalidate any prior unverified OTPs for this number
    otp_col.update_many(
        {"mobile_number": mobile_number, "is_verified": False, "is_invalidated": {"$ne": True}},
        {"$set": {"is_invalidated": True, "updated_at": now}},
    )

    otp_doc = with_timestamps(
        {
            "mobile_number": mobile_number,
            "otp_hash": hash_otp(mobile_number, otp_code),
            "attempts": 0,
            "max_attempts": settings.OTP_MAX_ATTEMPTS,
            "is_verified": False,
            "is_invalidated": False,
            "expires_at": expires_at,
            "verified_at": None,
        },
        is_new=True,
    )
    otp_col.insert_one(otp_doc)

    sms_result = send_otp_sms(mobile_number, otp_code, settings.OTP_EXPIRE_SECONDS)

    response_data: Dict[str, Any] = {
        "mobile_number": mobile_number,
        "expires_in_seconds": settings.OTP_EXPIRE_SECONDS,
        "resend_cooldown_seconds": settings.OTP_RESEND_COOLDOWN_SECONDS,
        "sms_delivery": sms_result["status"],
    }
    if settings.is_dev_otp_enabled:
        response_data["dev_otp"] = otp_code

    return response_data


def _issue_driver_tokens(mobile_number: str, firebase_uid: Optional[str] = None) -> Dict[str, Any]:
    """Create or load driver user in MongoDB and issue JWT access + refresh tokens."""
    users_col = get_collection("users")
    drivers_col = get_collection("drivers")
    now = utc_now()

    user = users_col.find_one({"mobile_number": mobile_number})
    is_new_user = False
    if not user:
        is_new_user = True
        new_user_payload: Dict[str, Any] = {
            "mobile_number": mobile_number,
            "role": UserRole.DRIVER.value,
            "is_verified": True,
            "is_enabled": True,
            "active_refresh_jtis": [],
            "revoked_access_jtis": [],
            "last_login_at": now,
        }
        if firebase_uid:
            new_user_payload["firebase_uid"] = firebase_uid
        user_doc = with_timestamps(new_user_payload, is_new=True)
        insert_res = users_col.insert_one(user_doc)
        user_id = str(insert_res.inserted_id)
        user = users_col.find_one({"_id": insert_res.inserted_id})
    else:
        if not user.get("is_enabled", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is disabled. Contact support.",
            )
        user_id = str(user["_id"])

    driver = drivers_col.find_one({"user_id": user_id})
    driver_id = driver["driver_id"] if driver else None

    extra_claims: Dict[str, Any] = {"mobile_number": mobile_number}
    if driver_id:
        extra_claims["driver_id"] = driver_id

    access_meta = create_access_token(subject=user_id, role=user["role"], extra_claims=extra_claims)
    refresh_meta = create_refresh_token(subject=user_id, role=user["role"], extra_claims=extra_claims)

    set_fields: Dict[str, Any] = {"is_verified": True, "last_login_at": now, "updated_at": now}
    if firebase_uid and user.get("firebase_uid") != firebase_uid:
        set_fields["firebase_uid"] = firebase_uid

    users_col.update_one(
        {"_id": user["_id"]},
        {
            "$set": set_fields,
            "$push": {
                "active_refresh_jtis": {
                    "$each": [refresh_meta["jti"]],
                    "$slice": -10,
                }
            },
        },
    )

    return {
        "access_token": access_meta["token"],
        "refresh_token": refresh_meta["token"],
        "token_type": "bearer",
        "expires_in": access_meta["expires_in"],
        "user": {
            "user_id": user_id,
            "mobile_number": mobile_number,
            "role": user["role"],
            "is_new_user": is_new_user,
            "driver_id": driver_id,
            "is_profile_completed": driver is not None,
        },
    }


def verify_otp(mobile_number: str, otp_code: str) -> Dict[str, Any]:
    """Verify an OTP, create/update the driver user account, and issue JWT tokens."""
    otp_col = get_collection("otp_verifications")
    now = utc_now()

    record = otp_col.find_one(
        {
            "mobile_number": mobile_number,
            "is_verified": False,
            "is_invalidated": {"$ne": True},
        },
        sort=[("created_at", -1)],
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found for this mobile number. Please request a new OTP.",
        )

    expires_at = _ensure_utc(record["expires_at"])
    if now > expires_at:
        otp_col.update_one(
            {"_id": record["_id"]},
            {"$set": {"is_invalidated": True, "updated_at": now}},
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new OTP.",
        )

    attempts = record.get("attempts", 0)
    max_attempts = record.get("max_attempts", 5)
    if attempts >= max_attempts:
        otp_col.update_one(
            {"_id": record["_id"]},
            {"$set": {"is_invalidated": True, "updated_at": now}},
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum OTP verification attempts exceeded. Please request a new OTP.",
        )

    if not verify_otp_hash(mobile_number, otp_code, record["otp_hash"]):
        new_attempts = attempts + 1
        update_fields: Dict[str, Any] = {"attempts": new_attempts, "updated_at": now}
        if new_attempts >= max_attempts:
            update_fields["is_invalidated"] = True
        otp_col.update_one({"_id": record["_id"]}, {"$set": update_fields})
        remaining = max(0, max_attempts - new_attempts)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid OTP. {remaining} attempt(s) remaining.",
        )

    # Mark OTP verified
    otp_col.update_one(
        {"_id": record["_id"]},
        {"$set": {"is_verified": True, "verified_at": now, "updated_at": now}},
    )

    return _issue_driver_tokens(mobile_number)


def verify_firebase_token(id_token: str) -> Dict[str, Any]:
    """Verify a Firebase Phone Auth ID token and issue backend JWT tokens."""
    claims = verify_firebase_id_token(id_token)
    raw_phone = claims.get("phone_number")
    firebase_uid = claims.get("uid") or claims.get("sub")
    if not raw_phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Firebase token does not contain a verified phone_number.",
        )
    normalized_mobile = normalize_mobile(raw_phone)
    return _issue_driver_tokens(normalized_mobile, firebase_uid=firebase_uid)


def refresh_auth_tokens(refresh_token: str) -> Dict[str, Any]:
    """Validate a refresh token and rotate access + refresh tokens."""
    payload = decode_refresh_token(refresh_token)
    user_id = payload.get("sub")
    old_jti = payload.get("jti")
    if not user_id or not old_jti or not ObjectId.is_valid(user_id):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token payload",
        )

    users_col = get_collection("users")
    drivers_col = get_collection("drivers")
    user = users_col.find_one({"_id": ObjectId(user_id)})
    if not user or not user.get("is_enabled", True):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account unavailable",
        )

    if old_jti not in user.get("active_refresh_jtis", []):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has been revoked or already rotated",
        )

    extra_claims: Dict[str, Any] = {}
    if user.get("mobile_number"):
        extra_claims["mobile_number"] = user["mobile_number"]
    if user.get("email"):
        extra_claims["email"] = user["email"]

    if user["role"] == UserRole.DRIVER.value:
        driver = drivers_col.find_one({"user_id": user_id})
        if driver:
            extra_claims["driver_id"] = driver["driver_id"]

    access_meta = create_access_token(subject=user_id, role=user["role"], extra_claims=extra_claims)
    refresh_meta = create_refresh_token(subject=user_id, role=user["role"], extra_claims=extra_claims)
    now = utc_now()

    # Rotate refresh token JTI atomically
    users_col.update_one(
        {"_id": user["_id"]},
        {
            "$pull": {"active_refresh_jtis": old_jti},
            "$set": {"updated_at": now},
        },
    )
    users_col.update_one(
        {"_id": user["_id"]},
        {
            "$push": {
                "active_refresh_jtis": {
                    "$each": [refresh_meta["jti"]],
                    "$slice": -10,
                }
            }
        },
    )

    return {
        "access_token": access_meta["token"],
        "refresh_token": refresh_meta["token"],
        "token_type": "bearer",
        "expires_in": access_meta["expires_in"],
    }


def logout_user(current_user: Dict[str, Any], refresh_token: Optional[str] = None) -> Dict[str, Any]:
    """Revoke the current access token and specified (or all) refresh tokens."""
    users_col = get_collection("users")
    now = utc_now()
    access_jti = current_user["token_jti"]

    update_ops: Dict[str, Any] = {
        "$addToSet": {"revoked_access_jtis": access_jti},
        "$set": {"updated_at": now},
    }

    if refresh_token:
        try:
            payload = decode_refresh_token(refresh_token)
            if payload.get("sub") == current_user["_id_str"] and payload.get("jti"):
                update_ops["$pull"] = {"active_refresh_jtis": payload["jti"]}
        except HTTPException:
            # Ignore invalid/expired refresh token on logout; access token is still revoked
            pass
    else:
        update_ops["$set"]["active_refresh_jtis"] = []

    users_col.update_one({"_id": current_user["_id"]}, update_ops)
    return {"logged_out": True}
