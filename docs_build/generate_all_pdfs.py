import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from pdf_engine import PdfDocument
import shutil

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")

# 1. Master Consolidated PDF
master_pdf_path = os.path.join(DOCS_DIR, "TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.pdf")
doc = PdfDocument(master_pdf_path, "Ticksy Complete Technical Manual")
doc.add_title_page(
    title="TICKSY ENTERPRISE HELPDESK PLATFORM",
    subtitle="Complete Master Architectural, Operations & API Reference Manual",
    doc_info={
        "Target Audience": "Principal Architects, Backend/Frontend Engineers, DevOps, DBAs",
        "Author Organization": "Futurense Technologies Platform Engineering",
        "Document Version": "v1.0.0 (Consolidated PDF Edition)",
        "Classification": "INTERNAL ENTERPRISE SPECIFICATION"
    }
)

# Part I
doc.add_heading("Part I: Executive Summary & Technology Stack", 1)
doc.add_paragraph("Ticksy is Futurense Technologies' mission-critical enterprise helpdesk and academic support ticketing platform. It unifies communication across candidates (students), internal employees, academic instructors, support agents, department supervisors, and senior leadership across multiple partner universities.")
doc.add_table(["Layer", "Technology", "Production Hosting"], [
    ["Frontend SPA", "React 18.2, MUI v5, Tailwind, Axios, Recharts", "Google Firebase Hosting (ticksy.futurense.com)"],
    ["Backend API", "FastAPI, Python 3.11+, Uvicorn, APScheduler", "AWS EC2 / ECS behind HTTPS ALB"],
    ["Database", "PostgreSQL 14+, SQLAlchemy ORM", "AWS RDS PostgreSQL Multi-AZ"],
    ["Storage", "Amazon S3, Boto3 SDK", "AWS S3 Bucket: fut-helpdesk (ap-south-1)"],
    ["AI / RAG", "Google Gemini 2.5 Flash, ChromaDB", "Local Persistent ChromaDB Vector Store"],
    ["Email System", "SendGrid SMTP (587 TLS), IMAP SSL (993)", "FastMail SMTP Client + imaplib Poller"]
])

# Part II
doc.add_heading("Part II: Business Domain & User Roles", 1)
doc.add_paragraph("Ticksy models the real-world operational structure of Futurense's educational ecosystem:")
doc.add_bullet("**Universities:** Partner academic institutions (e.g., IIT Jodhpur, Deakin University).")
doc.add_bullet("**Programs:** Educational degrees offered under a university. Configured with dedicated inbound email mailboxes.")
doc.add_bullet("**Batches:** Cohorts within programs. Candidates and agents are mapped to batches via user_batches.")
doc.add_bullet("**Departments & Categories:** Support divisions (Academic Affairs, LMS, Finance) partitioned into categories with turnaround times (tat_minutes).")
doc.add_table(["Role", "Scope & Visibility", "Ticket Operations", "Dashboards"], [
    ["candidate", "Own created tickets only", "Create tickets, post replies, upload files", "None (Lands on /tickets)"],
    ["employee", "Own created internal tickets", "Submit internal tickets via web/email", "None"],
    ["agent", "Assigned + Category/Batch pool", "Reply, resolve, set priority, classify issue", "Personal performance"],
    ["department-supervisor", "Department-scoped tickets", "Reassign category/agent, monitor breaches", "Departmental FRT & SLA"],
    ["department-manager", "Department-scoped oversight", "High-level review, reassignments", "Full operational dashboards"],
    ["admin", "Global unrestricted access", "Full CRUD on all users, org & academics", "Global operational dashboards"]
])

