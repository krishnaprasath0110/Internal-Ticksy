# 06 — Business Logic & Data Flows

## 1. End-to-End Ticket Creation (Web UI)

1. Client submits `multipart/form-data` to `POST /api/tickets/` (`tickets.py:create_ticket`).
2. `deny_watcher` rejects Watchers (`403`); endpoint also rejects `general-manager` (`403`).
3. `s3_service.read_and_validate_files(attachments)` validates max 5 files, max 5 MB each, and allowed extensions (`s3_service.py`), reading bytes into memory.
4. `run_in_threadpool(ticket_repository.create_ticket, ...)` inserts the `Ticket`:
   - If `department_id` is omitted (default for intake): `routing_stage = "initial_triage"`, `assigned_to = None`.
   - If `department_id` is provided: validates `Department` (and optional `Team`) and sets `routing_stage = "departmental"`.
   - Inserts `TicketActivity(action="TICKET_CREATED")` and `Notification` rows for Initial Support Group agents (or target department resolvers).
5. `s3_service.upload_validated_files(...)` stores bytes in S3 (or `backend/uploads/tickets/{id}/new/`) and `ticket_repository.update_ticket_attachments(...)` persists attachment URLs.
6. If `routing_stage == "initial_triage"` and `SystemSetting.notify_initial_agents_email` is `True`, queues emails to Initial Support Group agents via `BackgroundTasks`. Otherwise `_queue_assignment_emails` notifies target department resolvers.

```mermaid
sequenceDiagram
    participant UI as React Client
    participant EP as tickets.py create_ticket
    participant S3 as s3_service
    participant Repo as ticket_repository
    participant DB as PostgreSQL
    participant Mail as email_service (BackgroundTasks)

    UI->>EP: POST /api/tickets/ (multipart)
    EP->>S3: read_and_validate_files()
    EP->>Repo: create_ticket() via threadpool
    Repo->>DB: INSERT tickets + ticket_activity + notifications
    DB-->>Repo: Created Ticket
    EP->>S3: upload_validated_files()
    EP->>Repo: update_ticket_attachments()
    EP->>Mail: queue notification emails (if enabled)
    EP-->>UI: 201 TicketCreateResponse {id}
```

---

## 2. Three-Stage Ticket Routing & Claiming

1. **Stage 1 (`initial_triage`):** Initial Support Group (`is_initial_agent=True`), GM, or Admin can:
   - **Resolve directly** via `POST /api/tickets/{id}/resolve` -> sets `status` to `resolved` (or `closed`), `routing_stage = "resolved_initial"` if no department, logs system `Thread` & `TicketActivity`, emails requester.
   - **Self-claim** via `POST /api/tickets/{id}/claim` -> `ticket_repository.claim_ticket_for_agent` locks row with `SELECT ... FOR UPDATE` (`with_for_update()`), prevents concurrent double-claims (`409`), sets `assigned_to = actor.id` and `routing_stage = "assigned"`.
   - **Route to Department / Agent** via `PUT /api/tickets/{id}/route` -> `ticket_repository.route_ticket` validates `department_id`, optional `team_id`, optional `category_id` (must belong to `department_id`), and optional `agent_id`:
     - With `agent_id`: `routing_stage = "assigned"`, `assigned_to = agent_id`.
     - Without `agent_id`: `routing_stage = "departmental"`, `assigned_to = None` (Department Queue).
     - Clears stale `category_id` from a previous department if moving departments without picking a new category.
     - Unarchives (`is_archived = False`) and optionally reopens closed tickets (`reopen=True`).
     - Appends system `Thread`, `TicketActivity`, `Notification`, and queues assignment emails.

---

## 3. SLA Progression, Overdue Detection & Auto-Archiving

### Effective SLA Thresholds (`_effective_sla_limits` in `ticket_repository.py`)
1. If ticket's `Department.tat_hours > 0`:
   - `medium_hours = tat_hours`
   - `high_hours = 2 * tat_hours`
   - `overdue_hours = 2 * tat_hours`
2. Otherwise uses global `SystemSetting`:
   - `medium_hours = sla_low_max_hours` (default `20h`)
   - `high_hours = sla_medium_max_hours` (default `45h`)
   - `overdue_hours = sla_high_max_hours` (default `70h`)
3. If ticket's `Category.tat_minutes` converts to hours `< overdue_hours`:
   - Tightens `overdue_hours = cat_tat_hours`, `medium_hours = min(medium_hours, 0.5 * cat_tat_hours)`, `high_hours = min(high_hours, 0.85 * cat_tat_hours)`.

### When SLA Sync Runs
- **On Read (Throttled 15s):** `GET /api/tickets/`, `GET /api/tickets/paginated`, and `GET /api/dashboard/ticket-counts` call `await sync_active_tickets_sla_if_due(db)`.
- **On Schedule:** APScheduler runs `update_ticket_priority_by_frt` and `check_delayed_tickets` every 5 minutes.
- **Immediately on Settings/TAT Edit:** `PUT /api/settings/`, `PUT /api/departments/{id}`, and `PUT /api/categories/{id}` call `await recalculate_active_tickets_sla(db, ...)`.

### Overdue Breach & Soft-Archiving
- When `age_hours > overdue_hours` on an `open`/`in-progress` ticket: sets `is_delayed = True`, upgrades `priority = "high"`, and if `auto_escalate_overbreached` is `True` and `sla_breach_notified_at is None` and `ticket.department_id` is set, emails all active `department-manager` users in that department and sets `sla_breach_notified_at`.
- **Auto-Archive (`archive_resolved_tickets`, every 60m):** When `auto_archive_enabled == True`, closed/resolved tickets older than `auto_archive_after_hours` (using `coalesce(closed_at, updated_at)`) are marked `is_archived = True`, `archived_at = now`. Records are never deleted and remain viewable under `scope="archived"` for Admin, GM, Watcher, and Department Managers (own department only).

---

## 4. Inbound Email Ingestion (`EmailService.process_email_replies`)

1. Acquires PostgreSQL advisory lock `8842101` (`pg_try_advisory_lock`) on a dedicated `SessionLocal()` so concurrent runs skip cleanly.
2. Polls active `SupportEmailAccount` rows (IMAP) + `.env` `IMAP_USER` (if configured) + Microsoft Graph mailbox (if `AZURE_*` & `GRAPH_MAILBOX_EMAIL` are set).
3. `ingest_parsed_email` checks `_find_reply_ticket` (subject `[Ticket #id]`, `email_conversation_id`, or `In-Reply-To`/`References` matching `Ticket.email_message_id`):
   - **Reply found:** Appends a `Thread(user_id=None)`, uploads attachments (`folder="thread"`), reopens closed/archived tickets to `in-progress`/`open`, logs `EMAIL_REPLY_RECEIVED`, and notifies assignee/department resolvers.
   - **New ticket:** Creates `Ticket(routing_stage="initial_triage", priority="low")`, deduplicated by `email_message_id` + partial unique index `IntegrityError` handling, uploads attachments (`folder="new"`), and notifies Initial Support Group agents.
