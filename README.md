# StageCraft — Event Ticket Booking & Demand Intelligence System

**StageCraft** is a full-stack, test-driven **Event Ticket Booking System** crafted for the **Incubyte Software Craftsperson Apprenticeship TDD Kata**. Built with **Python (FastAPI)**, **PostgreSQL / SQLite**, **React + TypeScript + Tailwind CSS**, and **Docker Compose**, it implements all kata business invariants with atomic concurrency-safe seat reservations alongside AI/data-science enhancements tailored to real-world event operations.

---

## Key Features & Business Rules

### Core Event & Booking Kata (Spec-Compliant)
- **JWT Authentication & Role-Based Access Control (RBAC):** Secure user registration (`POST /api/auth/register`), login (`POST /api/auth/login`), and profile hydration (`GET /api/auth/me`) using `bcrypt` password hashing and signed `HS256` JWTs. Public registration enforces standard `user` roles and rejects self-elevation.
- **Unique Event Codes:** Case-insensitive unique `event_code` validation across event creation and updates (`409 Conflict` on duplicate).
- **Upcoming Event Catalog & Multi-Criteria Search:** `GET /api/events` returns upcoming events ordered chronologically (`include_past=true` available for admin inventory views). `GET /api/events/search` filters by `name`, `venue`, `category`, `start_date`, `end_date`, `min_price`, and `max_price`.
- **Atomic Ticket Reservations & Price Snapshots:** `POST /api/events/{id}/book` validates strict whole-number ticket counts (`>= 1`, `<= seats_available`), blocks past events, locks the unit ticket price at booking time (`total_price = unit_price × tickets`), and executes an atomic conditional SQL update (`WHERE seats_available >= tickets`) so concurrent requests never oversell seats.
- **Owner-Only Single Cancellation:** `POST /api/bookings/{id}/cancel` verifies booking ownership (`403` for other users), blocks cancellation after the event starts, prevents double cancellation (`409 Conflict`), and atomically returns tickets back to `seats_available`.
- **Admin Inventory Studio:** Admin-only endpoints to create, edit, delete events (cascading dependent bookings cleanly), and replenish capacity via `POST /api/events/{id}/add-seats`.

### Craft & Intelligence Extensions
1. **Deterministic NLP Smart Search (`GET /api/events/smart-search?q=...`):** Translates natural-language prompts (e.g., `"music concerts in Mumbai under 1500"` or `"ai summit next week between 1000 and 1500"`) into structured filters and exposes transparent `interpreted_filters` & signal chips in the UI—without external LLM API dependencies.
2. **Content-Based Event Recommender (`GET /api/events/recommendations`):** Scores upcoming unbooked events using category affinity, venue history, price proximity, and urgency signals, displaying match scores and human-readable explanations.
3. **Admin Demand & Revenue Intelligence (`GET /api/analytics/summary`):** Aggregates confirmed revenue (using price-at-booking), cancellation rates, category revenue bars, and sell-out risk alerts (`HIGH`, `MEDIUM`, `LOW`) with one-click seat replenishment suggestions.
4. **Digital E-Ticket Boarding Pass:** Every confirmed reservation issues a unique reference (`SC-XXXXXXXX`) and renders an interactive printable ticket modal with a deterministic SVG verification QR pattern.

---

## Architecture & SOLID Design

```text
frontend/ (React 19 + TypeScript + Tailwind CSS + Nginx SPA Proxy)
   │
   ▼  /api/*
backend/ (FastAPI + Pydantic v2 + SQLAlchemy 2.0)
   ├── app/api/routers/       # HTTP transport & RBAC dependencies (auth, events, bookings, analytics)
   ├── app/services/          # Business rules & domain orchestration (SRP)
   ├── app/repositories/      # Protocol interfaces (DIP) + SQLAlchemy implementations
   ├── app/domain/            # ORM entities (User, Event, Booking) & strict DTO schemas
   └── app/core/              # Config, database pragmas, Bcrypt/JWT services, domain exceptions
```

- **Single Responsibility & Clean Layering:** Routers only handle HTTP binding and auth dependencies; services encapsulate domain rules; repositories encapsulate SQL persistence.
- **Dependency Inversion:** Services depend on `UserRepositoryProtocol`, `EventRepositoryProtocol`, `BookingRepositoryProtocol`, `PasswordHasherProtocol`, and `TokenServiceProtocol`.
- **Persistence:** Uses PostgreSQL 16 in Docker (`stagecraft_pgdata` named volume) and file-backed persistent SQLite (`data/stagecraft.db` in WAL mode with foreign keys enabled) for zero-setup local development. Test suites run against isolated temporary SQLite files (`tmp_path`), never `:memory:`.

---

## Application Screenshots

### 1. Authentication Portal & Demo Access
![StageCraft Login Portal](docs/screenshots/01-login-portal.png)

### 2. Upcoming Events Dashboard, Recommendations & Live Seat Availability
![Events Dashboard](docs/screenshots/02-events-dashboard.png)

### 3. Confirmed Booking Digital E-Ticket Pass (SVG QR)
![Digital Ticket Pass](docs/screenshots/03-digital-ticket-pass.png)

### 4. My Bookings & Cancellation Controls
![My Bookings View](docs/screenshots/04-my-bookings.png)

### 5. Admin Control Studio — Demand Intelligence & Inventory Management
![Admin Control Studio](docs/screenshots/05-admin-studio.png)

---

## Quick Start (Docker Compose — Recommended)

Runs **PostgreSQL 16**, **FastAPI Backend**, and **Nginx-served React Frontend** in isolated containers with healthchecks:

