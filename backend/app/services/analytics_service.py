"""Admin analytics and sell-out risk intelligence service."""

from collections import defaultdict
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.models import Booking, Event, ensure_utc, utc_now
from app.domain.schemas import (
    AnalyticsSummaryResponse,
    CategoryAnalyticsItem,
    DemandInsightItem,
)


class AnalyticsService:
    """Computes platform revenue, cancellation metrics, and sell-out risk insights."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_summary(self, now: datetime | None = None) -> AnalyticsSummaryResponse:
        """Aggregate revenue, occupancy, category stats, and seat replenishment alerts."""
        current = ensure_utc(now or utc_now())
        events = list(self._session.scalars(select(Event)).all())
        bookings = list(self._session.scalars(select(Booking)).all())

        confirmed = [b for b in bookings if b.status == "confirmed"]
        cancelled = [b for b in bookings if b.status == "cancelled"]
        total_booking_count = len(bookings)
        cancellation_rate = (
            round((len(cancelled) / total_booking_count) * 100.0, 2)
            if total_booking_count > 0
            else 0.0
        )

        total_tickets_sold = sum(b.tickets for b in confirmed)
        total_revenue = round(sum(b.total_price for b in confirmed), 2)

        events_by_id = {ev.id: ev for ev in events}
        cat_events: dict[str, list[Event]] = defaultdict(list)
        cat_tickets: dict[str, int] = defaultdict(int)
        cat_revenue: dict[str, float] = defaultdict(float)

        for ev in events:
            cat_events[ev.category.lower()].append(ev)

        for b in confirmed:
            ev = events_by_id.get(b.event_id)
            if ev is not None:
                cat = ev.category.lower()
                cat_tickets[cat] += b.tickets
                cat_revenue[cat] += b.total_price

        category_breakdown: list[CategoryAnalyticsItem] = []
        for cat in sorted(cat_events.keys()):
            ev_list = cat_events[cat]
            occupancies = [self._calc_occupancy_pct(ev) for ev in ev_list]
            avg_occ = round(sum(occupancies) / len(occupancies), 2) if occupancies else 0.0
            category_breakdown.append(
                CategoryAnalyticsItem(
                    category=cat,
                    events_count=len(ev_list),
                    tickets_sold=cat_tickets[cat],
                    revenue=round(cat_revenue[cat], 2),
                    avg_occupancy_pct=avg_occ,
                )
            )

        upcoming = [ev for ev in events if ensure_utc(ev.date_time) > current]
        upcoming.sort(key=lambda e: ensure_utc(e.date_time))
        demand_insights = [self._build_demand_insight(ev, current) for ev in upcoming]
        demand_insights.sort(key=lambda item: (-item.occupancy_pct, item.days_until_event))

        return AnalyticsSummaryResponse(
            total_events=len(events),
            upcoming_events=len(upcoming),
            total_confirmed_bookings=len(confirmed),
            total_cancelled_bookings=len(cancelled),
            cancellation_rate_pct=cancellation_rate,
            total_tickets_sold=total_tickets_sold,
            total_revenue=total_revenue,
            category_breakdown=category_breakdown,
            demand_insights=demand_insights,
        )

    def _calc_occupancy_pct(self, event: Event) -> float:
        capacity = max(event.total_seats, event.seats_available)
        if capacity <= 0:
            return 0.0
        sold = max(0, capacity - event.seats_available)
        return round((sold / capacity) * 100.0, 2)

    def _build_demand_insight(self, event: Event, now: datetime) -> DemandInsightItem:
        capacity = max(event.total_seats, event.seats_available)
        occupancy_pct = self._calc_occupancy_pct(event)
        days_left = round(
            max(0.0, (ensure_utc(event.date_time) - now).total_seconds() / 86400.0), 1
        )

        if event.seats_available == 0 or occupancy_pct >= 80.0:
            risk = "HIGH"
            extra = max(10, round(capacity * 0.25))
            note = f"{occupancy_pct:.0f}% booked with {days_left:.1f}d left — add seats soon."
        elif occupancy_pct >= 50.0 or (days_left <= 5.0 and occupancy_pct >= 30.0):
            risk = "MEDIUM"
            extra = max(5, round(capacity * 0.15))
            note = f"Steady demand ({occupancy_pct:.0f}% full) — monitor capacity."
        else:
            risk = "LOW"
            extra = 0
            note = "Healthy seat buffer remaining."

        return DemandInsightItem(
            event_id=event.id,
            event_code=event.event_code,
            name=event.name,
            category=event.category,
            date_time=ensure_utc(event.date_time),
            seats_available=event.seats_available,
            total_seats=capacity,
            occupancy_pct=occupancy_pct,
            days_until_event=days_left,
            sell_out_risk=risk,
            recommended_extra_seats=extra,
            insight_note=note,
        )
