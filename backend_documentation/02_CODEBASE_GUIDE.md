# 02 — Codebase Guide & Folder Structure

## 1. Complete Backend Folder Structure

Verified directly from `D:\Tixxy\Internal-Ticksy\backend\`:

```text
backend/
├── .env                          # Local runtime secrets (gitignored)
├── .env.example                  # Template of required environment variables
├── .gitignore                    # Ignores venv/, __pycache__/, .env, *.log
├── README.md                     # Backend-specific README
├── requirements.txt              # Pinned Python dependencies
├── scripts/
│   └── prepare_production_clean_slate.py  # Safe dry-run / production DB reset script
├── tests/
│   └── test_qa_comprehensive.py  # End-to-end QA script (targets live SessionLocal DB)
├── uploads/                      # Local fallback storage for attachments (when S3 is mocked/disabled)
└── app/
    ├── __init__.py
    ├── main.py                   # FastAPI app, lifespan, APScheduler, CORS, exception handlers
    ├── api/
    │   └── endpoints/
    │       ├── api_router.py     # Mounts all 13 endpoint routers under /api
    │       ├── auth.py           # Login, email auto-login, Moodle SSO, password reset
    │       ├── canned_responses.py # Department/global reply templates
    │       ├── categories.py     # Category + TAT (minutes) CRUD
    │       ├── dashboard.py      # Ticket counts, FRT, SLA, ageing, priority metrics
    │       ├── departments.py    # Department + TAT (hours) CRUD & /programs
    │       ├── notifications.py  # User notifications & mark-read endpoints
    │       ├── roles.py          # Read-only role lookups
    │       ├── settings.py       # Admin SLA/FRT/archive settings + manual maintenance trigger
    │       ├── statuses.py       # Read-only ticket status lookups
    │       ├── support_emails.py # Admin IMAP inbox CRUD + manual poll trigger
    │       ├── teams.py          # Course/Program (Team) CRUD & soft-deactivation
    │       ├── tickets.py        # Ticket CRUD, attachments, threads, routing, claiming, FRT
    │       └── users.py          # User/Agent CRUD, role changes, safe-remove, transfer, hard-delete
    ├── core/
    │   ├── auth.py               # JWT verification, get_current_user, RBAC role dependencies
    │   ├── config.py             # Pydantic BaseSettings loading backend/.env
    │   ├── rate_limit.py         # In-memory SlidingWindowRateLimiter for auth routes
    │   └── security.py           # bcrypt hashing, email-login JWT, password-reset JWT
    ├── db/
    │   ├── base.py               # Declarative Base = declarative_base()
    │   ├── base_class.py         # Empty file
    │   ├── session.py            # SQLAlchemy engine, SessionLocal, get_db(), transactional()
    │   └── models/
    │       ├── __init__.py       # Imports all 18 ORM models
    │       ├── ai_readiness.py   # Unused pgvector placeholder models (4 classes)
    │       ├── canned_response.py
    │       ├── category.py
    │       ├── department.py
    │       ├── notification.py
    │       ├── role.py
    │       ├── status.py
    │       ├── support_email_account.py
    │       ├── system_setting.py
    │       ├── team.py
    │       ├── thread.py
    │       ├── ticket.py
    │       ├── ticket_activity.py
    │       ├── user.py
    │       └── user_transfer_history.py
    ├── repositories/
    │   ├── category_repository.py
    │   ├── dashboard_repository.py
    │   ├── department_repository.py
    │   ├── role_repository.py
    │   ├── settings_repository.py # SystemSetting CRUD + startup DDL ensure_schema_ready()
    │   ├── status_repository.py
    │   ├── thread_repository.py
    │   ├── ticket_repository.py   # Largest module (~1780 lines): routing, SLA, archiving, queries
    │   └── user_repository.py     # User CRUD, safe removal, transfer, hard delete
    ├── schemas/
    │   ├── auth_schema.py
    │   ├── category_schema.py
    │   ├── dashboard_schema.py
    │   ├── department_schema.py
    │   ├── role_schema.py
    │   ├── settings_schema.py
    │   ├── status_schema.py
    │   ├── team_schema.py
    │   ├── thread_schema.py
    │   ├── ticket_schema.py
    │   └── user_schema.py
    ├── services/
    │   ├── email_service.py       # Outbound (SendGrid/FastMail) & inbound (IMAP/MS Graph)
    │   ├── email_templates.py     # HTML email builders + auto-login button helper
    │   └── s3_service.py          # Attachment validation, S3 storage, local disk fallback
    └── utils/                     # Empty directory
