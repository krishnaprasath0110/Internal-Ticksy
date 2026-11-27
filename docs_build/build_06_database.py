import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "06_DATABASE")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. DATABASE_ARCHITECTURE.odt
doc1 = OdtDocument("Database Architecture Specification")
doc1.add_title_page(
    title="Ticksy Relational Database Architecture",
    subtitle="PostgreSQL 14 Relational Schema, SQLAlchemy Session Management, and Migration Topology",
    doc_info={"Document ID": "DB-DOC-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Relational Engine & Connection Pooling",
    "Declarative Base & Model Topology",
    "Session Lifecycles & Unit-of-Work",
    "Migration Management History"
])
doc1.add_heading("1. Relational Engine & Connection Pooling", 1)
doc1.add_paragraph("Ticksy uses PostgreSQL as its primary persistent relational store. In production, this runs on AWS RDS PostgreSQL with Multi-AZ redundancy. Connection pooling is managed by SQLAlchemy (`backend/app/db/session.py`):")
doc1.add_code_block("""engine = create_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
""", "Engine Initialization")
doc1.save(os.path.join(OUT_DIR, "DATABASE_ARCHITECTURE.odt"))

# 2. DATABASE_SCHEMA.odt (All 20 Tables)
doc2 = OdtDocument("Complete Database Schema Reference")
doc2.add_title_page(
    title="Ticksy Database Schema Reference Directory",
    subtitle="Exhaustive Documentation for All 20 Database Tables, Columns, Constraints, and Keys",
    doc_info={"Document ID": "DB-DOC-02", "Revision": "v1.0.0"}
)
doc2.add_toc([
    "Identity & Access Tables (roles, users, teams)",
    "Organizational Tables (departments, categories, user_departments, user_categories)",
    "Academic Hierarchy Tables (universities, programs, batches, user_batches)",
    "Ticketing Tables (ticket_statuses, tickets, ticket_threads)",
    "Classification Tables (issue_types, dispositions)",
    "Template Association Tables (templates, template_departments, template_categories, template_batches)"
])

doc2.add_heading("1. Identity & Access Tables", 1)
doc2.add_paragraph("**Table: `roles`** — User permission classification.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Autoincrementing primary key"],
    ["name", "VARCHAR", "NO", "UNIQUE", "Role identifier ('admin', 'agent', 'candidate', etc.)"],
    ["description", "VARCHAR", "YES", "", "Human-readable role description"]
])

doc2.add_paragraph("**Table: `users`** — System user accounts.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key (autoincrement)"],
    ["name", "VARCHAR", "NO", "", "User's full name"],
    ["email", "VARCHAR", "NO", "UNIQUE, INDEX", "Unique login email address"],
    ["password", "VARCHAR", "NO", "", "Bcrypt hashed password string"],
    ["role_id", "INTEGER", "NO", "FK -> roles.id", "User role association"],
    ["template_id", "INTEGER", "YES", "FK -> templates.id", "Optional access template"],
    ["team_id", "INTEGER", "YES", "FK -> teams.id", "Internal employee team association"],
    ["is_active", "BOOLEAN", "NO", "DEFAULT TRUE", "Active account flag"]
])

doc2.add_paragraph("**Table: `teams`** — Internal operational teams.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "UNIQUE", "Team name (e.g. 'HR', 'Finance')"],
    ["description", "VARCHAR", "YES", "", "Team description"]
])

doc2.add_heading("2. Organizational Structure Tables", 1)
doc2.add_paragraph("**Table: `departments`** — Operational divisions.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "", "Department name"],
    ["description", "VARCHAR", "YES", "", "Department description"]
])

doc2.add_paragraph("**Table: `categories`** — Support categories with resolution turnaround times.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "", "Category name (e.g. 'Fee Inquiries')"],
    ["description", "VARCHAR", "YES", "", "Description"],
    ["department_id", "INTEGER", "NO", "FK -> departments.id", "Parent department"],
    ["tat_minutes", "INTEGER", "NO", "DEFAULT 24", "Target TAT in hours (default: 24h)"]
])

