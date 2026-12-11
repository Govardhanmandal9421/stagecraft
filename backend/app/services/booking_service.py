"""Business logic for ticket booking, idempotency, check-in, and cancellations."""

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError
from app.domain.models import (
    Booking,
    BookingCheckIn,
    BookingIdempotency,
    ensure_utc,
    utc_now,
)
from app.domain.schemas import (
    BookingEventSummary,
    BookingPublic,
    BookingVerifyResponse,
    EventPublic,
)
from app.repositories.interfaces import BookingRepositoryProtocol


class BookingService:
    """Coordinates reservations, idempotency keys, gate verification, and cancellations."""

    def __init__(
        self,
        booking_repo: BookingRepositoryProtocol,
        session: Session | None = None,
    ) -> None:
        self._booking_repo = booking_repo
        self._session = session or getattr(booking_repo, "_session", None)

    def book_tickets(
        self,
        user_id: int,
        event_id: int,
        tickets: int,
        now: datetime | None = None,
        idempotency_key: str | None = None,
    ) -> BookingPublic:
        """Reserve tickets atomically, replaying matching idempotent retries safely."""
        current_time = now or utc_now()
        clean_key = idempotency_key.strip()[:120] if idempotency_key else ""

        if clean_key and self._session is not None:
            existing_idem = self._session.scalar(
                select(BookingIdempotency).where(
                    BookingIdempotency.user_id == user_id,
                    BookingIdempotency.idempotency_key == clean_key,
                )
            )
            if existing_idem is not None:
                if existing_idem.event_id != event_id or existing_idem.tickets != tickets:
                    raise ConflictError(
                        "Idempotency-Key was already used for a different reservation."
                    )
                prior_booking = self._session.scalar(
                    select(Booking)
                    .options(joinedload(Booking.event))
                    .where(Booking.id == existing_idem.booking_id)
                )
                if prior_booking is not None:
                    return self._to_public(prior_booking, current_time)

        booking = self._booking_repo.create_booking_atomic(
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            now=current_time,
        )

        if clean_key and self._session is not None:
            try:
                self._session.add(
                    BookingIdempotency(
                        user_id=user_id,
                        idempotency_key=clean_key,
                        event_id=event_id,
                        tickets=tickets,
                        booking_id=booking.id,
                    )
                )
                self._session.commit()
            except IntegrityError:
                self._session.rollback()

        return self._to_public(booking, current_time)

    def verify_booking_reference(
        self,
        booking_reference: str,
        verifier_user_id: int,
        now: datetime | None = None,
    ) -> BookingVerifyResponse:
        """Inspect and atomically mark a booking reference for venue gate entry."""
        clean_ref = booking_reference.strip().upper()
        if self._session is None:
            return BookingVerifyResponse(
                status="not_found",
                message="Verification database session is unavailable.",
                booking_reference=clean_ref,
            )

        booking = self._session.scalar(
            select(Booking)
            .options(joinedload(Booking.event), joinedload(Booking.user))
            .where(func.upper(Booking.booking_reference) == clean_ref)
        )
        if booking is None:
            return BookingVerifyResponse(
                status="not_found",
                message="No booking matches that reference code.",
                booking_reference=clean_ref,
            )

        event_name = booking.event.name if booking.event else None
        attendee_name = booking.user.name if booking.user else None

        if booking.status == "cancelled":
            return BookingVerifyResponse(
                status="cancelled",
                message="This booking was cancelled and is invalid for entry.",
                booking_reference=booking.booking_reference,
                event_name=event_name,
                attendee_name=attendee_name,
                tickets=booking.tickets,
            )

        existing = self._session.scalar(
            select(BookingCheckIn).where(BookingCheckIn.booking_id == booking.id)
        )
        if existing is not None:
            return BookingVerifyResponse(
                status="checked_in",
                message="Ticket was already scanned and checked in.",
                booking_reference=booking.booking_reference,
                event_name=event_name,
                attendee_name=attendee_name,
                tickets=booking.tickets,
                checked_in_at=ensure_utc(existing.checked_in_at),
            )

        checkin_ts = ensure_utc(now or utc_now())
        try:
            self._session.add(
                BookingCheckIn(
                    booking_id=booking.id,
                    booking_reference=booking.booking_reference,
                    verified_by_user_id=verifier_user_id,
                    checked_in_at=checkin_ts,
                )
            )
            self._session.commit()
        except IntegrityError:
            self._session.rollback()
            existing_retry = self._session.scalar(
                select(BookingCheckIn).where(BookingCheckIn.booking_id == booking.id)
            )
            return BookingVerifyResponse(
                status="checked_in",
                message="Ticket was already scanned and checked in.",
                booking_reference=booking.booking_reference,
                event_name=event_name,
                attendee_name=attendee_name,
                tickets=booking.tickets,
                checked_in_at=(
                    ensure_utc(existing_retry.checked_in_at) if existing_retry else checkin_ts
                ),
            )

        return BookingVerifyResponse(
            status="valid",
            message="Valid ticket verified! Entry granted.",
            booking_reference=booking.booking_reference,
            event_name=event_name,
            attendee_name=attendee_name,
            tickets=booking.tickets,
            checked_in_at=checkin_ts,
        )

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