# Part III & IV
doc.add_heading("Part III: System Architecture & C4 Topography", 1)
doc.add_paragraph("Ticksy follows a decoupled modular monolith pattern. The React 18 SPA is distributed via Firebase CDN. Client requests communicate over HTTPS with FastAPI on AWS compute using signed JWT Bearer tokens.")
doc.add_code_block("""+-------------------+      HTTPS / JWT Bearer     +--------------------+
|  React 18 SPA     | --------------------------> |  FastAPI Backend   |
|  Firebase Hosting |                             |  AWS Uvicorn :8000 |
+-------------------+                             +---------+----------+
                                                            |
                       +------------------------------------+------------------------------------+
                       |                                    |                                    |
                       v                                    v                                    v
             PostgreSQL 14 (RDS)                  AWS S3 (fut-helpdesk)                SendGrid & Gemini API
""", "High-Level Architecture Topography")

# Part V & VI
doc.add_heading("Part IV: Complete REST API Directory (96 Endpoints)", 1)
doc.add_paragraph("The backend exposes 96 REST endpoints organized across 14 functional routers under /api:")
doc.add_table(["Router Prefix", "Domain", "Count", "Key Operations"], [
    ["/api/auth", "Authentication & SSO", "8", "login, login/form, me, moodle/sso, email-login, password-reset"],
    ["/api/tickets", "Ticket Core Operations", "16", "CRUD, pagination, threads, status, priority, FRT, reassign"],
    ["/api/dashboard", "Analytics & SLA Metrics", "12", "ticket-counts, overview, open-ticket-ageing, closure-sla"],
    ["/api/users", "User Management", "11", "agents, candidates, employees, bulk-import, profile updates"],
    ["/api/categories", "Categories", "9", "category CRUD, agent-to-category associations"],
    ["/api/batches", "Batches & FAQ", "9", "batch CRUD, FAQ Excel upload, ChromaDB status"],
    ["/api/departments", "Departments", "5", "department CRUD, agent-to-department associations"],
    ["/api/universities", "Universities", "5", "university CRUD, program hierarchies"],
    ["/api/programs", "Programs", "5", "program CRUD, email/password credentials"],
    ["/api/templates", "Templates", "5", "template CRUD, multi-entity mapping"],
    ["/api/teams", "Internal Teams", "4", "team CRUD for employee grouping"],
    ["/api/issue-types", "Issue Taxonomy", "4", "issue types and disposition taxonomy"],
    ["/api/roles", "Roles", "2", "roles lookup"],
    ["/api/statuses", "Statuses", "1", "ticket statuses lookup"]
])

# Part VII
doc.add_heading("Part V: Business Logic Formulas & Mathematical Calculations", 1)
doc.add_paragraph("Ticksy executes verified mathematical logic for operational quality:")
doc.add_bullet("**First Response Time (FRT):** Time from creation until first agent thread reply. Bucketed as Low (<12h), Medium (12-20h), High (20-24h), and Breached (>24h).")
doc.add_bullet("**Closure SLA Schemes:** Evaluates active ticket age. Standard Scheme uses 72h limit (<36h Low, 36-60h Medium, 60-72h High, >72h Breached). Academic Affairs department uses 120h limit (<60h Low, 60-96h Medium, 96-120h High, >120h Breached).")
doc.add_bullet("**Automatic Priority Updates:** Calculated hourly as max_urgency(FRT_Priority, Closure_SLA_Priority). High > Medium > Low. If Closure SLA breaches, priority escalates to High even with rapid FRT.")
doc.add_bullet("**Delayed Ticket Trigger:** Evaluates current_time > ticket.created_at + timedelta(hours=ticket.category.tat_minutes).")

# Part VIII
doc.add_heading("Part VI: Database Schema & Relational Tables", 1)
doc.add_paragraph("The database contains 20 relational tables in PostgreSQL: roles, users, teams, departments, categories, user_departments, user_categories, universities, programs, batches, user_batches, ticket_statuses, tickets, ticket_threads, issue_types, dispositions, templates, template_departments, template_categories, template_batches.")

