"""Tests for Joint Organizing Committees, Partner Firms, and Annual Flagship Events."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.services.seed_service import seed_demo_data


def test_seeded_joint_committees_include_partner_firms_and_annual_metrics(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    user_headers: dict[str, str],
) -> None:
    seed_demo_data(db_session, test_settings)

    resp = client.get("/api/organizers", headers=user_headers)
    assert resp.status_code == 200
    organizers = resp.json()

    committees = [org for org in organizers if org["kind"] == "committee"]
    firms = [org for org in organizers if org["kind"] == "firm"]

    assert len(committees) >= 3
    assert len(firms) >= 3

    # At least two seeded committees are backed by multi-firm joint alliances
    joint = [c for c in committees if len(c.get("partner_firms", [])) >= 2]
    assert len(joint) >= 2
    first_partner = joint[0]["partner_firms"][0]
    assert {"id", "slug", "name", "city", "role_in_alliance", "is_verified"}.issubset(
        first_partner.keys()
    )

    # Partner firms advertise which joint committees they co-produce with
    linked_firms = [f for f in firms if len(f.get("affiliated_committees", [])) >= 1]
    assert len(linked_firms) >= 2

    # Seeded events include Annual Flagship recurring shows
    annual_resp = client.get("/api/events/search?annual_only=true", headers=user_headers)
    assert annual_resp.status_code == 200
    annual_items = annual_resp.json()
    assert len(annual_items) >= 2
    assert all(ev["is_annual"] is True and ev["edition_number"] >= 2 for ev in annual_items)


def test_admin_can_create_annual_flagship_event_and_filter_yearly_classics(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    seed_demo_data(db_session, test_settings)
    orgs = client.get("/api/organizers", headers=user_headers).json()
    committee = next(
        o for o in orgs if o["kind"] == "committee" and len(o.get("partner_firms", [])) >= 2
    )

    create_resp = client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "SC-ANNUAL-901",
            "name": "National Software Craft Conclave",
            "venue": "Pune Grand Auditorium",
            "category": "conference",
            "date_time": "2027-03-14T10:00:00Z",
            "ticket_price": 1499,
            "seats_available": 150,
            "description": "Flagship annual practitioner gathering.",
            "organizer_id": committee["id"],
            "is_annual": True,
            "edition_number": 4,
            "series_slug": "craft-conclave",
            "past_avg_attendance_pct": 94.5,
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    created = create_resp.json()
    assert created["is_annual"] is True
    assert created["edition_number"] == 4
    assert created["series_slug"] == "craft-conclave"
    assert created["past_avg_attendance_pct"] == 94.5
    assert created["organizer_name"] == committee["name"]
    assert len(created["committee_partner_firms"]) >= 2

    annual_search = client.get(
        "/api/events/search?annual_only=true",
        headers=user_headers,
    )
    assert annual_search.status_code == 200
    items = annual_search.json()
    assert len(items) >= 1
    assert all(ev["is_annual"] is True for ev in items)
    assert any(ev["event_code"] == "SC-ANNUAL-901" for ev in items)


def test_admin_can_create_committee_with_joint_partner_firms_and_view_leaderboard(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    seed_demo_data(db_session, test_settings)
    orgs = client.get("/api/organizers", headers=user_headers).json()
    firm_ids = [o["id"] for o in orgs if o["kind"] == "firm"][:2]

    resp = client.post(
        "/api/organizers",
        headers=admin_headers,
        json={
            "slug": "deccan-arts-alliance",
            "name": "Deccan Arts & Music Alliance",
            "kind": "committee",
            "city": "Mumbai",
            "tagline": "Joint committee curating flagship stage tours.",
            "specialty_category": "concert",
            "partner_firm_ids": firm_ids,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert len(data["partner_firms"]) == 2

    analytics = client.get("/api/analytics/summary", headers=admin_headers)
    assert analytics.status_code == 200
    summary = analytics.json()
    assert "committee_performance" in summary
    assert len(summary["committee_performance"]) >= 3
    row = summary["committee_performance"][0]
    assert {
        "organizer_id",
        "name",
        "confirmed_revenue",
        "annual_events_count",
        "fill_rate_pct",
    }.issubset(row.keys())
