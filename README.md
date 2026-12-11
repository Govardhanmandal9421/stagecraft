# StageCraft — Event Ticket Booking & Demand Intelligence System

**StageCraft** is a full-stack, test-driven **Event Ticket Booking & Operations Platform** built with **Python (FastAPI)**, **PostgreSQL / SQLite**, **React + TypeScript + Tailwind CSS**, and **Docker Compose**. It pairs strict transactional ticket booking invariants with Responsible AI discovery, joint committee & partner firm governance, and venue operations tooling.

---

## Key Features & Business Rules

### Core Event & Booking Engine
- **JWT Authentication & Role-Based Access Control (RBAC):** Attendee registration (`POST /api/auth/register`), sign-in (`POST /api/auth/login`), and session hydration (`GET /api/auth/me`) using `bcrypt` password hashing and `HS256` JWTs. Public registration strictly assigns `user` roles and rejects self-elevation.
- **Unique Event Codes & Series Metadata:** Case-insensitive unique `event_code` enforcement (`409 Conflict` on collision) with normalized `EventSeriesMetadata` supporting Annual Flagship events (`is_annual`, `edition_number`, `series_slug`, historical average occupancy, `?annual_only=true`).
- **Upcoming Catalog & Multi-Criteria Filtering:** `GET /api/events` returns chronological upcoming events; `GET /api/events/search` filters by `name`, `venue`, `category`, `start_date`, `end_date`, `min_price`, `max_price`, and `annual_only`.
- **Atomic Ticket Reservations & Idempotency:** `POST /api/events/{id}/book` validates strict positive integer counts, blocks past events, snapshots checkout unit prices (`total_price = unit_price × tickets`), executes atomic conditional SQL updates (`WHERE seats_available >= tickets`) to prevent concurrent overselling, and supports optional `Idempotency-Key` headers for duplicate-retry protection.
- **Owner-Only Single Cancellation:** `POST /api/bookings/{id}/cancel` verifies ownership (`403` otherwise), blocks post-start cancellations, rejects duplicate cancellations (`409`), and atomically restores `seats_available`.
- **Admin Inventory Studio & QR Gate Check-In:** Admin CRUD with cascade deletion confirmations, one-click seat replenishment (`POST /api/events/{id}/add-seats`), Committee Performance Leaderboard, and venue entry scanning (`POST /api/bookings/verify` tracking `valid`, `checked_in`, `cancelled`, and `not_found`).

### Discovery, Committees & Responsible AI Extensions
1. **Joint Organising Committees & Partner Firms (`/api/organizers`):** Supports Committees co-producing flagship events alongside many-to-many verified Partner Production Firms (`CommitteeFirmLink`), client subscriptions, and subscriber feed notifications.
2. **Deterministic NLP Smart Search (`/api/events/smart-search?q=...`):** Offline rule-based natural-language parser surfacing interpreted filter badges without external LLM calls.
3. **User Profile & Responsible AI Recommender (`/api/profile/preferences`, `/api/events/recommendations`):** Combines explicit user discovery preferences with booking & subscription affinity, adds transparent match factor tags, includes a **Privacy-by-Design** booking-history consent switch, and reserves an **Anti-Filter-Bubble** diversity exploration slot.
4. **Grounded Showrunner Side Bot:** Interactive slide-over drawer offering quick-action starter chips, live smart-search grounding, policy guidance, strict out-of-scope guardrails, and an Admin Concept Advisor.
5. **Digital E-Ticket Boarding Pass:** Every reservation generates a unique `SC-XXXXXXXX` reference, deterministic SVG QR pattern, `.ics` calendar download, and isolated monochrome `@media print` pass stylesheet.

---

## Architecture & New Contributor Quick Map

```text
frontend/ (React 18 + TypeScript + Tailwind CSS + Nginx SPA Proxy)
   │
   ▼  /api/*
backend/ (FastAPI + Pydantic v2 + SQLAlchemy 2.0)
   ├── app/api/routers/       # HTTP transport & RBAC dependencies (auth, events, bookings, profile, organizers, analytics)
   ├── app/services/          # Business rules & domain orchestration (SRP)
   ├── app/repositories/      # Protocol interfaces (DIP) + SQLAlchemy implementations
   ├── app/domain/            # ORM entities (12 tables) & strict Pydantic v2 DTO schemas
   └── app/core/              # Config, database pragmas, Bcrypt/JWT services, exceptions
```

**Where to Start as a New Contributor (5-Step Flow):**
1. **HTTP Contract:** Check `backend/app/api/routers/<domain>.py` and `backend/app/domain/schemas.py` for request/response DTO validation.
2. **Business Rules:** Follow the router dependency in `backend/app/api/dependencies.py` into `backend/app/services/<domain>_service.py`.
3. **Database Integrity:** Inspect atomic queries and protocols in `backend/app/repositories/` and normalized tables in `backend/app/domain/models.py`.
4. **Frontend Integration:** Trace API typed calls in `frontend/src/api/client.ts` and interactive views in `frontend/src/components/`.
5. **Verification:** Read matching TDD specs in `backend/tests/` and `frontend/src/__tests__/` before changing behavior.

---

## Application Screenshots

### 1. Dark Stage Authentication Portal & Demo Access
![StageCraft Login Portal](docs/screenshots/01-login-portal.png)

### 2. Smart Discovery, Annual Flagship Catalog & Joint Committees
![Events Dashboard](docs/screenshots/02-events-dashboard.png)

### 3. Digital E-Ticket Boarding Pass (SVG QR & Calendar Export)
![Digital Ticket Pass](docs/screenshots/03-digital-ticket-pass.png)

