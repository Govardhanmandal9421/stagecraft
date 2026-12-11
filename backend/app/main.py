"""FastAPI application factory, exception mapping, and router registration."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.routers import analytics, auth, bookings, events, organizers, profile
from app.core.config import Settings, get_settings
from app.core.database import Base, create_db_engine
from app.core.exceptions import (
    BusinessRuleError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
)
from app.domain import models  # noqa: F401 - ensure ORM metadata registers tables
from app.services.seed_service import seed_demo_data


def _register_exception_handlers(application: FastAPI) -> None:
    """Translate domain exceptions into consistent HTTP status responses."""
    mapping = [
        (ConflictError, status.HTTP_409_CONFLICT),
        (UnauthorizedError, status.HTTP_401_UNAUTHORIZED),
        (ForbiddenError, status.HTTP_403_FORBIDDEN),
        (NotFoundError, status.HTTP_404_NOT_FOUND),
        (BusinessRuleError, status.HTTP_400_BAD_REQUEST),
    ]
    for exc_type, status_code in mapping:

        @application.exception_handler(exc_type)
        async def _handler(_request: Request, exc: Exception, code: int = status_code):
            return JSONResponse(status_code=code, content={"detail": str(exc)})


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the StageCraft FastAPI application."""
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        engine = create_db_engine(cfg.normalized_database_url)
        Base.metadata.create_all(bind=engine)
        if cfg.seed_demo_data:
            with Session(engine) as session:
                seed_demo_data(session, cfg)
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

    _register_exception_handlers(application)
    application.include_router(auth.router)
    application.include_router(events.router)
    application.include_router(bookings.router)
    application.include_router(analytics.router)
    application.include_router(organizers.router)
    application.include_router(profile.router)

    @application.get("/api/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok", "service": "stagecraft-api"}

    return application


app = create_app()
