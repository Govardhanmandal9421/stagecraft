"""FastAPI dependency wiring for services, authentication, and RBAC."""

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import BcryptPasswordHasher, JWTTokenService
from app.domain.models import User
from app.repositories.user_repo import SQLAlchemyUserRepository
from app.services.auth_service import AuthService

_bearer_scheme = HTTPBearer(auto_error=False)


def get_token_service(settings: Settings = Depends(get_settings)) -> JWTTokenService:
    """Provide configured JWT token service."""
    return JWTTokenService(
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.access_token_expire_minutes,
    )


def get_auth_service(
    db: Session = Depends(get_db),
    token_service: JWTTokenService = Depends(get_token_service),
) -> AuthService:
    """Construct AuthService with concrete SQLAlchemy repository and Bcrypt hasher."""
    return AuthService(
        user_repo=SQLAlchemyUserRepository(db),
        password_hasher=BcryptPasswordHasher(),
        token_service=token_service,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
    token_service: JWTTokenService = Depends(get_token_service),
) -> User:
    """Resolve and verify the currently authenticated user from Bearer JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication token is required.")

    payload = token_service.decode_token(credentials.credentials)
    try:
        user_id = int(str(payload["sub"]))
    except (ValueError, TypeError) as exc:
        raise UnauthorizedError("Invalid token subject.") from exc

    user = SQLAlchemyUserRepository(db).get_by_id(user_id)
    if user is None:
        raise UnauthorizedError("Authenticated user no longer exists.")
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the authenticated user holds admin privileges."""
    if current_user.role != "admin":
        raise ForbiddenError("Administrator privileges are required for this action.")
    return current_user
