# 07 — Module-Wise Documentation

## 1. `app/core/` Modules

| Module | Responsibilities | Key Symbols | Interactions |
| :--- | :--- | :--- | :--- |
| `app/core/config.py` | Loads environment configuration from `backend/.env` into `Settings`. | `Settings`, `settings`, `SENDGRID_API_KEY` | Imported by almost every backend module (`session.py`, `auth.py`, `security.py`, `email_service.py`, `s3_service.py`, `main.py`). |
| `app/core/auth.py` | JWT Bearer token validation, active-user check, role helpers, and FastAPI permission dependencies. | `get_current_user`, `require_admin`, `deny_watcher`, `require_roles`, `is_global_viewer`, `can_reassign_cross_dept`, `is_dept_manager`, `is_admin`, `is_gm`, `is_watcher` | Reads `User` via `user_repository.get_user_by_email`; injected into all protected routers. |
| `app/core/security.py` | Password hashing (`bcrypt`), email auto-login JWTs (`sub="email_login"`), password reset JWTs (`sub="password_reset"`, `jti`). | `verify_password`, `get_password_hash`, `create_email_login_token`, `create_password_reset_token`, `verify_password_reset_token` | Used by `endpoints/auth.py`, `user_repository.py`, `email_templates.py`. |
| `app/core/rate_limit.py` | In-memory thread-safe sliding-window HTTP 429 rate limiter. | `SlidingWindowRateLimiter`, `login_rate_limiter` (20/60s), `reset_rate_limiter` (8/60s) | Used by `endpoints/auth.py`. |

---

## 2. `app/db/` Modules

| Module | Responsibilities | Key Symbols | Interactions |
| :--- | :--- | :--- | :--- |
| `app/db/base.py` | Defines SQLAlchemy `Base = declarative_base()`. | `Base` | Inherited by all models in `app/db/models/`. |
| `app/db/session.py` | Creates SQLAlchemy engine, connection pool, `SessionLocal`, `get_db()`, and `transactional()`. | `engine`, `SessionLocal`, `get_db`, `transactional` | Used by all endpoints (`Depends(get_db)`), `main.py`, `email_service.py`, and repositories. |
| `app/db/models/*.py` | ORM table definitions (14 active models + 4 unused AI models in `ai_readiness.py`). | `User`, `Ticket`, `Thread`, `Department`, `Team`, `Category`, `Role`, `Status`, `TicketActivity`, `Notification`, `CannedResponse`, `SystemSetting`, `SupportEmailAccount`, `UserTransferHistory` | Imported via `app/db/models/__init__.py` and queried by repositories. |

---

## 3. `app/repositories/` Modules

| Module | Responsibilities | Key Functions | Interactions |
| :--- | :--- | :--- | :--- |
| `ticket_repository.py` | Core ticketing CRUD, 3-stage routing, atomic claim, paginated scoped queries, FRT metrics, SLA recalculation, soft-archiving. | `create_ticket`, `route_ticket`, `resolve_ticket_directly`, `claim_ticket_for_agent`, `assign_ticket_to_agent`, `reopen_ticket`, `get_filtered_tickets_paginated`, `get_tickets_by_agent_categories_paginated`, `sync_active_tickets_sla_if_due`, `recalculate_active_tickets_sla`, `check_delayed_tickets`, `archive_resolved_tickets` | Reads `settings_repository`; calls `email_service` on SLA breach; serves `tickets.py`, `dashboard.py`, `settings.py`, `categories.py`, `departments.py`, `main.py`. |
| `user_repository.py` | User creation, credential generation, role changes, safe removal, hard delete, and dept/team transfers. | `create_user`, `update_user`, `update_user_role`, `get_removal_impact`, `safe_remove_user`, `hard_delete_user`, `get_transfer_preview`, `transfer_user` | Used by `endpoints/users.py`, `endpoints/auth.py`, `core/auth.py`. |
| `dashboard_repository.py` | SQL aggregations for ticket counts, department/category/agent breakdowns, FRT ageing, resolution time, priority, closure SLA. | `get_dashboard_ticket_counts`, `get_ticket_metrics`, `get_department_metrics`, `get_category_metrics`, `get_agent_metrics`, `get_resolution_time_metrics`, `get_open_ticket_ageing_metrics`, `get_priority_metrics`, `get_closure_sla_metrics` | Reads `settings_repository.get_settings`; serves `endpoints/dashboard.py`. |
| `settings_repository.py` | Startup DDL bootstrap (`ensure_schema_ready`) + singleton `SystemSetting(id=1)` CRUD. | `ensure_schema_ready`, `get_settings`, `update_settings` | Called by `main.py` lifespan, `endpoints/settings.py`, `ticket_repository.py`, `dashboard_repository.py`. |
| `thread_repository.py` | Ticket thread creation, listing, and attachment URL updates. | `create_thread`, `get_threads_by_ticket`, `get_thread_by_id`, `update_thread_attachments` | Used by `endpoints/tickets.py`. |
| `department_repository.py`, `category_repository.py`, `role_repository.py`, `status_repository.py` | Standard CRUD / read queries for lookup and org tables. | `create_department`, `get_departments`, `create_category`, `get_categories`, `get_all_roles`, `get_all_statuses` | Used by their matching routers and `ticket_repository.py`. |

---

## 4. `app/services/` Modules

| Module | Responsibilities | Key Classes / Functions | Interactions |
| :--- | :--- | :--- | :--- |
| `email_service.py` | Outbound notifications (SendGrid v3 HTTP / FastMail SMTP) & inbound email ingestion (IMAP + Microsoft Graph). | `EmailService`, `email_service`, `send_email`, `process_email_replies`, `ingest_parsed_email`, `_process_email_account`, `_poll_graph_mailbox` | Uses `email_templates`, `s3_service`, `settings_repository`, `ticket_repository`, `SessionLocal`. |
| `email_templates.py` | Escaped HTML email templates with auto-login view buttons. | `generate_view_ticket_button`, `get_ticket_creation_*`, `get_thread_reply_*`, `get_sla_breach_escalation_template`, `get_password_reset_template`, `get_new_user_credentials_template` | Uses `core/security.create_email_login_token` and `settings.API_URL`. |
| `s3_service.py` | File validation (size, count, extension), AWS S3 upload/download, and local `backend/uploads/` fallback. | `S3Service`, `s3_service`, `read_and_validate_files`, `upload_validated_files`, `upload_raw_bytes`, `get_file_bytes` | Uses `boto3`; called by `endpoints/tickets.py` and `email_service.py`. |