```

---

## 2. Responsibilities of Key Files, Classes & Functions

### Entry Point & Config
- **`app/main.py`**: Creates `FastAPI(title="Ticksy Enterprise Helpdesk API", version="3.0.0", lifespan=lifespan)`, registers global exception handlers (`IntegrityError`, `SQLAlchemyError`, `Exception`), configures `CORSMiddleware`, mounts `api_router`, and manages the 4 APScheduler background jobs inside `lifespan`.
- **`app/core/config.py`**: Defines `Settings(BaseSettings)` and instantiates `settings = Settings()`, reading environment variables from `backend/.env`.
- **`app/db/session.py`**: Configures SQLAlchemy `create_engine(settings.DATABASE_URL, pool_pre_ping=True, pool_size=20, max_overflow=20, pool_recycle=1800, pool_timeout=30)`, `SessionLocal`, `get_db()` FastAPI dependency, and `transactional(db)` context manager.

### Security & Rate Limiting
- **`app/core/auth.py`**: Defines `oauth2_scheme`, `get_current_user`, role predicate helpers (`is_admin`, `is_gm`, `is_dept_manager`, `is_watcher`, `is_global_viewer`, `can_reassign_cross_dept`), and FastAPI dependencies (`require_admin`, `deny_watcher`, `require_roles`, `get_current_agent`).
- **`app/core/security.py`**: Defines `pwd_context` (`bcrypt`), `verify_password`, `get_password_hash`, `create_email_login_token` (`sub="email_login"`), `create_password_reset_token` (`sub="password_reset"`, random `jti`), and `verify_password_reset_token`.
- **`app/core/rate_limit.py`**: Defines thread-safe `SlidingWindowRateLimiter` and two global instances: `login_rate_limiter` (20 req / 60s) and `reset_rate_limiter` (8 req / 60s).

### Repositories (Business Logic & SQLAlchemy Queries)
- **`app/repositories/ticket_repository.py`**: Handles ticket creation, Stage 1/2/3 routing (`route_ticket`, `resolve_ticket_directly`, `assign_ticket_to_agent`, `claim_ticket_for_agent`), paginated scoped queries (`get_filtered_tickets_paginated`, `get_tickets_by_agent_categories_paginated`, `_apply_scope_filter`, `_apply_common_filters`), SLA priority/overdue sync (`_effective_sla_limits`, `update_ticket_priority_by_frt`, `check_delayed_tickets`, `recalculate_active_tickets_sla`, `sync_active_tickets_sla_if_due`), and soft-archiving (`archive_resolved_tickets`).
- **`app/repositories/user_repository.py`**: Handles user creation with auto-generated passwords, role/department validation, `update_user_role`, `get_removal_impact`, `safe_remove_user`, `hard_delete_user`, `get_transfer_preview`, and `transfer_user`.
- **`app/repositories/dashboard_repository.py`**: Executes SQL `CASE`/`COUNT`/`AVG` aggregations for ticket counts, department/category/agent breakdowns, resolution time buckets, open-ticket FRT ageing, priority breakdown, and closure SLA health.
- **`app/repositories/settings_repository.py`**: Reads/updates singleton `SystemSetting(id=1)` and runs `ensure_schema_ready(db)` on startup to bootstrap missing tables/columns/indexes/roles.

### Services (External I/O)
- **`app/services/email_service.py`**: Singleton `email_service = EmailService()`. Handles outbound SendGrid v3 / FastMail emails, inbound IMAP (`_process_email_account` with `timeout=30`) and Microsoft Graph (`_poll_graph_mailbox`), email reply cleaning/threading (`ingest_parsed_email`), and PostgreSQL advisory lock `8842101`.
- **`app/services/email_templates.py`**: Pure HTML template generators escaping user values with `html.escape` and embedding `create_email_login_token` links via `generate_view_ticket_button`.
- **`app/services/s3_service.py`**: Singleton `s3_service = S3Service()`. Validates extension/count/size (`MAX_FILE_BYTES = 5 MB`, `MAX_FILES_PER_REQUEST = 5`), stores attachments in S3 (or `backend/uploads/` fallback), and serves bytes via `get_file_bytes`.
