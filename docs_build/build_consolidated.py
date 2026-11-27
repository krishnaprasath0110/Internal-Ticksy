import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
MASTER_ODT_PATH = os.path.join(DOCS_DIR, "TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.odt")
ROOT_MASTER_ODT_PATH = os.path.abspath("d:/Tixxy/Internal-Ticksy/TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.odt")

doc = OdtDocument("Ticksy Master Technical Manual")

# Master Cover Page
doc.add_title_page(
    title="TICKSY ENTERPRISE HELPDESK PLATFORM",
    subtitle="Complete Master Architectural, Engineering, Operations & API Reference Manual",
    doc_info={
        "Document Type": "Comprehensive Production Technical Specification",
        "Target Audience": "Principal Architects, Backend/Frontend Engineers, DevOps, DBAs",
        "Author Organization": "Futurense Technologies Platform Engineering",
        "Document Version": "v1.0.0 (Consolidated Edition)",
        "Classification": "INTERNAL ENTERPRISE SPECIFICATION"
    }
)

# Master Table of Contents
doc.add_toc([
    "Part I: Executive Summary & Technology Stack",
    "Part II: Business Domain, Problem Space & User Roles",
    "Part III: End-to-End System Architecture & C4 Models",
    "Part IV: Complete UML Structural & Behavioral Diagrams",
    "Part V: FastAPI Backend Architecture & Engine Internals",
    "Part VI: Exhaustive REST API Directory (96 Endpoints)",
    "Part VII: Security, Cryptography & Authentication Protocols",
    "Part VIII: Business Logic Algorithms, FRT & SLA Formulas",
    "Part IX: Scheduled Background Jobs & Email Ingestion",
    "Part X: External Integrations (AWS S3, SendGrid, ChromaDB, Gemini)",
    "Part XI: React 18 SPA Frontend Architecture & Routing",
    "Part XII: PostgreSQL Database Schema (20 Tables) & ERD",
    "Part XIII: Database Query Optimization & Indexing Guide",
    "Part XIV: Multi-Cloud DevOps, Infrastructure & Troubleshooting",
    "Part XV: Technical Quality, Security Audit & Testing Strategy",
    "Part XVI: Architectural Debt & Future Evolution Roadmap"
])

# PART I
doc.add_heading("Part I: Executive Summary & Technology Stack", 1)
doc.add_paragraph("Ticksy is Futurense Technologies' mission-critical enterprise helpdesk and academic support ticketing platform. It unifies communication across candidates (students), internal employees, academic instructors, support agents, department supervisors, and senior leadership across multiple partner universities.")
doc.add_paragraph("The platform is engineered around a clean, decoupled two-tier architecture:")
doc.add_table(["Architectural Layer", "Technology Stack", "Deployment & Hosting Target"], [
    ["Frontend SPA", "React 18.2, React Router v6, MUI v5, Tailwind CSS, Axios, Recharts", "Google Firebase Hosting (CDN: `helpdesk-edfa3` / `ticksy.futurense.com`)"],
    ["Backend REST API", "FastAPI (Python 3.11+), Uvicorn ASGI, Pydantic, APScheduler", "Amazon Web Services (AWS EC2 / ECS behind HTTPS ALB)"],
    ["Relational Database", "PostgreSQL 14+, SQLAlchemy ORM (psycopg2 engine)", "AWS RDS PostgreSQL (Multi-AZ Managed Instance)"],
    ["Attachment Storage", "Amazon Simple Storage Service (AWS S3), Boto3 SDK", "AWS S3 Bucket: `fut-helpdesk` (Region: `ap-south-1`)"],
    ["AI / RAG Search", "Google Gemini 2.5 Flash, Gemini Embeddings, ChromaDB", "Local Persistent ChromaDB Vector Store"],
    ["Email System", "SendGrid SMTP (Port 587 TLS), IMAP SSL (Port 993)", "FastMail SMTP Client + Python imaplib Worker"]
])

# PART II
doc.add_heading("Part II: Business Domain, Problem Space & User Roles", 1)
doc.add_paragraph("Ticksy models the real-world operational structure of Futurense's educational ecosystem:")
doc.add_bullet("**Universities:** Academic partner institutions (e.g., IIT Jodhpur, Deakin University).")
doc.add_bullet("**Programs:** Educational degrees offered under a university (e.g., BSc Applied AI). Each program possesses a dedicated inbound email account.")
doc.add_bullet("**Batches:** Specific student cohorts enrolled within a program. Candidates and agents are linked to batches via `user_batches`.")
doc.add_bullet("**Departments & Categories:** Support divisions (e.g., Academic Affairs, Finance, LMS) partitioned into specific inquiry categories, each assigned an SLA Turnaround Time (`tat_minutes`).")

