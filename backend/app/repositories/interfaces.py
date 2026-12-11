"""Abstract repository protocols enforcing Dependency Inversion (SOLID)."""

from datetime import datetime
from typing import Protocol

from app.domain.models import Booking, Event, User
from app.domain.schemas import EventSearchCriteria


class UserRepositoryProtocol(Protocol):
    """Persistence contract for User entities."""

    def get_by_id(self, user_id: int) -> User | None: ...

    def get_by_email(self, email: str) -> User | None: ...

    def create(self, name: str, email: str, password_hash: str, role: str = "user") -> User: ...


class EventRepositoryProtocol(Protocol):
    """Persistence contract for Event entities."""

    def get_by_id(self, event_id: int) -> Event | None: ...

    def get_by_code(self, event_code: str) -> Event | None: ...

    def list_events(self, now: datetime, include_past: bool = False) -> list[Event]: ...

    def search_events(self, criteria: EventSearchCriteria, now: datetime) -> list[Event]: ...

    def create(self, event: Event) -> Event: ...

    def save(self, event: Event) -> Event: ...

    def delete(self, event: Event) -> None: ...


class BookingRepositoryProtocol(Protocol):
    """Persistence contract for atomic ticket bookings and cancellations."""

    def list_by_user(self, user_id: int) -> list[Booking]: ...

    def create_booking_atomic(
        self, user_id: int, event_id: int, tickets: int, now: datetime
    ) -> Booking: ...

    def add_seats_atomic(self, event_id: int, seats: int) -> Event: ...

    def cancel_booking_atomic(
        self, booking_id: int, user_id: int, now: datetime
    ) -> Booking: ...