doc2.add_paragraph("**Table: `user_departments`** — Many-to-Many User <-> Department.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["user_id", "INTEGER", "NO", "FK -> users.id", "User reference"],
    ["department_id", "INTEGER", "NO", "FK -> departments.id", "Department reference"]
])

doc2.add_paragraph("**Table: `user_categories`** — Many-to-Many Agent <-> Category assignment.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["user_id", "INTEGER", "NO", "FK -> users.id", "Agent reference"],
    ["category_id", "INTEGER", "NO", "FK -> categories.id", "Category reference"]
])

doc2.add_heading("3. Academic Hierarchy Tables", 1)
doc2.add_paragraph("**Table: `universities`** — Partner institutions.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "INDEX", "University name"],
    ["description", "VARCHAR", "YES", "INDEX", "Description"]
])

doc2.add_paragraph("**Table: `programs`** — Academic degrees & programs.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "INDEX", "Program name"],
    ["description", "VARCHAR", "YES", "INDEX", "Description"],
    ["university_id", "INTEGER", "NO", "FK -> universities.id", "University reference"],
    ["email", "VARCHAR", "YES", "INDEX", "Program inbound IMAP mailbox address"],
    ["email_password", "VARCHAR", "YES", "", "IMAP mailbox password"]
])

doc2.add_paragraph("**Table: `batches`** — Cohorts within programs.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "INDEX", "Batch name (e.g. 'Cohort 2024')"],
    ["description", "VARCHAR", "YES", "INDEX", "Description"],
    ["program_id", "INTEGER", "NO", "FK -> programs.id", "Program reference"]
])

doc2.add_paragraph("**Table: `user_batches`** — Many-to-Many User (Candidate/Agent) <-> Batch.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["user_id", "INTEGER", "NO", "FK -> users.id", "User reference"],
    ["batch_id", "INTEGER", "NO", "FK -> batches.id", "Batch reference"]
])

doc2.add_heading("4. Ticketing Tables", 1)
doc2.add_paragraph("**Table: `ticket_statuses`** — Lookup table for ticket states.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key (1: open, 2: in-progress, 3: closed, 4: not-applicable)"],
    ["name", "VARCHAR", "NO", "UNIQUE", "Status identifier"],
    ["description", "VARCHAR", "YES", "", "Status description"]
])

doc2.add_paragraph("**Table: `tickets`** — Primary support ticket entity.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["title", "VARCHAR", "NO", "INDEX", "Ticket summary title"],
    ["description", "VARCHAR", "NO", "", "Detailed problem description"],
    ["attachments", "JSON", "YES", "", "List of S3 URLs formatted as JSON"],
    ["created_by", "INTEGER", "NO", "FK -> users.id", "Creator (candidate / employee)"],
    ["status_id", "INTEGER", "NO", "FK -> ticket_statuses.id", "Current ticket status"],
    ["category_id", "INTEGER", "NO", "FK -> categories.id", "Ticket category"],
    ["issue_type_id", "INTEGER", "YES", "FK -> issue_types.id", "Issue classification"],
    ["disposition_id", "INTEGER", "YES", "FK -> dispositions.id", "Resolution disposition"],
    ["assigned_to", "INTEGER", "YES", "FK -> users.id", "Assigned support agent"],
    ["is_delayed", "BOOLEAN", "NO", "DEFAULT FALSE", "Flag set if TAT breached"],
    ["email_message_id", "VARCHAR", "YES", "", "Original RFC822 Message-ID"],
    ["closed_by", "INTEGER", "YES", "FK -> users.id", "User who closed ticket"],
    ["priority", "VARCHAR(10)", "YES", "", "'high', 'medium', 'low', or NULL"],
    ["created_at", "TIMESTAMPTZ", "NO", "", "Creation timestamp (UTC)"],
    ["updated_at", "TIMESTAMPTZ", "NO", "", "Last update timestamp (UTC)"],
    ["closed_at", "TIMESTAMPTZ", "YES", "", "Resolution timestamp (UTC)"]
])

