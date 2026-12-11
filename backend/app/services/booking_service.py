"""Business logic for ticket booking, seat replenishment, and cancellations."""

from datetime import datetime

from app.domain.models import Booking, ensure_utc, utc_now
from app.domain.schemas import BookingEventSummary, BookingPublic, EventPublic
from app.repositories.interfaces import BookingRepositoryProtocol


class BookingService:
    """Coordinates ticket reservations, seat replenishment, and user cancellations."""

    def __init__(self, booking_repo: BookingRepositoryProtocol) -> None:
        self._booking_repo = booking_repo

    def book_tickets(
        self,
        user_id: int,
        event_id: int,
        tickets: int,
        now: datetime | None = None,
    ) -> BookingPublic:
        """Reserve tickets for an upcoming event at its current ticket price."""
        current_time = now or utc_now()
        booking = self._booking_repo.create_booking_atomic(
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            now=current_time,
        )
        return self._to_public(booking, current_time)

    def add_seats(self, event_id: int, seats: int) -> EventPublic:
        """Add available capacity to an existing event."""
        event = self._booking_repo.add_seats_atomic(event_id=event_id, seats=seats)
        return EventPublic.model_validate(event)

    def list_my_bookings(
        self, user_id: int, now: datetime | None = None
    ) -> list[BookingPublic]:
        """List all bookings belonging to the authenticated user."""
        current_time = now or utc_now()
        bookings = self._booking_repo.list_by_user(user_id=user_id)
        return [self._to_public(item, current_time) for item in bookings]

    def cancel_booking(
        self, booking_id: int, user_id: int, now: datetime | None = None
    ) -> BookingPublic:
        """Cancel an owned booking prior to event start and restore seat inventory."""
        current_time = now or utc_now()
        booking = self._booking_repo.cancel_booking_atomic(
            booking_id=booking_id,
            user_id=user_id,
            now=current_time,
        )
        return self._to_public(booking, current_time)

    def _to_public(self, booking: Booking, now: datetime) -> BookingPublic:
        can_cancel = (
            booking.status == "confirmed"
            and ensure_utc(booking.event.date_time) > ensure_utc(now)
        )
        return BookingPublic(
            id=booking.id,
            booking_reference=booking.booking_reference,
            user_id=booking.user_id,
            event_id=booking.event_id,
            tickets=booking.tickets,
            unit_price=booking.unit_price,
            total_price=booking.total_price,
            status=booking.status,
            booked_at=booking.booked_at,
            cancelled_at=booking.cancelled_at,
            can_cancel=can_cancel,
            event=BookingEventSummary.model_validate(booking.event),
        )