```bash
# 1. Copy environment template (optional; defaults work out of the box)
cp .env.example .env

# 2. Build and start all services
docker compose up -d --build
```

Once healthy:
- **Frontend Application:** http://localhost:3000
- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **Health Probe:** http://localhost:8000/api/health

> **Note for Windows Hosts:** PostgreSQL maps to host port `15432` by default (`POSTGRES_HOST_PORT=15432`) to avoid Hyper-V/WSL excluded port collisions on `5432`, while services inside Docker communicate over `db:5432`.

### Demo Accounts (Seeded Automatically on First Run)

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@stagecraft.dev` | `Admin@123!` |
| **Attendee User** | `govardhan@stagecraft.dev` | `User@123!` |

You can also click **Fill Demo Attendee** or **Fill Demo Admin** on the login page, or register any new attendee account via **Create Account**.

---

## Local Development Setup (Without Docker)

### Backend (Python 3.12 + FastAPI)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend (Node 22 + Vite + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 (Vite proxies `/api` requests automatically to `http://localhost:8000`).

---

## Running Tests & CI Verification

See [TEST_REPORT.md](TEST_REPORT.md) for the complete test execution summary and per-module coverage table (**32/32 backend tests at 93% coverage**, **5/5 frontend Vitest tests**, **0 Ruff lint errors**).

```bash
# Backend tests + coverage + lint (local venv)
cd backend
pytest --cov=app --cov-report=term-missing
ruff check app tests

# Backend tests inside Docker container
docker compose exec -T backend pytest

# Frontend component tests + TypeScript & Vite production build
cd frontend
npm test
npm run build
```

A GitHub Actions pipeline is configured in `.github/workflows/ci.yml` to run backend linting, pytest coverage, frontend Vitest + production build, and Docker Compose build verification on pushes and pull requests to `main`.

---

## REST API Reference

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health probe |
| `POST` | `/api/auth/register` | Public | Register a new standard attendee account & issue JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue JWT |
| `GET` | `/api/auth/me` | Protected | Get currently authenticated user |
| `GET` | `/api/events` | Protected | List all upcoming events (`?include_past=true` optional) |
| `GET` | `/api/events/search` | Protected | Filter by `name`, `venue`, `category`, `start_date`, `end_date`, `min_price`, `max_price` |
| `GET` | `/api/events/smart-search` | Protected | Natural-language event query parser (`?q=...`) |
| `GET` | `/api/events/recommendations` | Protected | Personalized event recommendations |
| `GET` | `/api/events/{id}` | Protected | Retrieve single event details |
| `POST` | `/api/events` | Admin | Create new event (unique `event_code`) |
| `PUT` | `/api/events/{id}` | Admin | Update event details |
| `DELETE` | `/api/events/{id}` | Admin | Delete event & cascade dependent bookings |
| `POST` | `/api/events/{id}/book` | Protected | Book tickets (`{"tickets": 2}`) atomically |
| `POST` | `/api/events/{id}/add-seats` | Admin | Add seats (`{"seats": 50}`) |
| `GET` | `/api/bookings/me` | Protected | View logged-in user's bookings |
| `POST` | `/api/bookings/{id}/cancel` | Protected | Cancel own upcoming booking once & restore seats |
| `GET` | `/api/analytics/summary` | Admin | Revenue, cancellation rate & sell-out alerts |

---

## My AI Usage

### AI Tools Used
- **Antigravity (Gemini):** Used throughout the development lifecycle inside the IDE as an AI pair-programming partner, adhering to strict Red → Green → Refactor Test-Driven Development and transparent Git co-authorship (`Co-authored-by: Antigravity <AI@users.noreply.github.com>`).
- Complete, unedited session transcript logs are stored in [`prompts/`](prompts/antigravity_session_transcript.jsonl) (with only local machine paths and personal contact details redacted via `scripts/sync_prompts.py`).

### How AI Was Used
1. **Architecture & SOLID Planning:** Brainstormed clean separation between FastAPI routers, domain services, protocol-based repositories, and SQLAlchemy models, plus domain-aligned extensions (NLP search parser, content-based recommendations, and demand analytics) suited to an AI & Data Science engineering background.
2. **TDD Red-Green-Refactor Cycles:** For each module (`auth`, `events`, `bookings`, `intelligence`, and `frontend`), failing unit/integration tests were written and executed first (`test(...):` commits), followed by minimal clean implementations (`feat(...):` commits), and structural/concurrency improvements (`refactor(...):` commits).
3. **Concurrency & Edge-Case Verification:** Designed atomic SQL `UPDATE ... WHERE seats_available >= tickets` guards and a multi-threaded `ThreadPoolExecutor` test in `tests/test_concurrency.py` to prove zero overselling under contention, as well as strict validation for fractional/boolean ticket counts and historical price snapshots.
4. **UI Craft & Containerization:** Generated React + Tailwind CSS components, SVG QR pass matrix logic, multi-stage Dockerfiles, Nginx reverse-proxy config, and automated Playwright E2E screenshot verification against the live containerized stack.

### Reflection on AI Impact
Using AI inside a disciplined TDD loop dramatically accelerated boilerplate setup (schemas, Docker configs, UI layouts) while letting me focus human engineering judgment on the *why*: transactional atomicity, avoiding `:memory:` database shortcuts in tests, catching subtle bugs during live Docker & browser verification (such as Windows Hyper-V excluded port `5432` conflicts and zero-revenue `"FREE"` formatting in the Admin UI), and maintaining clean SOLID boundaries across the codebase.
