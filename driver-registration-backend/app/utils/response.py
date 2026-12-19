"""Standardized API response envelope builders."""

from typing import Any, Dict, Optional


def success_response(
    message: str,
    data: Optional[Any] = None,
    meta: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build a uniform success response payload."""
    payload: Dict[str, Any] = {
        "success": True,
        "message": message,
        "data": data,
    }
    if meta is not None:
        payload["meta"] = meta
    return payload


def error_response(
    message: str,
    error_code: str = "BAD_REQUEST",
    details: Optional[Any] = None,
) -> Dict[str, Any]:
    """Build a uniform error response payload."""
    payload: Dict[str, Any] = {
        "success": False,
        "message": message,
        "error": {
            "code": error_code,
            "details": details,
        },
    }
    return payload
