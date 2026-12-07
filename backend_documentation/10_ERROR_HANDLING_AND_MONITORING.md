# 10 — Error Handling, Logging & Monitoring

## 1. Global Exception Handling (`app/main.py`)

FastAPI registers three global exception handlers on `app`:

| Exception Caught | HTTP Status | JSON Response `detail` | Notes |
| :--- | :--- | :--- | :--- |
| `sqlalchemy.exc.IntegrityError` | `409 Conflict` | `"Database integrity error occurred."` | Catches unhandled FK/unique constraint violations |
| `sqlalchemy.exc.SQLAlchemyError` | `500 Internal Server Error` | `"Database error occurred. Please try again."` | Catches general SQL/connection errors |
| `Exception` (catch-all) | `500 Internal Server Error` | `"An unexpected error occurred. Please try again."` | Logs full traceback (`exc_info=True`) |

---

## 2. Endpoint & Repository Error Patterns

- **Expected domain/validation errors:** Endpoints and repositories raise `fastapi.HTTPException` (`400`, `401`, `403`, `404`, `409`, `413`, `503`).
- **Transaction safety (`app/db/session.py`):**
  - `get_db()` dependency automatically calls `db.rollback()` on unhandled exceptions and `db.close()` in `finally`.
  - `transactional(db)` context manager commits on clean exit or rolls back and re-raises on error.
- **Email resilience (`app/services/email_service.py`):**
  - `send_email()` logs exceptions via `logger.exception` and returns `False` instead of failing API requests.
  - `ingest_parsed_email()` catches `IntegrityError` on duplicate `email_message_id` and returns `skipped_duplicate`.

---

## 3. Logging & Health Checks

- **Logging Configuration (`app/main.py`):**
  - Configured via `logging.basicConfig(level=logging.INFO)` (`logger = logging.getLogger(__name__)`).
  - In EC2 production, Uvicorn stdout/stderr is redirected to `~/Internal-Ticksy/backend/backend.log`.
- **Health Check Endpoints:**
  - `GET /` (`app/main.py`) returns `{"message": "Welcome to Ticksy Internal Helpdesk!"}` (`200 OK`, no DB query).
  - Dedicated `/health` or `/ready` endpoint with DB ping: **Not identified in the codebase**.
- **External Monitoring / APM (Sentry, Prometheus, Datadog):**
  - **Not identified in the codebase.**