# Part IX
doc.add_heading("Part VII: Background Jobs & External Integrations", 1)
doc.add_paragraph("APScheduler inside FastAPI lifespan executes 3 background interval jobs:")
doc.add_bullet("1. `process_emails_wrapper` (every 2m): Polls IMAP mailboxes for unseen emails from last 5 minutes, verifies sender is an employee, and appends replies or creates tickets.")
doc.add_bullet("2. `check_ticket_delays_wrapper` (every 1h): Identifies tickets past category TAT, marks is_delayed=True, and dispatches notifications.")
doc.add_bullet("3. `update_frt_priorities_wrapper` (every 1h): Recalculates priorities for all active tickets.")

# Part X
doc.add_heading("Part VIII: Production Deployment & Troubleshooting", 1)
doc.add_paragraph("Multi-cloud deployment runbooks:")
doc.add_bullet("**Frontend (Firebase):** `npm run build && firebase deploy --only hosting` under project helpdesk-edfa3.")
doc.add_bullet("**Backend (AWS):** Uvicorn ASGI on port 8000 behind AWS Application Load Balancer terminating TLS.")
doc.add_bullet("**Troubleshooting CORS:** Ensure client origin is present in BACKEND_CORS_ORIGINS.")
doc.add_bullet("**Troubleshooting 401s:** Verify JWT token expiration and static SECRET_KEY across backend restarts.")

doc.save()

# Copy to root docs and workspace root
ROOT_DOCS = os.path.abspath("d:/Tixxy/docs")
shutil.copyfile(master_pdf_path, os.path.join(ROOT_DOCS, "TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.pdf"))
shutil.copyfile(master_pdf_path, os.path.abspath("d:/Tixxy/TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.pdf"))
shutil.copyfile(master_pdf_path, os.path.abspath("d:/Tixxy/Internal-Ticksy/TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.pdf"))

# 2. DEVELOPER_ONBOARDING.pdf
dev_pdf_path = os.path.join(DOCS_DIR, "00_START_HERE", "DEVELOPER_ONBOARDING.pdf")
doc_dev = PdfDocument(dev_pdf_path, "Developer Onboarding Guide")
doc_dev.add_title_page(
    title="Ticksy Developer Onboarding & Engineering Handbook",
    subtitle="Practical Guide for Engineers Joining the Ticksy Team",
    doc_info={"Document ID": "ONBOARDING-PDF", "Audience": "Software Engineers"}
)
doc_dev.add_heading("1. Local Setup Quickstart", 1)
doc_dev.add_paragraph("Install Python 3.11+, Node.js 18+, and PostgreSQL 14+.")
doc_dev.add_code_block("""# Backend Setup
cd Internal-Ticksy/backend
python -m venv venv
.\\venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Frontend Setup
cd Internal-Ticksy/frontend
npm install
npm start
""", "Setup Commands")
doc_dev.add_heading("2. Verification & Architecture Anchors", 1)
doc_dev.add_paragraph("Interactive OpenAPI Swagger UI is available at `http://localhost:8000/docs`. The React application runs on `http://localhost:3000`.")
doc_dev.save()
shutil.copyfile(dev_pdf_path, os.path.join(ROOT_DOCS, "00_START_HERE", "DEVELOPER_ONBOARDING.pdf"))