doc.add_heading("Role-Based Access Control (RBAC)", 2)
doc.add_table(["Role", "Scope & Visibility", "Ticket Actions", "Dashboard Analytics"], [
    ["candidate", "Own created tickets only", "Create ticket, post thread replies, upload attachments", "None (Redirected to /tickets)"],
    ["employee", "Own created internal tickets", "Create internal ticket via web or email, post replies", "None"],
    ["agent", "Assigned tickets + Category/Batch pool", "Reply, resolve, set priority, update status, classify issue", "Personal performance metrics"],
    ["department-supervisor", "Department-scoped tickets", "Reassign category/agent, override priority, monitor breaches", "Departmental FRT & SLA health"],
    ["department-manager", "Department-scoped oversight", "High-level review, reassignments, performance tracking", "Full operational & SLA dashboards"],
    ["admin", "Global unrestricted access", "Full CRUD on all users, org structure, and system parameters", "Global operational dashboards"]
])

# PART III
doc.add_heading("Part III: End-to-End System Architecture & C4 Models", 1)
doc.add_paragraph("Ticksy follows a decoupled modular monolithic pattern. Client web browsers load static assets from Firebase Hosting and communicate with AWS via HTTPS REST requests authenticated with JSON Web Tokens.")
doc.add_diagram("Ticksy C2 Container Topography", """
┌────────────────────────────────────────────────────────┐
│                   React 18 SPA                         │
│            Google Firebase CDN (Port 443)              │
└───────────────────────────┬────────────────────────────┘
                            │ HTTPS / JWT Bearer Tokens
                            ▼
┌────────────────────────────────────────────────────────┐
│               FastAPI REST Application                 │
│         AWS EC2 / ECS Linux Host (Port 8000)           │
│  - 14 Domain REST Routers (/api/tickets, ...)          │
│  - In-Process APScheduler (ThreadPoolExecutor)         │
└──────────────┬───────────────────────────┬─────────────┘
               │                           │
      SQLAlchemy (psycopg2)        Background Tasks (Boto3/SMTP/AI)
               │                           │
               ▼                           ▼
┌───────────────────────────┐ ┌──────────────────────────┐
│   PostgreSQL 14 (RDS)     │ │   External Cloud Svcs    │
│  - 20 Relational Tables   │ │  - AWS S3 (fut-helpdesk) │
│  - B-Tree Composite Index │ │  - SendGrid SMTP API     │
└───────────────────────────┘ │  - Google Gemini 2.5     │
                              └──────────────────────────┘
""")

# PART IV
doc.add_heading("Part IV: Complete UML Structural & Behavioral Diagrams", 1)
doc.add_paragraph("The complete system architecture has been verified against the code and documented in standard UML specifications:")
doc.add_bullet("**Use Case Diagram:** Models interactions between 6 user roles and 18 system capabilities.")
doc.add_bullet("**Class Diagram:** Models all 20 SQLAlchemy declarative models, attributes, foreign keys, and relationships.")
doc.add_bullet("**Sequence Diagrams:** Details step-by-step execution for web ticket submission, intelligent routing, attachment handling, and IMAP email polling.")
doc.add_bullet("**State Machine Diagram:** Details the 4 ticket states (Open, In-Progress, Closed, Not-Applicable) and verified guard transitions.")
doc.add_bullet("**Component & Deployment Diagrams:** Details multi-cloud hosting across Firebase and AWS.")

