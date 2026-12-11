"""TDD tests for QR Gate Check-In verification and Booking Idempotency-Key handling."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.services.seed_service import seed_demo_data


def test_booking_idempotency_key_prevents_duplicate_charge_and_rejects_mismatched_reuse(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    user_headers: dict[str, str],
) -> None:
    seed_demo_data(db_session, test_settings)
    events = client.get("/api/events", headers=user_headers).json()
    target = next(ev for ev in events if ev["seats_available"] >= 10)
    initial_seats = target["seats_available"]

    headers = {**user_headers, "Idempotency-Key": "idem-req-001"}
    first = client.post(
        f"/api/events/{target['id']}/book",
        headers=headers,
        json={"tickets": 2},
    )
    assert first.status_code == 201, first.text
    first_booking = first.json()

    # Exact retry with the same Idempotency-Key replays the booking without deducting seats twice
    replay = client.post(
        f"/api/events/{target['id']}/book",
        headers=headers,
        json={"tickets": 2},
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["id"] == first_booking["id"]
    assert replay.json()["booking_reference"] == first_booking["booking_reference"]

    updated_event = client.get(f"/api/events/{target['id']}", headers=user_headers).json()
    assert updated_event["seats_available"] == initial_seats - 2

    # Reusing the exact same key for a different ticket count or event is rejected (409)
    mismatch = client.post(
        f"/api/events/{target['id']}/book",
        headers=headers,
        json={"tickets": 3},
    )
    assert mismatch.status_code == 409


def test_admin_qr_gate_verify_tracks_valid_duplicate_cancelled_and_missing(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    seed_demo_data(db_session, test_settings)
    events = client.get("/api/events", headers=user_headers).json()
    target = next(ev for ev in events if ev["seats_available"] >= 6)

    # Book two tickets: one to check in, one to cancel
    valid_booking = client.post(
        f"/api/events/{target['id']}/book",
        headers=user_headers,
        json={"tickets": 2},
    ).json()
    cancelled_booking = client.post(
        f"/api/events/{target['id']}/book",
        headers=user_headers,
        json={"tickets": 1},
    ).json()
    cancel_res = client.post(
        f"/api/bookings/{cancelled_booking['id']}/cancel",
        headers=user_headers,
    )
    assert cancel_res.status_code == 200

    # Non-admin attendee cannot operate the gate scanner
    forbidden = client.post(
        "/api/bookings/verify",
        headers=user_headers,
        json={"booking_reference": valid_booking["booking_reference"]},
    )
    assert forbidden.status_code == 403

    # First check-in -> valid
    first_scan = client.post(
        "/api/bookings/verify",
        headers=admin_headers,
        json={"booking_reference": valid_booking["booking_reference"].lower()},
    )
    assert first_scan.status_code == 200
    assert first_scan.json()["status"] == "valid"
    assert first_scan.json()["tickets"] == 2
    assert first_scan.json()["event_name"] == target["name"]

    # Second scan of same ticket -> already checked in
    second_scan = client.post(
        "/api/bookings/verify",
        headers=admin_headers,
        json={"booking_reference": valid_booking["booking_reference"]},
    )
    assert second_scan.status_code == 200
    assert second_scan.json()["status"] == "checked_in"

    # Cancelled ticket -> cancelled
    cancelled_scan = client.post(
        "/api/bookings/verify",
        headers=admin_headers,
        json={"booking_reference": cancelled_booking["booking_reference"]},
    )
    assert cancelled_scan.status_code == 200
    assert cancelled_scan.json()["status"] == "cancelled"

    # Unknown reference -> not_found
    missing_scan = client.post(
        "/api/bookings/verify",
        headers=admin_headers,
        json={"booking_reference": "SC-DOESNOTEXIST"},
    )
    assert missing_scan.status_code == 200
    assert missing_scan.json()["status"] == "not_found"
