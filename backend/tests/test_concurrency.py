"""Concurrency and referential integrity tests for ticket reservations."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.security import BcryptPasswordHasher
from app.domain.models import Event, User
from app.repositories.booking_repo import SQLAlchemyBookingRepository
from app.services.booking_service import BookingService


def test_delete_event_cascades_associated_bookings(client, admin_headers, user_headers):
    """Deleting an event cleanly removes its dependent bookings without integrity errors."""
    event_resp = client.post(
        "/api/events",
        json={
            "event_code": "EVT-CAS-1",
            "name": "Cascade Theatre Play",
            "venue": "Prithvi Theatre, Mumbai",
            "category": "theatre",
            "date_time": (datetime.now(UTC) + timedelta(days=5)).isoformat(),
            "ticket_price": 600.0,
            "seats_available": 15,
        },
        headers=admin_headers,
    )
    event_id = event_resp.json()["id"]
    book_resp = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 2},
        headers=user_headers,
    )
    assert book_resp.status_code == 201

    delete_resp = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert delete_resp.status_code == 200
    assert client.get("/api/bookings/me", headers=user_headers).json() == []


def test_concurrent_bookings_never_oversell_remaining_seats(db_engine, db_session):
    """Multiple concurrent workers racing for 3 seats result in exactly 3 confirmed."""
    hasher = BcryptPasswordHasher()
    user = User(
        name="Concurrent Tester",
        email="concurrent@stagecraft.test",
        password_hash=hasher.hash("Pass12345!"),
        role="user",
    )
    event_obj = Event(
        event_code="EVT-RACE-1",
        name="Limited Acoustic Session",
        venue="Blue Frog Studio",
        category="concert",
        date_time=datetime.now(UTC) + timedelta(days=3),
        ticket_price=999.0,
        seats_available=3,
        total_seats=3,
    )
    db_session.add_all([user, event_obj])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(event_obj)
    user_id = user.id
    event_id = event_obj.id

    db_url = str(db_engine.url)
    concurrent_engine = create_engine(
        db_url,
        connect_args={"check_same_thread": False, "timeout": 30},
    )

    @event.listens_for(concurrent_engine, "connect")
    def _configure_pragmas(dbapi_conn, _rec) -> None:
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA busy_timeout=5000")
        cur.close()

    session_factory = sessionmaker(
        bind=concurrent_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )

    def attempt_single_booking(_worker_idx: int) -> str:
        session = session_factory()
        try:
            service = BookingService(SQLAlchemyBookingRepository(session))
            service.book_tickets(user_id=user_id, event_id=event_id, tickets=1)
            return "booked"
        except Exception as exc:  # noqa: BLE001
            return type(exc).__name__
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(attempt_single_booking, range(8)))

    concurrent_engine.dispose()
    db_session.expire_all()
    refreshed_event = db_session.get(Event, event_id)
    assert refreshed_event is not None
    assert refreshed_event.seats_available == 0
    assert outcomes.count("booked") == 3
    assert outcomes.count("ConflictError") == 5
