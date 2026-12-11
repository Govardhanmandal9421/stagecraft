"""Pydantic request and response schemas."""

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.domain.models import ensure_utc


def _validate_whole_int(value: Any, minimum: int = 0) -> int:
    """Reject booleans, floats, and values below minimum."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("Value must be a whole integer.")
    if value < minimum:
        raise ValueError(f"Value must be at least {minimum}.")
    return value


class UserRegisterRequest(BaseModel):
    """Payload for registering a new user account."""

    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must contain at least 2 non-whitespace characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class UserLoginRequest(BaseModel):
    """Payload for user authentication."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class UserPublic(BaseModel):
    """Safe public representation of a user without secret fields."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: str
    created_at: datetime


class AuthResponse(BaseModel):
    """JWT access token response accompanied by authenticated user metadata."""

    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class EventCreateRequest(BaseModel):
    """Payload for creating a new ticketed event (Admin only)."""

    event_code: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=200)
    venue: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=80)
    date_time: datetime
    ticket_price: float = Field(ge=0)
    seats_available: Any
    description: str = Field(default="", max_length=2000)
    organizer_id: int | None = None
    is_annual: bool | None = None
    edition_number: int | None = Field(default=None, ge=1, le=200)
    series_slug: str | None = Field(default=None, max_length=100)
    past_avg_attendance_pct: float | None = Field(default=None, ge=0.0, le=100.0)

    @field_validator("event_code", "name", "venue")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Field must contain at least 2 characters.")
        return cleaned

    @field_validator("category")
    @classmethod
    def normalize_category(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if len(cleaned) < 2:
            raise ValueError("Category must contain at least 2 characters.")
        return cleaned

    @field_validator("date_time")
    @classmethod
    def normalize_dt(cls, value: datetime) -> datetime:
        return ensure_utc(value)

    @field_validator("seats_available")
    @classmethod
    def validate_seats(cls, value: Any) -> int:
        return _validate_whole_int(value, minimum=0)


class EventUpdateRequest(BaseModel):
    """Payload for updating an event (Admin only)."""

    event_code: str | None = Field(default=None, min_length=2, max_length=64)
    name: str | None = Field(default=None, min_length=2, max_length=200)
    venue: str | None = Field(default=None, min_length=2, max_length=200)
    category: str | None = Field(default=None, min_length=2, max_length=80)
    date_time: datetime | None = None
    ticket_price: float | None = Field(default=None, ge=0)
    seats_available: Any = None
    description: str | None = Field(default=None, max_length=2000)
    organizer_id: int | None = None
    is_annual: bool | None = None
    edition_number: int | None = Field(default=None, ge=1, le=200)
    series_slug: str | None = Field(default=None, max_length=100)
    past_avg_attendance_pct: float | None = Field(default=None, ge=0.0, le=100.0)

    @field_validator("event_code", "name", "venue")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Field must contain at least 2 characters.")
        return cleaned

    @field_validator("category")
    @classmethod
    def normalize_optional_category(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip().lower()

    @field_validator("date_time")
    @classmethod
    def normalize_optional_dt(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        return ensure_utc(value)

    @field_validator("seats_available")
    @classmethod
    def validate_optional_seats(cls, value: Any) -> int | None:
        if value is None:
            return None
        return _validate_whole_int(value, minimum=0)


class EventPublic(BaseModel):
    """Public representation of an event."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    description: str
    date_time: datetime
    ticket_price: float
    seats_available: int
    total_seats: int
    created_at: datetime
    updated_at: datetime
    is_annual: bool = False
    edition_number: int | None = None
    series_slug: str | None = None
    past_avg_attendance_pct: float | None = None
    organizer_name: str | None = None
    organizer_kind: str | None = None
    committee_partner_firms: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class EventSearchCriteria:
    """Structured search filters for querying events."""

    name: str | None = None
    venue: str | None = None
    category: str | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    min_price: float | None = None
    max_price: float | None = None
    query: str | None = None
    include_past: bool = False
    annual_only: bool = False


class BookTicketsRequest(BaseModel):
    """Payload for booking tickets for an event."""

    tickets: Any

    @field_validator("tickets")
    @classmethod
    def validate_tickets(cls, value: Any) -> int:
        return _validate_whole_int(value, minimum=1)


class AddSeatsRequest(BaseModel):
    """Payload for adding extra seats to an event (Admin only)."""

    seats: Any

    @field_validator("seats")
    @classmethod
    def validate_seats(cls, value: Any) -> int:
        return _validate_whole_int(value, minimum=1)


class BookingEventSummary(BaseModel):
    """Snapshot of event information attached to a booking."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    date_time: datetime
    ticket_price: float


class BookingPublic(BaseModel):
    """Public representation of a user's booking."""

    id: int
    booking_reference: str
    user_id: int
    event_id: int
    tickets: int
    unit_price: float
    total_price: float
    status: str
    booked_at: datetime
    cancelled_at: datetime | None
    can_cancel: bool
    event: BookingEventSummary


class InterpretedFilters(BaseModel):
    """Structured filters parsed from a natural-language search query."""

    category: str | None = None
    venue: str | None = None
    min_price: float | None = None
    max_price: float | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    keywords: str | None = None


class SmartSearchResponse(BaseModel):
    """Natural-language event search payload with transparency signals."""

    raw_query: str
    interpreted_filters: InterpretedFilters
    signals: list[str]
    results: list[EventPublic]


class RecommendedEvent(BaseModel):
    """Personalized event recommendation with explainable score and factors."""

    event: EventPublic
    score: float
    reason: str
    match_factors: list[str] = Field(default_factory=list)
    is_exploratory: bool = False


