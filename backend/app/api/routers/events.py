"""Protected event catalog, search, and admin management endpoints."""

from datetime import datetime

from fastapi import APIRouter, Depends, Header, Query, status

from app.api.dependencies import (
    get_booking_service,
    get_current_user,
    get_event_service,
    get_nlp_search_service,
    get_organizer_service,
    get_recommendation_service,
    require_admin,
)
from app.domain.models import User
from app.domain.schemas import (
    AddSeatsRequest,
    BookingPublic,
    BookTicketsRequest,
    EventCreateRequest,
    EventPublic,
    EventSearchCriteria,
    EventUpdateRequest,
    RecommendedEvent,
    SmartSearchResponse,
)
from app.services.booking_service import BookingService
from app.services.event_service import EventService
from app.services.nlp_search_service import NLPSearchService
from app.services.organizer_service import OrganizerService
from app.services.recommendation_service import RecommendationService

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
    annual_only: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
    event_service: EventService = Depends(get_event_service),
) -> list[EventPublic]:
    """Search upcoming events by name, venue, category, date range, price, or annual flag."""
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
        annual_only=annual_only,
    )
    return event_service.search_events(criteria)


@router.get("/smart-search", response_model=SmartSearchResponse, status_code=status.HTTP_200_OK)
def smart_search_events(
    q: str = Query(..., min_length=1, max_length=250),
    _current_user: User = Depends(get_current_user),
    nlp_service: NLPSearchService = Depends(get_nlp_search_service),
) -> SmartSearchResponse:
    """Parse natural-language event queries into structured filters and return matches."""
    return nlp_service.smart_search(q)


@router.get(
    "/recommendations",
    response_model=list[RecommendedEvent],
    status_code=status.HTTP_200_OK,
)
def get_recommended_events(
    limit: int = Query(default=4, ge=1, le=12),
    category: str | None = Query(default=None),
    venue: str | None = Query(default=None),
    max_price: float | None = Query(default=None, ge=0),
    tickets: int = Query(default=1, ge=1, le=50),
    include_diversity_slot: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    rec_service: RecommendationService = Depends(get_recommendation_service),
) -> list[RecommendedEvent]:
    """Recommend upcoming events by preferences, subscriptions, diversity, and tickets."""
    return rec_service.recommend_for_user(
        user_id=current_user.id,
        limit=limit,
        category=category,
        venue=venue,
        max_price=max_price,
        tickets=tickets,
        include_diversity_slot=include_diversity_slot,
    )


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
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> EventPublic:
    """Create a new event (Admin only) and optionally notify an organiser's subscribers."""
    if payload.organizer_id is not None:
        organizer_service.get_organizer_or_404(payload.organizer_id)
    created = event_service.create_event(payload)
    if payload.organizer_id is not None:
        organizer_service.link_event_and_announce(
            organizer_id=payload.organizer_id, event_id=created.id, is_new=True
        )
        return event_service.get_event(created.id)
    return created


@router.put("/{event_id}", response_model=EventPublic, status_code=status.HTTP_200_OK)
def update_event(
    event_id: int,
    payload: EventUpdateRequest,
    _admin: User = Depends(require_admin),
    event_service: EventService = Depends(get_event_service),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> EventPublic:
    """Update an event's details (Admin only) and post an update to subscribers."""
    if payload.organizer_id is not None:
        organizer_service.get_organizer_or_404(payload.organizer_id)
    updated = event_service.update_event(event_id, payload)
    if payload.organizer_id is not None:
        organizer_service.link_event_and_announce(
            organizer_id=payload.organizer_id, event_id=updated.id, is_new=False
        )
        return event_service.get_event(updated.id)
    else:
        price_label = "Free" if updated.ticket_price == 0 else f"INR {int(updated.ticket_price)}"
        organizer_service.record_event_lifecycle_update(
            updated.id,
            f"Updated details: {updated.venue} • {updated.seats_available} open • {price_label}.",
        )
    return updated


@router.delete("/{event_id}", status_code=status.HTTP_200_OK)
def delete_event(
    event_id: int,
    _admin: User = Depends(require_admin),
    event_service: EventService = Depends(get_event_service),
) -> dict[str, str]:
    """Delete an event from the catalog (Admin only)."""
    event_service.delete_event(event_id)
    return {"detail": "Event deleted successfully."}


@router.post(
    "/{event_id}/book",
    response_model=BookingPublic,
    status_code=status.HTTP_201_CREATED,
)
def book_event_tickets(
    event_id: int,
    payload: BookTicketsRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> BookingPublic:
    """Book one or more tickets for an upcoming event."""
    return booking_service.book_tickets(
        user_id=current_user.id,
        event_id=event_id,
        tickets=payload.tickets,
        idempotency_key=idempotency_key,
    )


@router.post(
    "/{event_id}/add-seats",
    response_model=EventPublic,
    status_code=status.HTTP_200_OK,
)
def add_event_seats(
    event_id: int,
    payload: AddSeatsRequest,
    _admin: User = Depends(require_admin),
    booking_service: BookingService = Depends(get_booking_service),
    organizer_service: OrganizerService = Depends(get_organizer_service),
) -> EventPublic:
    """Increase available seat capacity for an event (Admin only) and notify subscribers."""
    updated = booking_service.add_seats(event_id=event_id, seats=payload.seats)
    organizer_service.record_event_lifecycle_update(
        updated.id,
        f"Added {payload.seats} extra seats ({updated.seats_available} total available).",
    )
    return updated
