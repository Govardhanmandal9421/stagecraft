"""Shared pytest fixtures using real file-backed SQLite databases."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.core.database import Base, get_db
from app.core.security import BcryptPasswordHasher, JWTTokenService
from app.domain.models import User
from app.main import create_app


@pytest.fixture()
def test_db_path(tmp_path: Path) -> Path:
    """Provide an isolated persistent SQLite file per test (never in-memory)."""
    return tmp_path / "test_stagecraft.db"


@pytest.fixture()
def test_settings(test_db_path: Path) -> Settings:
    """Provide deterministic test settings."""
    return Settings(
        app_env="test",
        database_url=f"sqlite:///{test_db_path.as_posix()}",
        jwt_secret_key="test-jwt-secret-key-for-stagecraft-suite-only",
        seed_demo_data=False,
    )


@pytest.fixture()
def db_engine(test_settings: Settings):
    """Create database schema on the isolated SQLite file."""
    engine = create_engine(
        test_settings.normalized_database_url,
        connect_args={"check_same_thread": False, "timeout": 30},
    )

    @event.listens_for(engine, "connect")
    def _enable_fk(dbapi_conn, _rec) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def db_session(db_engine) -> Session:
    """Provide a clean SQLAlchemy session bound to the file-backed test database."""
    testing_session_local = sessionmaker(
        bind=db_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    session = testing_session_local()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(test_settings: Settings, db_engine):
    """Provide FastAPI TestClient wired to the isolated file-backed test database."""
    testing_session_local = sessionmaker(
        bind=db_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    app = create_app(settings=test_settings)

    def _override_get_db():
        session = testing_session_local()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app) as test_client:
        yield test_client


def _make_auth_header(settings: Settings, user: User) -> dict[str, str]:
    token_svc = JWTTokenService(
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.access_token_expire_minutes,
    )
    token = token_svc.create_access_token(subject=user.id, role=user.role, email=user.email)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def admin_user(db_session: Session) -> User:
    """Persist and return an admin user in the isolated test DB."""
    hasher = BcryptPasswordHasher()
    user = User(
        name="Admin Craftsperson",
        email="admin@stagecraft.test",
        password_hash=hasher.hash("AdminPass123!"),
        role="admin",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture()
def regular_user(db_session: Session) -> User:
    """Persist and return a standard attendee user in the isolated test DB."""
    hasher = BcryptPasswordHasher()
    user = User(
        name="Attendee User",
        email="attendee@stagecraft.test",
        password_hash=hasher.hash("UserPass123!"),
        role="user",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture()
def second_user(db_session: Session) -> User:
    """Persist and return a second attendee user for ownership isolation tests."""
    hasher = BcryptPasswordHasher()
    user = User(
        name="Other Attendee",
        email="other@stagecraft.test",
        password_hash=hasher.hash("OtherPass123!"),
        role="user",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture()
def admin_headers(test_settings: Settings, admin_user: User) -> dict[str, str]:
    """Authorization headers for the test admin user."""
    return _make_auth_header(test_settings, admin_user)


@pytest.fixture()
def user_headers(test_settings: Settings, regular_user: User) -> dict[str, str]:
    """Authorization headers for the test attendee user."""
    return _make_auth_header(test_settings, regular_user)


@pytest.fixture()
def second_user_headers(test_settings: Settings, second_user: User) -> dict[str, str]:
    """Authorization headers for the second test attendee user."""
    return _make_auth_header(test_settings, second_user)
