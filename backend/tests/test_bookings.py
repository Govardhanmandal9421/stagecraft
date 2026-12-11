"""TDD test suite for ticket bookings, seat replenishment, price lock, and cancellations."""

from datetime import UTC, datetime, timedelta


def _future_iso(days: int = 7) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _past_iso(days: int = 2) -> str:
    return (datetime.now(UTC) - timedelta(days=days)).isoformat()


def _create_event(client, admin_headers, **overrides) -> dict:
    payload = {
        "event_code": overrides.pop("event_code", "EVT-BK-101"),
        "name": "Incubyte Craft Summit",
        "venue": "EON IT Park, Pune",
        "category": "conference",
        "date_time": _future_iso(10),
        "ticket_price": 1500.0,
        "seats_available": 10,
        "description": "Engineering craft, XP, and AI-augmented TDD.",
    }
    payload.update(overrides)
    resp = client.post("/api/events", json=payload, headers=admin_headers)
    assert resp.status_code == 201
    return resp.json()


def test_booking_endpoints_require_authentication(client):
    """Anonymous users cannot book, view bookings, cancel, or add seats."""
    assert client.post("/api/events/1/book", json={"tickets": 1}).status_code == 401
    assert client.post("/api/events/1/add-seats", json={"seats": 10}).status_code == 401
    assert client.get("/api/bookings/me").status_code == 401
    assert client.post("/api/bookings/1/cancel").status_code == 401


def test_book_tickets_decrements_seats_and_stores_price_snapshot(
    client, admin_headers, user_headers
):
    """Booking calculates total price at booking time and isolates it from future edits."""
    event = _create_event(
        client,
        admin_headers,
        event_code="EVT-LOCK-1",
        ticket_price=1250.0,
        seats_available=10,
    )

    resp = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers=user_headers,
    )
    assert resp.status_code == 201
    booking = resp.json()
    assert booking["tickets"] == 3
    assert booking["unit_price"] == 1250.0
    assert booking["total_price"] == 3750.0
    assert booking["status"] == "confirmed"
    assert booking["booking_reference"].startswith("SC-")
    assert booking["can_cancel"] is True

    updated_event = client.get(f"/api/events/{event['id']}", headers=user_headers).json()
    assert updated_event["seats_available"] == 7

    # Price change afterwards must NOT alter historical booking total_price
    client.put(
        f"/api/events/{event['id']}",
        json={"ticket_price": 3000.0},
        headers=admin_headers,
    )
    my_bookings = client.get("/api/bookings/me", headers=user_headers).json()
    assert len(my_bookings) == 1
    assert my_bookings[0]["total_price"] == 3750.0


def test_book_rejects_invalid_ticket_counts_and_preserves_seats(
    client, admin_headers, user_headers
):
    """Zero, negative, fractional, boolean, and over-capacity ticket counts leave seats intact."""
    event = _create_event(client, admin_headers, event_code="EVT-VAL-1", seats_available=4)

    for invalid_value in (0, -2, 1.5, True, "2"):
        resp = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": invalid_value},
            headers=user_headers,
        )
        assert resp.status_code in (400, 422)

    over_cap = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 5},
        headers=user_headers,
    )
    assert over_cap.status_code == 409
    assert "seats" in over_cap.json()["detail"].lower()

    after = client.get(f"/api/events/{event['id']}", headers=user_headers).json()
    assert after["seats_available"] == 4


def test_cannot_book_past_event(client, admin_headers, user_headers):
    """Events whose date_time has passed cannot be booked."""
    past_event = _create_event(
        client,
        admin_headers,
        event_code="EVT-PAST-BK",
        date_time=_past_iso(1),
        seats_available=20,
    )
    resp = client.post(
        f"/api/events/{past_event['id']}/book",
        json={"tickets": 2},
        headers=user_headers,
    )
    assert resp.status_code == 400
    assert "past" in resp.json()["detail"].lower() or "started" in resp.json()["detail"].lower()

    after = client.get(f"/api/events/{past_event['id']}", headers=user_headers).json()
    assert after["seats_available"] == 20


def test_add_seats_is_admin_only_and_increases_inventory(client, admin_headers, user_headers):
    """Only admins can replenish seats; non-admins get 403."""
    event = _create_event(client, admin_headers, event_code="EVT-ADD-1", seats_available=5)

    assert (
        client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": 25},
            headers=user_headers,
        ).status_code
        == 403
    )

    resp = client.post(
        f"/api/events/{event['id']}/add-seats",
        json={"seats": 25},
        headers=admin_headers,
    )
    assert resp.status_code == 200
    assert resp.json()["seats_available"] == 30
    assert resp.json()["total_seats"] == 30


def test_cancel_booking_restores_seats_and_blocks_double_cancel_or_other_users(
    client, admin_headers, user_headers, second_user_headers
):
    """Only booking owner can cancel once before event start, restoring tickets."""
    event = _create_event(client, admin_headers, event_code="EVT-CAN-1", seats_available=10)
    booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 4},
        headers=user_headers,
    ).json()

    # Different user cannot cancel someone else's booking
    other_cancel = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers=second_user_headers,
    )
    assert other_cancel.status_code == 403

    # Second user's booking list stays isolated
    assert client.get("/api/bookings/me", headers=second_user_headers).json() == []

    # Owner cancels successfully
    cancelled = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["can_cancel"] is False

    # Seats restored back to 10
    after_ev = client.get(f"/api/events/{event['id']}", headers=user_headers).json()
    assert after_ev["seats_available"] == 10

    # Double cancellation is rejected and does not inflate seats
    second_try = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers)
    assert second_try.status_code == 409
    after_double = client.get(f"/api/events/{event['id']}", headers=user_headers).json()
    assert after_double["seats_available"] == 10


def test_cannot_cancel_booking_after_event_starts(client, admin_headers, user_headers):
    """Bookings cannot be cancelled once the event start time has passed."""
    event = _create_event(
        client,
        admin_headers,
        event_code="EVT-LATE-CAN",
        date_time=_future_iso(2),
        seats_available=10,
    )
    booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_headers,
    ).json()

    # Simulate event time having passed
    client.put(
        f"/api/events/{event['id']}",
        json={"date_time": _past_iso(1)},
        headers=admin_headers,
    )

    resp = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers)
    assert resp.status_code == 400
    assert "started" in resp.json()["detail"].lower() or "past" in resp.json()["detail"].lower()