class UserPreferencesUpdateRequest(BaseModel):
    """Payload to update explicit discovery preferences and personalization consent."""

    preferred_categories: list[str] = Field(default_factory=list, max_length=12)
    preferred_city: str = Field(default="", max_length=120)
    max_budget: float | None = Field(default=None, ge=0)
    allow_history_personalization: bool = True

    @field_validator("preferred_categories")
    @classmethod
    def normalize_categories(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        for val in values:
            slug = val.strip().lower()
            if slug and slug not in cleaned:
                cleaned.append(slug)
        return cleaned

    @field_validator("preferred_city")
    @classmethod
    def strip_city(cls, value: str) -> str:
        return value.strip()


class UserPreferencesPublic(BaseModel):
    """Stored user preference settings returned by the profile service."""

    preferred_categories: list[str]
    preferred_city: str
    max_budget: float | None
    allow_history_personalization: bool
    updated_at: datetime


class ProfileSummaryResponse(BaseModel):
    """User or admin profile overview paired with saved preferences and role activity."""

    user_id: int
    name: str
    email: str
    role: str
    confirmed_bookings: int
    active_subscriptions: int
    managed_events: int
    total_managed_seats: int
    preferences: UserPreferencesPublic


class CategoryAnalyticsItem(BaseModel):
    """Revenue and utilization summary grouped by event category."""

    category: str
    events_count: int
    tickets_sold: int
    revenue: float
    avg_occupancy_pct: float


class DemandInsightItem(BaseModel):
    """Sell-out risk & seat replenishment recommendation for an upcoming event."""

    event_id: int
    event_code: str
    name: str
    category: str
    date_time: datetime
    seats_available: int
    total_seats: int
    occupancy_pct: float
    days_until_event: float
    sell_out_risk: str
    recommended_extra_seats: int
    insight_note: str


class CommitteePerformanceItem(BaseModel):
    """Aggregate demand and annual flagship fill-rate summary for an organising body."""

    organizer_id: int
    name: str
    kind: str
    confirmed_revenue: float
    annual_events_count: int
    fill_rate_pct: float
    partner_firms_count: int = 0


class AnalyticsSummaryResponse(BaseModel):
    """Admin-only revenue, booking conversion, and demand intelligence report."""

    total_events: int
    upcoming_events: int
    total_confirmed_bookings: int
    total_cancelled_bookings: int
    cancellation_rate_pct: float
    total_tickets_sold: int
    total_revenue: float
    category_breakdown: list[CategoryAnalyticsItem]
    demand_insights: list[DemandInsightItem]
    committee_performance: list[CommitteePerformanceItem] = Field(default_factory=list)


class CommitteeMemberSummary(BaseModel):
    """Partner production firm participating in a joint organising committee."""

    id: int
    slug: str
    name: str
    city: str
    role_in_alliance: str
    is_verified: bool = True


class OrganizerCreateRequest(BaseModel):
    """Payload for registering an event organising committee or partner firm (Admin only)."""

    slug: str = Field(min_length=2, max_length=100)
    name: str = Field(min_length=2, max_length=160)
    kind: Literal["committee", "firm"]
    city: str = Field(min_length=2, max_length=120)
    tagline: str = Field(default="", max_length=255)
    specialty_category: str = Field(default="conference", min_length=2, max_length=80)
    partner_firm_ids: list[int] = Field(default_factory=list)

    @field_validator("slug")
    @classmethod
    def normalize_slug(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("name", "city")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Field must contain at least 2 characters.")
        return cleaned


class OrganizerPublic(BaseModel):
    """Public organiser / committee / partner firm profile with live performance metrics."""

    id: int
    slug: str
    name: str
    kind: str
    city: str
    tagline: str
    specialty_category: str
    is_verified: bool
    total_events: int
    upcoming_events: int
    tickets_sold: int
    total_capacity: int
    success_rate_pct: float
    subscriber_count: int
    is_subscribed: bool
    trending_score: float
    hosted_event_ids: list[int]
    partner_firms: list[CommitteeMemberSummary] = Field(default_factory=list)
    affiliated_committees: list[str] = Field(default_factory=list)
    annual_flagship_count: int = 0


class SubscriptionStatusResponse(BaseModel):
    """Result after subscribing or unsubscribing to an organiser."""

    organizer_id: int
    subscribed: bool
    subscriber_count: int


class OrganizerPostCreateRequest(BaseModel):
    """Admin announcement or update post targeted at an organiser's subscribers."""

    title: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=2, max_length=2000)
    event_id: int | None = None
    post_type: Literal["new_event", "event_update", "announcement"] = "announcement"


class OrganizerPostPublic(BaseModel):
    """Update notification item delivered to subscribed clients."""

    id: int
    organizer_id: int
    organizer_name: str
    organizer_kind: str
    event_id: int | None
    event_name: str | None
    post_type: str
    title: str
    message: str
    created_at: datetime


class BookingVerifyRequest(BaseModel):
    """Admin payload for gate QR/reference ticket verification."""

    booking_reference: str = Field(min_length=3, max_length=64)

    @field_validator("booking_reference")
    @classmethod
    def normalize_reference(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise ValueError("booking_reference must contain at least 3 characters.")
        return cleaned


class BookingVerifyResponse(BaseModel):
    """Structured QR gate check-in outcome for venue staff."""

    status: Literal["valid", "cancelled", "checked_in", "not_found"]
    message: str
    booking_reference: str
    event_name: str | None = None
    attendee_name: str | None = None
    tickets: int | None = None
    checked_in_at: datetime | None = None