# PART V & VI
doc.add_heading("Part V & VI: FastAPI Backend & API Directory", 1)
doc.add_paragraph("The backend exposes **96 distinct REST endpoints** organized under `/api`:")
doc.add_table(["Router Prefix", "Target Domain", "Endpoint Count", "Key Operations"], [
    ["/api/auth", "Authentication & SSO", "8", "login, login/form, me, moodle/sso, email-login, password-reset"],
    ["/api/tickets", "Ticket Core Operations", "16", "CRUD, pagination, threads, status, priority, FRT, reassign"],
    ["/api/dashboard", "Analytics & SLA Metrics", "12", "ticket-counts, overview, open-ticket-ageing, closure-sla, priority-metrics"],
    ["/api/users", "User & Agent Management", "11", "agents, candidates, employees, bulk-import, profile updates"],
    ["/api/categories", "Category Management", "9", "category CRUD, agent-to-category associations"],
    ["/api/batches", "Batch & FAQ Knowledge", "9", "batch CRUD, FAQ Excel upload, ChromaDB status"],
    ["/api/departments", "Department Management", "5", "department CRUD, agent-to-department associations"],
    ["/api/universities", "University Management", "5", "university CRUD, program hierarchies"],
    ["/api/programs", "Program Management", "5", "program CRUD, email/password credentials"],
    ["/api/templates", "Template Access Control", "5", "template CRUD, multi-entity mapping"],
    ["/api/teams", "Internal Teams", "4", "team CRUD for employee grouping"],
    ["/api/issue-types", "Issue Classification", "4", "issue types and disposition taxonomy"],
    ["/api/roles", "Role Reference", "2", "roles lookup"],
    ["/api/statuses", "Status Reference", "1", "ticket statuses lookup"]
])

# PART VII & VIII
doc.add_heading("Part VII & VIII: Security, Logic & Formulas", 1)
doc.add_paragraph("Ticksy executes verified mathematical logic for operational quality:")
doc.add_bullet("**First Response Time (FRT):** Time from ticket creation until first agent thread reply. Bucketed as Low (<12h), Medium (12-20h), High (20-24h), and Breached (>24h).")
doc.add_bullet("**Closure SLA Schemes:** Evaluates active ticket age. Standard Scheme uses 72h limit (<36h Low, 36-60h Medium, 60-72h High, >72h Breached). Academic Affairs department uses 120h limit (<60h Low, 60-96h Medium, 96-120h High, >120h Breached).")
doc.add_bullet("**Automatic Priority Updates:** Calculated hourly as `max_urgency(FRT_Priority, Closure_SLA_Priority)`. Urgent SLA aging escalates a ticket to High priority even if FRT was rapid.")
doc.add_bullet("**Delayed Ticket Trigger:** Evaluates `current_time > ticket.created_at + timedelta(hours=ticket.category.tat_minutes)`.")

# PART IX & X
doc.add_heading("Part IX & X: Background Jobs & Integrations", 1)
doc.add_paragraph("APScheduler runs three background jobs:")
doc.add_bullet("1. `process_emails_wrapper` (every 2m): Connects to program IMAP mailboxes, fetches unseen emails from the last 5 minutes, verifies sender is an employee, and either creates a new ticket or appends a thread reply.")
doc.add_bullet("2. `check_ticket_delays_wrapper` (every 1h): Identifies tickets breaching category TAT, sets `is_delayed = True`, and dispatches alert emails.")
doc.add_bullet("3. `update_frt_priorities_wrapper` (every 1h): Recalculates priorities for all open/in-progress tickets.")

# PART XI & XII
doc.add_heading("Part XI & XII: Frontend & Database Schema", 1)
doc.add_paragraph("The database contains **20 relational tables** in PostgreSQL: `roles`, `users`, `teams`, `departments`, `categories`, `user_departments`, `user_categories`, `universities`, `programs`, `batches`, `user_batches`, `ticket_statuses`, `tickets`, `ticket_threads`, `issue_types`, `dispositions`, `templates`, `template_departments`, `template_categories`, `template_batches`.")

# PART XIII & XIV
doc.add_heading("Part XIII & XIV: Query Optimization & DevOps", 1)
doc.add_paragraph("The codebase includes recommendations for 31 composite and single indexes, reducing query times by up to 80%. Multi-cloud deployment instructions for Firebase and AWS are fully documented.")

# PART XV & XVI
doc.add_heading("Part XV & XVI: Audits & Architectural Roadmap", 1)
doc.add_paragraph("A comprehensive technical audit identified key areas for remediation: adding automated test suites (pytest), extracting APScheduler into dedicated Celery workers, encrypting IMAP passwords, and applying server-side pagination limits.")

doc.save(MASTER_ODT_PATH)
import shutil
shutil.copyfile(MASTER_ODT_PATH, ROOT_MASTER_ODT_PATH)
print(f"Master Consolidated Document generated at:\n  - {MASTER_ODT_PATH}\n  - {ROOT_MASTER_ODT_PATH}")
