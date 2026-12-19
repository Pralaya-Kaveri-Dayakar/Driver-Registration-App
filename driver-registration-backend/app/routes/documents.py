"""Authenticated document access routes (owner driver or admin only)."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.config.security import get_current_user
from app.database.mongodb import get_collection
from app.models.enums import UserRole
from app.schemas.common import COMMON_ERROR_RESPONSES
from app.utils.file_handler import resolve_upload_path

router = APIRouter(prefix="/api/documents", tags=["Secure Document Access"])


@router.get(
    "/{driver_id}/{category}/{filename}",
    responses=COMMON_ERROR_RESPONSES,
    summary="Securely retrieve an uploaded document",
    description="Serves an uploaded driver document only to the owning driver or an authorized admin.",
)
def download_document(
    driver_id: str,
    category: str,
    filename: str,
    current_user=Depends(get_current_user),
):
    if current_user.get("role") != UserRole.ADMIN.value:
        driver = get_collection("drivers").find_one({"driver_id": driver_id})
        if not driver or driver.get("user_id") != current_user["_id_str"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to access this document.",
            )

    file_path = resolve_upload_path(f"{driver_id}/{category}/{filename}")
    return FileResponse(path=str(file_path))
