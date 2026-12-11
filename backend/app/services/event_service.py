"""Business logic for event catalog management and search."""

from datetime import datetime

from app.core.exceptions import ConflictError, NotFoundError
from app.domain.models import Event, ensure_utc, utc_now
from app.domain.schemas import (
    EventCreateRequest,
    EventPublic,
    EventSearchCriteria,
    EventUpdateRequest,
)
from app.repositories.interfaces import EventRepositoryProtocol


class EventService:
    """Coordinates event CRUD, unique event_code enforcement, and search queries."""

    def __init__(self, event_repo: EventRepositoryProtocol) -> None:
        self._event_repo = event_repo

    def create_event(self, payload: EventCreateRequest) -> EventPublic:
        """Create a new event while guaranteeing a unique event code."""
        existing = self._event_repo.get_by_code(payload.event_code)
        if existing is not None:
            raise ConflictError(f"Event code '{payload.event_code}' already exists.")

        event = Event(
            event_code=payload.event_code,
            name=payload.name,
            venue=payload.venue,
            category=payload.category,
            description=payload.description,
            date_time=ensure_utc(payload.date_time),
            ticket_price=round(payload.ticket_price, 2),
            seats_available=payload.seats_available,
            total_seats=payload.seats_available,
        )
        saved = self._event_repo.create(event)
        return EventPublic.model_validate(saved)

    def list_events(
        self, include_past: bool = False, now: datetime | None = None
    ) -> list[EventPublic]:
        """List upcoming events (or all events if include_past=True)."""
        current_time = now or utc_now()
        events = self._event_repo.list_events(now=current_time, include_past=include_past)
        return [EventPublic.model_validate(ev) for ev in events]

    def search_events(
        self, criteria: EventSearchCriteria, now: datetime | None = None
    ) -> list[EventPublic]:
        """Search events matching structured criteria."""
        current_time = now or utc_now()
        events = self._event_repo.search_events(criteria=criteria, now=current_time)
        return [EventPublic.model_validate(ev) for ev in events]

    def update_event(self, event_id: int, payload: EventUpdateRequest) -> EventPublic:
        """Update an existing event while preserving event_code uniqueness."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")

        if payload.event_code is not None:
            collision = self._event_repo.get_by_code(payload.event_code)
            if collision is not None and collision.id != event.id:
                raise ConflictError(f"Event code '{payload.event_code}' already exists.")
            event.event_code = payload.event_code

        if payload.name is not None:
            event.name = payload.name
        if payload.venue is not None:
            event.venue = payload.venue
        if payload.category is not None:
            event.category = payload.category
        if payload.description is not None:
            event.description = payload.description
        if payload.date_time is not None:
            event.date_time = ensure_utc(payload.date_time)
        if payload.ticket_price is not None:
            event.ticket_price = round(payload.ticket_price, 2)
        if payload.seats_available is not None:
            delta = payload.seats_available - event.seats_available
            event.seats_available = payload.seats_available
            event.total_seats = max(event.seats_available, event.total_seats + delta)

        saved = self._event_repo.save(event)
        return EventPublic.model_validate(saved)

    def delete_event(self, event_id: int) -> None:
        """Delete an event by ID."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")
        self._event_repo.delete(event)