# 3. API_REFERENCE.pdf
api_pdf_path = os.path.join(DOCS_DIR, "04_BACKEND", "API_REFERENCE.pdf")
doc_api = PdfDocument(api_pdf_path, "REST API Reference")
doc_api.add_title_page(
    title="Ticksy REST API Specification (96 Endpoints)",
    subtitle="Complete Reference for Routers, Parameters, Auth, and Schemas",
    doc_info={"Document ID": "API-PDF", "Audience": "Backend & Frontend Developers"}
)
doc_api.add_heading("1. Authentication Endpoints (/api/auth)", 1)
doc_api.add_table(["Method", "Path", "Request Body / Params", "Auth", "Function & Purpose"], [
    ["GET", "/api/auth/me", "None", "Bearer Token", "get_current_user_info(): Returns active user profile"],
    ["POST", "/api/auth/login", "LoginRequest {email, password}", "Public", "login(): Issues JWT token for JSON clients"],
    ["POST", "/api/auth/login/form", "OAuth2PasswordRequestForm", "Public", "login_form(): Swagger UI compatible form login"],
    ["GET", "/api/auth/moodle/sso", "token: str (query)", "Public", "moodle_sso(): Handles JWT SSO redirect from Moodle"],
    ["GET", "/api/auth/email-login", "token: str (query)", "Public", "email_auto_login(): Direct login from email links"],
    ["POST", "/api/auth/password-reset/request", "PasswordResetRequest {email}", "Public", "request_password_reset(): Dispatches reset token email"],
    ["POST", "/api/auth/password-reset/verify", "PasswordResetVerify {token}", "Public", "verify_reset_token(): Validates reset token"],
    ["POST", "/api/auth/password-reset/complete", "PasswordResetComplete {token, password}", "Public", "complete_password_reset(): Sets new password"]
])
doc_api.add_heading("2. Ticket Endpoints (/api/tickets)", 1)
doc_api.add_table(["Method", "Path", "Query / Body", "Auth", "Function & Purpose"], [
    ["POST", "/api/tickets/", "Multipart: title, description, category_id, files", "Active User", "create_ticket(): Creates ticket & routes to agent"],
    ["GET", "/api/tickets/", "status, priority, agent, category, skip, limit", "Active User", "get_my_tickets(): Role-scoped ticket listing"],
    ["GET", "/api/tickets/paginated", "page, page_size, status, priority, frt_bucket", "Active User", "get_tickets_paginated(): Server-side paginated list"],
    ["GET", "/api/tickets/{id}", "ticket_id (path)", "Active User", "get_ticket_by_id(): Returns ticket details"],
    ["POST", "/api/tickets/{id}/threads", "Multipart: message, files", "Active User", "create_thread(): Adds conversation reply"],
    ["PUT", "/api/tickets/{id}/status", "{status_id: int}", "Agent/Admin", "update_ticket_status(): Updates ticket state"],
    ["PUT", "/api/tickets/{id}/priority", "{priority: 'high'|'medium'|'low'}", "Agent/Admin", "update_ticket_priority(): Manual priority override"]
])
doc_api.save()
shutil.copyfile(api_pdf_path, os.path.join(ROOT_DOCS, "04_BACKEND", "API_REFERENCE.pdf"))

# 4. DATABASE_SCHEMA.pdf
db_pdf_path = os.path.join(DOCS_DIR, "06_DATABASE", "DATABASE_SCHEMA.pdf")
doc_db = PdfDocument(db_pdf_path, "Database Schema Directory")
doc_db.add_title_page(
    title="Ticksy PostgreSQL Database Schema (20 Tables)",
    subtitle="Entity Definitions, Column Types, Constraints, and Keys",
    doc_info={"Document ID": "DB-SCHEMA-PDF", "Audience": "DBAs & Backend Engineers"}
)
doc_db.add_heading("1. Core Tables Summary", 1)
doc_db.add_paragraph("Ticksy defines 20 relational database tables in PostgreSQL:")
doc_db.add_bullet("**Identity & Access:** `roles`, `users`, `teams`")
doc_db.add_bullet("**Organization:** `departments`, `categories`, `user_departments`, `user_categories`")
doc_db.add_bullet("**Academic Structure:** `universities`, `programs`, `batches`, `user_batches`")
doc_db.add_bullet("**Ticketing & Conversations:** `ticket_statuses`, `tickets`, `ticket_threads`")
doc_db.add_bullet("**Classification:** `issue_types`, `dispositions`")
doc_db.add_bullet("**Templates:** `templates`, `template_departments`, `template_categories`, `template_batches`")
doc_db.save()
shutil.copyfile(db_pdf_path, os.path.join(ROOT_DOCS, "06_DATABASE", "DATABASE_SCHEMA.pdf"))

print("All primary PDF documents generated successfully!")
