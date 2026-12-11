"""SQLAlchemy repository implementation for User persistence."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.models import User


class SQLAlchemyUserRepository:
    """Handles database operations for User accounts."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, user_id: int) -> User | None:
        return self._session.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email.strip().lower())
        return self._session.scalar(stmt)

    def create(self, name: str, email: str, password_hash: str, role: str = "user") -> User:
        user = User(
            name=name.strip(),
            email=email.strip().lower(),
            password_hash=password_hash,
            role=role,
        )
        self._session.add(user)
        self._session.commit()
        self._session.refresh(user)
        return user
