from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.db.models.system_setting import SystemSetting
from app.db.session import transactional
from app.schemas.settings_schema import SystemSettingsUpdate


def ensure_schema_ready(db: Session) -> None:
    """Idempotently ensure enterprise RBAC, multi-inbox email, safe transfers, and pgvector AI tables exist."""
    db.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))

    # Core enterprise roles (retained cleanly alongside existing IDs)
    for role_name, role_desc in [
        ("admin", "System Administrator with full organizational and platform authority"),
        ("general-manager", "General Manager with global monitoring and cross-department reassignment"),
        ("department-manager", "Department Manager managing tickets and agents within own department"),
        ("watcher", "Watcher with strict read-only visibility across all departments and tickets"),
        ("agent", "Support Agent (Initial Triage Group and/or Departmental Handler)"),
    ]:
        db.execute(
            text("""
                INSERT INTO roles (name, description)
                SELECT CAST(:name AS VARCHAR), CAST(:desc AS TEXT)
                WHERE NOT EXISTS (SELECT 1 FROM roles WHERE lower(name) = lower(CAST(:name AS VARCHAR)));
            """),
            {"name": role_name, "desc": role_desc},
        )

    db.execute(text("ALTER TABLE departments ADD COLUMN IF NOT EXISTS tat_hours DOUBLE PRECISION;"))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS teams (
            id SERIAL PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            description TEXT,
            department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (department_id, name)
        );
    """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS support_email_accounts (
            id SERIAL PRIMARY KEY,
            email_address VARCHAR(255) NOT NULL UNIQUE,
            display_name VARCHAR(255),
            imap_host VARCHAR(255) NOT NULL,
            imap_port INTEGER NOT NULL DEFAULT 993,
            imap_username VARCHAR(255) NOT NULL,
            imap_password VARCHAR(512) NOT NULL,
            use_ssl BOOLEAN NOT NULL DEFAULT TRUE,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            last_checked_at TIMESTAMP WITH TIME ZONE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("""
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS is_initial_agent BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS is_delegated_admin BOOLEAN NOT NULL DEFAULT FALSE;
    """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS user_transfer_history (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            old_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
            new_department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
            old_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
            new_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
            reassigned_ticket_count INTEGER NOT NULL DEFAULT 0,
            reason TEXT,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("ALTER TABLE tickets ALTER COLUMN created_by DROP NOT NULL;"))
    db.execute(text("ALTER TABLE tickets ALTER COLUMN department_id DROP NOT NULL;"))
    db.execute(text("ALTER TABLE tickets ALTER COLUMN category_id DROP NOT NULL;"))
    db.execute(text("ALTER TABLE ticket_threads ALTER COLUMN user_id DROP NOT NULL;"))
    db.execute(text("""
        ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS source_email_account_id INTEGER REFERENCES support_email_accounts(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS sender_email VARCHAR(255),
        ADD COLUMN IF NOT EXISTS sender_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS email_message_id VARCHAR(512),
        ADD COLUMN IF NOT EXISTS email_references TEXT,
        ADD COLUMN IF NOT EXISTS email_received_at TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS routing_stage VARCHAR(30) NOT NULL DEFAULT 'departmental',
        ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;
    """))
    db.execute(text("ALTER TABLE tickets ALTER COLUMN priority SET DEFAULT 'low';"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_teams_dept ON teams(department_id);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_users_team ON users(team_id);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_users_initial ON users(is_initial_agent);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_team ON tickets(team_id);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_routing_stage ON tickets(routing_stage);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_sender_email ON tickets(sender_email);"))
    db.execute(text("""
        CREATE UNIQUE INDEX IF NOT EXISTS uq_tickets_email_message_id
        ON tickets(email_message_id)
        WHERE email_message_id IS NOT NULL;
    """))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_transfer_history_user ON user_transfer_history(user_id);"))

    # Future AI / pgvector RAG readiness tables (Section 9 — placeholder schema, unpopulated in Phase 1)
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS ticket_embeddings (
            id SERIAL PRIMARY KEY,
            ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
            source_type VARCHAR(30) NOT NULL,
            source_record_id INTEGER,
            chunk_index INTEGER NOT NULL DEFAULT 0,
            content_hash VARCHAR(64),
            model_name VARCHAR(100) NOT NULL,
            model_version VARCHAR(50) NOT NULL DEFAULT 'v1',
            dimensions INTEGER NOT NULL,
            embedding vector,
            processing_status VARCHAR(20) NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("""
        CREATE UNIQUE INDEX IF NOT EXISTS uq_ticket_embeddings_source
        ON ticket_embeddings(ticket_id, source_type, COALESCE(source_record_id, ticket_id), chunk_index, model_name, model_version);
    """))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_ticket_embeddings_ticket ON ticket_embeddings(ticket_id);"))

    db.execute(text("""
        CREATE TABLE IF NOT EXISTS knowledge_documents (
            id SERIAL PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            doc_type VARCHAR(50) NOT NULL,
            department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
            source_uri TEXT,
            raw_content TEXT,
            is_approved BOOLEAN NOT NULL DEFAULT FALSE,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS knowledge_document_chunks (
            id SERIAL PRIMARY KEY,
            document_id INTEGER NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
            chunk_index INTEGER NOT NULL DEFAULT 0,
            chunk_text TEXT NOT NULL,
            token_count INTEGER,
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_kdoc_chunks_doc ON knowledge_document_chunks(document_id);"))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS knowledge_embeddings (
            id SERIAL PRIMARY KEY,
            chunk_id INTEGER NOT NULL REFERENCES knowledge_document_chunks(id) ON DELETE CASCADE,
            model_name VARCHAR(100) NOT NULL,
            model_version VARCHAR(50) NOT NULL DEFAULT 'v1',
            dimensions INTEGER NOT NULL,
            embedding vector,
            processing_status VARCHAR(20) NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_knowledge_embeddings_chunk ON knowledge_embeddings(chunk_id);"))

    db.execute(text("""
        CREATE TABLE IF NOT EXISTS system_settings (
            id INTEGER PRIMARY KEY DEFAULT 1,
            frt_low_max_hours INTEGER NOT NULL DEFAULT 12,
            frt_medium_max_hours INTEGER NOT NULL DEFAULT 20,
            frt_high_max_hours INTEGER NOT NULL DEFAULT 24,
            sla_low_max_hours INTEGER NOT NULL DEFAULT 20,
            sla_medium_max_hours INTEGER NOT NULL DEFAULT 45,
            sla_high_max_hours INTEGER NOT NULL DEFAULT 70,
            auto_escalate_priority BOOLEAN NOT NULL DEFAULT TRUE,
            auto_archive_enabled BOOLEAN NOT NULL DEFAULT FALSE,
            auto_archive_after_hours INTEGER NOT NULL DEFAULT 168,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
    """))
    db.execute(text("ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS notify_initial_agents_email BOOLEAN NOT NULL DEFAULT FALSE;"))
    db.execute(text("ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS auto_escalate_overbreached BOOLEAN NOT NULL DEFAULT TRUE;"))
    has_breach_col = db.execute(text("""
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'tickets' AND column_name = 'sla_breach_notified_at'
    """)).first()
    db.execute(text("ALTER TABLE tickets ADD COLUMN IF NOT EXISTS sla_breach_notified_at TIMESTAMP WITH TIME ZONE;"))
    if not has_breach_col:
        # Backfill already-delayed historical tickets once so enabling escalation doesn't email old backlog
        db.execute(text("""
            UPDATE tickets
            SET sla_breach_notified_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
            WHERE is_delayed = TRUE AND sla_breach_notified_at IS NULL
        """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS used_password_reset_tokens (
            jti VARCHAR(128) PRIMARY KEY,
            used_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS processed_emails (
            id SERIAL PRIMARY KEY,
            mailbox VARCHAR(255) NOT NULL,
            message_id VARCHAR(512) NOT NULL UNIQUE,
            received_at TIMESTAMP WITH TIME ZONE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_processed_emails_mailbox ON processed_emails(mailbox);"))
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS graph_mailbox_checkpoints (
            mailbox VARCHAR(255) PRIMARY KEY,
            last_received_at TIMESTAMP WITH TIME ZONE NOT NULL,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
        );
    """))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_archived ON tickets(is_archived);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to ON tickets(assigned_to);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_department_id ON tickets(department_id);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_status_id ON tickets(status_id);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_created_at_desc ON tickets(created_at DESC);"))
    db.execute(text("ALTER TABLE tickets ADD COLUMN IF NOT EXISTS email_conversation_id VARCHAR(512);"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_tickets_email_conversation_id ON tickets(email_conversation_id);"))
    db.execute(text("""
        CREATE UNIQUE INDEX IF NOT EXISTS uq_tickets_email_message_id_nonnull
        ON tickets(email_message_id)
        WHERE email_message_id IS NOT NULL;
    """))
    db.execute(text("""
        INSERT INTO system_settings (
            id, frt_low_max_hours, frt_medium_max_hours, frt_high_max_hours,
            sla_low_max_hours, sla_medium_max_hours, sla_high_max_hours,
            auto_escalate_priority, auto_archive_enabled, auto_archive_after_hours
        )
        VALUES (1, 12, 20, 24, 20, 45, 70, TRUE, FALSE, 168)
        ON CONFLICT (id) DO NOTHING;
    """))
    db.commit()


def get_settings(db: Session) -> SystemSetting:
    """Fetch singleton system settings row, auto-creating defaults if absent."""
    row = db.query(SystemSetting).filter(SystemSetting.id == 1).first()
    if not row:
        with transactional(db):
            row = SystemSetting(id=1)
            db.add(row)
        db.refresh(row)
    return row


def update_settings(db: Session, payload: SystemSettingsUpdate) -> SystemSetting:
    """Persist Admin-configured SLA, FRT, priority escalation, and archive settings."""
    row = get_settings(db)
    with transactional(db):
        row.frt_low_max_hours = payload.frt_low_max_hours
        row.frt_medium_max_hours = payload.frt_medium_max_hours
        row.frt_high_max_hours = payload.frt_high_max_hours
        row.sla_low_max_hours = payload.sla_low_max_hours
        row.sla_medium_max_hours = payload.sla_medium_max_hours
        row.sla_high_max_hours = payload.sla_high_max_hours
        row.auto_escalate_priority = payload.auto_escalate_priority
        row.auto_escalate_overbreached = payload.auto_escalate_overbreached
        row.auto_archive_enabled = payload.auto_archive_enabled
        row.auto_archive_after_hours = payload.auto_archive_after_hours
        row.notify_initial_agents_email = payload.notify_initial_agents_email
        row.updated_at = datetime.now(timezone.utc)
    db.refresh(row)
    return row
