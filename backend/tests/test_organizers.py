"""TDD tests for event organisers, subscriptions, auto-feed, and recommendations."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.services.seed_service import seed_demo_data


def _future_iso(days: int = 10) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).replace(microsecond=0).isoformat()


def test_list_and_create_organizers_with_kind_filter_and_rbac(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    # Non-admin cannot create an organizer
    forbidden_res = client.post(
        "/api/organizers",
        headers=user_headers,
        json={
            "slug": "rogue-committee",
            "name": "Rogue Guild",
            "kind": "committee",
            "city": "Pune",
            "tagline": "Test tagline",
            "specialty_category": "conference",
        },
    )
    assert forbidden_res.status_code == 403

    # Admin creates a committee and a partner firm
    comm_res = client.post(
        "/api/organizers",
        headers=admin_headers,
        json={
            "slug": "pune-craft-committee",
            "name": "Pune Craft Committee",
            "kind": "committee",
            "city": "Pune",
            "tagline": "Engineering & XP community",
            "specialty_category": "conference",
        },
    )
    assert comm_res.status_code == 201
    comm = comm_res.json()
    assert comm["kind"] == "committee"
    assert comm["is_verified"] is True

    firm_res = client.post(
        "/api/organizers",
        headers=admin_headers,
        json={
            "slug": "horizon-live-firm",
            "name": "Horizon Live Firm",
            "kind": "firm",
            "city": "Mumbai",
            "tagline": "Arena concerts & production",
            "specialty_category": "concert",
        },
    )
    assert firm_res.status_code == 201

    all_orgs = client.get("/api/organizers", headers=user_headers)
    assert all_orgs.status_code == 200
    assert len(all_orgs.json()) == 2

    committees_only = client.get("/api/organizers?kind=committee", headers=user_headers)
    assert committees_only.status_code == 200
    assert [item["slug"] for item in committees_only.json()] == ["pune-craft-committee"]

    firms_only = client.get("/api/organizers?kind=firm", headers=user_headers)
    assert firms_only.status_code == 200
    assert [item["slug"] for item in firms_only.json()] == ["horizon-live-firm"]


def test_subscribe_auto_posts_on_new_and_updated_events_for_subscribers_only(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
    second_user_headers: dict[str, str],
) -> None:
    org_res = client.post(
        "/api/organizers",
        headers=admin_headers,
        json={
            "slug": "bombay-stage-committee",
            "name": "Bombay Stage Committee",
            "kind": "committee",
            "city": "Mumbai",
            "tagline": "Live theatre & acoustic showcases",
            "specialty_category": "concert",
        },
    )
    assert org_res.status_code == 201
    org_id = org_res.json()["id"]

    # Regular user subscribes (idempotent on second call); second_user stays unsubscribed
    sub1 = client.post(f"/api/organizers/{org_id}/subscribe", headers=user_headers)
    assert sub1.status_code == 200
    assert sub1.json()["subscribed"] is True
    assert sub1.json()["subscriber_count"] == 1

    sub_dup = client.post(f"/api/organizers/{org_id}/subscribe", headers=user_headers)
    assert sub_dup.status_code == 200
    assert sub_dup.json()["subscriber_count"] == 1

    # Admin publishes new event assigned to this organizer -> auto-posts to subscribers
    ev_res = client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "ORG-LIVE-01",
            "name": "Acoustic Harbour Evening",
            "venue": "NCPA, Mumbai",
            "category": "concert",
            "date_time": _future_iso(12),
            "ticket_price": 1200,
            "seats_available": 40,
            "description": "Unplugged chamber set",
            "organizer_id": org_id,
        },
    )
    assert ev_res.status_code == 201
    event_id = ev_res.json()["id"]

    # Admin updates price & expands seats -> publishes update post to subscribers
    upd_res = client.put(
        f"/api/events/{event_id}",
        headers=admin_headers,
        json={"venue": "Royal Opera House, Mumbai", "ticket_price": 1100},
    )
    assert upd_res.status_code == 200

    add_res = client.post(
        f"/api/events/{event_id}/add-seats",
        headers=admin_headers,
        json={"seats": 10},
    )
    assert add_res.status_code == 200

    # Subscriber feed shows all three organizer lifecycle posts
    feed_user = client.get("/api/organizers/feed", headers=user_headers)
    assert feed_user.status_code == 200
    posts = feed_user.json()
    assert len(posts) >= 3
    post_types = [p["post_type"] for p in posts]
    assert "new_event" in post_types
    assert "event_update" in post_types
    assert any("Acoustic Harbour Evening" in p["title"] for p in posts)

    # Unsubscribed user sees empty feed
    feed_other = client.get("/api/organizers/feed", headers=second_user_headers)
    assert feed_other.status_code == 200
    assert feed_other.json() == []

    # Book 20 seats -> organizer success rate / tickets_sold & trending_score update live
    book_res = client.post(
        f"/api/events/{event_id}/book",
        headers=user_headers,
        json={"tickets": 20},
    )
    assert book_res.status_code == 201

    orgs_after = client.get("/api/organizers", headers=user_headers).json()
    match = next(o for o in orgs_after if o["id"] == org_id)
    assert match["tickets_sold"] == 20
    assert match["total_capacity"] == 50
    assert match["success_rate_pct"] == 40.0
    assert match["upcoming_events"] == 1
    assert event_id in match["hosted_event_ids"]
    assert match["is_subscribed"] is True

    # Unsubscribing clears feed and decrements count
    unsub = client.delete(f"/api/organizers/{org_id}/subscribe", headers=user_headers)
    assert unsub.status_code == 200
    assert unsub.json()["subscribed"] is False
    assert unsub.json()["subscriber_count"] == 0
    assert client.get("/api/organizers/feed", headers=user_headers).json() == []


def test_recommendations_respect_ticket_count_preferences_and_subscribed_organizer(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    org_res = client.post(
        "/api/organizers",
        headers=admin_headers,
        json={
            "slug": "apex-workshops",
            "name": "Apex Workshops LLP",
            "kind": "firm",
            "city": "Pune",
            "tagline": "Small-batch engineering labs",
            "specialty_category": "workshop",
        },
    )
    org_id = org_res.json()["id"]
    client.post(f"/api/organizers/{org_id}/subscribe", headers=user_headers)

    # Event A: workshop hosted by subscribed firm, 8 seats available, price 800
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "REC-WRK-1",
            "name": "Container Craft Bootcamp",
            "venue": "EON Park, Pune",
            "category": "workshop",
            "date_time": _future_iso(6),
            "ticket_price": 800,
            "seats_available": 8,
            "organizer_id": org_id,
        },
    )
    # Event B: workshop only 2 seats left
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "REC-WRK-2",
            "name": "Micro Lab Two Seats",
            "venue": "Hinjewadi, Pune",
            "category": "workshop",
            "date_time": _future_iso(4),
            "ticket_price": 500,
            "seats_available": 2,
        },
    )
    # Event C: expensive concert
    client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "REC-CON-3",
            "name": "Expensive Arena Gala",
            "venue": "NSCI, Mumbai",
            "category": "concert",
            "date_time": _future_iso(5),
            "ticket_price": 3500,
            "seats_available": 50,
        },
    )

    rec_res = client.get(
        "/api/events/recommendations?category=workshop&venue=Pune&max_price=1000&tickets=4",
        headers=user_headers,
    )
    assert rec_res.status_code == 200
    recs = rec_res.json()
    assert len(recs) == 1
    assert recs[0]["event"]["event_code"] == "REC-WRK-1"
    assert "Apex Workshops" in recs[0]["reason"] or "subscribed" in recs[0]["reason"].lower()


def test_seed_demo_data_populates_committees_and_firms_idempotently(
    db_session: Session,
    test_settings: Settings,
) -> None:
    seed_demo_data(db_session, test_settings)
    # Calling second time does not duplicate committees/firms
    seed_demo_data(db_session, test_settings)

    from app.domain.models import Organizer

    orgs = db_session.query(Organizer).all()
    kinds = {o.kind for o in orgs}
    assert "committee" in kinds
    assert "firm" in kinds
    assert len(orgs) >= 6
