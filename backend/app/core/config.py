"""Application settings loaded from environment variables."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application configuration using environment variables and .env defaults."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "StageCraft Event Ticketing API"
    app_env: str = "development"
    debug: bool = False

    database_url: str = "sqlite:///./data/stagecraft.db"
    jwt_secret_key: str = "stagecraft-dev-secret-change-in-production-9f8e7d6c5b4a"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"
    cors_origin_regex: str = (
        r"https://.*\.(pages\.dev|workers\.dev|fly\.dev|vercel\.app|onrender\.com)$"
    )

    seed_demo_data: bool = True
    seed_admin_name: str = "StageCraft Admin"
    seed_admin_email: str = "admin@stagecraft.dev"
    seed_admin_password: str = "Admin@123!"
    seed_user_name: str = "Aarav Mehta"
    seed_user_email: str = "attendee@stagecraft.dev"
    seed_user_password: str = "User@123!"

    @property
    def normalized_database_url(self) -> str:
        """Normalize Postgres schemes to psycopg3 and ensure SQLite parent dirs exist."""
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg://", 1)
        elif url.startswith("postgresql://") and "+psycopg" not in url:
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)

        if url.startswith("sqlite:///") and ":memory:" not in url:
            db_path = Path(url.removeprefix("sqlite:///"))
            db_path.parent.mkdir(parents=True, exist_ok=True)
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
