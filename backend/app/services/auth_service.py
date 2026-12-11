"""Authentication and user account business logic."""

from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import JWTTokenService, PasswordHasherProtocol, TokenServiceProtocol
from app.domain.models import User
from app.domain.schemas import AuthResponse, UserLoginRequest, UserPublic, UserRegisterRequest
from app.repositories.interfaces import UserRepositoryProtocol


class AuthService:
    """Coordinates user registration, credential verification, and JWT issuance."""

    def __init__(
        self,
        user_repo: UserRepositoryProtocol,
        password_hasher: PasswordHasherProtocol,
        token_service: TokenServiceProtocol,
    ) -> None:
        self._user_repo = user_repo
        self._password_hasher = password_hasher
        self._token_service = token_service

    def register(self, payload: UserRegisterRequest) -> AuthResponse:
        """Register a new standard user and issue an immediate bearer token."""
        existing = self._user_repo.get_by_email(payload.email)
        if existing is not None:
            raise ConflictError("Email address is already registered.")

        password_hash = self._password_hasher.hash(payload.password)
        user = self._user_repo.create(
            name=payload.name,
            email=payload.email,
            password_hash=password_hash,
            role="user",
        )
        return self._build_auth_response(user)

    def login(self, payload: UserLoginRequest) -> AuthResponse:
        """Authenticate an existing user and issue a bearer token."""
        user = self._user_repo.get_by_email(payload.email)
        if user is None or not self._password_hasher.verify(payload.password, user.password_hash):
            raise UnauthorizedError("Invalid email or password.")
        return self._build_auth_response(user)

    def _build_auth_response(self, user: User) -> AuthResponse:
        token = self._token_service.create_access_token(
            subject=user.id,
            role=user.role,
            email=user.email,
        )
        return AuthResponse(
            access_token=token,
            user=UserPublic.model_validate(user),
        )
