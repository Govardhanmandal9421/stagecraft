"""TDD tests for profile preferences, cold-start blending, Responsible AI, and diversity."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient


def _future_iso(days: int = 10) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).replace(microsecond=0).isoformat()


def test_profile_preferences_crud_and_cold_start_recommendations(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    # Default preferences auto-created or returned cleanly
    res_get = client.get("/api/profile/preferences", headers=user_headers)
    assert res_get.status_code == 200
    prefs = res_get.json()
    assert prefs["allow_history_personalization"] is True
    assert prefs["preferred_categories"] == []

    # Save explicit profile preferences for cold-start user (no bookings yet)
    res_put = client.put(
        "/api/profile/preferences",
        headers=user_headers,
        json={
            "preferred_categories": ["workshop", "conference"],
            "preferred_city": "Pune",
            "max_budget": 1200,
            "allow_history_personalization": True,
        },
    )
    assert res_put.status_code == 200
    updated = res_put.json()
    assert updated["preferred_categories"] == ["workshop", "conference"]
    assert updated["preferred_city"] == "Pune"
    assert updated["max_budget"] == 1200.0

    # Create 3 diverse events: Pune Workshop under 1200, Mumbai Concert, Pune Theatre (exploratory)
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "PRF-WRK-1",
            "name": "Pune Architecture Workshop",
            "venue": "EON IT Park, Pune",
            "category": "workshop",
            "date_time": _future_iso(5),
            "ticket_price": 800,
            "seats_available": 30,
        },
    )
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "PRF-THT-2",
            "name": "Indie Stage Play",
            "venue": "Bal Gandharva, Pune",
            "category": "theatre",
            "date_time": _future_iso(6),
            "ticket_price": 600,
            "seats_available": 40,
        },
    )
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "PRF-CON-3",
            "name": "Mumbai Arena Gala",
            "venue": "NSCI Dome, Mumbai",
            "category": "concert",
            "date_time": _future_iso(8),
            "ticket_price": 2500,
            "seats_available": 100,
        },
    )

    rec_res = client.get("/api/events/recommendations?limit=3", headers=user_headers)
    assert rec_res.status_code == 200
    recs = rec_res.json()
    assert len(recs) == 3

    # Primary recommendation matches explicit profile (Workshop, Pune, <= 1200)
    assert recs[0]["event"]["event_code"] == "PRF-WRK-1"
    assert any("Profile" in factor or "Pune" in factor for factor in recs[0]["match_factors"])

    # Anti-filter-bubble injects one outside-of-usual-category exploratory slot
    exploratory = [r for r in recs if r["is_exploratory"] is True]
    assert len(exploratory) == 1
    assert exploratory[0]["event"]["category"] not in {"workshop", "conference"}
    assert "Explore Outside Your Usual Picks" in exploratory[0]["reason"]


def test_privacy_consent_toggle_disables_booking_history_profiling(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    # Seed 2 events: Concert (user books this) & Sports
    ev_con = client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "PRV-CON-1",
            "name": "Acoustic Past Booking",
            "venue": "Dome, Mumbai",
            "category": "concert",
            "date_time": _future_iso(4),
            "ticket_price": 1000,
            "seats_available": 50,
        },
    ).json()
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "PRV-CON-2",
            "name": "Sister Concert Show",
            "venue": "Dome, Mumbai",
            "category": "concert",
            "date_time": _future_iso(7),
            "ticket_price": 1000,
            "seats_available": 50,
        },
    )
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "PRV-SPT-3",
            "name": "Deccan Midnight 10K",
            "venue": "Shivajinagar, Pune",
            "category": "sports",
            "date_time": _future_iso(3),
            "ticket_price": 500,
            "seats_available": 80,
        },
    )

    client.post(
        f"/api/events/{ev_con['id']}/book",
        headers=user_headers,
        json={"tickets": 2},
    )

    # Disable history personalization consent
    put_res = client.put(
        "/api/profile/preferences",
        headers=user_headers,
        json={
            "preferred_categories": [],
            "preferred_city": "",
            "max_budget": None,
            "allow_history_personalization": False,
        },
    )
    assert put_res.status_code == 200
    assert put_res.json()["allow_history_personalization"] is False

    recs = client.get("/api/events/recommendations?limit=3", headers=user_headers).json()
    assert len(recs) >= 1
    for item in recs:
        assert "attended before" not in item["reason"].lower()
        assert "interest in" not in item["reason"].lower()
        assert any("Privacy" in f or "Upcoming" in f for f in item["match_factors"])


def test_profile_summary_returns_activity_and_admin_metrics(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "SUM-101",
            "name": "Managed Conference",
            "venue": "BKC, Mumbai",
            "category": "conference",
            "date_time": _future_iso(9),
            "ticket_price": 1200,
            "seats_available": 60,
        },
    )

    user_sum = client.get("/api/profile/summary", headers=user_headers)
    assert user_sum.status_code == 200
    assert user_sum.json()["role"] == "user"
    assert "confirmed_bookings" in user_sum.json()

    admin_sum = client.get("/api/profile/summary", headers=admin_headers)
    assert admin_sum.status_code == 200
    assert admin_sum.json()["role"] == "admin"
    assert admin_sum.json()["managed_events"] >= 1
    assert admin_sum.json()["total_managed_seats"] >= 60
