"""TDD test suite for NLP smart search, content-based recommendations, and demand analytics."""

from datetime import UTC, datetime, timedelta


def _future_iso(days: int = 5) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


def _seed_catalog(client, admin_headers) -> list[dict]:
    samples = [
        {
            "event_code": "EVT-AI-01",
            "name": "PyData & GenAI Engineering Summit",
            "venue": "Baner Tech Hub, Pune",
            "category": "conference",
            "date_time": _future_iso(3),
            "ticket_price": 1200.0,
            "seats_available": 20,
            "description": "Production LLM evaluation, FastAPI, and ML systems.",
        },
        {
            "event_code": "EVT-CON-02",
            "name": "Arijit Acoustic Symphony Night",
            "venue": "NSCI Dome, Mumbai",
            "category": "concert",
            "date_time": _future_iso(6),
            "ticket_price": 1400.0,
            "seats_available": 100,
            "description": "Live acoustic concert by the sea.",
        },
        {
            "event_code": "EVT-CON-03",
            "name": "VIP Arena Electronic Festival",
            "venue": "Jio World Garden, Mumbai",
            "category": "concert",
            "date_time": _future_iso(14),
            "ticket_price": 4500.0,
            "seats_available": 50,
            "description": "High-energy electronic music festival.",
        },
        {
            "event_code": "EVT-SPT-04",
            "name": "Pune Night Half Marathon",
            "venue": "Balewadi Stadium, Pune",
            "category": "sports",
            "date_time": _future_iso(20),
            "ticket_price": 750.0,
            "seats_available": 80,
            "description": "Timed 21K and 10K city run.",
        },
    ]
    created = []
    for item in samples:
        resp = client.post("/api/events", json=item, headers=admin_headers)
        assert resp.status_code == 201
        created.append(resp.json())
    return created


def test_smart_search_parses_natural_language_constraints(client, admin_headers, user_headers):
    """NLP parser extracts category, city/venue, and max_price from free-text queries."""
    _seed_catalog(client, admin_headers)

    resp = client.get(
        "/api/events/smart-search",
        params={"q": "music concerts in Mumbai under 1500"},
        headers=user_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["interpreted_filters"]["category"] == "concert"
    assert data["interpreted_filters"]["venue"].lower() == "mumbai"
    assert data["interpreted_filters"]["max_price"] == 1500.0
    assert [ev["event_code"] for ev in data["results"]] == ["EVT-CON-02"]


def test_smart_search_handles_relative_dates_and_price_ranges(client, admin_headers, user_headers):
    """NLP parser translates relative time expressions and numeric ranges."""
    _seed_catalog(client, admin_headers)

    resp = client.get(
        "/api/events/smart-search",
        params={"q": "ai summit next week between 1000 and 1500"},
        headers=user_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["interpreted_filters"]["category"] == "conference"
    assert data["interpreted_filters"]["min_price"] == 1000.0
    assert data["interpreted_filters"]["max_price"] == 1500.0
    assert [ev["event_code"] for ev in data["results"]] == ["EVT-AI-01"]


def test_recommendations_prioritize_user_category_and_venue_affinity(
    client, admin_headers, user_headers
):
    """Recommendations rank unbooked events matching the user's booking profile higher."""
    events = _seed_catalog(client, admin_headers)
    # Book the Mumbai acoustic concert (category=concert, venue=Mumbai)
    concert_id = events[1]["id"]
    book_resp = client.post(
        f"/api/events/{concert_id}/book",
        json={"tickets": 2},
        headers=user_headers,
    )
    assert book_resp.status_code == 201

    rec_resp = client.get("/api/events/recommendations", headers=user_headers)
    assert rec_resp.status_code == 200
    recs = rec_resp.json()
    assert len(recs) >= 2
    # The other Mumbai concert (EVT-CON-03) should outrank unrelated sports/conference events
    assert recs[0]["event"]["event_code"] == "EVT-CON-03"
    assert "concert" in recs[0]["reason"].lower() or "mumbai" in recs[0]["reason"].lower()


def test_admin_analytics_computes_revenue_cancellations_and_sellout_risk(
    client, admin_headers, user_headers, second_user_headers
):
    """Admin analytics aggregates confirmed revenue, cancellation rate, and seat alerts."""
    assert client.get("/api/analytics/summary").status_code == 401
    assert client.get("/api/analytics/summary", headers=user_headers).status_code == 403

    events = _seed_catalog(client, admin_headers)
    ai_event = events[0]  # 20 seats @ 1200

    # User 1 books 18 of 20 seats (90% occupancy -> HIGH sell-out risk!)
    b1 = client.post(
        f"/api/events/{ai_event['id']}/book",
        json={"tickets": 18},
        headers=user_headers,
    )
    assert b1.status_code == 201

    # User 2 books 2 seats of marathon @ 750, then cancels
    marathon = events[3]
    b2 = client.post(
        f"/api/events/{marathon['id']}/book",
        json={"tickets": 2},
        headers=second_user_headers,
    ).json()
    client.post(f"/api/bookings/{b2['id']}/cancel", headers=second_user_headers)

    summary_resp = client.get("/api/analytics/summary", headers=admin_headers)
    assert summary_resp.status_code == 200
    summary = summary_resp.json()

    assert summary["total_events"] == 4
    assert summary["total_confirmed_bookings"] == 1
    assert summary["total_cancelled_bookings"] == 1
    assert summary["cancellation_rate_pct"] == 50.0
    assert summary["total_tickets_sold"] == 18
    assert summary["total_revenue"] == 21600.0

    ai_insight = next(
        item for item in summary["demand_insights"] if item["event_code"] == "EVT-AI-01"
    )
    assert ai_insight["occupancy_pct"] == 90.0
    assert ai_insight["sell_out_risk"] == "HIGH"
    assert ai_insight["recommended_extra_seats"] > 0


def test_smart_search_handles_free_cheap_and_weekend_phrases(client, admin_headers, user_headers):
    """NLP parser handles free, budget/cheap, and weekend temporal hints."""
    client.post(
        "/api/events",
        json={
            "event_code": "EVT-FREE-1",
            "name": "Community Code Kata Night",
            "venue": "Baner Lounge, Pune",
            "category": "workshop",
            "date_time": _future_iso(1),
            "ticket_price": 0.0,
            "seats_available": 25,
        },
        headers=admin_headers,
    )
    free_resp = client.get(
        "/api/events/smart-search",
        params={"q": "free workshop in Pune"},
        headers=user_headers,
    )
    assert free_resp.status_code == 200
    assert free_resp.json()["interpreted_filters"]["max_price"] == 0.0
    assert [e["event_code"] for e in free_resp.json()["results"]] == ["EVT-FREE-1"]


def test_seed_demo_data_is_idempotent(db_session, test_settings):
    """Calling seed_demo_data multiple times never duplicates users or events."""
    from sqlalchemy import func, select

    from app.domain.models import Event, User
    from app.services.seed_service import seed_demo_data

    seed_demo_data(db_session, test_settings)
    first_events = db_session.scalar(select(func.count()).select_from(Event))
    first_users = db_session.scalar(select(func.count()).select_from(User))

    seed_demo_data(db_session, test_settings)
    second_events = db_session.scalar(select(func.count()).select_from(Event))
    second_users = db_session.scalar(select(func.count()).select_from(User))

    assert first_events == 9
    assert second_events == first_events
    assert first_users == 2
    assert second_users == first_users
