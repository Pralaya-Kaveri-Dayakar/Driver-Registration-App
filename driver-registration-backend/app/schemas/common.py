"""Shared API response and error schemas for OpenAPI/Swagger documentation."""

from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    code: str = Field(..., examples=["BAD_REQUEST"])
    details: Optional[Any] = None


class ErrorResponseSchema(BaseModel):
    success: bool = Field(default=False, examples=[False])
    message: str = Field(..., examples=["Validation failed"])
    error: ErrorDetail


class APIResponseSchema(BaseModel):
    success: bool = Field(default=True, examples=[True])
    message: str = Field(..., examples=["Operation successful"])
    data: Optional[Any] = None
    meta: Optional[Dict[str, Any]] = None


COMMON_ERROR_RESPONSES: Dict[int, Dict[str, Any]] = {
    400: {"model": ErrorResponseSchema, "description": "Bad Request / Invalid Input"},
    401: {"model": ErrorResponseSchema, "description": "Unauthorized / Invalid or Expired Token"},
    403: {"model": ErrorResponseSchema, "description": "Forbidden / Insufficient Permissions"},
    404: {"model": ErrorResponseSchema, "description": "Resource Not Found"},
    409: {"model": ErrorResponseSchema, "description": "Conflict / Duplicate Resource"},
    422: {"model": ErrorResponseSchema, "description": "Validation Error"},
    429: {"model": ErrorResponseSchema, "description": "Too Many Requests / Rate Limited"},
}
