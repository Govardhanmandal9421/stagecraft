"""Content-based event recommendation engine grounded in user booking history."""

from collections import Counter
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.models import Organizer, OrganizerEvent, OrganizerSubscription, ensure_utc, utc_now
from app.domain.schemas import EventPublic, RecommendedEvent
from app.repositories.interfaces import BookingRepositoryProtocol, EventRepositoryProtocol


class RecommendationService:
    """Scores upcoming events using preferences, subscriptions, affinity, and tickets."""

    def __init__(
        self,
        event_repo: EventRepositoryProtocol,
        booking_repo: BookingRepositoryProtocol,
        session: Session | None = None,
    ) -> None:
        self._event_repo = event_repo
        self._booking_repo = booking_repo
        self._session = session

    def recommend_for_user(
        self,
        user_id: int,
        limit: int = 4,
        category: str | None = None,
        venue: str | None = None,
        max_price: float | None = None,
        tickets: int = 1,
        now: datetime | None = None,
    ) -> list[RecommendedEvent]:
        """Return upcoming available events ranked by relevance and requested tickets."""
        current = now or utc_now()
        min_tickets = max(1, tickets)
        upcoming = [
            ev
            for ev in self._event_repo.list_events(now=current, include_past=False)
            if ev.seats_available >= min_tickets
        ]
        if category and category.strip().lower() != "all":
            cat_filter = category.strip().lower()
            upcoming = [ev for ev in upcoming if ev.category.lower() == cat_filter]
        if venue and venue.strip():
            venue_filter = venue.strip().lower()
            upcoming = [ev for ev in upcoming if venue_filter in ev.venue.lower()]
        if max_price is not None:
            upcoming = [ev for ev in upcoming if ev.ticket_price <= max_price]
        if not upcoming:
            return []

        user_bookings = [
            b for b in self._booking_repo.list_by_user(user_id) if b.status == "confirmed"
        ]
        booked_event_ids = {b.event_id for b in user_bookings}
        subscribed_hosts = self._get_subscribed_event_hosts(user_id)

        category_counts: Counter[str] = Counter()
        venue_tokens: Counter[str] = Counter()
        booked_prices: list[float] = []
        for booking in user_bookings:
            category_counts[booking.event.category.lower()] += booking.tickets
            for word in booking.event.venue.lower().replace(",", " ").split():
                if len(word) > 3:
                    venue_tokens[word] += 1
            booked_prices.append(booking.unit_price)

        avg_price = sum(booked_prices) / len(booked_prices) if booked_prices else None
        candidates = [ev for ev in upcoming if ev.id not in booked_event_ids] or upcoming

        scored: list[RecommendedEvent] = []
        for ev in candidates:
            score, reason = self._score_event(
                event=ev,
                category_counts=category_counts,
                venue_tokens=venue_tokens,
                avg_price=avg_price,
                subscribed_host=subscribed_hosts.get(ev.id),
                min_tickets=min_tickets,
                now=current,
            )
            scored.append(
                RecommendedEvent(
                    event=EventPublic.model_validate(ev),
                    score=round(score, 1),
                    reason=reason,
                )
            )

        scored.sort(key=lambda item: (-item.score, item.event.date_time))
        return scored[:limit]

    def _get_subscribed_event_hosts(self, user_id: int) -> dict[int, str]:
        if self._session is None:
            return {}
        rows = self._session.execute(
            select(OrganizerEvent.event_id, Organizer.name)
            .join(Organizer, Organizer.id == OrganizerEvent.organizer_id)
            .join(
                OrganizerSubscription,
                OrganizerSubscription.organizer_id == Organizer.id,
            )
            .where(OrganizerSubscription.user_id == user_id)
        ).all()
        return {int(ev_id): org_name for ev_id, org_name in rows}

    def _score_event(
        self,
        event,
        category_counts: Counter[str],
        venue_tokens: Counter[str],
        avg_price: float | None,
        subscribed_host: str | None,
        min_tickets: int,
        now: datetime,
    ) -> tuple[float, str]:
        score = 25.0
        reasons: list[str] = []

        if subscribed_host:
            score += 22.0
            reasons.append(f"From subscribed host {subscribed_host}")

        cat_key = event.category.lower()
        if category_counts.get(cat_key, 0) > 0:
            score += min(40.0, 25.0 + category_counts[cat_key] * 5.0)
            reasons.append(f"Matches your interest in {event.category.title()} events")

        ev_venue_words = {
            w for w in event.venue.lower().replace(",", " ").split() if len(w) > 3
        }
        matched_venue = [w for w in ev_venue_words if venue_tokens.get(w, 0) > 0]
        if matched_venue:
            score += 20.0
            reasons.append(f"Near {matched_venue[0].title()} where you attended before")

        if avg_price is not None and avg_price > 0:
            price_diff_ratio = abs(event.ticket_price - avg_price) / max(avg_price, 1.0)
            if price_diff_ratio <= 0.35:
                score += 10.0

        total = max(event.total_seats, event.seats_available, 1)
        occupancy = (total - event.seats_available) / total
        if occupancy >= 0.65:
            score += 10.0
            reasons.append("Selling fast")

        if min_tickets > 1:
            reasons.append(f"Fits {min_tickets} tickets together")

        seconds_until = (ensure_utc(event.date_time) - ensure_utc(now)).total_seconds()
        days_left = max(0.0, seconds_until / 86400)
        if days_left <= 7:
            score += 5.0
            if not reasons:
                reasons.append("Happening soon")

        if not reasons:
            reasons.append("Featured upcoming event")

        return min(99.5, score), " • ".join(reasons)
