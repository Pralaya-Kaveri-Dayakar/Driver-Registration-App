"""Work preferences routes."""

from fastapi import APIRouter, Depends, status

from app.config.security import get_current_driver
from app.schemas.common import APIResponseSchema, COMMON_ERROR_RESPONSES
from app.schemas.preferences import WorkPreferencesCreate, WorkPreferencesUpdate
from app.services import preferences_service
from app.utils.response import success_response

router = APIRouter(prefix="/api/preferences", tags=["Work Preferences"])


@router.post(
    "/add",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Save driver work preferences",
    description="Stores preferred city, working areas, shift, available days, service type, max hours, and languages.",
)
def add_preferences_endpoint(
    payload: WorkPreferencesCreate,
    current_user=Depends(get_current_driver),
):
    data = preferences_service.add_preferences(current_user, payload)
    return success_response("Work preferences saved successfully.", data=data)


@router.get(
    "",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Get driver work preferences",
    description="Returns the authenticated driver's work preferences.",
)
def get_preferences_endpoint(current_user=Depends(get_current_driver)):
    data = preferences_service.get_preferences(current_user)
    return success_response("Work preferences retrieved successfully.", data=data)


@router.put(
    "/update",
    response_model=APIResponseSchema,
    responses=COMMON_ERROR_RESPONSES,
    summary="Update driver work preferences",
    description="Partially or fully updates the authenticated driver's work preferences.",
)
def update_preferences_endpoint(
    payload: WorkPreferencesUpdate,
    current_user=Depends(get_current_driver),
):
    data = preferences_service.update_preferences(current_user, payload)
    return success_response("Work preferences updated successfully.", data=data)
