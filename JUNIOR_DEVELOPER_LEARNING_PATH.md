# Junior Developer Learning Path — Ticksy Backend

Follow these 8 levels in order. Every file path, class, and function listed below exists in `D:\Tixxy\Internal-Ticksy\backend`.

---

## Level 1: Understand the Project Structure
- **What you need to understand:** How the backend separates HTTP routes (`app/api/endpoints/`), request/response contracts (`app/schemas/`), database tables (`app/db/models/`), business logic (`app/repositories/`), and external I/O (`app/services/`).
- **Files to read:** `README.md`, `backend/requirements.txt`, `backend/.env.example`, `backend/app/core/config.py`.
- **Functions/Classes to trace:** `Settings` in `app/core/config.py`.
- **Concepts to learn:** `pydantic-settings` `BaseSettings`, `.env` loading, layered FastAPI architecture (note: Ticksy puts business logic in `repositories/` + `services/`, not a separate `controllers/` layer).
- **Exercise:** List all required environment variables in `Settings` that do not have default values, and verify which unused placeholder settings exist (`GEMINI_API_KEY`, `FAQ_EXCEL_PATH`).

---

## Level 2: Understand FastAPI Application Initialization
- **What you need to understand:** How `app.main:app` boots, initializes the database schema, starts background schedulers, registers middleware/exception handlers, and mounts `/api` routers.
- **Files to read:** `backend/app/main.py`, `backend/app/api/endpoints/api_router.py`, `backend/app/repositories/settings_repository.py` (`ensure_schema_ready`).
- **Functions/Classes to trace:** `lifespan(app)`, `integrity_error_handler`, `sqlalchemy_error_handler`, `general_exception_handler`.
- **Concepts to learn:** FastAPI `lifespan` async context manager, `CORSMiddleware`, `APScheduler` `AsyncIOScheduler`, global exception handlers.
- **Exercise:** Trace what happens on startup if `settings_repository.ensure_schema_ready(init_db)` raises an exception, and explain why Uvicorn must run with `--workers 1`.

---

## Level 3: Understand Routers, Schemas, Services & Dependencies
- **What you need to understand:** How HTTP requests enter a router, get validated by Pydantic schemas, receive a DB session via `Depends(get_db)`, and return serialized responses.
- **Files to read:** `backend/app/db/session.py`, `backend/app/api/endpoints/departments.py`, `backend/app/schemas/department_schema.py`, `backend/app/repositories/department_repository.py`.
- **Functions/Classes to trace:** `get_db()`, `transactional(db)`, `get_departments()`, `create_department()`.
- **Concepts to learn:** FastAPI `Depends()`, Pydantic v2 `from_attributes = True`, `def` (threadpool) vs `async def` (event loop) route handlers.
- **Exercise:** Trace `POST /api/teams/` (`teams.py`) and explain why `DELETE /api/teams/{team_id}` sometimes soft-deactivates instead of hard-deleting.

---

## Level 4: Understand Database Models, Relationships & SQLAlchemy Operations
- **What you need to understand:** How tables relate to each other, which models are active vs unused placeholders, and how `ticket_repository.py` avoids N+1 queries with `joinedload` and batch caching.
- **Files to read:** `backend/app/db/models/__init__.py`, `ticket.py`, `user.py`, `thread.py`, `department.py`, `category.py`, `ai_readiness.py`.
- **Functions/Classes to trace:** `_base_ticket_query(db)`, `format_tickets_batch(tickets, db)`, `_apply_common_filters(...)`, `_apply_scope_filter(...)`.
- **Concepts to learn:** SQLAlchemy `joinedload`, `with_for_update()` row locking, partial unique indexes (`uq_tickets_email_message_id`), `JSON` columns, timezone-aware vs naive timestamps (`Ticket.created_at` vs `Thread.created_at`).
- **Exercise:** Trace `GET /api/tickets/paginated?status=breached&start_date=2026-12-04` from `tickets.py` through `_apply_common_filters` in `ticket_repository.py`.

---