### 4. Grounded Showrunner Side Bot (Quick Starters & Live Matches)
![Showrunner Side Bot](docs/screenshots/06-showrunner-bot.png)

### 5. Profile Discovery Preferences & Responsible AI Controls
![Profile and Responsible AI](docs/screenshots/07-profile-privacy.png)

### 6. My Bookings & Cancellation Controls
![My Bookings View](docs/screenshots/04-my-bookings.png)

### 7. Admin Control Studio — Demand Intelligence & QR Gate Check-In
![Admin Control Studio](docs/screenshots/05-admin-studio.png)

---

## Quick Start (Docker Compose — Recommended)

Runs **PostgreSQL 16**, **FastAPI Backend**, and **Nginx-served React Frontend**:

```bash
cp .env.example .env
docker compose up -d --build
```

- **Frontend Application:** http://localhost:3000
- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **Health Probe:** http://localhost:8000/api/health
- **Windows One-Click Launcher:** Double-click `RUN_STAGECRAFT.bat`

> **Note for Windows Hosts:** PostgreSQL maps to host port `15432` by default (`POSTGRES_HOST_PORT=15432`) to avoid Hyper-V/WSL excluded port collisions on `5432`.

### Demo Accounts (Auto-Seeded)

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@stagecraft.dev` | `Admin@123!` |
| **Attendee User** | `attendee@stagecraft.dev` | `User@123!` |

---

## Cloud Deployment Options

The repository includes single-container unified cloud configs that build `frontend/dist` directly into the FastAPI static mount (`backend/static`), plus CORS wildcard regex support for split edge deployments:
- **Unified Docker Deploy (`Dockerfile`, `fly.toml`, `render.yaml`):** Serves `/api/*` and SPA routes from one container on Fly.io (`*.fly.dev`), Render (`*.onrender.com`), Railway, or Google Cloud Run.
- **Split Edge Frontend + API Backend:** Deploy `frontend/` to Cloudflare Pages (`*.pages.dev`) setting `VITE_API_BASE_URL=https://<backend-host>/api` alongside the FastAPI backend.

---

## Running Tests & CI Verification

See [TEST_REPORT.md](TEST_REPORT.md) for the complete verification breakdown (**44/44 backend Pytest tests at 93% coverage**, **44/44 containerized Docker Pytest tests**, **0 Ruff lint errors**, **30/30 frontend Vitest tests across 9 suites**).

```bash
cd backend && pytest --cov=app --cov-report=term-missing && ruff check app tests
docker compose exec -T backend pytest -q
cd frontend && npm test && npm run build
```

---

## REST API Reference

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health probe |
| `POST` | `/api/auth/register` | Public | Register attendee account & issue JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue JWT |
| `GET` | `/api/auth/me` | Protected | Current authenticated user profile |
| `GET` | `/api/events` | Protected | List upcoming events (`?include_past=true`) |
| `GET` | `/api/events/search` | Protected | Filter by name, venue, category, dates, price, `?annual_only=true` |
| `GET` | `/api/events/smart-search` | Protected | Deterministic NLP query parser (`?q=...`) |
| `GET` | `/api/events/recommendations` | Protected | Profile-aware + diversity-slot event recommendations |
| `POST` | `/api/events` | Admin | Create event (optional series & committee metadata) |
| `PUT` | `/api/events/{id}` | Admin | Update event details & subscriber notice |
| `DELETE` | `/api/events/{id}` | Admin | Delete event & cascade dependent bookings |
| `POST` | `/api/events/{id}/book` | Protected | Atomic ticket reservation (supports `Idempotency-Key`) |
| `POST` | `/api/events/{id}/add-seats` | Admin | Replenish seat capacity |
| `GET` | `/api/bookings/me` | Protected | List user's bookings |
| `POST` | `/api/bookings/{id}/cancel` | Protected | Cancel own upcoming booking & restore seats |
| `POST` | `/api/bookings/verify` | Admin | Verify SC booking code at gate check-in |
| `GET` / `PUT` | `/api/profile/preferences`, `/api/profile/summary` | Protected | Discovery preferences, Privacy-by-Design toggle & activity summary |
| `GET` / `POST` | `/api/organizers`, `/api/organizers/feed`, `/subscribe` | Protected / Admin | Committees, joint partner firms, subscriptions & feeds |
| `GET` | `/api/analytics/summary` | Admin | Revenue, cancellations, sell-out risk & committee leaderboard |

---

## My AI Usage

### How Product Decisions & AI Collaboration Worked
- **Human Product & Engineering Direction:** Defined StageCraft's business invariants, event organiser and joint committee data relationships, Responsible AI controls (Privacy-by-Design booking history opt-out, anti-filter-bubble diversity exploration, offline zero-LLM smart search), visual quality critiques from live viewport testing, Docker environment decisions, and cloud deployment readiness.
- **AI Tools Used:**
  - **Antigravity (Gemini):** Paired across backend FastAPI services, SQLAlchemy relational modeling, React + Tailwind component architecture, Vitest/Pytest TDD cycles, ruff formatting, and Playwright live verification, recorded with explicit Git co-authorship (`Co-authored-by: Antigravity <AI@users.noreply.github.com>`).
  - **Claude:** Authored the scroll-driven UI prototype & step implementation guide that Antigravity ported into typed React components (`Co-Authored-By: Claude <noreply@anthropic.com>` on prototype integration commits).
- **Session Transcript Log:** The unmodified Antigravity session event log is preserved in [`prompts/antigravity_session_transcript.jsonl`](prompts/antigravity_session_transcript.jsonl) with local machine paths, phone numbers, and private references redacted via `scripts/sync_prompts.py`. Note that the external Claude prototype conversation is not stored in `prompts/` because it occurred outside this IDE session.
