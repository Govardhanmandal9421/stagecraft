"""TDD test suite for event creation, RBAC, uniqueness, listing, search, update, and deletion."""

from datetime import UTC, datetime, timedelta


def _future_iso(days: int = 10, hours: int = 0) -> str:
    return (datetime.now(UTC) + timedelta(days=days, hours=hours)).isoformat()


def _past_iso(days: int = 3) -> str:
    return (datetime.now(UTC) - timedelta(days=days)).isoformat()


def _sample_event(code: str = "EVT-CON-101", **overrides) -> dict:
    payload = {
        "event_code": code,
        "name": "Coldplay Live in Mumbai",
        "venue": "DY Patil Stadium, Mumbai",
        "category": "concert",
        "date_time": _future_iso(days=14),
        "ticket_price": 2499.0,
        "seats_available": 120,
        "description": "Symphony and stadium lights tour.",
    }
    payload.update(overrides)
    return payload


def test_events_endpoints_require_authentication(client):
    """Protected event endpoints reject anonymous callers with 401."""
    assert client.get("/api/events").status_code == 401
    assert client.get("/api/events/search?category=concert").status_code == 401
    assert client.post("/api/events", json=_sample_event()).status_code == 401
    assert client.put("/api/events/1", json={"name": "Updated"}).status_code == 401
    assert client.delete("/api/events/1").status_code == 401


def test_only_admin_can_create_update_and_delete_events(client, admin_headers, user_headers):
    """Standard users are blocked with 403 from mutating event catalog."""
    payload = _sample_event()
    assert client.post("/api/events", json=payload, headers=user_headers).status_code == 403

    created = client.post("/api/events", json=payload, headers=admin_headers)
    assert created.status_code == 201
    event_id = created.json()["id"]

    assert (
        client.put(
            f"/api/events/{event_id}",
            json={"name": "Unauthorized Edit"},
            headers=user_headers,
        ).status_code
        == 403
    )
    assert client.delete(f"/api/events/{event_id}", headers=user_headers).status_code == 403


def test_create_event_enforces_unique_event_code(client, admin_headers):
    """Creating two events with the same event_code (any case) returns 409 Conflict."""
    first = client.post("/api/events", json=_sample_event("EVT-TECH-01"), headers=admin_headers)
    assert first.status_code == 201

    duplicate = client.post(
        "/api/events",
        json=_sample_event("evt-tech-01", name="Duplicate Code Event"),
        headers=admin_headers,
    )
    assert duplicate.status_code == 409
    assert "event code" in duplicate.json()["detail"].lower()


def test_update_event_allows_same_code_but_rejects_other_events_code(client, admin_headers):
    """Updating an event keeps its own code, but collides if adopting another's code."""
    e1 = client.post("/api/events", json=_sample_event("EVT-A"), headers=admin_headers).json()
    client.post(
        "/api/events",
        json=_sample_event("EVT-B", name="Tech Summit"),
        headers=admin_headers,
    )

    same_code_update = client.put(
        f"/api/events/{e1['id']}",
        json={"event_code": "EVT-A", "name": "Coldplay Encore", "ticket_price": 2999.0},
        headers=admin_headers,
    )
    assert same_code_update.status_code == 200
    assert same_code_update.json()["name"] == "Coldplay Encore"
    assert same_code_update.json()["ticket_price"] == 2999.0

    conflict_update = client.put(
        f"/api/events/{e1['id']}",
        json={"event_code": "EVT-B"},
        headers=admin_headers,
    )
    assert conflict_update.status_code == 409


