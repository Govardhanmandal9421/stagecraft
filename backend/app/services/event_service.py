"""Business logic for event catalog management and search."""

from datetime import datetime

from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError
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

    def get_event(self, event_id: int) -> EventPublic:
        """Fetch a single event by ID or raise NotFoundError."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")
        return EventPublic.model_validate(event)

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
        """Validate search range bounds and return matching events."""
        if (
            criteria.min_price is not None
            and criteria.max_price is not None
            and criteria.min_price > criteria.max_price
        ):
            raise BusinessRuleError("min_price cannot be greater than max_price.")
        if (
            criteria.start_date is not None
            and criteria.end_date is not None
            and ensure_utc(criteria.start_date) > ensure_utc(criteria.end_date)
        ):
            raise BusinessRuleError("start_date cannot be later than end_date.")

        current_time = now or utc_now()
        events = self._event_repo.search_events(criteria=criteria, now=current_time)
        return [EventPublic.model_validate(ev) for ev in events]

    def update_event(self, event_id: int, payload: EventUpdateRequest) -> EventPublic:
        """Update an existing event while preserving event_code uniqueness."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")

        updates = payload.model_dump(
            exclude_unset=True, exclude_none=True, exclude={"organizer_id"}
        )
        if "event_code" in updates:
            collision = self._event_repo.get_by_code(updates["event_code"])
            if collision is not None and collision.id != event.id:
                raise ConflictError(f"Event code '{updates['event_code']}' already exists.")

        if "date_time" in updates:
            updates["date_time"] = ensure_utc(updates["date_time"])
        if "ticket_price" in updates:
            updates["ticket_price"] = round(float(updates["ticket_price"]), 2)
        if "seats_available" in updates:
            new_seats = int(updates["seats_available"])
            delta = new_seats - event.seats_available
            event.total_seats = max(new_seats, event.total_seats + delta)

        for field, value in updates.items():
            setattr(event, field, value)

        saved = self._event_repo.save(event)
        return EventPublic.model_validate(saved)

    def delete_event(self, event_id: int) -> None:
        """Delete an event by ID."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")
        self._event_repo.delete(event)