## Level 5: Understand Authentication and Authorization
- **What you need to understand:** How login issues HS256 JWTs, how `get_current_user` validates active users on every request, how RBAC dependencies enforce role boundaries, and how password reset prevents token replay.
- **Files to read:** `backend/app/core/auth.py`, `backend/app/core/security.py`, `backend/app/core/rate_limit.py`, `backend/app/api/endpoints/auth.py`.
- **Functions/Classes to trace:** `get_current_user()`, `require_admin()`, `deny_watcher()`, `email_auto_login()`, `complete_password_reset()`, `SlidingWindowRateLimiter.check()`.
- **Concepts to learn:** OAuth2 Bearer JWTs, `bcrypt` hashing, token purpose (`sub`) separation (`email_login` vs `password_reset`), atomic SQL `ON CONFLICT DO NOTHING RETURNING jti`.
- **Exercise:** Explain how `_ensure_ticket_access`, `_ensure_resolver_access`, and `_ensure_reassign_scope` in `tickets.py` enforce different rules for `admin`, `general-manager`, `watcher`, `department-manager`, and `agent`.

---

## Level 6: Understand End-to-End Business Workflows
- **What you need to understand:** How a ticket moves through Stage 1 (`initial_triage`), Stage 2 (`departmental`), Stage 3 (`assigned`), closure/reopen, and soft-archiving, plus safe user removal and transfers.
- **Files to read:** `backend/app/api/endpoints/tickets.py`, `backend/app/repositories/ticket_repository.py`, `backend/app/repositories/user_repository.py`, `backend/app/repositories/dashboard_repository.py`.
- **Functions/Classes to trace:** `create_ticket()`, `route_ticket()`, `claim_ticket_for_agent()`, `resolve_ticket_directly()`, `reopen_ticket()`, `safe_remove_user()`, `transfer_user()`.
- **Concepts to learn:** Atomic row locking, audit trails (`TicketActivity`, `UserTransferHistory`), system `Thread` messages, SQL `CASE`/`SUM` dashboard aggregations.
- **Exercise:** Trace what happens to an agent's active tickets when an Admin runs `POST /api/users/{user_id}/transfer` to move that agent to a different department.

---

## Level 7: Understand Background Jobs & External Integrations
- **What you need to understand:** How SLA escalation, overdue detection, auto-archiving, outbound SendGrid/SMTP emails, inbound IMAP/Graph polling, and S3 attachments work.
- **Files to read:** `backend/app/services/email_service.py`, `backend/app/services/email_templates.py`, `backend/app/services/s3_service.py`.
- **Functions/Classes to trace:** `EmailService.send_email()`, `EmailService.process_email_replies()`, `EmailService._process_email_account()`, `EmailService._poll_graph_mailbox()`, `EmailService.ingest_parsed_email()`, `S3Service.upload_validated_files()`, `ticket_repository._effective_sla_limits()`.
- **Concepts to learn:** PostgreSQL advisory locks (`pg_try_advisory_lock`), `httpx.AsyncClient` timeouts, `imaplib` socket timeouts, MIME parsing, `boto3` S3 + local fallback.
- **Exercise:** Trace how `EmailService.ingest_parsed_email` decides whether an incoming email creates a new Stage-1 ticket or appends a reply to an existing ticket.

---

## Level 8: Understand Debugging, Testing & Deployment
- **What you need to understand:** How to run safe isolated tests, debug EC2 logs, run the clean-slate cutover script safely, and deploy without breaking single-worker schedulers or Nginx SPA routing.
- **Files to read:** `backend/tests/test_qa_comprehensive.py`, `backend/scripts/prepare_production_clean_slate.py`, `backend_documentation/11_DEPLOYMENT_AND_INFRASTRUCTURE.md`, `README.md`.
- **Functions/Classes to trace:** `clean_slate_reset()` in `prepare_production_clean_slate.py`.
- **Concepts to learn:** Why `test_qa_comprehensive.py` must NOT be run against a production `.env`, how to write isolated SQLite `StaticPool` tests, `uvicorn --workers 1`, and Nginx `try_files`.
- **Exercise:** Run `python scripts/prepare_production_clean_slate.py` (without `--execute`) against a local dev DB to inspect its dry-run report without modifying any rows.
