"""Abstract repository protocols enforcing Dependency Inversion (SOLID)."""

from typing import Protocol

from app.domain.models import User


class UserRepositoryProtocol(Protocol):
    """Persistence contract for User entities."""

    def get_by_id(self, user_id: int) -> User | None: ...

    def get_by_email(self, email: str) -> User | None: ...

    def create(self, name: str, email: str, password_hash: str, role: str = "user") -> User: ...
