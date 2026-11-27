import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "02_ARCHITECTURE")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. SYSTEM_ARCHITECTURE.odt
doc1 = OdtDocument("System Architecture Specification")
doc1.add_title_page(
    title="Ticksy End-to-End System Architecture",
    subtitle="High-Level Structural Topography, Architectural Style, and Data Flow",
    doc_info={"Document ID": "ARCH-DOC-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Architectural Style Classification",
    "High-Level Structural Topography",
    "Synchronous vs Asynchronous Communication Topography",
    "Resilience, Scalability & Failure Domains",
    "Single Points of Failure (SPOF) Analysis"
])
doc1.add_heading("1. Architectural Style Classification", 1)
doc1.add_paragraph("Based on thorough source code analysis, Ticksy is architected as a **Decoupled Modular Monolith with Asynchronous Auxiliary Workers**.")
doc1.add_bullet("**Monolithic Core Backend:** All domain boundaries (Authentication, Users, Tickets, Categories, Dashboards, Academics) execute within a single FastAPI process sharing a common SQLAlchemy relational database session.")
doc1.add_bullet("**Decoupled Presentation Layer:** The React 18 SPA is completely decoupled and hosted independently on Firebase Hosting, communicating exclusively via stateless HTTPS REST APIs with JWT Bearer tokens.")
doc1.add_bullet("**Embedded In-Process Asynchronous Workers:** Background automations (email ingestion, delayed ticket detection, priority updates) run via APScheduler within the FastAPI process lifespan using a thread pool executor.")

doc1.add_heading("2. High-Level Structural Topography", 1)
doc1.add_diagram("High-Level System Topology", """
┌────────────────────────────────────────────────────────┐
│                   Client Presentation                  │
│       React 18 SPA (Firebase CDN: helpdesk-edfa3)       │
└───────────────────────────┬────────────────────────────┘
                            │ HTTPS / JWT Bearer Tokens
                            ▼
┌────────────────────────────────────────────────────────┐
│                   API Gateway & Host                   │
│         FastAPI (Uvicorn Async ASGI on AWS)            │
│         - REST Routers (/api/auth, /api/tickets, ...)   │
│         - Middleware: CORS, OAuth2 Bearer, Logging     │
└──────────────┬───────────────────────────┬─────────────┘
               │                           │
      SQLAlchemy (psycopg2)        Background Tasks (Boto3/SMTP/AI)
               │                           │
               ▼                           ▼
┌───────────────────────────┐ ┌──────────────────────────┐
│   PostgreSQL 14+ (RDS)    │ │   External Cloud Svcs    │
│  - 20 Relational Tables   │ │  - AWS S3 (fut-helpdesk) │
│  - Relational Integrity   │ │  - SendGrid SMTP API     │
│  - Eager Loading Queries  │ │  - Google Gemini 2.5     │
└───────────────────────────┘ │  - IMAP Mailboxes        │
                              └──────────────────────────┘
""")

doc1.add_heading("3. Single Points of Failure (SPOF) Analysis", 1)
doc1.add_table(["Subsystem", "SPOF Status", "Impact", "Mitigation Strategy in Code"], [
    ["FastAPI Single Instance", "HIGH SPOF", "Complete API unavailability", "Deploy behind AWS Application Load Balancer with Multi-AZ Auto-Scaling Group"],
    ["In-Process Scheduler", "CRITICAL SPOF", "No email tickets, delayed detection stops", "Decouple APScheduler into independent worker container / Celery"],
    ["Single RDS Database", "MEDIUM SPOF", "System read/write outage", "Enable AWS RDS Multi-AZ standby replica with automatic failover"],
    ["S3 Storage Bucket", "LOW RISK", "Attachment uploads blocked", "AWS S3 provides 99.999999999% durability and multi-facility redundancy"]
])
doc1.save(os.path.join(OUT_DIR, "SYSTEM_ARCHITECTURE.odt"))

