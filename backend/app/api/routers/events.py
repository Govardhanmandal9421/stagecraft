"""Protected event catalog, search, and admin management endpoints."""

from datetime import datetime

from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies import get_current_user, get_event_service, require_admin
from app.domain.models import User
from app.domain.schemas import (
    EventCreateRequest,
    EventPublic,
    EventSearchCriteria,
    EventUpdateRequest,
)
from app.services.event_service import EventService

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.get("", response_model=list[EventPublic], status_code=status.HTTP_200_OK)
def list_events(
    include_past: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
    event_service: EventService = Depends(get_event_service),
) -> list[EventPublic]:
    """View all upcoming events (or include past events when requested)."""
    return event_service.list_events(include_past=include_past)


@router.get("/search", response_model=list[EventPublic], status_code=status.HTTP_200_OK)
def search_events(
    name: str | None = Query(default=None),
    venue: str | None = Query(default=None),
    category: str | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    q: str | None = Query(default=None),
    include_past: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
    event_service: EventService = Depends(get_event_service),
) -> list[EventPublic]:
    """Search upcoming events by name, venue, category, date range, or price range."""
    criteria = EventSearchCriteria(
        name=name,
        venue=venue,
        category=category,
        start_date=start_date,
        end_date=end_date,
        min_price=min_price,
        max_price=max_price,
        query=q,
        include_past=include_past,
    )
    return event_service.search_events(criteria)


@router.get("/{event_id}", response_model=EventPublic, status_code=status.HTTP_200_OK)
def get_event(
    event_id: int,
    _current_user: User = Depends(get_current_user),
    event_service: EventService = Depends(get_event_service),
) -> EventPublic:
    """Retrieve single event details."""
    return event_service.get_event(event_id)


@router.post("", response_model=EventPublic, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreateRequest,
    _admin: User = Depends(require_admin),
    event_service: EventService = Depends(get_event_service),
) -> EventPublic:
    """Create a new event (Admin only)."""
    return event_service.create_event(payload)


@router.put("/{event_id}", response_model=EventPublic, status_code=status.HTTP_200_OK)
def update_event(
    event_id: int,
    payload: EventUpdateRequest,
    _admin: User = Depends(require_admin),
    event_service: EventService = Depends(get_event_service),
) -> EventPublic:
    """Update an event's details (Admin only)."""
    return event_service.update_event(event_id, payload)


@router.delete("/{event_id}", status_code=status.HTTP_200_OK)
def delete_event(
    event_id: int,
    _admin: User = Depends(require_admin),
    event_service: EventService = Depends(get_event_service),
) -> dict[str, str]:
    """Delete an event from the catalog (Admin only)."""
    event_service.delete_event(event_id)
    return {"detail": "Event deleted successfully."}
