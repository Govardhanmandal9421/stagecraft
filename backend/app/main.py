"""FastAPI application factory, exception mapping, and router registration."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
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
        allow_origin_regex=cfg.cors_origin_regex,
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

    # Serve bundled React SPA static assets when running in single-container cloud mode
    static_dir = Path(__file__).resolve().parent.parent / "static"
    if static_dir.is_dir():
        assets_dir = static_dir / "assets"
        images_dir = static_dir / "images"
        if assets_dir.is_dir():
            application.mount(
                "/assets", StaticFiles(directory=str(assets_dir)), name="static-assets"
            )
        if images_dir.is_dir():
            application.mount(
                "/images", StaticFiles(directory=str(images_dir)), name="static-images"
            )

        @application.get("/{full_path:path}", include_in_schema=False)
        def serve_spa_fallback(full_path: str):
            candidate = (static_dir / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(static_dir.resolve()):
                return FileResponse(candidate)
            return FileResponse(static_dir / "index.html")

    return application


app = create_app()
