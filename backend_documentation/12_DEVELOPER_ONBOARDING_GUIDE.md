# 12 — Developer Onboarding Guide

## 1. Prerequisites & Local Setup

1. **Prerequisites:** Python 3.11+ (or 3.13), PostgreSQL (local or RDS), Node.js 18+ (for frontend).
2. **Create virtual environment & install dependencies:**
   ```powershell
   cd D:\Tixxy\Internal-Ticksy\backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. **Configure environment (`backend/.env`):**
   - Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`, `SECRET_KEY`, `BACKEND_CORS_ORIGINS=["http://localhost:3000"]`, `API_URL=http://localhost:8000/api`, `FRONTEND_URL=http://localhost:3000`, and `AWS_*` (leave `dev_mock_key` to use local `backend/uploads/` fallback).

---

## 2. Database Setup & Migrations

- **Important:** Although `alembic` is listed in `requirements.txt`, **Alembic migrations are not implemented in this repo** (no `alembic.ini` or `alembic/` directory).
- On startup, `app/main.py` calls `settings_repository.ensure_schema_ready(init_db)`, which creates auxiliary tables (`teams`, `system_settings`, `support_email_accounts`, `processed_emails`, `graph_mailbox_checkpoints`, `used_password_reset_tokens`, `user_transfer_history`), adds missing columns/indexes, and seeds `roles`.
- **Caveat for a brand-new empty DB:** Core tables (`users`, `tickets`, `ticket_statuses`, `departments`, `categories`, `ticket_threads`, etc.) must already exist (e.g., created via `Base.metadata.create_all(bind=engine)` after importing `app.db.models`, plus seeding `ticket_statuses` and an initial `admin` user).

---

## 3. Running Locally & Testing

- **Start Backend:**
  ```powershell
  cd D:\Tixxy\Internal-Ticksy\backend
  uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
  ```
  Swagger docs are available at `http://localhost:8000/docs`.
- **Warning on `backend/tests/test_qa_comprehensive.py`:**
  - `test_qa_comprehensive.py` imports `SessionLocal` directly from `app.db.session` (which reads `backend/.env`). **Do not run it while `.env` points to a production or shared RDS database**, as it creates and deletes test records in that database.
  - Prefer isolated in-memory SQLite (`create_engine("sqlite://", poolclass=StaticPool)`) when writing unit tests.

---

## 4. How to Add a New API Endpoint / Feature

Follow the existing pattern used across `app/`:
1. **Model (`app/db/models/`):** Add or update SQLAlchemy model and import it in `app/db/models/__init__.py` (and add any `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS` DDL to `settings_repository.ensure_schema_ready()` if deploying without Alembic).
2. **Schema (`app/schemas/`):** Define Pydantic request/response models (`from_attributes = True` for ORM serialization).
3. **Repository (`app/repositories/`):** Put SQLAlchemy queries and `transactional(db)` mutations in the repository module.
4. **Endpoint (`app/api/endpoints/`):** Define the FastAPI route with appropriate auth dependency (`get_current_user`, `require_admin`, `deny_watcher`) and register any new router in `app/api/endpoints/api_router.py`.
5. **Note on Sync vs. Async Routes:** Use plain `def` for routes that only run synchronous SQLAlchemy queries so FastAPI executes them in its threadpool instead of blocking the asyncio event loop. Use `async def` only when awaiting async services (`email_service`, `sync_active_tickets_sla_if_due`).
