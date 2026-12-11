"""Content-based recommendation engine blending explicit preferences with Responsible AI."""

from collections import Counter
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.models import (
    Organizer,
    OrganizerEvent,
    OrganizerSubscription,
    UserPreference,
    ensure_utc,
    utc_now,
)
from app.domain.schemas import EventPublic, RecommendedEvent
from app.repositories.interfaces import BookingRepositoryProtocol, EventRepositoryProtocol


class RecommendationService:
    """Scores and ranks upcoming events with transparency, privacy consent, and diversity."""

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
        include_diversity_slot: bool = True,
        now: datetime | None = None,
    ) -> list[RecommendedEvent]:
        """Rank upcoming unbooked events using user profile, subscriptions, and history.

        Respects Privacy-by-Design consent (`allow_history_personalization`) and optionally
        reserves the final slot for an exploratory event outside dominant categories to avoid
        filter-bubble lock-in.

        Args:
            user_id: Authenticated user identifier.
            limit: Maximum recommendation cards to return.
            category: Optional explicit category filter override.
            venue: Optional city or venue filter override.
            max_price: Optional upper price ceiling per ticket.
            tickets: Requested seat headroom required for group booking readiness.
            include_diversity_slot: Whether to reserve 1 slot for cross-category discovery.
            now: Optional clock override for deterministic testing.

        Returns:
            Ordered list of recommended events with transparent match factor badges.
        """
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

        user_pref = self._get_user_preference(user_id)
        allow_history = user_pref.allow_history_personalization if user_pref else True

        profile_cats = (
            {c.strip().lower() for c in user_pref.preferred_categories.split(",") if c.strip()}
            if user_pref
            else set()
        )
        profile_city = user_pref.preferred_city.strip().lower() if user_pref else ""
        profile_budget = user_pref.max_budget if user_pref else None

        category_counts: Counter[str] = Counter()
        venue_tokens: Counter[str] = Counter()
        booked_prices: list[float] = []
        booked_event_ids: set[int] = set()
        subscribed_hosts: dict[int, str] = {}

        if allow_history:
            user_bookings = [
                b for b in self._booking_repo.list_by_user(user_id) if b.status == "confirmed"
            ]
            booked_event_ids = {b.event_id for b in user_bookings}
            subscribed_hosts = self._get_subscribed_event_hosts(user_id)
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
            score, reason, factors = self._score_event(
                event=ev,
                profile_cats=profile_cats,
                profile_city=profile_city,
                profile_budget=profile_budget,
                category_counts=category_counts,
                venue_tokens=venue_tokens,
                avg_price=avg_price,
                subscribed_host=subscribed_hosts.get(ev.id),
                allow_history=allow_history,
                min_tickets=min_tickets,
                now=current,
            )
            scored.append(
                RecommendedEvent(
                    event=EventPublic.model_validate(ev),
                    score=round(score, 1),
                    reason=reason,
                    match_factors=factors,
                    is_exploratory=False,
                )
            )

        scored.sort(key=lambda item: (-item.score, item.event.date_time))

        # Inject 1 anti-filter-bubble exploratory pick outside dominant/preferred categories
        dominant_cats = profile_cats | set(category_counts.keys())
        if include_diversity_slot and limit >= 2 and dominant_cats and len(scored) >= 2:
            outside = [
                item for item in scored if item.event.category.lower() not in dominant_cats
            ]
            if outside:
                chosen = outside[0]
                primary_pool = [item for item in scored if item.event.id != chosen.event.id]
                trimmed = primary_pool[: max(1, limit - 1)]
                exploratory_card = RecommendedEvent(
                    event=chosen.event,
                    score=chosen.score,
                    reason=f"Explore Outside Your Usual Picks • {chosen.reason}",
                    match_factors=["Anti-Filter-Bubble Diversity Slot", *chosen.match_factors],
                    is_exploratory=True,
                )
                return [*trimmed, exploratory_card][:limit]

        return scored[:limit]

    def _get_user_preference(self, user_id: int) -> UserPreference | None:
        if self._session is None:
            return None
        return self._session.scalar(
            select(UserPreference).where(UserPreference.user_id == user_id)
        )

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
        profile_cats: set[str],
        profile_city: str,
        profile_budget: float | None,
        category_counts: Counter[str],
        venue_tokens: Counter[str],
        avg_price: float | None,
        subscribed_host: str | None,
        allow_history: bool,
        min_tickets: int,
        now: datetime,
    ) -> tuple[float, str, list[str]]:
        score = 25.0
        reasons: list[str] = []
        factors: list[str] = []

        cat_key = event.category.lower()
        if cat_key in profile_cats:
            score += 28.0
            reasons.append(f"Profile preference: {event.category.title()}")
            factors.append(f"Matches Profile: {event.category.title()}")

        if profile_city and profile_city in event.venue.lower():
            score += 20.0
            reasons.append(f"In preferred city {profile_city.title()}")
            factors.append(f"Preferred City: {profile_city.title()}")

        if profile_budget is not None and event.ticket_price <= profile_budget:
            score += 15.0
            budget_text = f"Within ₹{int(profile_budget)} Budget"
            reasons.append(budget_text)
            factors.append(budget_text)

        if allow_history:
            if subscribed_host:
                score += 22.0
                reasons.append(f"From subscribed host {subscribed_host}")
                factors.append(f"Subscribed Host: {subscribed_host}")

            if category_counts.get(cat_key, 0) > 0:
                score += min(40.0, 25.0 + category_counts[cat_key] * 5.0)
                reasons.append(f"Matches your interest in {event.category.title()} events")
                factors.append(f"Booking Affinity: {event.category.title()}")

            ev_venue_words = {
                w for w in event.venue.lower().replace(",", " ").split() if len(w) > 3
            }
            matched_venue = [w for w in ev_venue_words if venue_tokens.get(w, 0) > 0]
            if matched_venue:
                score += 20.0
                reasons.append(f"Near {matched_venue[0].title()} where you attended before")
                factors.append(f"Venue History: {matched_venue[0].title()}")

            if avg_price is not None and avg_price > 0:
                price_diff_ratio = abs(event.ticket_price - avg_price) / max(avg_price, 1.0)
                if price_diff_ratio <= 0.35:
                    score += 10.0
                    factors.append("Price Band Fit")
        else:
            factors.append("Privacy Mode: Generic Curation")

        total = max(event.total_seats, event.seats_available, 1)
        occupancy = (total - event.seats_available) / total
        if occupancy >= 0.65:
            score += 10.0
            reasons.append("Selling fast")
            factors.append("High Demand Velocity")

        if min_tickets > 1:
            reasons.append(f"Fits {min_tickets} tickets together")
            factors.append(f"{min_tickets}+ Seats Verified")

        seconds_until = (ensure_utc(event.date_time) - ensure_utc(now)).total_seconds()
        days_left = max(0.0, seconds_until / 86400)
        if days_left <= 7:
            score += 5.0
            factors.append("Upcoming This Week")
            if not reasons:
                reasons.append("Happening soon")

        if not reasons:
            reasons.append("Featured upcoming event")
        if not factors:
            factors.append("Upcoming Live Showcase")

        return min(99.5, score), " • ".join(reasons), factors
