# 01 — Project Overview

## 1. Purpose & Business Domain

**Ticksy** (`Ticksy Enterprise Helpdesk API`, `version="3.0.0"` in `backend/app/main.py`) is an internal helpdesk and ticket-routing platform built for Futurense.

It manages support requests arriving either:
- **Via the React web UI** (`POST /api/tickets/`), or
- **Automatically via email** from **IMAP mailboxes** (`SupportEmailAccount` + `.env` fallback) and **Microsoft 365 / Outlook via Microsoft Graph** (`EmailService.process_email_replies` in `backend/app/services/email_service.py`).

### Core Business Workflows Supported
1. **3-Stage Ticket Routing (`routing_stage`):**
   - `initial_triage`: Newly arrived email tickets or Stage-1 tickets handled by the **Initial Support Group** (`User.is_initial_agent == True`), **General Manager**, or **Admin**.
   - `departmental`: Routed to a target Department's unassigned queue (`Ticket.department_id` set, `Ticket.assigned_to = None`).
   - `assigned`: Assigned to a specific active Support Agent (`Ticket.assigned_to` set).
   - `resolved_initial`: Resolved directly in Stage 1 (`resolve_ticket_directly`) without assigning to a target department.
2. **Bidirectional Email Threading & Attachments:**
   - Outbound notifications (ticket creation, replies, reassignments, closures, SLA breaches) are sent via **SendGrid v3 HTTP API** or **FastMail SMTP** (`backend/app/services/email_service.py`).
   - Attachments are stored in **AWS S3** (or local `backend/uploads/` fallback when `AWS_ACCESS_KEY_ID` is unset or starts with `dev_mock`) via `S3Service` (`backend/app/services/s3_service.py`) and served through authenticated `GET /api/tickets/{ticket_id}/attachments/{folder}/{filename}`.
3. **Configurable SLA, FRT, Escalation & Soft-Archiving:**
   - Global thresholds stored in `system_settings` (`SystemSetting`) plus per-department `tat_hours` and per-category `tat_minutes`.
   - Background APScheduler jobs escalate ticket priority (`low -> medium -> high`), mark overdue tickets (`is_delayed = True`), alert Department Managers on breach, and soft-archive closed/resolved tickets (`is_archived = True`, never deleting records).
4. **Role-Based Access Control (RBAC):**
   - Roles seeded in `roles`: `admin`, `general-manager`, `department-manager`, `watcher`, and `agent` (plus legacy `candidate` / `department-supervisor` references in older checks).
5. **User Lifecycle & Transfers:**
   - Safe removal (`safe_remove_user`) with ticket reassignment or inline replacement creation, hard deletion (`hard_delete_user`), and cross-department user transfers logged in `user_transfer_history`.

---

## 2. Technology Stack

Verified from `backend/requirements.txt` and `backend/app/`:

| Layer | Technology / Library | Purpose in This Project |
| :--- | :--- | :--- |
| **Web Framework** | `fastapi==0.115.12` | REST API routing, dependency injection, OpenAPI `/docs` |
| **ASGI Server** | `uvicorn` (run via CLI) | Serves `app.main:app` on port `8000` |
| **ORM & Database** | `SQLAlchemy` + `psycopg2-binary==2.9.10` | Synchronous SQLAlchemy ORM against AWS RDS PostgreSQL |
| **Validation / Settings** | `pydantic==2.11.5`, `pydantic-settings==2.9.1` | Request/response schemas & `.env` loading (`app/core/config.py`) |
| **Authentication** | `python-jose==3.5.0`, `passlib==1.7.4`, `bcrypt==4.0.1` | HS256 JWT tokens + bcrypt password hashing |
| **Scheduling** | `APScheduler==3.10.4` | In-process `AsyncIOScheduler` for 2m/5m/60m background jobs |
| **HTTP / Email** | `httpx==0.28.1`, `fastapi-mail==1.4.1`, `imaplib` (stdlib) | SendGrid v3 API, Microsoft Graph API, SMTP fallback, IMAP polling |
| **Object Storage** | `boto3==1.39.3` | AWS S3 attachment uploads/downloads (`S3Service`) |

---

## 3. High-Level Architecture

The backend follows a **layered Router -> Repository / Service -> ORM** pattern (there is no separate `controllers/` layer; most business logic lives in `backend/app/repositories/` and `backend/app/services/`):

```mermaid
flowchart LR
    Client["React SPA (Nginx)"] -->|HTTPS /api/* + Bearer JWT| API["FastAPI Routers (app/api/endpoints/)"]
    API --> Auth["Auth & RBAC Guards (app/core/auth.py)"]
    API --> Repos["Repositories (app/repositories/)"]
    API --> Services["Services (email_service.py, s3_service.py)"]
    Scheduler["APScheduler (app/main.py lifespan)"] --> Repos
    Scheduler --> Services
    Repos --> DB["PostgreSQL (AWS RDS)"]
    Services --> DB
    Services --> S3["AWS S3 / Local uploads"]
    Services --> Mail["SendGrid / SMTP / IMAP / MS Graph"]
```

---

## 4. Implemented vs. Planned / Unused Functionality

To avoid confusion when exploring the repository, note what is **active** versus **placeholder / unused**:

| Item | Status | Evidence in Codebase |
| :--- | :--- | :--- |
| **14 Core ORM Models & 3 Auth/Email SQL Tables** | **Implemented & Active** | `roles`, `ticket_statuses`, `departments`, `teams`, `categories`, `users`, `tickets`, `ticket_threads`, `ticket_activity`, `notifications`, `canned_responses`, `system_settings`, `support_email_accounts`, `user_transfer_history`, `used_password_reset_tokens`, `processed_emails`, `graph_mailbox_checkpoints`. |
| **AI / RAG `pgvector` Tables (`ai_readiness.py`)** | **Planned / Unused** | `TicketEmbedding`, `KnowledgeDocument`, `KnowledgeDocumentChunk`, `KnowledgeEmbedding` in `app/db/models/ai_readiness.py` have zero references outside `app/db/models/` and `settings_repository.py`. |
| **Gemini AI & FAQ Excel Config** | **Planned / Unused** | `GEMINI_API_KEY` and `FAQ_EXCEL_PATH` (`backend/app/utils/Common Queries Data BSc.xlsx`) are declared in `app/core/config.py`, but `app/utils/` is empty and neither setting is used anywhere in `app/`. |
| **Alembic Migrations** | **Not Implemented** | `alembic==1.16.1` is in `requirements.txt`, but there is no `alembic.ini` or `alembic/` folder; schema evolution uses `settings_repository.ensure_schema_ready()` on startup. |
| **Issue Classification Endpoint** | **Stub / No-Op** | `PUT /api/tickets/{ticket_id}/issue-classification` calls `ticket_repository.update_ticket_issue_classification()`, which simply returns `get_ticket_by_id(ticket_id, db)`. |
| **Academic Affairs 120h SLA Bucket** | **Placeholder** | Returned as `0`s in `dashboard_repository.get_closure_sla_metrics()`. |
| **Docker / CI/CD Configs** | **Not identified in the codebase** | No `Dockerfile`, `docker-compose.yml`, `.github/workflows/`, or Nginx config files exist in the repository. |