doc2.add_paragraph("**Table: `ticket_threads`** — Conversation history messages.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["ticket_id", "INTEGER", "NO", "FK -> tickets.id", "Ticket reference"],
    ["user_id", "INTEGER", "NO", "FK -> users.id", "Author reference"],
    ["message", "VARCHAR", "NO", "", "Message body text"],
    ["attachments", "JSON", "YES", "", "Attachment URLs JSON list"],
    ["is_system", "BOOLEAN", "NO", "DEFAULT FALSE", "True if automated bot/AI response"],
    ["created_at", "TIMESTAMP", "NO", "DEFAULT NOW()", "Post timestamp"]
])

doc2.add_heading("5. Issue Classification & Templates Tables", 1)
doc2.add_paragraph("**Table: `issue_types`** — Category of problem encountered.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "UNIQUE, INDEX", "Issue classification name"],
    ["description", "VARCHAR", "YES", "", "Description"],
    ["is_active", "BOOLEAN", "NO", "DEFAULT TRUE", "Active status"]
])

doc2.add_paragraph("**Table: `dispositions`** — Specific outcome within an issue type.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["issue_type_id", "INTEGER", "NO", "FK -> issue_types.id", "Parent issue type"],
    ["name", "VARCHAR", "NO", "INDEX", "Disposition name"],
    ["description", "VARCHAR", "YES", "", "Description"],
    ["is_active", "BOOLEAN", "NO", "DEFAULT TRUE", "Active status"]
])

doc2.add_paragraph("**Table: `templates`** — Reusable permission presets.")
doc2.add_table(["Column Name", "Type", "Null?", "Key", "Description"], [
    ["id", "INTEGER", "NO", "PK", "Primary key"],
    ["name", "VARCHAR", "NO", "UNIQUE, INDEX", "Template name"],
    ["created_at", "TIMESTAMPTZ", "NO", "DEFAULT NOW()", "Creation timestamp"],
    ["updated_at", "TIMESTAMPTZ", "NO", "DEFAULT NOW()", "Update timestamp"]
])

doc2.add_paragraph("**Join Tables:** `template_departments`, `template_categories`, `template_batches` — Composite primary key associations linking templates to organizational entities.")
doc2.save(os.path.join(OUT_DIR, "DATABASE_SCHEMA.odt"))

# 3. ER_DIAGRAM.md
er_md = """# Ticksy Relational Entity Relationship Diagram (ERD)

Visualizes the 20 relational database tables, foreign keys, and cardinalities.

```mermaid
erDiagram
    ROLES ||--o{ USERS : classifies
    TEAMS ||--o{ USERS : contains
    TEMPLATES ||--o{ USERS : configures
    
    USERS ||--o{ TICKETS : "creates (created_by)"
    USERS ||--o{ TICKETS : "assigned (assigned_to)"
    USERS ||--o{ TICKETS : "closes (closed_by)"
    USERS ||--o{ TICKET_THREADS : authors

    DEPARTMENTS ||--o{ CATEGORIES : groups
    CATEGORIES ||--o{ TICKETS : categorises

    UNIVERSITIES ||--o{ PROGRAMS : hosts
    PROGRAMS ||--o{ BATCHES : runs
    
    USERS ||--o{ USER_DEPARTMENTS : maps
    DEPARTMENTS ||--o{ USER_DEPARTMENTS : maps

    USERS ||--o{ USER_CATEGORIES : maps
    CATEGORIES ||--o{ USER_CATEGORIES : maps

    USERS ||--o{ USER_BATCHES : maps
    BATCHES ||--o{ USER_BATCHES : maps

    TICKET_STATUSES ||--o{ TICKETS : sets
    TICKETS ||--o{ TICKET_THREADS : contains

    ISSUE_TYPES ||--o{ DISPOSITIONS : defines
    ISSUE_TYPES ||--o{ TICKETS : classifies
    DISPOSITIONS ||--o{ TICKETS : resolves

    TEMPLATES ||--o{ TEMPLATE_DEPARTMENTS : presets
    DEPARTMENTS ||--o{ TEMPLATE_DEPARTMENTS : presets

    TEMPLATES ||--o{ TEMPLATE_CATEGORIES : presets
    CATEGORIES ||--o{ TEMPLATE_CATEGORIES : presets

    TEMPLATES ||--o{ TEMPLATE_BATCHES : presets
    BATCHES ||--o{ TEMPLATE_BATCHES : presets

    TICKETS {
        int id PK
        string title
        string description
        json attachments
        int created_by FK
        int status_id FK
        int category_id FK
        int issue_type_id FK
        int disposition_id FK
        int assigned_to FK
        bool is_delayed
        string priority
        timestamp created_at
        timestamp updated_at
        timestamp closed_at
    }

    TICKET_THREADS {
        int id PK
        int ticket_id FK
        int user_id FK
        string message
        json attachments
        bool is_system
        timestamp created_at
    }

    USERS {
        int id PK
        string name
        string email UK
        string password
        int role_id FK
        int template_id FK
        int team_id FK
        bool is_active
    }
```
"""
with open(os.path.join(OUT_DIR, "ER_DIAGRAM.md"), "w", encoding="utf-8") as f:
    f.write(er_md)

