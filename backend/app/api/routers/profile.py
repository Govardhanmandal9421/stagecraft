"""Authenticated user profile preferences, Responsible AI consent, and summary routes."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import get_current_user, get_profile_service
from app.domain.models import User
from app.domain.schemas import (
    ProfileSummaryResponse,
    UserPreferencesPublic,
    UserPreferencesUpdateRequest,
)
from app.services.profile_service import ProfileService

router = APIRouter(prefix="/api/profile", tags=["Profile"])


@router.get("/preferences", response_model=UserPreferencesPublic, status_code=status.HTTP_200_OK)
def get_my_preferences(
    current_user: User = Depends(get_current_user),
    profile_service: ProfileService = Depends(get_profile_service),
) -> UserPreferencesPublic:
    """Return current user's saved discovery preferences and privacy consent settings."""
    return profile_service.get_preferences(current_user.id)


@router.put("/preferences", response_model=UserPreferencesPublic, status_code=status.HTTP_200_OK)
def update_my_preferences(
    payload: UserPreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    profile_service: ProfileService = Depends(get_profile_service),
) -> UserPreferencesPublic:
    """Update explicit preferences and privacy consent for personalized recommendations."""
    return profile_service.update_preferences(user_id=current_user.id, payload=payload)


@router.get("/summary", response_model=ProfileSummaryResponse, status_code=status.HTTP_200_OK)
def get_my_profile_summary(
    current_user: User = Depends(get_current_user),
    profile_service: ProfileService = Depends(get_profile_service),
) -> ProfileSummaryResponse:
    """Return user or admin profile summary paired with active statistics."""
    return profile_service.get_profile_summary(current_user)
