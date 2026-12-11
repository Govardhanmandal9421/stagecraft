"""Event organiser (committee & firm) directory, subscriptions, and subscriber feed endpoints."""

from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies import get_current_user, get_organizer_service, require_admin
from app.domain.models import User
from app.domain.schemas import (
    OrganizerCreateRequest,
    OrganizerPostCreateRequest,
    OrganizerPostPublic,
    OrganizerPublic,
    SubscriptionStatusResponse,
)
from app.services.organizer_service import OrganizerService

router = APIRouter(prefix="/api/organizers", tags=["Organizers"])


@router.get("", response_model=list[OrganizerPublic], status_code=status.HTTP_200_OK)
def list_organizers(
    kind: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> list[OrganizerPublic]:
    """List verified committees and event firms with live success & trending scores."""
    return organizer_service.list_organizers(current_user_id=current_user.id, kind=kind)


@router.get("/feed", response_model=list[OrganizerPostPublic], status_code=status.HTTP_200_OK)
def get_my_organizer_feed(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> list[OrganizerPostPublic]:
    """Fetch live event launches and updates from subscribed committees and firms."""
    return organizer_service.get_subscriber_feed(user_id=current_user.id, limit=limit)


@router.post("", response_model=OrganizerPublic, status_code=status.HTTP_201_CREATED)
def create_organizer(
    payload: OrganizerCreateRequest,
    _admin: User = Depends(require_admin),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> OrganizerPublic:
    """Create a new verified organising committee or production firm (Admin only)."""
    return organizer_service.create_organizer(payload)


@router.post(
    "/{organizer_id}/subscribe",
    response_model=SubscriptionStatusResponse,
    status_code=status.HTTP_200_OK,
)
def subscribe_to_organizer(
    organizer_id: int,
    current_user: User = Depends(get_current_user),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> SubscriptionStatusResponse:
    """Subscribe the current user to updates from the given organiser."""
    return organizer_service.subscribe(user_id=current_user.id, organizer_id=organizer_id)


@router.delete(
    "/{organizer_id}/subscribe",
    response_model=SubscriptionStatusResponse,
    status_code=status.HTTP_200_OK,
)
def unsubscribe_from_organizer(
    organizer_id: int,
    current_user: User = Depends(get_current_user),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> SubscriptionStatusResponse:
    """Unsubscribe the current user from the given organiser."""
    return organizer_service.unsubscribe(user_id=current_user.id, organizer_id=organizer_id)


@router.post(
    "/{organizer_id}/posts",
    response_model=OrganizerPostPublic,
    status_code=status.HTTP_201_CREATED,
)
def publish_organizer_post(
    organizer_id: int,
    payload: OrganizerPostCreateRequest,
    _admin: User = Depends(require_admin),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> OrganizerPostPublic:
    """Publish a manual broadcast post to an organiser's subscribers (Admin only)."""
    return organizer_service.create_post(organizer_id=organizer_id, payload=payload)