# 4. QUERY_ANALYSIS.odt
doc3 = OdtDocument("Database Query Performance Analysis")
doc3.add_title_page(
    title="Ticksy Database Query Performance Analysis",
    subtitle="N+1 Query Bottlenecks, Eager Loading Optimization, and Aggregation Tuning",
    doc_info={"Document ID": "DB-DOC-03", "Revision": "v1.0.0"}
)
doc3.add_heading("1. Confirmed N+1 Query Bottlenecks", 1)
doc3.add_paragraph("Analysis of `ticket_repository.py` identified critical N+1 query patterns:")
doc3.add_bullet("**`format_ticket()` N+1 Problem:** When rendering tickets, `format_ticket()` executes a separate SQL query against `user_batches` for every single ticket: `user_batch = db.query(UserBatch).filter(UserBatch.user_id == created_by_user.id).first()`. Fetching 50 tickets generates 50 extra database round-trips.")
doc3.add_bullet("**Remediation:** In `get_filtered_tickets_paginated()`, batch load all user batches in a single query using `UserBatch.user_id.in_(creator_ids)` and build a lookup map in Python memory.")
doc3.save(os.path.join(OUT_DIR, "QUERY_ANALYSIS.odt"))

# 5. INDEX_ANALYSIS.odt
doc4 = OdtDocument("Database Index Analysis & Guide")
doc4.add_title_page(
    title="Ticksy Database Index Analysis & Optimization Guide",
    subtitle="Audit of Missing Single & Composite Indexes for 10x-50x Query Acceleration",
    doc_info={"Document ID": "DB-DOC-04", "Revision": "v1.0.0"}
)
doc4.add_heading("1. Critical Missing Indexes Audit", 1)
doc4.add_paragraph("Based on `DATABASE_INDEXES.sql` and repository query profiles, 31 strategic indexes are documented to optimize query execution times by 50% to 80%:")
doc4.add_table(["Table Name", "Index Name", "Target Columns", "Performance Acceleration Goal"], [
    ["tickets", "idx_tickets_status_id", "status_id", "Accelerates active ticket filtering (10x-50x)"],
    ["tickets", "idx_tickets_category_id", "category_id", "Accelerates category department filtering (5x-20x)"],
    ["tickets", "idx_tickets_created_by", "created_by", "Accelerates candidate ticket listing (5x-15x)"],
    ["tickets", "idx_tickets_assigned_to", "assigned_to", "Accelerates agent assigned ticket listing"],
    ["tickets", "idx_tickets_priority", "priority", "Accelerates priority drill-down from dashboard"],
    ["tickets", "idx_tickets_status_created", "status_id, created_at DESC", "Composite index for sorted ticket lists"],
    ["ticket_threads", "idx_threads_ticket_created", "ticket_id, created_at ASC", "Accelerates FRT detection (3x-10x)"],
    ["user_categories", "idx_user_categories_composite", "user_id, category_id", "Composite index for agent category lookups"],
    ["user_batches", "idx_user_batches_composite", "user_id, batch_id", "Composite index for cohort routing"]
])
doc4.save(os.path.join(OUT_DIR, "INDEX_ANALYSIS.odt"))

print("06_DATABASE successfully created.")
