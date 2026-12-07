# 11 — Deployment & Infrastructure

## 1. Current Production Architecture (EC2 + RDS + S3)

- **Compute:** Single AWS EC2 Ubuntu instance running:
  - **Nginx** serving the React production bundle (`frontend/build/`) and reverse-proxying `/api/*` to Uvicorn (`127.0.0.1:8000`). *(Note: Nginx config files are managed directly on the EC2 server — not stored in this repository.)*
  - **Uvicorn** running `app.main:app` with **`--workers 1`** (`--host 0.0.0.0 --port 8000`). Running strictly 1 worker is required because APScheduler jobs (`priority_escalation_wrapper`, `delayed_tickets_wrapper`, `auto_archive_wrapper`) and `rate_limit.py` run in-process.
- **Database:** AWS RDS PostgreSQL (`DATABASE_URL` in `backend/.env`), SQLAlchemy pool configured in `app/db/session.py` (`pool_size=20`, `max_overflow=20`, `pool_pre_ping=True`, `pool_recycle=1800`, `pool_timeout=30`).
- **File Storage:** AWS S3 (`AWS_S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`), with local disk fallback (`backend/uploads/`).
- **Docker / CI/CD:** **Not identified in the codebase** (no `Dockerfile`, `docker-compose.yml`, or `.github/workflows/` exists in the repository).

---

## 2. Required Environment Variables (`backend/.env` / `backend/.env.example`)

All fields in `Settings` (`app/core/config.py`) without defaults **must** be present in `backend/.env`:

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Required | PostgreSQL connection string (`postgresql://user:pass@host:5432/db`) |
| `SECRET_KEY` | Required | HS256 JWT signing key (generate randomly in prod, e.g. `openssl rand -hex 32`) |
| `ALGORITHM` | Required | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Required | Session JWT lifetime in minutes (e.g. `1440`) |
| `BACKEND_CORS_ORIGINS` | Default `[]` | JSON list of allowed frontend origins |
| `API_URL` | Required | Base API URL used in outbound email auto-login links and attachment URLs |
| `FRONTEND_URL` | Required | Base frontend URL used for SSO/email-login redirects and welcome emails |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET` | Required | S3 credentials & bucket (`dev_mock*` enables local disk fallback) |
| `SENDGRID_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `EMAILS_FROM_EMAIL`, `EMAILS_FROM_NAME` | Optional/Defaults | Outbound SendGrid/SMTP settings |
| `IMAP_HOST`, `IMAP_PORT`, `IMAP_USER`, `IMAP_PASSWORD` | Optional | Optional `.env`-configured IMAP inbox (in addition to DB `SupportEmailAccount` rows) |
| `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `GRAPH_MAILBOX_EMAIL` | Optional | Microsoft Graph M365 inbox polling |
| `MOODLE_SECRET_KEY`, `MOODLE_ISSUER` | Required in `Settings` | Moodle SSO (`mock_*` disables `/moodle/sso` with `503`) |
| `GEMINI_API_KEY` | Required in `Settings` | Placeholder unused setting (can be `mock_gemini_api_key`) |

---

## 3. Production Clean-Slate Cutover Script (`backend/scripts/prepare_production_clean_slate.py`)

Before go-live, `prepare_production_clean_slate.py` can wipe QA/test tickets, threads, activities, notifications, categories, teams, departments, and non-admin users while preserving `roles`, `ticket_statuses`, `system_settings`, and the designated active Admin account:
- Dry-run preview: `python scripts/prepare_production_clean_slate.py`
- Execute wipe: `python scripts/prepare_production_clean_slate.py --execute --confirm-wipe --admin-email <admin-email>`
