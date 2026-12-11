"""SQLAlchemy repository for atomic seat reservations, seat additions, and cancellations."""

import uuid
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import (
    BusinessRuleError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
)
from app.domain.models import Booking, Event, ensure_utc


class SQLAlchemyBookingRepository:
    """Executes transactional booking operations with row-level conditional updates."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def list_by_user(self, user_id: int) -> list[Booking]:
        stmt = (
            select(Booking)
            .options(joinedload(Booking.event))
            .where(Booking.user_id == user_id)
            .order_by(Booking.booked_at.desc(), Booking.id.desc())
        )
        return list(self._session.scalars(stmt).all())

    def _require_event(self, event_id: int) -> Event:
        event = self._session.get(Event, event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")
        return event

    def create_booking_atomic(
        self, user_id: int, event_id: int, tickets: int, now: datetime
    ) -> Booking:
        """Reserve seats atomically inside a single database transaction."""
        event = self._require_event(event_id)

        if ensure_utc(event.date_time) <= ensure_utc(now):
            raise BusinessRuleError("Cannot book tickets for a past or already-started event.")

        update_stmt = (
            update(Event)
            .where(Event.id == event_id, Event.seats_available >= tickets)
            .values(seats_available=Event.seats_available - tickets, updated_at=ensure_utc(now))
        )
        result = self._session.execute(update_stmt)
        if result.rowcount != 1:
            self._session.rollback()
            raise ConflictError("Not enough seats available for this event.")

        unit_price = round(float(event.ticket_price), 2)
        booking = Booking(
            booking_reference=f"SC-{uuid.uuid4().hex[:8].upper()}",
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            unit_price=unit_price,
            total_price=round(unit_price * tickets, 2),
            status="confirmed",
            booked_at=ensure_utc(now),
        )
        self._session.add(booking)
        self._session.commit()
        self._session.refresh(booking)
        _ = booking.event
        return booking

    def add_seats_atomic(self, event_id: int, seats: int) -> Event:
        """Atomically replenish available and total seat counts for an event."""
        update_stmt = (
            update(Event)
            .where(Event.id == event_id)
            .values(
                seats_available=Event.seats_available + seats,
                total_seats=Event.total_seats + seats,
            )
        )
        result = self._session.execute(update_stmt)
        if result.rowcount != 1:
            self._session.rollback()
            raise NotFoundError(f"Event with id {event_id} was not found.")
        self._session.commit()
        event = self._require_event(event_id)
        self._session.refresh(event)
        return event

    def cancel_booking_atomic(self, booking_id: int, user_id: int, now: datetime) -> Booking:
        """Cancel a confirmed booking once before event start and restore seats."""
        stmt = select(Booking).options(joinedload(Booking.event)).where(Booking.id == booking_id)
        booking = self._session.scalar(stmt)
        if booking is None:
            raise NotFoundError(f"Booking with id {booking_id} was not found.")
        if booking.user_id != user_id:
            raise ForbiddenError("Only the user who created this booking can cancel it.")
        if booking.status == "cancelled":
            raise ConflictError("Booking has already been cancelled.")
        if ensure_utc(booking.event.date_time) <= ensure_utc(now):
            raise BusinessRuleError("Cannot cancel a booking after the event has started.")

        cancel_stmt = (
            update(Booking)
            .where(Booking.id == booking_id, Booking.status == "confirmed")
            .values(status="cancelled", cancelled_at=ensure_utc(now))
        )
        res = self._session.execute(cancel_stmt)
        if res.rowcount != 1:
            self._session.rollback()
            raise ConflictError("Booking has already been cancelled.")

        restore_stmt = (
            update(Event)
            .where(Event.id == booking.event_id)
            .values(seats_available=Event.seats_available + booking.tickets)
        )
        self._session.execute(restore_stmt)
        self._session.commit()
        self._session.expire(booking)
        self._session.refresh(booking)
        _ = booking.event
        return booking
