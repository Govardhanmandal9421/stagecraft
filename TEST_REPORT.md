# StageCraft Test & Verification Report

**Run Date:** December 11, 2026  

## Summary

| Check | Scope | Result | Notes |
| --- | --- | --- | --- |
| Backend Unit & Integration Suite | `pytest --cov=app --cov-report=term-missing` | **44 / 44 passed** (35.88s) | Isolated persistent file-backed SQLite DB per test (`tmp_path`) |
| Backend Coverage | `app/` (27 modules, 1,798 statements) | **93% total coverage** | 100% on `auth`, `bookings`, `analytics`, `profile`, `models`, `interfaces`, `auth_service` |
| Backend Linter & Format | `ruff check app tests` & `ruff format` | **0 errors** | Rules: `E`, `F`, `I`, `W`, `B`, `UP` |
| Containerized Backend Suite | `docker compose exec -T backend pytest -q` | **44 / 44 passed** (35.24s) | Linux Python 3.12 container (`postgres:16-alpine` + `FastAPI`) |
| Frontend Component Suite | `vitest run --run` | **30 / 30 passed** (7.98s) | 9 test suites using React Testing Library + jsdom |
| Frontend Type Check & Build | `tsc --noEmit` & `tsc -b && vite build` | **Passed** (7.58s) | 1,600 modules (`307.71 kB` JS, `53.16 kB` CSS) |
| Live Containerized E2E Smoke | Playwright headless Chrome on `http://localhost:3000` | **Passed (`0 console / page / 5xx errors`)** | Checked `1440px` & `360px` zero horizontal overflow across Auth, Story, Annual Classics, Joint Committees, Bot, Booking Pass, Profile, My Bookings, and Admin QR Check-In |

---

## Backend Test Coverage (44 Passed across 10 Test Modules)

- `tests/test_health.py` (1): Health check endpoint
- `tests/test_auth.py` (8): User registration, anti-elevation guard, case-insensitive duplicate rejection, validation, login, JWT verification & expiry
- `tests/test_events.py` (8): Authentication enforcement, Admin RBAC CRUD, case-insensitive `event_code` collision (409), chronological upcoming filter, multi-criteria search & bounds
- `tests/test_bookings.py` (7): Auth protection, ticket reservation + price snapshot lock, invalid count guards, past-event guard, admin seat replenishment, owner-only cancellation before start + double-cancel rejection
- `tests/test_concurrency.py` (2): Cascade event deletion and 8-thread concurrent booking contention race protection
- `tests/test_intelligence.py` (6): Deterministic NLP smart search parsing, relative dates/price ranges, affinity recommendations, revenue analytics & sell-out risk alerts, idempotent seeder
- `tests/test_organizers.py` (4): Organising committee & partner firm RBAC creation, subscription auto-feed posts, ticket-count recommendations, idempotent seeding
- `tests/test_profile_ai.py` (3): Profile preferences CRUD, cold-start scoring, Privacy-by-Design history opt-out switch, role summary stats
- `tests/test_committees_annual.py` (3): Many-to-many joint committee partner firms, Annual Flagship series metadata & `?annual_only=true` filter, Committee Performance Leaderboard analytics
- `tests/test_checkin_idempotency.py` (2): `Idempotency-Key` safe replay & mismatch rejection (409), Admin QR Gate Check-In (`valid`, duplicate `checked_in`, `cancelled`, `not_found`)

```text
Name                                     Stmts   Miss  Cover   Missing
----------------------------------------------------------------------
app\api\dependencies.py                     50      1    98%   99
app\api\routers\analytics.py                 9      0   100%
app\api\routers\auth.py                     15      0   100%
app\api\routers\bookings.py                 15      0   100%
app\api\routers\events.py                   59      3    95%   154, 157-160
app\api\routers\organizers.py               24      1    96%   89
app\api\routers\profile.py                  15      0   100%
app\core\config.py                          38      2    95%   45, 47
app\core\database.py                        36     10    72%   46-48, 54-61, 66-70
app\core\exceptions.py                       9      0   100%
app\core\security.py                        40      2    95%   51-52
app\domain\models.py                       122      0   100%
app\domain\schemas.py                      363     14    96%   ...
app\main.py                                 57     14    75%   51-52, 86-102
app\repositories\booking_repo.py            66      6    91%   36, 87-88, 99, 114-115
app\repositories\event_repo.py              61      2    97%   79-80
app\repositories\interfaces.py               7      0   100%
app\repositories\user_repo.py               17      0   100%
app\services\analytics_service.py           95      1    99%   166
app\services\auth_service.py                25      0   100%
app\services\booking_service.py             68      7    90%   88-89, 102, 158-163
app\services\event_service.py              109     11    90%   ...
app\services\nlp_search_service.py         114     21    82%   ...
app\services\organizer_service.py          132     20    85%   ...
app\services\profile_service.py             40      5    88%   47, 73-76
app\services\recommendation_service.py     132      6    95%   80, 163, 168, 246-248
app\services\seed_service.py                80      1    99%   312
----------------------------------------------------------------------
TOTAL                                     1798    127    93%
```

---

## Frontend Vitest Suites (30 Passed across 9 Suites)

- `src/__tests__/step1ThemeAndPieces.test.tsx` (4 tests)
- `src/__tests__/step2AuthAndNav.test.tsx` (2 tests)
- `src/__tests__/step3HomeStory.test.tsx` (4 tests)
- `src/__tests__/step4RailAndBot.test.tsx` (5 tests)
- `src/__tests__/step5And6DialogsStudio.test.tsx` (4 tests)
- `src/__tests__/step7ProfileAndResponsibleAI.test.tsx` (2 tests)
- `src/__tests__/step8CommitteesAndAnnual.test.tsx` (2 tests)
- `src/__tests__/step9BotAndCheckIn.test.tsx` (2 tests)
- `src/__tests__/App.test.tsx` (5 tests)
