# 09 — Background Job Execution Flow

```mermaid
flowchart TD
    Sched["AsyncIOScheduler (app/main.py, ThreadPoolExecutor max_workers=2)"] --> J1["Every 2m: process_emails_wrapper"]
    Sched --> J2["Every 5m: priority_escalation_wrapper"]
    Sched --> J3["Every 5m: delayed_tickets_wrapper"]
    Sched --> J4["Every 60m: auto_archive_wrapper"]

    J1 --> Lock{"pg_try_advisory_lock(8842101)?"}
    Lock -->|Locked elsewhere| Skip["Skip poll run"]
    Lock -->|Acquired| Poll["Poll SupportEmailAccounts (IMAP) + .env IMAP + MS Graph"]
    Poll --> Ingest["ingest_parsed_email() -> New Ticket or Thread Reply"]
    Ingest --> Unlock["pg_advisory_unlock(8842101)"]

    J2 --> FRT["update_ticket_priority_by_frt(): Low -> Medium -> High"]
    J3 --> FRT2["update_ticket_priority_by_frt()"]
    J3 --> Breach["check_delayed_tickets(): Mark is_delayed=True + Notify Dept Managers"]
    J4 --> Archive["archive_resolved_tickets(): Set is_archived=True if auto_archive_enabled"]
```
