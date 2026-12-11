"""FastAPI application factory and core health endpoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import Settings, get_settings
from app.core.database import Base, create_db_engine


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the StageCraft FastAPI application."""
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        engine = create_db_engine(cfg.normalized_database_url)
        Base.metadata.create_all(bind=engine)
        yield

    application = FastAPI(
        title=cfg.app_name,
        version="1.0.0",
        description="Event Ticket Booking & Demand Intelligence API",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/api/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok", "service": "stagecraft-api"}

    return application


app = create_app()
