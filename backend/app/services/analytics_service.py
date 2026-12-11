"""Admin analytics and sell-out risk intelligence service."""

from collections import defaultdict
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.models import (
    Booking,
    CommitteeFirmLink,
    Event,
    EventSeriesMetadata,
    Organizer,
    OrganizerEvent,
    ensure_utc,
    utc_now,
)
from app.domain.schemas import (
    AnalyticsSummaryResponse,
    CategoryAnalyticsItem,
    CommitteePerformanceItem,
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
            committee_performance=self._build_committee_performance(
                events_by_id=events_by_id, confirmed_bookings=confirmed
            ),
        )

    def _build_committee_performance(
        self,
        events_by_id: dict[int, Event],
        confirmed_bookings: list[Booking],
    ) -> list[CommitteePerformanceItem]:
        """Compute confirmed revenue, annual event count, and fill rate per organising body."""
        organizers = list(self._session.scalars(select(Organizer)).all())
        if not organizers:
            return []

        links = list(self._session.scalars(select(OrganizerEvent)).all())
        events_by_org: dict[int, list[Event]] = defaultdict(list)
        org_by_event: dict[int, int] = {}
        for link in links:
            ev = events_by_id.get(link.event_id)
            if ev is not None:
                events_by_org[link.organizer_id].append(ev)
                org_by_event[link.event_id] = link.organizer_id

        rev_by_org: dict[int, float] = defaultdict(float)
        for booking in confirmed_bookings:
            oid = org_by_event.get(booking.event_id)
            if oid is not None:
                rev_by_org[oid] += booking.total_price

        annual_ids = set(
            self._session.scalars(
                select(EventSeriesMetadata.event_id).where(EventSeriesMetadata.is_annual.is_(True))
            ).all()
        )
        partner_counts: dict[int, int] = defaultdict(int)
        for link in self._session.scalars(select(CommitteeFirmLink)).all():
            partner_counts[link.committee_id] += 1

        leaderboard: list[CommitteePerformanceItem] = []
        for org in organizers:
            hosted = events_by_org.get(org.id, [])
            cap = sum(max(0, ev.total_seats) for ev in hosted)
            sold = sum(max(0, ev.total_seats - ev.seats_available) for ev in hosted)
            fill_rate = round((sold / cap) * 100.0, 1) if cap > 0 else 0.0
            annual_cnt = sum(1 for ev in hosted if ev.id in annual_ids)
            leaderboard.append(
                CommitteePerformanceItem(
                    organizer_id=org.id,
                    name=org.name,
                    kind=org.kind,
                    confirmed_revenue=round(rev_by_org.get(org.id, 0.0), 2),
                    annual_events_count=annual_cnt,
                    fill_rate_pct=fill_rate,
                    partner_firms_count=partner_counts.get(org.id, 0),
                )
            )
        leaderboard.sort(
            key=lambda item: (
                -item.confirmed_revenue,
                -item.annual_events_count,
                -item.fill_rate_pct,
                item.name,
            )
        )
        return leaderboard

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
