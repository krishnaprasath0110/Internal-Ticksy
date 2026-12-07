# 13 — Final Architecture Review (Phase 5)

## 1. Module Coverage Verification

All active and placeholder modules under `backend/` have been inventoried and documented across `backend_documentation/01`–`12` and `diagrams/01`–`10`:
- **Core (`app/core/`):** `config.py`, `auth.py`, `security.py`, `rate_limit.py`
- **Database (`app/db/`):** `base.py`, `session.py`, all 14 active ORM models + 4 unused models in `ai_readiness.py` + 3 raw-SQL operational tables
- **Endpoints (`app/api/endpoints/`):** `api_router.py` and all 13 routers (`auth`, `users`, `tickets`, `statuses`, `roles`, `categories`, `departments`, `teams`, `dashboard`, `notifications`, `canned_responses`, `settings`, `support_emails`)
- **Repositories (`app/repositories/`):** all 9 repository files
- **Services (`app/services/`):** `email_service.py`, `email_templates.py`, `s3_service.py`
- **Scripts & Tests:** `prepare_production_clean_slate.py`, `test_qa_comprehensive.py`

---

## 2. Unused, Placeholder & Stub Areas

1. **AI / RAG `pgvector` Schema (`app/db/models/ai_readiness.py`):** 4 models (`TicketEmbedding`, `KnowledgeDocument`, `KnowledgeDocumentChunk`, `KnowledgeEmbedding`) and `Ticket.ai_predicted_priority` / `ai_sentiment` are unpopulated and unused at runtime.
2. **Unused Config Fields (`app/core/config.py`):** `GEMINI_API_KEY` and `FAQ_EXCEL_PATH` (`app/utils/Common Queries Data BSc.xlsx`) are declared in `Settings`, while `app/utils/` is empty.
3. **Stub Endpoint:** `PUT /api/tickets/{ticket_id}/issue-classification` -> `ticket_repository.update_ticket_issue_classification()` is a no-op stub returning `get_ticket_by_id`.
4. **Dashboard Placeholder:** `academic_affairs_120h` in `dashboard_repository.get_closure_sla_metrics()` is hardcoded to zeros.
5. **Empty / Stale Files:** `app/db/base_class.py` is empty; `backend/app/services/__pycache__/` contains stale `.pyc` bytecode from deleted modules (`auto_response_service`, `chromadb_service`).

---

## 3. Circular Dependencies & Tightly Coupled Modules

- **`email_service.py` <-> `ticket_repository.py`:** `ticket_repository.py` (`_notify_sla_breach_managers`) calls `email_service`, while `email_service.py` (`ingest_parsed_email`) imports `ticket_repository` helpers (`get_initial_group_agents`, `get_department_resolvers`, `_log_activity`, `_create_notification`) lazily inside methods to avoid import-time cycles.
- **`settings_repository.ensure_schema_ready()` Coupling:** Mixes `CREATE EXTENSION IF NOT EXISTS vector;` with core table/column/index DDL in a single transaction, and duplicates index/DDL management instead of using Alembic migrations.
- **Large Monolithic Modules:** `ticket_repository.py` (~1,780 lines) and `email_service.py` (~1,450 lines) each combine multiple responsibilities (CRUD, routing, SLA math, metrics, and archiving in `ticket_repository.py`; outbound mail, IMAP, Graph, and MIME parsing in `email_service.py`).

---

## 4. Architectural Risks Identified (Read-Only Observations)

1. **Blocking Sync I/O inside `async def` Routes:** `poll_support_emails_now` (`support_emails.py`), `get_my_tickets`, `get_tickets_paginated` (`tickets.py`), `get_dashboard_ticket_counts` (`dashboard.py`), and `sync_active_tickets_sla_if_due` (`ticket_repository.py`) run synchronous SQLAlchemy/IMAP calls on the FastAPI event loop.
2. **Multi-Worker Scheduler Duplication:** Only `process_email_replies` uses a PostgreSQL advisory lock (`8842101`); the 3 SLA/archive cron jobs and `rate_limit.py` are in-process only, requiring `--workers 1`.
3. **Reply Deduplication in Email Polling:** `ingest_parsed_email` commits `Thread` replies before marking IMAP `\Seen` or Graph `processed_emails`, and does not deduplicate reply `Message-ID`s.
4. **S3 Silent Local Fallback:** `S3Service` disables S3 if `AWS_ACCESS_KEY_ID` is empty (preventing EC2 IAM Instance Role auth) and silently writes to ephemeral local `backend/uploads/` on S3 errors.
5. **`is_initial_agent=True` Scope:** Grants cross-department visibility/mutation across ticket & dashboard endpoints unless explicitly restricted (as done for `scope="archived"`).

---

## 5. Workflows Requiring Careful Manual Investigation Before Modifying

1. `ticket_repository._effective_sla_limits()` & `sync_active_tickets_sla_if_due()` (interaction between Department `tat_hours`, Category `tat_minutes`, global `SystemSetting`, and manager breach emails).
2. `email_service.ingest_parsed_email()` & `_find_reply_ticket()` (subject `[Ticket #id]` matching, `In-Reply-To` / `email_conversation_id`, and attachment extraction).
3. `user_repository.safe_remove_user()` & `transfer_user()` (ticket reassignment rules and sole-department-manager guards).

---

## 6. Prioritized Reading Order for a New Developer

1. `README.md` + `backend/.env.example` + `backend/app/core/config.py`
2. `backend/app/main.py` + `backend/app/api/endpoints/api_router.py`
3. `backend/app/db/session.py` + `backend/app/db/models/__init__.py` (`ticket.py`, `user.py`, `thread.py`)
4. `backend/app/core/auth.py` + `backend/app/core/security.py` + `backend/app/api/endpoints/auth.py`
5. `backend/app/api/endpoints/tickets.py` + `backend/app/repositories/ticket_repository.py`
6. `backend/app/services/email_service.py` + `backend/app/services/s3_service.py`
7. `backend/app/api/endpoints/dashboard.py` + `backend/app/repositories/dashboard_repository.py`
8. `backend/app/api/endpoints/users.py` + `backend/app/repositories/user_repository.py`