# 2. C4_ARCHITECTURE.odt
doc2 = OdtDocument("C4 Architecture Models")
doc2.add_title_page(
    title="Ticksy C4 Architectural Model Specification",
    subtitle="Context, Containers, Components, and Code Level Models",
    doc_info={"Document ID": "ARCH-DOC-02", "Revision": "v1.0.0"}
)
doc2.add_toc([
    "C1: System Context Model",
    "C2: Container Model",
    "C3: Component Model (Backend & Frontend)",
    "C4: Code-Level Structure for Critical Modules"
])
doc2.add_heading("1. C1: System Context Model", 1)
doc2.add_paragraph("The System Context diagram illustrates how Ticksy fits into Futurense's wider institutional ecosystem:")
doc2.add_diagram("C1 Context Model", """
    [Candidate / Student]    [Support Agent]    [Manager / Admin]
             │                     │                    │
             └─────────────┬───────┴────────────────────┘
                           │ Interacts via Web Browser & Email
                           ▼
             ┌──────────────────────────┐
             │       TICKSY SYSTEM      │
             │   Enterprise Helpdesk    │
             └─────────────┬────────────┘
                           │ Integrates With
             ┌─────────────┼────────────┬────────────────┐
             ▼             ▼            ▼                ▼
      [AWS S3 Bucket]  [SendGrid SMTP] [Google Gemini]  [Moodle LMS]
""")

doc2.add_heading("2. C2: Container Model", 1)
doc2.add_table(["Container", "Technology", "Responsibility", "Data Storage / Protocol"], [
    ["Single Page App", "React 18, MUI, Tailwind", "Renders UI, collects user input, client routing", "Browser Memory / LocalStorage"],
    ["API Application", "FastAPI, Python 3.11", "Enforces business logic, authentication, triage", "Stateless REST / JSON"],
    ["Scheduled Worker", "APScheduler AsyncIO", "Polls IMAP, runs delayed & priority checks", "In-Process Async ThreadPool"],
    ["Relational DB", "PostgreSQL 14 (AWS RDS)", "Stores relational entities, history, metrics", "SQL Tables & Composite Indexes"],
    ["Vector DB", "ChromaDB PersistentClient", "Stores FAQ document embeddings", "Local disk vector store"],
    ["Blob Storage", "AWS S3", "Persists ticket and thread file attachments", "Encrypted S3 bucket fut-helpdesk"]
])

doc2.add_heading("3. C3: Component Model (Backend)", 1)
doc2.add_paragraph("The FastAPI container is organized into distinct internal components:")
doc2.add_bullet("**Router Layer (`app/api/endpoints`):** Defines 14 routers handling HTTP requests, request payload parsing, and Pydantic validation.")
doc2.add_bullet("**Security & Auth (`app/core`):** Implements JWT decoding, bcrypt password hashing, and user permission verification dependencies.")
doc2.add_bullet("**Repository Layer (`app/repositories`):** Houses pure SQLAlchemy database queries and business logic algorithms (e.g., ticket assignment, FRT metrics).")
doc2.add_bullet("**Service Layer (`app/services`):** Encapsulates external third-party integrations (S3 client, FastMail/SendGrid, ChromaDB RAG).")
doc2.save(os.path.join(OUT_DIR, "C4_ARCHITECTURE.odt"))

# 3. COMPONENT_ARCHITECTURE.odt
doc3 = OdtDocument("Component Architecture Specification")
doc3.add_title_page(
    title="Ticksy Component Architecture & Module Decomposition",
    subtitle="Detailed Structure, Interfaces, and Dependencies of Application Modules",
    doc_info={"Document ID": "ARCH-DOC-03", "Revision": "v1.0.0"}
)
doc3.add_heading("1. Backend Modular Decomposition", 1)
doc3.add_paragraph("The FastAPI backend application decomposes into four primary architectural layers:")
doc3.add_table(["Layer", "Module Path", "Key Responsibilities"], [
    ["API Controllers", "app/api/endpoints/*.py", "REST route exposure, parameter extraction, response serialization"],
    ["Domain Services", "app/services/*.py", "Email composition, S3 uploads, AI similarity matching"],
    ["Repositories", "app/repositories/*.py", "Complex database queries, aggregations, assignment algorithms"],
    ["Data Access Models", "app/db/models/*.py", "SQLAlchemy ORM table definitions, relationships, constraints"]
])
doc3.save(os.path.join(OUT_DIR, "COMPONENT_ARCHITECTURE.odt"))