def test_get_events_returns_only_upcoming_events_sorted_by_date(
    client, admin_headers, user_headers
):
    """GET /api/events hides past events by default and orders upcoming events ascending."""
    client.post(
        "/api/events",
        json=_sample_event("EVT-PAST", name="Yesterday Show", date_time=_past_iso(2)),
        headers=admin_headers,
    )
    client.post(
        "/api/events",
        json=_sample_event("EVT-LATER", name="Next Month Expo", date_time=_future_iso(30)),
        headers=admin_headers,
    )
    client.post(
        "/api/events",
        json=_sample_event("EVT-SOON", name="Tomorrow Gig", date_time=_future_iso(1)),
        headers=admin_headers,
    )

    resp = client.get("/api/events", headers=user_headers)
    assert resp.status_code == 200
    codes = [ev["event_code"] for ev in resp.json()]
    assert codes == ["EVT-SOON", "EVT-LATER"]

    admin_all = client.get("/api/events?include_past=true", headers=admin_headers)
    assert admin_all.status_code == 200
    assert len(admin_all.json()) == 3


def test_search_events_filters_by_name_venue_category_date_and_price(
    client, admin_headers, user_headers
):
    """GET /api/events/search supports multi-criteria filtering."""
    events = [
        _sample_event(
            "EVT-S1",
            name="AI Builders Summit",
            venue="HICC Hyderabad",
            category="conference",
            date_time=_future_iso(5),
            ticket_price=1200.0,
        ),
        _sample_event(
            "EVT-S2",
            name="Indie Rock Night",
            venue="Phoenix Arena Pune",
            category="concert",
            date_time=_future_iso(12),
            ticket_price=800.0,
        ),
        _sample_event(
            "EVT-S3",
            name="VIP Symphony Gala",
            venue="NCPA Mumbai",
            category="concert",
            date_time=_future_iso(25),
            ticket_price=4500.0,
        ),
    ]
    for ev in events:
        assert client.post("/api/events", json=ev, headers=admin_headers).status_code == 201

    by_cat = client.get("/api/events/search?category=concert", headers=user_headers)
    assert by_cat.status_code == 200
    assert {e["event_code"] for e in by_cat.json()} == {"EVT-S2", "EVT-S3"}

    by_price = client.get(
        "/api/events/search?category=concert&max_price=1500",
        headers=user_headers,
    )
    assert [e["event_code"] for e in by_price.json()] == ["EVT-S2"]

    by_venue = client.get("/api/events/search?venue=hyderabad", headers=user_headers)
    assert [e["event_code"] for e in by_venue.json()] == ["EVT-S1"]

    by_name = client.get("/api/events/search?name=rock", headers=user_headers)
    assert [e["event_code"] for e in by_name.json()] == ["EVT-S2"]

    start = _future_iso(10)
    end = _future_iso(15)
    by_date = client.get(
        "/api/events/search",
        params={"start_date": start, "end_date": end},
        headers=user_headers,
    )
    assert [e["event_code"] for e in by_date.json()] == ["EVT-S2"]


def test_delete_event_removes_it_from_catalog(client, admin_headers, user_headers):
    """Admins can delete an event and subsequent fetches exclude it."""
    created = client.post(
        "/api/events",
        json=_sample_event("EVT-DEL-1"),
        headers=admin_headers,
    ).json()
    del_resp = client.delete(f"/api/events/{created['id']}", headers=admin_headers)
    assert del_resp.status_code == 200

    listing = client.get("/api/events", headers=user_headers).json()
    assert all(ev["id"] != created["id"] for ev in listing)
    assert client.delete(f"/api/events/{created['id']}", headers=admin_headers).status_code == 404


def test_event_validation_and_search_bounds(client, admin_headers, user_headers):
    """Reject fractional/negative seats, negative prices, and inverted search bounds."""
    bad_seats = client.post(
        "/api/events",
        json=_sample_event("EVT-BAD-SEATS", seats_available=12.5),
        headers=admin_headers,
    )
    assert bad_seats.status_code == 422

    bad_price = client.post(
        "/api/events",
        json=_sample_event("EVT-BAD-PRICE", ticket_price=-10),
        headers=admin_headers,
    )
    assert bad_price.status_code == 422

    bad_range = client.get(
        "/api/events/search?min_price=2000&max_price=500",
        headers=user_headers,
    )
    assert bad_range.status_code == 400
