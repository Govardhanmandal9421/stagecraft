"""FastAPI dependency wiring for services, authentication, and RBAC."""

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import BcryptPasswordHasher, JWTTokenService
from app.domain.models import User
from app.repositories.booking_repo import SQLAlchemyBookingRepository
from app.repositories.event_repo import SQLAlchemyEventRepository
from app.repositories.user_repo import SQLAlchemyUserRepository
from app.services.analytics_service import AnalyticsService
from app.services.auth_service import AuthService
from app.services.booking_service import BookingService
from app.services.event_service import EventService
from app.services.nlp_search_service import NLPSearchService
from app.services.organizer_service import OrganizerService
from app.services.profile_service import ProfileService
from app.services.recommendation_service import RecommendationService

_bearer_scheme = HTTPBearer(auto_error=False)


def get_token_service(settings: Settings = Depends(get_settings)) -> JWTTokenService:
    """Provide configured JWT token service."""
    return JWTTokenService(
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.access_token_expire_minutes,
    )


def get_auth_service(
    db: Session = Depends(get_db),
    token_service: JWTTokenService = Depends(get_token_service),
) -> AuthService:
    """Construct AuthService with concrete SQLAlchemy repository and Bcrypt hasher."""
    return AuthService(
        user_repo=SQLAlchemyUserRepository(db),
        password_hasher=BcryptPasswordHasher(),
        token_service=token_service,
    )


def get_event_service(db: Session = Depends(get_db)) -> EventService:
    """Construct EventService with concrete SQLAlchemy EventRepository."""
    return EventService(event_repo=SQLAlchemyEventRepository(db))


def get_booking_service(db: Session = Depends(get_db)) -> BookingService:
    """Construct BookingService with atomic SQLAlchemy BookingRepository."""
    return BookingService(booking_repo=SQLAlchemyBookingRepository(db))


def get_nlp_search_service(db: Session = Depends(get_db)) -> NLPSearchService:
    """Construct NLPSearchService backed by EventService."""
    return NLPSearchService(event_service=EventService(SQLAlchemyEventRepository(db)))


def get_recommendation_service(db: Session = Depends(get_db)) -> RecommendationService:
    """Construct RecommendationService backed by Event, Booking, and Organiser subscriptions."""
    return RecommendationService(
        event_repo=SQLAlchemyEventRepository(db),
        booking_repo=SQLAlchemyBookingRepository(db),
        session=db,
    )


def get_organizer_service(db: Session = Depends(get_db)) -> OrganizerService:
    """Construct OrganizerService for committees, firms, subscriptions, and updates."""
    return OrganizerService(session=db)


def get_profile_service(db: Session = Depends(get_db)) -> ProfileService:
    """Construct ProfileService for explicit user preferences and Responsible AI consent."""
    return ProfileService(session=db)


def get_analytics_service(db: Session = Depends(get_db)) -> AnalyticsService:
    """Construct AnalyticsService for admin demand intelligence."""
    return AnalyticsService(session=db)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
    token_service: JWTTokenService = Depends(get_token_service),
) -> User:
    """Resolve and verify the currently authenticated user from Bearer JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication token is required.")

    claims = token_service.decode_token(credentials.credentials)
    user = SQLAlchemyUserRepository(db).get_by_id(claims.user_id)
    if user is None:
        raise UnauthorizedError("Authenticated user no longer exists.")
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the authenticated user holds admin privileges."""
    if current_user.role != "admin":
        raise ForbiddenError("Administrator privileges are required for this action.")
    return current_user
