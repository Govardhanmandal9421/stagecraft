"""SQLAlchemy repository implementation for Event persistence and queries."""

from datetime import datetime

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.domain.models import Event, EventSeriesMetadata, ensure_utc
from app.domain.schemas import EventSearchCriteria


class SQLAlchemyEventRepository:
    """Handles database operations and search filtering for Events."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, event_id: int) -> Event | None:
        return self._session.get(Event, event_id)

    def get_by_code(self, event_code: str) -> Event | None:
        stmt = select(Event).where(func.upper(Event.event_code) == event_code.strip().upper())
        return self._session.scalar(stmt)

    def list_events(self, now: datetime, include_past: bool = False) -> list[Event]:
        stmt = select(Event)
        if not include_past:
            stmt = stmt.where(Event.date_time > ensure_utc(now))
        stmt = stmt.order_by(Event.date_time.asc(), Event.id.asc())
        return list(self._session.scalars(stmt).all())

    def search_events(self, criteria: EventSearchCriteria, now: datetime) -> list[Event]:
        stmt = self._build_search_statement(criteria, now)
        stmt = stmt.order_by(Event.date_time.asc(), Event.id.asc())
        return list(self._session.scalars(stmt).all())

    def create(self, event: Event) -> Event:
        self._session.add(event)
        self._session.commit()
        self._session.refresh(event)
        return event

    def save(self, event: Event) -> Event:
        self._session.add(event)
        self._session.commit()
        self._session.refresh(event)
        return event

    def delete(self, event: Event) -> None:
        self._session.delete(event)
        self._session.commit()

    def _build_search_statement(
        self, criteria: EventSearchCriteria, now: datetime
    ) -> Select[tuple[Event]]:
        stmt = select(Event)
        if not criteria.include_past:
            stmt = stmt.where(Event.date_time > ensure_utc(now))
        if criteria.name:
            stmt = stmt.where(Event.name.ilike(f"%{criteria.name.strip()}%"))
        if criteria.venue:
            stmt = stmt.where(Event.venue.ilike(f"%{criteria.venue.strip()}%"))
        if criteria.category:
            stmt = stmt.where(func.lower(Event.category) == criteria.category.strip().lower())
        if criteria.start_date is not None:
            stmt = stmt.where(Event.date_time >= ensure_utc(criteria.start_date))
        if criteria.end_date is not None:
            stmt = stmt.where(Event.date_time <= ensure_utc(criteria.end_date))
        if criteria.min_price is not None:
            stmt = stmt.where(Event.ticket_price >= criteria.min_price)
        if criteria.max_price is not None:
            stmt = stmt.where(Event.ticket_price <= criteria.max_price)
        if criteria.annual_only:
            annual_event_ids = select(EventSeriesMetadata.event_id).where(
                EventSeriesMetadata.is_annual.is_(True)
            )
            stmt = stmt.where(Event.id.in_(annual_event_ids))
        if criteria.query:
            term = f"%{criteria.query.strip()}%"
            stmt = stmt.where(
                or_(
                    Event.name.ilike(term),
                    Event.venue.ilike(term),
                    Event.category.ilike(term),
                    Event.event_code.ilike(term),
                    Event.description.ilike(term),
                )
            )
        return stmt
