"""Business logic for organisers (committees & firms), subscriptions, and feed updates."""

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleError, ConflictError, NotFoundError
from app.domain.models import (
    CommitteeFirmLink,
    Event,
    EventSeriesMetadata,
    Organizer,
    OrganizerEvent,
    OrganizerPost,
    OrganizerSubscription,
    ensure_utc,
    utc_now,
)
from app.domain.schemas import (
    CommitteeMemberSummary,
    OrganizerCreateRequest,
    OrganizerPostCreateRequest,
    OrganizerPostPublic,
    OrganizerPublic,
    SubscriptionStatusResponse,
)


class OrganizerService:
    """Manages committees, partner firms, attendee subscriptions, and subscriber feed updates."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def create_organizer(self, payload: OrganizerCreateRequest) -> OrganizerPublic:
        """Register a new verified organising committee or event firm."""
        existing = self._session.scalar(select(Organizer).where(Organizer.slug == payload.slug))
        if existing is not None:
            raise ConflictError(f"Organiser slug '{payload.slug}' already exists.")

        organizer = Organizer(
            slug=payload.slug,
            name=payload.name,
            kind=payload.kind,
            city=payload.city,
            tagline=payload.tagline,
            specialty_category=payload.specialty_category.strip().lower(),
            is_verified=True,
        )
        self._session.add(organizer)
        self._session.commit()
        self._session.refresh(organizer)

        partner_firms: list[CommitteeMemberSummary] = []
        if payload.partner_firm_ids:
            if organizer.kind != "committee":
                raise BusinessRuleError("Only committees can link joint partner firms.")
            firms = list(
                self._session.scalars(
                    select(Organizer).where(
                        Organizer.id.in_(payload.partner_firm_ids),
                        Organizer.kind == "firm",
                    )
                ).all()
            )
            if len(firms) != len(set(payload.partner_firm_ids)):
                raise BusinessRuleError("One or more partner_firm_ids are invalid.")
            for firm in firms:
                self._session.add(
                    CommitteeFirmLink(
                        committee_id=organizer.id,
                        firm_id=firm.id,
                        role_in_alliance="Joint Production Partner",
                    )
                )
                partner_firms.append(
                    CommitteeMemberSummary(
                        id=firm.id,
                        slug=firm.slug,
                        name=firm.name,
                        city=firm.city,
                        role_in_alliance="Joint Production Partner",
                        is_verified=firm.is_verified,
                    )
                )
            self._session.commit()

        return self._build_organizer_public(
            organizer,
            hosted_events=[],
            sub_count=0,
            is_sub=False,
            now=utc_now(),
            partner_firms=partner_firms,
            affiliated_committees=[],
            annual_flagship_count=0,
        )

    def get_organizer_or_404(self, organizer_id: int) -> Organizer:
        """Fetch an organiser by primary key or raise NotFoundError."""
        organizer = self._session.get(Organizer, organizer_id)
        if organizer is None:
            raise NotFoundError(f"Organiser with id {organizer_id} was not found.")
        return organizer

    def list_organizers(
        self,
        current_user_id: int,
        kind: str | None = None,
        now: datetime | None = None,
    ) -> list[OrganizerPublic]:
        """List committees and firms ranked by live demand, success rate, and subscribers."""
        current_time = now or utc_now()
        stmt = select(Organizer)
        if kind:
            stmt = stmt.where(Organizer.kind == kind.strip().lower())
        organizers = list(self._session.scalars(stmt).all())
        if not organizers:
            return []

        org_ids = [o.id for o in organizers]

        # Batch load hosted event links + events
        links = list(
            self._session.execute(
                select(OrganizerEvent.organizer_id, Event)
                .join(Event, Event.id == OrganizerEvent.event_id)
                .where(OrganizerEvent.organizer_id.in_(org_ids))
            ).all()
        )
        events_by_org: dict[int, list[Event]] = {oid: [] for oid in org_ids}
        for oid, ev in links:
            events_by_org[oid].append(ev)

        sub_counts = dict(
            self._session.execute(
                select(OrganizerSubscription.organizer_id, func.count(OrganizerSubscription.id))
                .where(OrganizerSubscription.organizer_id.in_(org_ids))
                .group_by(OrganizerSubscription.organizer_id)
            ).all()
        )
        user_sub_ids = set(
            self._session.scalars(
                select(OrganizerSubscription.organizer_id).where(
                    OrganizerSubscription.user_id == current_user_id
                )
            ).all()
        )

        # Load committee <-> partner firm alliance graph across all organizers
        alliance_links = list(self._session.scalars(select(CommitteeFirmLink)).all())
        all_orgs_by_id = {
            o.id: o for o in self._session.scalars(select(Organizer)).all()
        }
        partners_by_committee: dict[int, list[CommitteeMemberSummary]] = {}
        committees_by_firm: dict[int, list[str]] = {}
        for link in alliance_links:
            comm = all_orgs_by_id.get(link.committee_id)
            firm = all_orgs_by_id.get(link.firm_id)
            if comm and firm:
                partners_by_committee.setdefault(comm.id, []).append(
                    CommitteeMemberSummary(
                        id=firm.id,
                        slug=firm.slug,
                        name=firm.name,
                        city=firm.city,
                        role_in_alliance=link.role_in_alliance,
                        is_verified=firm.is_verified,
                    )
                )
                committees_by_firm.setdefault(firm.id, []).append(comm.name)

        all_event_ids = [ev.id for ev_list in events_by_org.values() for ev in ev_list]
        annual_event_ids = (
            set(
                self._session.scalars(
                    select(EventSeriesMetadata.event_id).where(
                        EventSeriesMetadata.event_id.in_(all_event_ids),
                        EventSeriesMetadata.is_annual.is_(True),
                    )
                ).all()
            )
            if all_event_ids
            else set()
        )

        enriched = [
            self._build_organizer_public(
                organizer=org,
                hosted_events=events_by_org[org.id],
                sub_count=int(sub_counts.get(org.id, 0)),
                is_sub=org.id in user_sub_ids,
                now=current_time,
                partner_firms=partners_by_committee.get(org.id, []),
                affiliated_committees=committees_by_firm.get(org.id, []),
                annual_flagship_count=sum(
                    1 for ev in events_by_org[org.id] if ev.id in annual_event_ids
                ),
            )
            for org in organizers
        ]
        enriched.sort(key=lambda item: (-item.trending_score, -item.success_rate_pct, item.name))
        return enriched

    def _build_organizer_public(
        self,
        organizer: Organizer,
        hosted_events: list[Event],
        sub_count: int,
        is_sub: bool,
        now: datetime,
        partner_firms: list[CommitteeMemberSummary] | None = None,
        affiliated_committees: list[str] | None = None,
        annual_flagship_count: int = 0,
    ) -> OrganizerPublic:
        upcoming_count = sum(1 for ev in hosted_events if ensure_utc(ev.date_time) > now)
        tickets_sold = sum(max(0, ev.total_seats - ev.seats_available) for ev in hosted_events)
        total_capacity = sum(max(0, ev.total_seats) for ev in hosted_events)
        success_rate = (
            round((tickets_sold / total_capacity) * 100.0, 1) if total_capacity > 0 else 0.0
        )
        trending_score = round(success_rate * 0.6 + sub_count * 10.0 + upcoming_count * 15.0, 1)
        return OrganizerPublic(
            id=organizer.id,
            slug=organizer.slug,
            name=organizer.name,
            kind=organizer.kind,
            city=organizer.city,
            tagline=organizer.tagline,
            specialty_category=organizer.specialty_category,
            is_verified=organizer.is_verified,
            total_events=len(hosted_events),
            upcoming_events=upcoming_count,
            tickets_sold=tickets_sold,
            total_capacity=total_capacity,
            success_rate_pct=success_rate,
            subscriber_count=sub_count,
            is_subscribed=is_sub,
            trending_score=trending_score,
            hosted_event_ids=[ev.id for ev in hosted_events],
            partner_firms=partner_firms or [],
            affiliated_committees=affiliated_committees or [],
            annual_flagship_count=annual_flagship_count,
        )

    def subscribe(self, user_id: int, organizer_id: int) -> SubscriptionStatusResponse:
        """Subscribe a user to an organiser cleanly (idempotent)."""
        self.get_organizer_or_404(organizer_id)
        existing = self._session.scalar(
            select(OrganizerSubscription).where(
                OrganizerSubscription.user_id == user_id,
                OrganizerSubscription.organizer_id == organizer_id,
            )
        )
        if existing is None:
            self._session.add(OrganizerSubscription(user_id=user_id, organizer_id=organizer_id))
            self._session.commit()

        count = self._count_subscribers(organizer_id)
        return SubscriptionStatusResponse(
            organizer_id=organizer_id, subscribed=True, subscriber_count=count
        )

    def unsubscribe(self, user_id: int, organizer_id: int) -> SubscriptionStatusResponse:
        """Unsubscribe a user from an organiser cleanly."""
        self.get_organizer_or_404(organizer_id)
        existing = self._session.scalar(
            select(OrganizerSubscription).where(
                OrganizerSubscription.user_id == user_id,
                OrganizerSubscription.organizer_id == organizer_id,
            )
        )
        if existing is not None:
            self._session.delete(existing)
            self._session.commit()

        count = self._count_subscribers(organizer_id)
        return SubscriptionStatusResponse(
            organizer_id=organizer_id, subscribed=False, subscriber_count=count
        )

    def _count_subscribers(self, organizer_id: int) -> int:
        return int(
            self._session.scalar(
                select(func.count(OrganizerSubscription.id)).where(
                    OrganizerSubscription.organizer_id == organizer_id
                )
            )
            or 0
        )

    def link_event_and_announce(
        self, organizer_id: int, event_id: int, is_new: bool = True
    ) -> None:
        """Assign an event to an organiser and publish a subscriber notification post."""
        organizer = self.get_organizer_or_404(organizer_id)
        event = self._session.get(Event, event_id)
        if event is None:
            raise NotFoundError(f"Event with id {event_id} was not found.")

        link = self._session.scalar(
            select(OrganizerEvent).where(OrganizerEvent.event_id == event_id)
        )
        if link is None:
            self._session.add(OrganizerEvent(organizer_id=organizer_id, event_id=event_id))
        else:
            link.organizer_id = organizer_id

        price_label = "Free" if event.ticket_price == 0 else f"INR {int(event.ticket_price)}"
        post_type = "new_event" if is_new else "event_update"
        title = (
            f"New Event Scheduled: {event.name}"
            if is_new
            else f"Host Assignment Updated: {event.name}"
        )
        message = (
            f"{organizer.name} announced {event.name} at {event.venue} "
            f"({event.seats_available} seats open, {price_label})."
        )
        self._session.add(
            OrganizerPost(
                organizer_id=organizer_id,
                event_id=event_id,
                post_type=post_type,
                title=title,
                message=message,
            )
        )
        self._session.commit()

    def record_event_lifecycle_update(self, event_id: int, detail: str) -> None:
        """Publish an automatic feed update if the modified event belongs to an organiser."""
        link = self._session.scalar(
            select(OrganizerEvent).where(OrganizerEvent.event_id == event_id)
        )
        if link is None:
            return
        event = self._session.get(Event, event_id)
        if event is None:
            return

        self._session.add(
            OrganizerPost(
                organizer_id=link.organizer_id,
                event_id=event_id,
                post_type="event_update",
                title=f"Event Updated: {event.name}",
                message=detail,
            )
        )
        self._session.commit()

    def create_post(
        self, organizer_id: int, payload: OrganizerPostCreateRequest
    ) -> OrganizerPostPublic:
        """Allow admins to publish custom announcements to an organiser's subscribers."""
        organizer = self.get_organizer_or_404(organizer_id)
        event_name: str | None = None
        if payload.event_id is not None:
            ev = self._session.get(Event, payload.event_id)
            if ev is None:
                raise NotFoundError(f"Event with id {payload.event_id} was not found.")
            event_name = ev.name

        post = OrganizerPost(
            organizer_id=organizer_id,
            event_id=payload.event_id,
            post_type=payload.post_type,
            title=payload.title.strip(),
            message=payload.message.strip(),
        )
        self._session.add(post)
        self._session.commit()
        self._session.refresh(post)
        return OrganizerPostPublic(
            id=post.id,
            organizer_id=organizer.id,
            organizer_name=organizer.name,
            organizer_kind=organizer.kind,
            event_id=post.event_id,
            event_name=event_name,
            post_type=post.post_type,
            title=post.title,
            message=post.message,
            created_at=ensure_utc(post.created_at),
        )

    def get_subscriber_feed(self, user_id: int, limit: int = 30) -> list[OrganizerPostPublic]:
        """Return newest updates only from organisers the user is currently subscribed to."""
        sub_org_ids = list(
            self._session.scalars(
                select(OrganizerSubscription.organizer_id).where(
                    OrganizerSubscription.user_id == user_id
                )
            ).all()
        )
        if not sub_org_ids:
            return []

        rows = self._session.execute(
            select(OrganizerPost, Organizer, Event)
            .join(Organizer, Organizer.id == OrganizerPost.organizer_id)
            .outerjoin(Event, Event.id == OrganizerPost.event_id)
            .where(OrganizerPost.organizer_id.in_(sub_org_ids))
            .order_by(OrganizerPost.created_at.desc(), OrganizerPost.id.desc())
            .limit(limit)
        ).all()

        return [
            OrganizerPostPublic(
                id=post.id,
                organizer_id=org.id,
                organizer_name=org.name,
                organizer_kind=org.kind,
                event_id=post.event_id,
                event_name=ev.name if ev is not None else None,
                post_type=post.post_type,
                title=post.title,
                message=post.message,
                created_at=ensure_utc(post.created_at),
            )
            for post, org, ev in rows
        ]
