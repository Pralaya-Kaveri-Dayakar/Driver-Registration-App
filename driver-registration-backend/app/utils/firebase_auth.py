"""Firebase Admin SDK initialization and ID token verification for Phone Auth."""

import logging
from typing import Any, Dict

import firebase_admin
from fastapi import HTTPException, status
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials

from app.config.settings import get_settings

logger = logging.getLogger(__name__)


def _ensure_firebase_app() -> firebase_admin.App:
    """Lazily initialize the default Firebase Admin app using the configured service account."""
    try:
        return firebase_admin.get_app()
    except ValueError:
        settings = get_settings()
        if not settings.FIREBASE_ENABLED:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase authentication is not enabled on the server.",
            )

        cred_path = settings.firebase_credentials_file
        if not cred_path or not cred_path.exists():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase service account credentials file is missing.",
            )

        cred = credentials.Certificate(str(cred_path))
        options = {"projectId": settings.FIREBASE_PROJECT_ID} if settings.FIREBASE_PROJECT_ID else None
        app = firebase_admin.initialize_app(cred, options=options)
        logger.info("Initialized Firebase Admin SDK for project: %s", settings.FIREBASE_PROJECT_ID)
        return app


def verify_firebase_id_token(id_token: str) -> Dict[str, Any]:
    """Verify a Firebase ID token and return decoded claims (including phone_number and uid)."""
    app = _ensure_firebase_app()
    try:
        decoded = firebase_auth.verify_id_token(id_token, app=app, check_revoked=False)
        return decoded
    except firebase_auth.ExpiredIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase ID token has expired. Please verify your phone again.",
        ) from exc
    except firebase_auth.RevokedIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase session has been revoked. Please sign in again.",
        ) from exc
    except Exception as exc:
        logger.warning("Firebase ID token verification failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Firebase ID token.",
        ) from exc
