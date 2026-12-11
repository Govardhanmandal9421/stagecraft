"""Authentication endpoints: register, login, and current profile."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import get_auth_service, get_current_user
from app.domain.models import User
from app.domain.schemas import (
    AuthResponse,
    UserLoginRequest,
    UserPublic,
    UserRegisterRequest,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserRegisterRequest,
    auth_service: AuthService = Depends(get_auth_service),
) -> AuthResponse:
    """Register a new user account."""
    return auth_service.register(payload)


@router.post("/login", response_model=AuthResponse, status_code=status.HTTP_200_OK)
def login(
    payload: UserLoginRequest,
    auth_service: AuthService = Depends(get_auth_service),
) -> AuthResponse:
    """Log in with email and password to obtain a JWT."""
    return auth_service.login(payload)


@router.get("/me", response_model=UserPublic, status_code=status.HTTP_200_OK)
def read_current_user(current_user: User = Depends(get_current_user)) -> UserPublic:
    """Return profile details of the authenticated user."""
    return UserPublic.model_validate(current_user)
