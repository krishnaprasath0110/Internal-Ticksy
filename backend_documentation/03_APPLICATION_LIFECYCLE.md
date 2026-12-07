# 03 — Application Lifecycle

This document traces everything that happens when the FastAPI application boots, processes requests, and shuts down.

---

## 1. Module Import & Configuration Loading

When Uvicorn loads `app.main:app`:
1. `app/core/config.py` executes `settings = Settings()`, loading `backend/.env` via `pydantic-settings` (`SettingsConfigDict`). Missing required keys (`DATABASE_URL`, `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `AWS_*`, `MOODLE_*`, `FRONTEND_URL`, `API_URL`, `GEMINI_API_KEY`) fail immediately at import time.
2. `app/db/session.py` creates the global SQLAlchemy `engine` (`pool_size=20`, `max_overflow=20`, `pool_pre_ping=True`, `pool_recycle=1800`) and `SessionLocal`.
3. `app/services/s3_service.py` and `app/services/email_service.py` instantiate their module singletons (`s3_service`, `email_service`).

---

## 2. FastAPI `lifespan` Startup & Shutdown (`app/main.py`)

```mermaid
sequenceDiagram
    participant Uvicorn
    participant Lifespan as main.py lifespan()
    participant DB as SessionLocal()
    participant SettingsRepo as settings_repository
    participant Sched as AsyncIOScheduler

    Uvicorn->>Lifespan: Startup
    Lifespan->>DB: Open init_db
    Lifespan->>SettingsRepo: ensure_schema_ready(init_db)
    alt Exception during DDL
        SettingsRepo-->>Lifespan: Exception caught & logged
        Lifespan->>DB: init_db.rollback()
    else Success
        Lifespan->>SettingsRepo: get_settings(init_db)
    end
    Lifespan->>DB: Close init_db
    Lifespan->>Sched: Register 4 interval jobs & start()
    Lifespan-->>Uvicorn: Yield (App serving HTTP requests)
    Uvicorn->>Lifespan: Shutdown signal
    Lifespan->>Sched: scheduler.shutdown()
```

### Exact Startup Steps (`app/main.py`)
1. **Schema Bootstrap (`init_db = SessionLocal()`):**
   - Calls `settings_repository.ensure_schema_ready(init_db)` (which creates `pgvector` extension, creates/alters auxiliary tables/columns/indexes, and seeds `roles` + `system_settings(id=1)`).
   - Note: `ensure_schema_ready` wraps all DDL in a single transaction; any exception is caught in `main.py`, rolled back, and logged (`logger.warning`), allowing the app to continue booting.
   - Calls `settings_repository.get_settings(init_db)` to ensure the singleton `SystemSetting(id=1)` row exists.
2. **Scheduler Initialization:**
   - Creates `AsyncIOScheduler(executors={"default": ThreadPoolExecutor(max_workers=2)})`.
   - Registers 4 interval jobs:
     - `process_emails_wrapper`: every **2 minutes** (`EMAIL_PROCESSING_INTERVAL = 2`)
     - `priority_escalation_wrapper`: every **5 minutes**
     - `delayed_tickets_wrapper`: every **5 minutes**
     - `auto_archive_wrapper`: every **60 minutes**
   - Calls `scheduler.start()`.
3. **Shutdown:**
   - On exit, `scheduler.shutdown()` stops the scheduler.

---

## 3. Middleware & Router Registration (`app/main.py` & `app/api/endpoints/api_router.py`)

### Middleware
`app.add_middleware(CORSMiddleware, ...)` is registered with:
- `allow_origins=settings.BACKEND_CORS_ORIGINS`
- `allow_credentials=True`
- `allow_methods=["*"]`
- `allow_headers=["*"]`
- `expose_headers=["*"]`

### Global Exception Handlers (`app/main.py`)
Registered directly on `app`:
1. `@app.exception_handler(IntegrityError)` -> logs and returns `JSONResponse(409, {"detail": "Database integrity error occurred."})`
2. `@app.exception_handler(SQLAlchemyError)` -> logs and returns `JSONResponse(500, {"detail": "Database error occurred. Please try again."})`
3. `@app.exception_handler(Exception)` -> logs traceback and returns `JSONResponse(500, {"detail": "An unexpected error occurred. Please try again."})`

### Router Mounting
- `GET /` is defined directly on `app` in `app/main.py`.
- `app.include_router(api_router)` mounts `api_router = APIRouter(prefix="/api")` from `app/api/endpoints/api_router.py`, which registers 13 sub-routers:
  `/api/auth`, `/api/users`, `/api/tickets`, `/api/statuses`, `/api/roles`, `/api/categories`, `/api/departments`, `/api/teams`, `/api/dashboard`, `/api/notifications`, `/api/canned-responses`, `/api/settings`, `/api/support-emails`.

---

## 4. Database Initialization & Dependency Injection

### `get_db()` (`app/db/session.py`)
```python
def get_db():
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
```
Every route handler injects `db: Session = Depends(get_db)`. Notice that `get_db()` rolls back on unhandled exceptions and always closes the session.

### `transactional(db)` (`app/db/session.py`)
Used inside repository mutations (`ticket_repository.py`, `user_repository.py`) to commit on clean exit or rollback + re-raise on exception.

### Auth & Role Dependencies (`app/core/auth.py`)
1. `oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")` extracts the `Bearer <token>` header.
2. `get_current_user` decodes the JWT (`settings.SECRET_KEY`, `settings.ALGORITHM`), checks `sub` (email), queries `User` with `role` and `department`, and rejects missing or inactive (`not user.is_active`) accounts with HTTP `401`.
3. Route-level guards compose on top of `get_current_user`:
   - `require_admin` -> `403` unless `role.name == "admin"`
   - `deny_watcher` -> `403` if `role.name == "watcher"`
   - `require_roles(*allowed_roles)` -> `403` if role not in `allowed_roles`
   - `get_current_agent` -> `403` unless role in `("agent", "admin", "general-manager", "department-manager")`
