"""Idempotent startup database seeder for demo accounts, events, and sample bookings."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import BcryptPasswordHasher
from app.domain.models import (
    Booking,
    CommitteeFirmLink,
    Event,
    EventSeriesMetadata,
    Organizer,
    OrganizerEvent,
    OrganizerPost,
    OrganizerSubscription,
    User,
)


def _offset_dt(days: int, hour: int = 18) -> datetime:
    base = (datetime.now(UTC) + timedelta(days=days)).replace(
        hour=hour, minute=0, second=0, microsecond=0
    )
    return base


def seed_demo_data(session: Session, settings: Settings) -> None:
    """Populate initial demo admin, attendee user, events, and bookings if empty."""
    hasher = BcryptPasswordHasher()

    admin = session.scalar(select(User).where(User.email == settings.seed_admin_email.lower()))
    if admin is None:
        admin = User(
            name=settings.seed_admin_name,
            email=settings.seed_admin_email.lower(),
            password_hash=hasher.hash(settings.seed_admin_password),
            role="admin",
        )
        session.add(admin)

    attendee = session.scalar(select(User).where(User.email == settings.seed_user_email.lower()))
    if attendee is None:
        attendee = User(
            name=settings.seed_user_name,
            email=settings.seed_user_email.lower(),
            password_hash=hasher.hash(settings.seed_user_password),
            role="user",
        )
        session.add(attendee)

    session.commit()
    session.refresh(attendee)

    event_count = session.scalar(select(func.count()).select_from(Event)) or 0
    if event_count > 0:
        _seed_organizers_and_links(session, attendee)
        return

    demo_events = [
        Event(
            event_code="SC-CONF-201",
            name="Incubyte Software Craftsmanship & AI Conclave",
            venue="EON IT Park Auditorium, Pune",
            category="conference",
            description=(
                "Deep-dive sessions on TDD, Extreme Programming, Clean Architecture, "
                "and pragmatic AI-assisted engineering workflows."
            ),
            date_time=_offset_dt(days=3, hour=10),
            ticket_price=999.0,
            seats_available=12,
            total_seats=100,
        ),
        Event(
            event_code="SC-CON-104",
            name="Arijit & Symphony Unplugged Live",
            venue="NSCI Dome, Worli, Mumbai",
            category="concert",
            description=(
                "An intimate orchestral evening featuring contemporary acoustic "
                "arrangements and live visual projections."
            ),
            date_time=_offset_dt(days=5, hour=19),
            ticket_price=1499.0,
            seats_available=42,
            total_seats=150,
        ),
        Event(
            event_code="SC-WRK-305",
            name="Production FastAPI, Docker & PyTorch Bootcamp",
            venue="T-Hub Phase 2, Hyderabad",
            category="workshop",
            description=(
                "Hands-on full-day engineering lab covering containerized ML "
                "APIs, PostgreSQL concurrency, and automated CI testing."
            ),
            date_time=_offset_dt(days=7, hour=9),
            ticket_price=1250.0,
            seats_available=0,
            total_seats=60,
        ),
        Event(
            event_code="SC-SPT-402",
            name="Deccan Midnight Half Marathon",
            venue="Balewadi Sports Complex, Pune",
            category="sports",
            description=(
                "Timed 21K, 10K, and 5K floodlit city endurance run with "
                "hydration zones and finisher medals."
            ),
            date_time=_offset_dt(days=11, hour=21),
            ticket_price=799.0,
            seats_available=95,
            total_seats=120,
        ),
        Event(
            event_code="SC-THT-508",
            name="The Pragmatic Guild: Modern Stage Play",
            venue="Prithvi Theatre, Juhu, Mumbai",
            category="theatre",
            description=(
                "An acclaimed contemporary ensemble drama exploring ambition, "
                "craftsmanship, and human connection."
            ),
            date_time=_offset_dt(days=14, hour=19),
            ticket_price=650.0,
            seats_available=28,
            total_seats=80,
        ),
        Event(
            event_code="SC-CON-109",
            name="IndiElectronica Sunset Arena",
            venue="Jayamahal Palace Grounds, Bangalore",
            category="concert",
            description=(
                "Open-air twilight music festival featuring indie synth bands "
                "and spatial sound design."
            ),
            date_time=_offset_dt(days=18, hour=17),
            ticket_price=2499.0,
            seats_available=110,
            total_seats=200,
        ),
        Event(
            event_code="SC-CONF-215",
            name="Applied NLP & Open-Source GenAI Summit",
            venue="IIM Campus Convention Hall, Ahmedabad",
            category="conference",
            description=(
                "Talks on retrieval pipelines, quantized local models, and "
                "evaluation harnesses with live demos."
            ),
            date_time=_offset_dt(days=22, hour=10),
            ticket_price=1350.0,
            seats_available=54,
            total_seats=120,
        ),
        Event(
            event_code="SC-WRK-319",
            name="Open-Source Craft & Community Hack Night",
            venue="91springboard, Mumbai",
            category="workshop",
            description="Free community pairing night focused on clean code katas and React.",
            date_time=_offset_dt(days=9, hour=18),
            ticket_price=0.0,
            seats_available=22,
            total_seats=40,
        ),
        Event(
            event_code="SC-PAST-001",
            name="Winter Data Analytics Retrospective (Ended)",
            venue="Science City Hall, Ahmedabad",
            category="conference",
            description="Past community meetup archived for analytics history.",
            date_time=_offset_dt(days=-3, hour=11),
            ticket_price=500.0,
            seats_available=15,
            total_seats=50,
        ),
    ]

    session.add_all(demo_events)
    session.commit()
    for ev in demo_events:
        session.refresh(ev)

    booking_count = session.scalar(select(func.count()).select_from(Booking)) or 0
    if booking_count == 0:
        sample_bookings = [
            Booking(
                booking_reference="SC-SEED1001",
                user_id=attendee.id,
                event_id=demo_events[0].id,
                tickets=2,
                unit_price=demo_events[0].ticket_price,
                total_price=round(demo_events[0].ticket_price * 2, 2),
                status="confirmed",
                booked_at=_offset_dt(days=-1, hour=12),
            ),
            Booking(
                booking_reference="SC-SEED1002",
                user_id=attendee.id,
                event_id=demo_events[1].id,
                tickets=1,
                unit_price=demo_events[1].ticket_price,
                total_price=demo_events[1].ticket_price,
                status="confirmed",
                booked_at=_offset_dt(days=-1, hour=14),
            ),
        ]
        session.add_all(sample_bookings)
        session.commit()

    _seed_organizers_and_links(session, attendee)


def _seed_organizers_and_links(session: Session, attendee: User) -> None:
    """Idempotently seed committees, event firms, hosted links, and subscriber feed."""
    org_count = session.scalar(select(func.count()).select_from(Organizer)) or 0
    if org_count == 0:
        _create_default_organizers_and_links(session, attendee)

    _seed_joint_committee_links_and_annual_series(session)


def _create_default_organizers_and_links(session: Session, attendee: User) -> None:
    """Create initial committees, partner firms, event ownership links, and feed."""

    organizers = [
        Organizer(
            slug="pune-craft-tech-guild",
            name="Pune Craft & Tech Guild",
            kind="committee",
            city="Pune",
            tagline="Software craftsmanship, TDD conferences, and practitioner meetups.",
            specialty_category="conference",
            is_verified=True,
        ),
        Organizer(
            slug="bombay-stage-committee",
            name="Bombay Stage & Cultural Committee",
            kind="committee",
            city="Mumbai",
            tagline="Acoustic symphony showcases, stage theatre, and cultural programming.",
            specialty_category="theatre",
            is_verified=True,
        ),
        Organizer(
            slug="opensource-community-collective",
            name="Open-Source Community Collective",
            kind="committee",
            city="Mumbai",
            tagline="Community hack nights, GenAI summits, and zero-barrier builder events.",
            specialty_category="workshop",
            is_verified=True,
        ),
        Organizer(
            slug="horizon-live-firm",
            name="Horizon Live Production Firm",
            kind="firm",
            city="Bangalore",
            tagline="Large-scale concert arena sound, visuals, and high-occupancy tours.",
            specialty_category="concert",
            is_verified=True,
        ),
        Organizer(
            slug="deccan-endurance-firm",
            name="Deccan Endurance & Sports Firm",
            kind="firm",
            city="Pune",
            tagline="City night marathons, certified timing, and urban athletic productions.",
            specialty_category="sports",
            is_verified=True,
        ),
        Organizer(
            slug="apex-foundry-firm",
            name="Apex Foundry Events LLP",
            kind="firm",
            city="Hyderabad",
            tagline="Intensive enterprise engineering bootcamps and flagship technical labs.",
            specialty_category="workshop",
            is_verified=True,
        ),
    ]
    session.add_all(organizers)
    session.commit()
    for org in organizers:
        session.refresh(org)

    by_slug = {o.slug: o for o in organizers}
    events_by_code = {
        ev.event_code: ev for ev in session.scalars(select(Event)).all()
    }

    assignments = [
        ("SC-CONF-201", "pune-craft-tech-guild", "new_event"),
        ("SC-PAST-001", "pune-craft-tech-guild", "announcement"),
        ("SC-CON-104", "bombay-stage-committee", "new_event"),
        ("SC-THT-508", "bombay-stage-committee", "new_event"),
        ("SC-WRK-319", "opensource-community-collective", "new_event"),
        ("SC-CONF-215", "opensource-community-collective", "new_event"),
        ("SC-CON-109", "horizon-live-firm", "new_event"),
        ("SC-SPT-402", "deccan-endurance-firm", "new_event"),
        ("SC-WRK-305", "apex-foundry-firm", "new_event"),
    ]

    for event_code, slug, post_type in assignments:
        ev = events_by_code.get(event_code)
        org = by_slug.get(slug)
        if ev is None or org is None:
            continue
        session.add(OrganizerEvent(organizer_id=org.id, event_id=ev.id))
        price_text = "Free entry" if ev.ticket_price == 0 else f"INR {int(ev.ticket_price)}"
        session.add(
            OrganizerPost(
                organizer_id=org.id,
                event_id=ev.id,
                post_type=post_type,
                title=f"Upcoming Showcase: {ev.name}",
                message=(
                    f"{org.name} scheduled {ev.name} at {ev.venue} "
                    f"({ev.seats_available} seats remaining • {price_text})."
                ),
            )
        )

    session.add_all(
        [
            OrganizerSubscription(
                user_id=attendee.id,
                organizer_id=by_slug["pune-craft-tech-guild"].id,
            ),
            OrganizerSubscription(
                user_id=attendee.id,
                organizer_id=by_slug["horizon-live-firm"].id,
            ),
        ]
    )
    session.commit()


def _seed_joint_committee_links_and_annual_series(session: Session) -> None:
    """Idempotently seed joint committee-firm alliances and recurring annual flagship metadata."""
    by_slug = {o.slug: o for o in session.scalars(select(Organizer)).all()}
    events_by_code = {ev.event_code: ev for ev in session.scalars(select(Event)).all()}

    alliance_count = session.scalar(select(func.count()).select_from(CommitteeFirmLink)) or 0
    if alliance_count == 0 and by_slug:
        joint_links = [
            ("bombay-stage-committee", "horizon-live-firm", "Arena Acoustic Partner"),
            ("bombay-stage-committee", "apex-foundry-firm", "Stage Lighting & Digital Pass"),
            ("bombay-stage-committee", "deccan-endurance-firm", "Venue Crowd Operations"),
            ("pune-craft-tech-guild", "apex-foundry-firm", "Hands-On Lab Delivery"),
            ("pune-craft-tech-guild", "horizon-live-firm", "Keynote AV Staging"),
            ("opensource-community-collective", "apex-foundry-firm", "Cloud Sandbox Partner"),
            ("opensource-community-collective", "deccan-endurance-firm", "Campus Logistics"),
        ]
        for comm_slug, firm_slug, role in joint_links:
            comm = by_slug.get(comm_slug)
            firm = by_slug.get(firm_slug)
            if comm is not None and firm is not None:
                session.add(
                    CommitteeFirmLink(
                        committee_id=comm.id,
                        firm_id=firm.id,
                        role_in_alliance=role,
                    )
                )
        session.commit()

    series_count = session.scalar(select(func.count()).select_from(EventSeriesMetadata)) or 0
    if series_count == 0 and events_by_code:
        annual_specs = [
            ("SC-CONF-201", True, 4, "craft-tdd-summit", 94.2),
            ("SC-CON-104", True, 5, "moonlight-symphony", 96.5),
            ("SC-CONF-215", True, 3, "genai-practitioner-summit", 91.8),
            ("SC-SPT-402", True, 6, "deccan-midnight-run", 97.1),
        ]
        for code, is_annual, edition, slug, past_pct in annual_specs:
            ev = events_by_code.get(code)
            if ev is not None:
                session.add(
                    EventSeriesMetadata(
                        event_id=ev.id,
                        is_annual=is_annual,
                        edition_number=edition,
                        series_slug=slug,
                        past_avg_attendance_pct=past_pct,
                    )
                )
        session.commit()
