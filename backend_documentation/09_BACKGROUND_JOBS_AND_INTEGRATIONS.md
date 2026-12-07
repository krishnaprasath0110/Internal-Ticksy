# 09 — Background Jobs & External Integrations

## 1. Scheduled Background Jobs (`app/main.py`)

`AsyncIOScheduler` runs in-process inside FastAPI's `lifespan` using `ThreadPoolExecutor(max_workers=2)`:

| Job ID / Wrapper | Interval | Function Executed | Distributed Lock? |
| :--- | :--- | :--- | :--- |
| `process_emails_wrapper` | Every **2 minutes** (`EMAIL_PROCESSING_INTERVAL = 2`) | `email_service.process_email_replies(background_tasks=None)` | Yes — PostgreSQL `pg_try_advisory_lock(8842101)` |
| `priority_escalation_wrapper` | Every **5 minutes** | `ticket_repository.update_ticket_priority_by_frt(db)` | No (requires `--workers 1` in production) |
| `delayed_tickets_wrapper` | Every **5 minutes** | `update_ticket_priority_by_frt(db)` + `await check_delayed_tickets(db)` | No (requires `--workers 1` in production) |
| `auto_archive_wrapper` | Every **60 minutes** | `ticket_repository.archive_resolved_tickets(db)` | No (requires `--workers 1` in production) |

Additionally, `FastAPI BackgroundTasks` is used on HTTP routes (`auth.py`, `users.py`, `tickets.py`) to dispatch outbound emails asynchronously after returning the HTTP response.

---

## 2. External Service Integrations

### A. Outbound Email: SendGrid v3 API & FastMail SMTP (`app/services/email_service.py`)
- **Primary path:** When `settings.SMTP_HOST == "smtp.sendgrid.net"` and `settings.SENDGRID_API_KEY` is non-empty, `EmailService.send_email` sends a JSON POST to `https://api.sendgrid.com/v3/mail/send` via `httpx.AsyncClient(timeout=20.0)` with `Authorization: Bearer <SENDGRID_API_KEY>`, custom `In-Reply-To`/`References` headers, and base64-encoded attachments.
- **Fallback path:** Otherwise uses `fastapi_mail.FastMail` with `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SENDGRID_API_KEY` as `MAIL_PASSWORD`.
- **Failure handling:** `send_email` catches all exceptions, logs stack traces via `logger.exception`, and returns `False` so ticket creation/replies never crash due to mail outages.

### B. Inbound Email: IMAP (`imaplib`) & Microsoft Graph API (`app/services/email_service.py`)
- **IMAP Polling (`_process_email_account`):**
  - Polls every active `SupportEmailAccount` (skipping empty/`mock_` passwords) plus `.env` `IMAP_USER`/`IMAP_PASSWORD` if configured.
  - Opens `imaplib.IMAP4_SSL(host, port, timeout=30)` (or `IMAP4(..., timeout=30)`).
  - Searches `INBOX` for `(UNSEEN SINCE <30m ago>)`, parses MIME parts/attachments, ingests via `ingest_parsed_email`, and marks processed messages `\Seen`.
  - `finally:` updates `SupportEmailAccount.last_checked_at`, closes `INBOX`, and calls `logout()` / `shutdown()`.
- **Microsoft Graph Polling (`_poll_graph_mailbox`):**
  - Activated when `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, and `GRAPH_MAILBOX_EMAIL` are set.
  - Fetches OAuth2 `client_credentials` token from `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token` (`timeout=20.0`).
  - Queries `https://graph.microsoft.com/v1.0/users/{mailbox}/mailFolders/inbox/messages` (`timeout=30.0`, max 10 pages of 50) using `graph_mailbox_checkpoints` (5-minute overlap window) and `processed_emails` deduplication.

### C. AWS S3 Object Storage (`app/services/s3_service.py`)
- Uses `boto3.client('s3', region_name=settings.AWS_REGION)` when `AWS_ACCESS_KEY_ID` is present and not `dev_mock*`.
- Stores attachments under `tickets/{ticket_id}/{folder}/{uuid}{ext}` (`folder` in `{"new", "thread"}`).
- Falls back to local disk `backend/uploads/tickets/{ticket_id}/{folder}/` if `use_local_fallback` is `True` or if `(ClientError, BotoCoreError)` occurs.

### D. Moodle SSO (`app/api/endpoints/auth.py`)
- Optional GET `/api/auth/moodle/sso?token=...`; disabled with HTTP `503` if `MOODLE_SECRET_KEY` is unset or `mock_*`.

### E. AI / Gemini / RAG (`app/core/config.py`, `app/db/models/ai_readiness.py`)
- **Planned / Unused:** `GEMINI_API_KEY` and `FAQ_EXCEL_PATH` exist in `Settings`, and 4 `pgvector` tables exist in `ai_readiness.py`, but **no active AI/RAG integration is wired in the codebase**.
