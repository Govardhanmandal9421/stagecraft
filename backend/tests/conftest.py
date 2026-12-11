"""Shared pytest fixtures using real file-backed SQLite databases."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.database import Base, get_db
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
    with TestClient(app) as test_client:
        yield test_client
