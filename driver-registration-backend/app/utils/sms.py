"""Configurable SMS provider integration for OTP delivery."""

import logging
import re
from typing import Dict

import httpx
from fastapi import HTTPException, status

from app.config.settings import get_settings

logger = logging.getLogger(__name__)


def send_otp_sms(mobile_number: str, otp_code: str, expire_seconds: int) -> Dict[str, str]:
    """Dispatch an OTP SMS via the configured provider."""
    settings = get_settings()
    provider = settings.SMS_PROVIDER.strip().lower()
    expire_minutes = max(1, expire_seconds // 60)
    message = (
        f"Your verification OTP is {otp_code}. "
        f"It expires in {expire_minutes} minute(s). Do not share this code with anyone."
    )

    if provider == "console":
        # Never log plaintext OTP in production
        if not settings.is_production:
            logger.info("[SMS-CONSOLE] To=%s | Message=%s", mobile_number, message)
        else:
            logger.info("[SMS-CONSOLE] OTP dispatched to %s", mobile_number)
        return {"provider": "console", "status": "sent"}

    if provider == "webhook":
        if not settings.SMS_API_URL:
            raise RuntimeError("SMS_API_URL must be configured when SMS_PROVIDER=webhook")
        headers = {}
        if settings.SMS_API_KEY:
            headers["Authorization"] = f"Bearer {settings.SMS_API_KEY}"
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                settings.SMS_API_URL,
                json={
                    "to": mobile_number,
                    "sender_id": settings.SMS_SENDER_ID,
                    "message": message,
                },
                headers=headers,
            )
            resp.raise_for_status()
        return {"provider": "webhook", "status": "sent"}

    if provider == "msg91":
        if not settings.SMS_API_KEY or not settings.SMS_API_URL:
            raise RuntimeError("SMS_API_KEY and SMS_API_URL are required for msg91 provider")
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                settings.SMS_API_URL,
                headers={"authkey": settings.SMS_API_KEY, "Content-Type": "application/json"},
                json={
                    "sender": settings.SMS_SENDER_ID,
                    "mobiles": mobile_number.lstrip("+"),
                    "otp": otp_code,
                    "message": message,
                },
            )
            resp.raise_for_status()
        return {"provider": "msg91", "status": "sent"}

    if provider == "twilio":
        if not settings.SMS_API_KEY or not settings.SMS_API_URL:
            raise RuntimeError("SMS_API_KEY and SMS_API_URL are required for twilio provider")
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                settings.SMS_API_URL,
                headers={"Authorization": f"Basic {settings.SMS_API_KEY}"},
                data={
                    "To": mobile_number,
                    "From": settings.SMS_SENDER_ID,
                    "Body": message,
                },
            )
            resp.raise_for_status()
        return {"provider": "twilio", "status": "sent"}

    if provider == "fast2sms":
        if not settings.SMS_API_KEY:
            raise RuntimeError("SMS_API_KEY is required for fast2sms provider")
        endpoint = settings.SMS_API_URL or "https://www.fast2sms.com/dev/bulkV2"
        # Fast2SMS expects 10-digit Indian mobile numbers without +91 prefix
        digits = re.sub(r"\D", "", mobile_number)
        numbers = digits[-10:] if len(digits) >= 10 else digits
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                endpoint,
                headers={
                    "authorization": settings.SMS_API_KEY,
                    "Content-Type": "application/json",
                },
                json={
                    "variables_values": otp_code,
                    "route": "otp",
                    "numbers": numbers,
                },
            )
        try:
            body = resp.json()
        except ValueError:
            body = {}
        if resp.status_code >= 400 or body.get("return") is False:
            err_msg = body.get("message") or resp.text or "Fast2SMS request failed"
            if isinstance(err_msg, list):
                err_msg = "; ".join(str(m) for m in err_msg)
            logger.error("Fast2SMS delivery failed (%s): %s", resp.status_code, err_msg)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"SMS provider error: {err_msg}",
            )
        return {"provider": "fast2sms", "status": "sent"}

    raise RuntimeError(f"Unsupported SMS_PROVIDER: {provider}")
