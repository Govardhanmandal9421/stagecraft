"""Business logic for event catalog management and search."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError
from app.domain.models import (
    CommitteeFirmLink,
    Event,
    EventSeriesMetadata,
    Organizer,
    OrganizerEvent,
    ensure_utc,
    utc_now,
)
from app.domain.schemas import (
    EventCreateRequest,
    EventPublic,
    EventSearchCriteria,
    EventUpdateRequest,
)
from app.repositories.interfaces import EventRepositoryProtocol


class EventService:
    """Coordinates event CRUD, unique event codes, series metadata, and search queries."""

    def __init__(
        self,
        event_repo: EventRepositoryProtocol,
        session: Session | None = None,
    ) -> None:
        self._event_repo = event_repo
        self._session = session or getattr(event_repo, "_session", None)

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
        self._upsert_series_metadata(
            event_id=saved.id,
            is_annual=payload.is_annual,
            edition_number=payload.edition_number,
            series_slug=payload.series_slug,
            past_avg_attendance_pct=payload.past_avg_attendance_pct,
        )
        return self._enrich_events([saved])[0]

    def get_event(self, event_id: int) -> EventPublic:
        """Fetch a single event by ID or raise NotFoundError."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")
        return self._enrich_events([event])[0]

    def list_events(
        self, include_past: bool = False, now: datetime | None = None
    ) -> list[EventPublic]:
        """List upcoming events (or all events if include_past=True)."""
        current_time = now or utc_now()
        events = self._event_repo.list_events(now=current_time, include_past=include_past)
        return self._enrich_events(events)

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
        return self._enrich_events(events)

    def update_event(self, event_id: int, payload: EventUpdateRequest) -> EventPublic:
        """Update an existing event while preserving event_code uniqueness."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")

        series_fields = {
            "organizer_id",
            "is_annual",
            "edition_number",
            "series_slug",
            "past_avg_attendance_pct",
        }
        updates = payload.model_dump(
            exclude_unset=True, exclude_none=True, exclude=series_fields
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
        if (
            payload.is_annual is not None
            or payload.edition_number is not None
            or payload.series_slug is not None
            or payload.past_avg_attendance_pct is not None
        ):
            self._upsert_series_metadata(
                event_id=saved.id,
                is_annual=payload.is_annual,
                edition_number=payload.edition_number,
                series_slug=payload.series_slug,
                past_avg_attendance_pct=payload.past_avg_attendance_pct,
            )
        return self._enrich_events([saved])[0]

    def delete_event(self, event_id: int) -> None:
        """Delete an event by ID."""
        event = self._event_repo.get_by_id(event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")
        self._event_repo.delete(event)

    def _upsert_series_metadata(
        self,
        event_id: int,
        is_annual: bool | None,
        edition_number: int | None,
        series_slug: str | None,
        past_avg_attendance_pct: float | None,
    ) -> None:
        """Persist or update recurring annual series metadata for flagship events."""
        if self._session is None:
            return
        has_values = any(
            val is not None
            for val in (is_annual, edition_number, series_slug, past_avg_attendance_pct)
        )
        if not has_values:
            return

        existing = self._session.scalar(
            select(EventSeriesMetadata).where(EventSeriesMetadata.event_id == event_id)
        )
        if existing is None:
            existing = EventSeriesMetadata(event_id=event_id)
            self._session.add(existing)

        if is_annual is not None:
            existing.is_annual = bool(is_annual)
        elif edition_number is not None:
            existing.is_annual = True

        if edition_number is not None:
            existing.edition_number = edition_number
        if series_slug is not None:
            existing.series_slug = series_slug.strip().lower() or None
        if past_avg_attendance_pct is not None:
            existing.past_avg_attendance_pct = round(float(past_avg_attendance_pct), 1)
        self._session.commit()

    def _enrich_events(self, events: list[Event]) -> list[EventPublic]:
        """Attach annual series metadata and joint organising committee partners in bulk."""
        if not events:
            return []
        if self._session is None:
            return [EventPublic.model_validate(ev) for ev in events]

        event_ids = [ev.id for ev in events]
        series_rows = self._session.scalars(
            select(EventSeriesMetadata).where(EventSeriesMetadata.event_id.in_(event_ids))
        ).all()
        series_by_event = {row.event_id: row for row in series_rows}

        org_rows = self._session.execute(
            select(OrganizerEvent.event_id, Organizer)
            .join(Organizer, Organizer.id == OrganizerEvent.organizer_id)
            .where(OrganizerEvent.event_id.in_(event_ids))
        ).all()
        org_by_event = {event_id: org for event_id, org in org_rows}

        committee_ids = [org.id for org in org_by_event.values() if org.kind == "committee"]
        partners_by_committee: dict[int, list[str]] = {}
        if committee_ids:
            firm_rows = self._session.execute(
                select(CommitteeFirmLink.committee_id, Organizer.name)
                .join(Organizer, Organizer.id == CommitteeFirmLink.firm_id)
                .where(CommitteeFirmLink.committee_id.in_(committee_ids))
                .order_by(CommitteeFirmLink.id.asc())
            ).all()
            for cid, firm_name in firm_rows:
                partners_by_committee.setdefault(cid, []).append(firm_name)

        enriched: list[EventPublic] = []
        for ev in events:
            base = EventPublic.model_validate(ev)
            series = series_by_event.get(ev.id)
            org = org_by_event.get(ev.id)
            enriched.append(
                base.model_copy(
                    update={
                        "is_annual": bool(series.is_annual) if series else False,
                        "edition_number": series.edition_number if series else None,
                        "series_slug": series.series_slug if series else None,
                        "past_avg_attendance_pct": (
                            series.past_avg_attendance_pct if series else None
                        ),
                        "organizer_name": org.name if org else None,
                        "organizer_kind": org.kind if org else None,
                        "committee_partner_firms": (
                            partners_by_committee.get(org.id, [])
                            if org and org.kind == "committee"
                            else []
                        ),
                    }
                )
            )
        return enriched
