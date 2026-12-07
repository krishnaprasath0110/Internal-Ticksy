# 04 — Database Architecture

The application uses **AWS RDS PostgreSQL** via synchronous **SQLAlchemy ORM** (`app/db/models/`) plus **3 raw-SQL operational tables** bootstrapped in `app/repositories/settings_repository.py`.

---

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    roles ||--o{ users : "assigned to"
    departments ||--o{ users : "contains"
    departments ||--o{ teams : "has"
    departments ||--o{ categories : "owns"
    departments ||--o{ tickets : "routed to"
    departments ||--o{ canned_responses : "scoped to"
    teams ||--o{ users : "groups"
    teams ||--o{ tickets : "tracks"
    categories ||--o{ tickets : "classifies"
    ticket_statuses ||--o{ tickets : "tracks state"
    support_email_accounts ||--o{ tickets : "ingested from"
    users ||--o{ tickets : "created_by / assigned_to / closed_by"
    users ||--o{ ticket_threads : "authors"
    users ||--o{ ticket_activity : "performs"
    users ||--o{ notifications : "receives"
    users ||--o{ canned_responses : "creates"
    users ||--o{ user_transfer_history : "transferred / actor"
    tickets ||--o{ ticket_threads : "has replies"
    tickets ||--o{ ticket_activity : "audits"
    tickets ||--o{ notifications : "triggers"
```

---

## 2. Active ORM Tables (`app/db/models/`)

### `roles` (`Role` — `app/db/models/role.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `name` | `String` | NOT NULL, UNIQUE | `admin`, `general-manager`, `department-manager`, `watcher`, `agent` |
| `description` | `String` | Nullable | Human-readable label |

### `ticket_statuses` (`Status` — `app/db/models/status.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `name` | `String` | NOT NULL, UNIQUE | `open`, `in-progress`, `resolved`, `closed`, `not-applicable` |
| `description` | `String` | Nullable | Display label |

### `departments` (`Department` — `app/db/models/department.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `name` | `String` | NOT NULL, UNIQUE | |
| `code` | `String` | NOT NULL, UNIQUE | Auto-generated in `department_repository` if omitted |
| `description` | `String` | Nullable | |
| `tat_hours` | `Float` | Nullable | Optional department TAT override (hours) |
| `is_active` | `Boolean` | Default `True` | |
| `created_at` | `DateTime(tz=True)` | `func.now()` | |
| `updated_at` | `DateTime(tz=True)` | `func.now()`, `onupdate` | |

### `teams` (`Team` — `app/db/models/team.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `name` | `String(120)` | NOT NULL | Represents Course / Program |
| `description` | `String` | Nullable | |
| `department_id` | `Integer` | FK `departments.id` (`ON DELETE CASCADE`), NOT NULL, index | `uq_teams_dept_name(department_id, name)` |
| `is_active` | `Boolean` | NOT NULL, default `True` | |
| `created_at` | `DateTime(tz=True)` | `func.now()` | |

### `categories` (`Category` — `app/db/models/category.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `name` | `String` | NOT NULL | |
| `description` | `String` | Nullable | |
| `department_id` | `Integer` | FK `departments.id`, NOT NULL | |
| `tat_minutes` | `Integer` | NOT NULL, default `1440` | Stricter TAT override when `<` dept/global limit |
| `is_active` | `Boolean` | Default `True` | |
| `created_at` | `DateTime(tz=True)` | `func.now()` | |

### `users` (`User` — `app/db/models/user.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `name` | `String` | NOT NULL | |
| `email` | `String` | NOT NULL, UNIQUE, index | |
| `password` | `String` | NOT NULL | bcrypt hash |
| `role_id` | `Integer` | FK `roles.id`, NOT NULL | |
| `department_id` | `Integer` | FK `departments.id`, Nullable | |
| `team_id` | `Integer` | FK `teams.id`, Nullable | DDL sets `ON DELETE SET NULL` + `idx_users_team` |
| `is_active` | `Boolean` | Default `True` | Checked on login & `get_current_user` |
| `is_initial_agent` | `Boolean` | NOT NULL, default `False` | Stage-1 Initial Support Group flag (`idx_users_initial`) |
| `is_delegated_admin` | `Boolean` | NOT NULL, default `False` | Legacy column |
| `created_at` | `DateTime(tz=True)` | `func.now()` | |
| `updated_at` | `DateTime(tz=True)` | `func.now()`, `onupdate` | |

### `tickets` (`Ticket` — `app/db/models/ticket.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `title` | `String` | NOT NULL, index | |
| `description` | `String` | NOT NULL | |
| `attachments` | `JSON` | Nullable, default `list` | List of attachment API URLs |
| `created_by` | `Integer` | FK `users.id`, Nullable | `None` for external email senders |
| `assigned_to` | `Integer` | FK `users.id`, Nullable | `idx_tickets_assigned_to` |
| `closed_by` | `Integer` | FK `users.id`, Nullable | |
| `department_id` | `Integer` | FK `departments.id`, Nullable | `idx_tickets_department_id` |
| `team_id` | `Integer` | FK `teams.id`, Nullable | `idx_tickets_team` |
| `category_id` | `Integer` | FK `categories.id`, Nullable | |
| `status_id` | `Integer` | FK `ticket_statuses.id`, NOT NULL, default `1` | `idx_tickets_status_id` |
| `priority` | `String(20)` | Default `'low'` | `'low'`, `'medium'`, `'high'` |
| `routing_stage` | `String(30)` | NOT NULL, default `'initial_triage'`, index | `'initial_triage'`, `'departmental'`, `'assigned'`, `'resolved_initial'` |
| `source_email_account_id` | `Integer` | FK `support_email_accounts.id` (`ON DELETE SET NULL`), Nullable | |
| `sender_email` | `String(255)` | Nullable, index | `idx_tickets_sender_email` |
| `sender_name` | `String(255)` | Nullable | |
| `email_message_id` | `String(512)` | Nullable, index | Partial unique index `WHERE email_message_id IS NOT NULL` |
| `email_conversation_id` | `String(512)` | Nullable, index | `idx_tickets_email_conversation_id` |
| `email_references` | `Text` | Nullable | |
| `email_received_at` | `DateTime(tz=True)` | Nullable | |
| `is_delayed` | `Boolean` | Default `False` | `True` when SLA overdue |
| `sla_breach_notified_at` | `DateTime(tz=True)` | Nullable | Prevents duplicate breach emails |
| `is_archived` | `Boolean` | NOT NULL, default `False` | `idx_tickets_archived` |
| `ai_predicted_priority` | `String(20)` | Nullable | Unused AI field |
| `ai_sentiment` | `String(30)` | Nullable | Unused AI field |
| `created_at` | `DateTime(tz=True)` | NOT NULL, `func.now()` | `idx_tickets_created_at_desc` |
| `updated_at` | `DateTime(tz=True)` | NOT NULL, `func.now()`, `onupdate` | |
| `closed_at` | `DateTime(tz=True)` | Nullable | |
| `archived_at` | `DateTime(tz=True)` | Nullable | |

### `ticket_threads` (`Thread` — `app/db/models/thread.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index | |
| `ticket_id` | `Integer` | FK `tickets.id`, NOT NULL | |
| `user_id` | `Integer` | FK `users.id`, Nullable | `None` for external email replies |
| `message` | `String` | NOT NULL | |
| `attachments` | `JSON` | Nullable, default `list` | |
| `is_system` | `Boolean` | NOT NULL, default `False` | `True` for routing/status/reopen audit posts |
| `created_at` | `DateTime` | `func.now()` | Note: timezone-naive `DateTime` |

### `ticket_activity` (`TicketActivity` — `app/db/models/ticket_activity.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `ticket_id` | `Integer` | FK `tickets.id` (`ON DELETE CASCADE`), NOT NULL, index | |
| `user_id` | `Integer` | FK `users.id` (`ON DELETE SET NULL`), Nullable | |
| `action` | `String(50)` | NOT NULL | e.g., `ROUTED_TO_AGENT`, `STATUS_CHANGED`, `ARCHIVED` |
| `old_value` | `Text` | Nullable | |
| `new_value` | `Text` | Nullable | |
| `created_at` | `DateTime(tz=True)` | NOT NULL, `func.now()` | |

### `notifications` (`Notification` — `app/db/models/notification.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `user_id` | `Integer` | FK `users.id` (`ON DELETE CASCADE`), NOT NULL, index | |
| `ticket_id` | `Integer` | FK `tickets.id` (`ON DELETE CASCADE`), Nullable | |
| `title` | `String(200)` | NOT NULL | |
| `message` | `Text` | NOT NULL | |
| `is_read` | `Boolean` | NOT NULL, default `False` | |
| `created_at` | `DateTime(tz=True)` | NOT NULL, `func.now()` | |

### `canned_responses` (`CannedResponse` — `app/db/models/canned_response.py`)
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | PK, index, autoincrement | |
| `department_id` | `Integer` | FK `departments.id` (`ON DELETE CASCADE`), Nullable | `None` = global template |
| `created_by` | `Integer` | FK `users.id` (`ON DELETE RESTRICT`), NOT NULL | |
| `title` | `String(150)` | NOT NULL | |
| `content` | `Text` | NOT NULL | |
| `created_at` | `DateTime(tz=True)` | NOT NULL, `func.now()` | |

### `system_settings` (`SystemSetting` — `app/db/models/system_setting.py`)
Singleton row (`id = 1`): `frt_low_max_hours` (12), `frt_medium_max_hours` (20), `frt_high_max_hours` (24), `sla_low_max_hours` (20), `sla_medium_max_hours` (45), `sla_high_max_hours` (70), `auto_escalate_priority` (True), `auto_escalate_overbreached` (True), `auto_archive_enabled` (False), `auto_archive_after_hours` (168), `notify_initial_agents_email` (False), `updated_at`.

### `support_email_accounts` (`SupportEmailAccount` — `app/db/models/support_email_account.py`)
`id` (PK), `email_address` (UNIQUE, index), `display_name`, `imap_host`, `imap_port` (993), `imap_username`, `imap_password` (`String(512)`), `use_ssl` (True), `is_active` (True), `last_checked_at`, `created_at`, `updated_at`.

### `user_transfer_history` (`UserTransferHistory` — `app/db/models/user_transfer_history.py`)
`id` (PK), `user_id` (FK `users.id` CASCADE, index), `actor_id` (FK `users.id` SET NULL), `old_department_id`, `new_department_id`, `old_team_id`, `new_team_id`, `reassigned_ticket_count` (0), `reason` (Text), `created_at`.

---

## 3. Raw SQL Tables (No ORM Model — `settings_repository.py`)

| Table | Columns | Purpose |
| :--- | :--- | :--- |
| `used_password_reset_tokens` | `jti` (`VARCHAR(128) PK`), `used_at` (`TIMESTAMPTZ`) | Atomic single-use password reset enforcement (`auth.py`) |
| `processed_emails` | `id` (`SERIAL PK`), `mailbox` (`VARCHAR(255)`), `message_id` (`VARCHAR(512) UNIQUE`), `received_at`, `created_at` | Graph mailbox message deduplication (`email_service.py`) |
| `graph_mailbox_checkpoints` | `mailbox` (`VARCHAR(255) PK`), `last_received_at` (`TIMESTAMPTZ`), `updated_at` | Graph incremental polling watermark (`email_service.py`) |

---

## 4. Unused / Placeholder AI Tables (`app/db/models/ai_readiness.py`)

Created as placeholder schema for future `pgvector` RAG support (0 active runtime reads/writes):
- `ticket_embeddings` (`TicketEmbedding`)
- `knowledge_documents` (`KnowledgeDocument`)
- `knowledge_document_chunks` (`KnowledgeDocumentChunk`)
- `knowledge_embeddings` (`KnowledgeEmbedding`)