# 4. DEPLOYMENT_ARCHITECTURE.odt
doc4 = OdtDocument("Deployment Architecture Specification")
doc4.add_title_page(
    title="Ticksy Infrastructure & Deployment Architecture",
    subtitle="Multi-Cloud Deployment Specification: Firebase Hosting & AWS Infrastructure",
    doc_info={"Document ID": "ARCH-DOC-04", "Revision": "v1.0.0"}
)
doc4.add_heading("1. Multi-Cloud Topography", 1)
doc4.add_paragraph("Ticksy utilizes a hybrid multi-cloud deployment strategy: Google Firebase for global static frontend distribution and Amazon Web Services (AWS) for backend compute, persistence, and storage.")
doc4.add_table(["Tier", "Provider", "Service Used", "Production Host / Resource"], [
    ["Frontend Hosting", "Google Firebase", "Firebase Hosting CDN", "`helpdesk-edfa3` / `ticksy.futurense.com`"],
    ["Backend API", "AWS", "EC2 / ECS Linux Container", "`helpdesk-backend.futurense.com`"],
    ["Database", "AWS", "RDS PostgreSQL 14 Multi-AZ", "Managed PostgreSQL instance"],
    ["Attachment Storage", "AWS", "Simple Storage Service (S3)", "Bucket: `fut-helpdesk` (Region: `ap-south-1`)"],
    ["Email Inbound", "Google / Custom", "IMAP SSL (Port 993)", "`imap.gmail.com` per program account"],
    ["Email Outbound", "SendGrid", "SMTP TLS (Port 587)", "`smtp.sendgrid.net`"]
])
doc4.save(os.path.join(OUT_DIR, "DEPLOYMENT_ARCHITECTURE.odt"))

# 5. ARCHITECTURE_DECISIONS.odt
doc5 = OdtDocument("Architecture Decision Records (ADR)")
doc5.add_title_page(
    title="Ticksy Architecture Decision Records (ADRs)",
    subtitle="Engineering Tradeoffs, Architectural Rationale, and Historical Context",
    doc_info={"Document ID": "ARCH-DOC-05", "Revision": "v1.0.0"}
)
doc5.add_heading("ADR-001: Adoption of FastAPI over Django/Flask", 1)
doc5.add_paragraph("**Context:** The helpdesk requires high-throughput asynchronous handling of concurrent web requests, email pollers, and scheduled background tasks.")
doc5.add_paragraph("**Decision:** Standardized on FastAPI. FastAPI provides native ASGI async/await concurrency, automatic OpenAPI Swagger schema generation, and high-speed serialization via Pydantic.")
doc5.add_paragraph("**Consequences:** Sub-millisecond response overhead, built-in validation, clean dependency injection.")

doc5.add_heading("ADR-002: Simplified Agent-Batch Routing without New Tables", 1)
doc5.add_paragraph("**Context:** Support agents needed to be assigned to specific student batches without introducing complex schema migrations.")
doc5.add_paragraph("**Decision:** Reused existing `user_batches` and `user_categories` association tables. Querying the intersection between candidate batch and agent category achieved batch-aware routing without database schema alteration.")
doc5.add_paragraph("**Consequences:** Zero downtime migration, full backward compatibility with category-only fallback.")

doc5.add_heading("ADR-003: S3 Multi-Part File Uploads with UUID Keys", 1)
doc5.add_paragraph("**Context:** Ticket attachments can have naming collisions and diverse mime types.")
doc5.add_paragraph("**Decision:** All attachments uploaded through `s3_service.py` are keyed as `tickets/{ticket_id}/{folder}/{uuid}.{ext}`.")
doc5.add_paragraph("**Consequences:** Guaranteed collision immunity, deterministic access paths, secure isolated storage.")
doc5.save(os.path.join(OUT_DIR, "ARCHITECTURE_DECISIONS.odt"))

print("02_ARCHITECTURE successfully created.")
