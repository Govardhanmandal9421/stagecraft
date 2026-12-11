"""Password hashing and JWT token generation/verification utilities."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Protocol

import bcrypt
import jwt

from app.core.exceptions import UnauthorizedError


@dataclass(frozen=True)
class TokenPayload:
    """Typed claims extracted from a validated JWT."""

    user_id: int
    role: str
    email: str


class PasswordHasherProtocol(Protocol):
    """Abstraction for password hashing and verification."""

    def hash(self, plain_password: str) -> str: ...

    def verify(self, plain_password: str, hashed_password: str) -> bool: ...


class TokenServiceProtocol(Protocol):
    """Abstraction for issuing and decoding authentication tokens."""

    def create_access_token(self, subject: int, role: str, email: str) -> str: ...

    def decode_token(self, token: str) -> TokenPayload: ...


class BcryptPasswordHasher:
    """Bcrypt-backed password hasher."""

    def hash(self, plain_password: str) -> str:
        salt = bcrypt.gensalt(rounds=10)
        return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")

    def verify(self, plain_password: str, hashed_password: str) -> bool:
        try:
            return bcrypt.checkpw(
                plain_password.encode("utf-8"),
                hashed_password.encode("utf-8"),
            )
        except ValueError:
            return False


class JWTTokenService:
    """Issues and validates signed JWT access tokens."""

    def __init__(
        self,
        secret_key: str,
        algorithm: str = "HS256",
        expire_minutes: int = 1440,
    ) -> None:
        self._secret_key = secret_key
        self._algorithm = algorithm
        self._expire_minutes = expire_minutes

    def create_access_token(self, subject: int, role: str, email: str) -> str:
        """Create a signed JWT encoding user id, role, and expiration."""
        now = datetime.now(UTC)
        payload = {
            "sub": str(subject),
            "role": role,
            "email": email,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=self._expire_minutes)).timestamp()),
        }
        return jwt.encode(payload, self._secret_key, algorithm=self._algorithm)

    def decode_token(self, token: str) -> TokenPayload:
        """Decode and validate a bearer JWT token into typed claims."""
        try:
            payload = jwt.decode(token, self._secret_key, algorithms=[self._algorithm])
            user_id = int(str(payload["sub"]))
            role = str(payload.get("role", "user"))
            email = str(payload.get("email", ""))
            return TokenPayload(user_id=user_id, role=role, email=email)
        except (jwt.PyJWTError, KeyError, ValueError, TypeError) as exc:
            raise UnauthorizedError("Invalid or expired authentication token.") from exc
