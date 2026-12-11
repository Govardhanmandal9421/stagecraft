# StageCraft Test & Verification Report

**Run Date:** December 11, 2026  
**Candidate:** Govardhan Sudhakar Mandal  

## Summary

| Check | Scope | Result | Notes |
| --- | --- | --- | --- |
| Backend Unit & Integration Suite | `pytest --cov=app --cov-report=term-missing` | **32 / 32 passed** (17.33s) | Real persistent file-backed SQLite DB per test (`tmp_path`) |
| Backend Coverage | `app/` (22 modules, 1,077 statements) | **93% total coverage** | 100% on routers, models, `auth_service`, `booking_service`, `seed_service` |
| Backend Linter | `ruff check app tests` | **0 errors** | Rules: `E`, `F`, `I`, `W`, `B`, `UP` |
| Containerized Backend Suite | `docker compose exec -T backend pytest -q` | **32 / 32 passed** (12.14s) | Linux Python 3.12 container (`postgres:16-alpine` + `FastAPI`) |
| Frontend Component Suite | `vitest run` | **5 / 5 passed** (5.64s) | React Testing Library + jsdom |
| Frontend Type Check & Build | `tsc -b && vite build` | **Passed** (5.06s) | 1,586 modules transformed cleanly |
| Live Containerized E2E Smoke | Playwright headless Chrome on `http://localhost:3000` | **Passed (`ZERO_CONSOLE_ERRORS`)** | Verified Auth, Dashboard, Booking + SVG QR Pass, My Bookings, Admin Studio |

---

## Backend Test Cases (32 Passed)

### 1. Health (`tests/test_health.py`)
- `test_health_endpoint_returns_ok` — `PASSED`

### 2. Authentication & Security (`tests/test_auth.py`)
- `test_register_user_succeeds_and_returns_jwt` — `PASSED`
- `test_register_prevents_self_elevation_to_admin` — `PASSED`
- `test_register_duplicate_email_is_rejected_case_insensitively` — `PASSED`
- `test_register_rejects_invalid_email_or_short_password` — `PASSED`
- `test_login_with_valid_credentials_returns_token` — `PASSED`
- `test_login_invalid_credentials_returns_401` — `PASSED`
- `test_auth_me_requires_valid_bearer_token` — `PASSED`
- `test_expired_jwt_token_is_rejected` — `PASSED`

### 3. Event Catalog, Search & RBAC (`tests/test_events.py`)
- `test_events_endpoints_require_authentication` — `PASSED`
- `test_only_admin_can_create_update_and_delete_events` — `PASSED`
- `test_create_event_enforces_unique_event_code` — `PASSED`
- `test_update_event_allows_same_code_but_rejects_other_events_code` — `PASSED`
- `test_get_events_returns_only_upcoming_events_sorted_by_date` — `PASSED`
- `test_search_events_filters_by_name_venue_category_date_and_price` — `PASSED`
- `test_delete_event_removes_it_from_catalog` — `PASSED`
- `test_event_validation_and_search_bounds` — `PASSED`

### 4. Bookings, Price Lock & Cancellations (`tests/test_bookings.py`)
- `test_booking_endpoints_require_authentication` — `PASSED`
- `test_book_tickets_decrements_seats_and_stores_price_snapshot` — `PASSED`
- `test_book_rejects_invalid_ticket_counts_and_preserves_seats` — `PASSED`
- `test_cannot_book_past_event` — `PASSED`
- `test_add_seats_is_admin_only_and_increases_inventory` — `PASSED`
- `test_cancel_booking_restores_seats_and_blocks_double_cancel_or_other_users` — `PASSED`
- `test_cannot_cancel_booking_after_event_starts` — `PASSED`

### 5. Concurrency & Cascade Integrity (`tests/test_concurrency.py`)
- `test_delete_event_cascades_associated_bookings` — `PASSED`
- `test_concurrent_bookings_never_oversell_remaining_seats` — `PASSED` (8 parallel threads racing for 3 seats -> exactly 3 `booked` and 5 `ConflictError`, `seats_available == 0`)

### 6. NLP Smart Search, Recommendations & Demand Analytics (`tests/test_intelligence.py`)
- `test_smart_search_parses_natural_language_constraints` — `PASSED`
- `test_smart_search_handles_relative_dates_and_price_ranges` — `PASSED`
- `test_recommendations_prioritize_user_category_and_venue_affinity` — `PASSED`
- `test_admin_analytics_computes_revenue_cancellations_and_sellout_risk` — `PASSED`
- `test_smart_search_handles_free_cheap_and_weekend_phrases` — `PASSED`
- `test_seed_demo_data_is_idempotent` — `PASSED`

---

## Backend Code Coverage Breakdown

```text
Name                                     Stmts   Miss  Cover   Missing
----------------------------------------------------------------------
app\api\dependencies.py                     44      1    98%   86
app\api\routers\analytics.py                 9      0   100%
app\api\routers\auth.py                     15      0   100%
app\api\routers\bookings.py                 12      0   100%
app\api\routers\events.py                   42      0   100%
app\core\config.py                          37      2    95%   42, 44
app\core\database.py                        36     10    72%   45-47, 53-60, 65-69
app\core\exceptions.py                       9      0   100%
app\core\security.py                        40      2    95%   51-52
app\domain\models.py                        47      0   100%
app\domain\schemas.py                      216     12    94%   33, 91, 99, 129, 132, 138-140, 146, 152-154
app\main.py                                 39      2    95%   49-50
app\repositories\booking_repo.py            66      6    91%   36, 87-88, 99, 114-115
app\repositories\event_repo.py              58      2    97%   74-75
app\repositories\interfaces.py               7      0   100%
app\repositories\user_repo.py               17      0   100%
app\services\analytics_service.py           64      4    94%   91, 107-109
app\services\auth_service.py                25      0   100%
app\services\booking_service.py             25      0   100%
app\services\event_service.py               58      6    90%   46, 72, 82, 95-97
app\services\nlp_search_service.py         114     21    82%   164, 229-230, 236-238, 246-247, 249-252, 254-257, 261, 275-277, 305
app\services\recommendation_service.py      63      3    95%   36, 108-109
app\services\seed_service.py                34      0   100%
----------------------------------------------------------------------
TOTAL                                     1077     71    93%
```

---

## Frontend Vitest Suite (5 Passed)

`src/__tests__/App.test.tsx`:
1. `renders login and registration tabs when unauthenticated` — `PASSED`
2. `displays events, disables booking for sold-out or past events, and calculates total` — `PASSED`
3. `renders My Bookings with cancel button only for cancellable bookings` — `PASSED`
4. `exposes Admin Studio and demand analytics when authenticated as admin` — `PASSED`
5. `interprets NLP smart search prompt chips and renders digital QR e-ticket after booking` — `PASSED`
