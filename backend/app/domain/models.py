"""SQLAlchemy ORM entities for StageCraft."""

from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(UTC)


def ensure_utc(dt: datetime) -> datetime:
    """Ensure datetimes read back from SQLite or naive inputs carry UTC tzinfo."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


class User(Base):
    """Registered user account supporting attendee and admin roles."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="user")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class Event(Base):
    """Ticketed event with unique code, pricing, schedule, and live seat inventory."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    event_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    venue: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    date_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    ticket_price: Mapped[float] = mapped_column(Float, nullable=False)
    seats_available: Mapped[int] = mapped_column(Integer, nullable=False)
    total_seats: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )
    bookings: Mapped[list["Booking"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Booking(Base):
    """Confirmed or cancelled ticket reservation with price snapshot at booking time."""

    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    booking_reference: Mapped[str] = mapped_column(
        String(32), unique=True, index=True, nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    event_id: Mapped[int] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), index=True, nullable=False
    )
    tickets: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False)
    total_price: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="confirmed")
    booked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    user: Mapped[User] = relationship()
    event: Mapped[Event] = relationship(back_populates="bookings")


class Organizer(Base):
    """Event organising committee or partner production firm."""

    __tablename__ = "organizers"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), index=True, nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    tagline: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    specialty_category: Mapped[str] = mapped_column(
        String(80), nullable=False, default="conference"
    )
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class OrganizerEvent(Base):
    """Association mapping each event to its organising committee or firm."""

    __tablename__ = "organizer_events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    organizer_id: Mapped[int] = mapped_column(
        ForeignKey("organizers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    event_id: Mapped[int] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class OrganizerSubscription(Base):
    """Client subscription linking an attendee to an organiser for live updates."""

    __tablename__ = "organizer_subscriptions"
    __table_args__ = (
        UniqueConstraint("user_id", "organizer_id", name="uq_user_organizer_subscription"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    organizer_id: Mapped[int] = mapped_column(
        ForeignKey("organizers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class OrganizerPost(Base):
    """Notification post pushed to subscribers when an organiser publishes or updates events."""

    __tablename__ = "organizer_posts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    organizer_id: Mapped[int] = mapped_column(
        ForeignKey("organizers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    event_id: Mapped[int | None] = mapped_column(
        ForeignKey("events.id", ondelete="SET NULL"), index=True, nullable=True
    )
    post_type: Mapped[str] = mapped_column(String(32), nullable=False, default="new_event")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class UserPreference(Base):
    """Explicit user discovery preferences and Responsible AI personalization consent."""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    preferred_categories: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    preferred_city: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    max_budget: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    allow_history_personalization: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )


class CommitteeFirmLink(Base):
    """Many-to-many alliance linking organising committees with partner production firms."""

    __tablename__ = "committee_firms"
    __table_args__ = (
        UniqueConstraint("committee_id", "firm_id", name="uq_committee_firm_link"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    committee_id: Mapped[int] = mapped_column(
        ForeignKey("organizers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    firm_id: Mapped[int] = mapped_column(
        ForeignKey("organizers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role_in_alliance: Mapped[str] = mapped_column(
        String(120), nullable=False, default="Partner Producer"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class EventSeriesMetadata(Base):
    """Normalized annual recurring series metadata attached 1:1 to flagship events."""

    __tablename__ = "event_series_metadata"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    event_id: Mapped[int] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    is_annual: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    edition_number: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    series_slug: Mapped[str | None] = mapped_column(
        String(100), index=True, nullable=True, default=None
    )
    past_avg_attendance_pct: Mapped[float | None] = mapped_column(
        Float, nullable=True, default=None
    )


class BookingCheckIn(Base):
    """Gate entry audit record marking a confirmed booking reference as checked in."""

    __tablename__ = "booking_checkins"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    booking_id: Mapped[int] = mapped_column(
        ForeignKey("bookings.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    booking_reference: Mapped[str] = mapped_column(
        String(32), unique=True, index=True, nullable=False
    )
    verified_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    checked_in_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )


class BookingIdempotency(Base):
    """Per-user idempotency key ledger preventing duplicate bookings on network retries."""

    __tablename__ = "booking_idempotency"
    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_user_booking_idempotency"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False)
    event_id: Mapped[int] = mapped_column(Integer, nullable=False)
    tickets: Mapped[int] = mapped_column(Integer, nullable=False)
    booking_id: Mapped[int] = mapped_column(
        ForeignKey("bookings.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
