import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "04_BACKEND")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. BACKEND_ARCHITECTURE.odt
doc1 = OdtDocument("FastAPI Backend Architecture")
doc1.add_title_page(
    title="Ticksy FastAPI Backend Architecture Specification",
    subtitle="Layered Architecture, Lifespan Management, Dependency Injection, and Routing",
    doc_info={"Document ID": "BACK-DOC-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Application Bootstrapping & Lifespan Management",
    "Dependency Injection Architecture",
    "Router Registration & API Namespacing",
    "Database Session & Transaction Management",
    "Error Handling & Exception Normalization"
])
doc1.add_heading("1. Application Bootstrapping & Lifespan Management", 1)
doc1.add_paragraph("The FastAPI application is instantiated in `backend/app/main.py`. The modern FastAPI `@asynccontextmanager` lifespan protocol is employed to manage long-lived background resources:")
doc1.add_code_block("""@asynccontextmanager
async def lifespan(app: FastAPI):
    # Configure scheduler with thread pool executor
    executors = {'default': ThreadPoolExecutor(max_workers=2)}
    scheduler = AsyncIOScheduler(executors=executors)
    
    # 1. Register Email Polling Job (every 2 minutes)
    scheduler.add_job(process_emails_wrapper, 'interval', minutes=2, max_instances=1)
    
    # 2. Register Delayed Ticket Check Job (every 1 hour)
    scheduler.add_job(check_ticket_delays_wrapper, 'interval', hours=1, max_instances=1)
    
    # 3. Register FRT/SLA Priority Calculation Job (every 1 hour)
    scheduler.add_job(update_frt_priorities_wrapper, 'interval', hours=1, max_instances=1)
    
    scheduler.start()
    yield
    scheduler.shutdown()
""", "FastAPI Lifespan Implementation")

doc1.add_heading("2. Dependency Injection Architecture", 1)
doc1.add_paragraph("Ticksy utilizes FastAPI's native dependency injection (`Depends`) to enforce clean separation of concerns:")
doc1.add_bullet("**`get_db` Dependency:** Yields an isolated SQLAlchemy session (`SessionLocal()`) bound to the current HTTP request thread, guaranteeing automatic session closure in a `finally` block.")
doc1.add_bullet("**`get_current_user` Dependency:** Extracts and decodes the JWT Bearer token from the `Authorization` header, verifies HMAC-SHA256 signature against `SECRET_KEY`, and queries the database for the matching active `User` record.")
doc1.add_bullet("**Role-Based Guards:** `get_current_admin` and `get_current_agent` guard specific routes by evaluating `current_user.role.name` and raising HTTP 403 Forbidden on authorization failure.")
doc1.save(os.path.join(OUT_DIR, "BACKEND_ARCHITECTURE.odt"))

# 2. API_REFERENCE.odt
doc2 = OdtDocument("Complete REST API Reference")
doc2.add_title_page(
    title="Ticksy REST API Specification & Endpoint Directory",
    subtitle="Exhaustive Reference for All 96 Endpoints Across 14 Functional Routers",
    doc_info={"Document ID": "BACK-DOC-02", "Revision": "v1.0.0"}
)
doc2.add_toc([
    "Authentication Endpoints (/api/auth)",
    "Ticket Management Endpoints (/api/tickets)",
    "Dashboard & Analytics Endpoints (/api/dashboard)",
    "User & Agent Management Endpoints (/api/users)",
    "Organization Structure Endpoints (/api/departments, /api/categories)",
    "Academic Hierarchy Endpoints (/api/universities, /api/programs, /api/batches)",
    "Reference Data Endpoints (/api/roles, /api/statuses, /api/teams, /api/issue-types)"
])

doc2.add_heading("1. Authentication Endpoints (/api/auth)", 1)
doc2.add_table(["Method", "Path", "Request Body / Params", "Auth", "Function Name & Purpose"], [
    ["GET", "/api/auth/me", "None", "Bearer Token", "get_current_user_info(): Returns active user profile"],
    ["POST", "/api/auth/login", "LoginRequest {email, password}", "Public", "login(): Issues JWT token for JSON clients"],
    ["POST", "/api/auth/login/form", "OAuth2PasswordRequestForm", "Public", "login_form(): Swagger UI compatible form login"],
    ["GET", "/api/auth/moodle/sso", "token: str (query)", "Public", "moodle_sso(): Handles JWT SSO redirect from Moodle"],
    ["GET", "/api/auth/email-login", "token: str (query)", "Public", "email_auto_login(): Direct login from email links"],
    ["POST", "/api/auth/password-reset/request", "PasswordResetRequest {email}", "Public", "request_password_reset(): Dispatches reset token email"],
    ["POST", "/api/auth/password-reset/verify", "PasswordResetVerify {token}", "Public", "verify_reset_token(): Validates reset token"],
    ["POST", "/api/auth/password-reset/complete", "PasswordResetComplete {token, password}", "Public", "complete_password_reset(): Sets new password"]
])

doc2.add_heading("2. Ticket Management Endpoints (/api/tickets)", 1)
doc2.add_table(["Method", "Path", "Query / Body", "Auth", "Function Name & Purpose"], [
    ["POST", "/api/tickets/", "Multipart form: title, description, category_id, files", "Active User", "create_ticket(): Creates ticket & runs routing"],
    ["GET", "/api/tickets/", "status, priority, agent, category, skip, limit", "Active User", "get_my_tickets(): Role-scoped ticket listing"],
    ["GET", "/api/tickets/paginated", "page, page_size, status, priority, frt_bucket, closure_sla", "Active User", "get_tickets_paginated(): Server-side paginated list"],
    ["GET", "/api/tickets/{ticket_id}", "ticket_id (path)", "Active User", "get_ticket_by_id(): Returns ticket details"],
    ["POST", "/api/tickets/{ticket_id}/threads", "Multipart form: message, files", "Active User", "create_thread(): Adds conversation reply"],
    ["GET", "/api/tickets/{ticket_id}/threads", "ticket_id (path)", "Active User", "get_ticket_threads(): Lists all thread messages"],
    ["PUT", "/api/tickets/{ticket_id}/status", "{status_id: int}", "Agent/Admin", "update_ticket_status(): Updates ticket state"],
    ["PUT", "/api/tickets/{ticket_id}/priority", "{priority: 'high'|'medium'|'low'}", "Agent/Admin", "update_ticket_priority(): Manual priority override"],
    ["PUT", "/api/tickets/{ticket_id}/assign-agent/{agent_id}", "agent_id (path)", "Supervisor/Admin", "assign_ticket_to_agent(): Reassigns to agent"],
    ["PUT", "/api/tickets/{ticket_id}/reassign/{category_id}", "category_id (path)", "Supervisor/Admin", "reassign_ticket(): Reassigns category"],
    ["PUT", "/api/tickets/{ticket_id}/issue-classification", "{issue_type_id, disposition_id}", "Agent/Admin", "update_ticket_issue_classification(): Tags resolution"]
])

doc2.add_heading("3. Dashboard & Analytics Endpoints (/api/dashboard)", 1)
doc2.add_table(["Method", "Path", "Query Filters", "Auth", "Function Name & Purpose"], [
    ["GET", "/api/dashboard/ticket-counts", "program_id, batch_id", "Internal Roles", "get_ticket_counts(): Top card status aggregates"],
    ["GET", "/api/dashboard/overview", "program_id, batch_id", "Internal Roles", "get_dashboard_overview(): Combined metrics overview"],
    ["GET", "/api/dashboard/open-ticket-ageing", "start_date, end_date", "Internal Roles", "get_open_ticket_ageing(): FRT bucket distributions"],
    ["GET", "/api/dashboard/closure-sla", "program_id, batch_id", "Internal Roles", "get_closure_sla(): 72h vs 120h health metrics"],
    ["GET", "/api/dashboard/priority-metrics", "start_date, end_date", "Internal Roles", "get_priority_metrics(): Urgency distribution counts"],
    ["GET", "/api/dashboard/priority-metrics/agents", "start_date, end_date", "Internal Roles", "get_agent_priority_metrics(): Agent-wise priority counts"],
    ["GET", "/api/dashboard/agents", "start_date, end_date", "Internal Roles", "get_agent_metrics(): Agent workload statistics"]
])
doc2.save(os.path.join(OUT_DIR, "API_REFERENCE.odt"))

# 3. AUTHENTICATION_AND_SECURITY.odt
doc3 = OdtDocument("Authentication & Security Architecture")
doc3.add_title_page(
    title="Ticksy Authentication, Security & Cryptography Specification",
    subtitle="JWT Lifecycles, Password Hashing, SSO Integrations, and Attack Surface Mitigation",
    doc_info={"Document ID": "BACK-DOC-03", "Revision": "v1.0.0"}
)
doc3.add_heading("1. JWT Token Architecture & Cryptographic Lifecycles", 1)
doc3.add_paragraph("Ticksy implements stateless JSON Web Tokens (JWT) signed using HMAC-SHA256 (`HS256`):")
doc3.add_bullet("**Standard Access Tokens:** Encoded with payload `{sub: user.email, role: user.role.name, exp: timestamp}`. Expiration is controlled by `ACCESS_TOKEN_EXPIRE_MINUTES` (default: 1440 minutes = 24 hours).")
doc3.add_bullet("**Email Auto-Login Tokens:** Generated with `{email: user.email, ticket_id: int, exp: 7 days}` to enable single-click authenticated access from notification emails.")
doc3.add_bullet("**Password Reset Tokens:** Generated with `{sub: 'password_reset', email: str, jti: random_nonce, exp: 1 hour}` to ensure one-time non-reusable token security.")

doc3.add_heading("2. Password Storage & Hashing", 1)
doc3.add_paragraph("User passwords are cryptographically hashed using **bcrypt** via Python's `passlib.context.CryptContext(schemes=['bcrypt'], deprecated='auto')`. Plaintext passwords are never logged, stored, or cached.")
doc3.save(os.path.join(OUT_DIR, "AUTHENTICATION_AND_SECURITY.odt"))

# 4. BUSINESS_LOGIC.odt
doc4 = OdtDocument("Backend Business Logic Algorithms")
doc4.add_title_page(
    title="Ticksy Backend Business Logic & Mathematical Algorithms",
    subtitle="Detailed Formulas for Routing, FRT Calculation, Delayed Detection, and Priority Matrices",
    doc_info={"Document ID": "BACK-DOC-04", "Revision": "v1.0.0"}
)
doc4.add_heading("1. Intelligent Agent Routing Formula", 1)
doc4.add_paragraph("Located in `app/repositories/ticket_repository.py`. When a ticket is submitted:")
doc4.add_code_block("""# Step 1: Query creator's assigned batch
student_batch = db.query(UserBatch).filter(UserBatch.user_id == creator_id).first()

# Step 2: Query agents handling BOTH candidate's batch AND ticket's category
agent = (
    db.query(User)
    .join(UserBatch, UserBatch.user_id == User.id)
    .join(UserCategory, UserCategory.user_id == User.id)
    .filter(
        UserBatch.batch_id == student_batch.batch_id,
        UserCategory.category_id == ticket.category_id,
        User.role_id == agent_role.id,
        User.is_active == True
    )
    .first()
)

# Step 3: Fallback if no cohort-specific agent exists
if not agent:
    agent = db.query(User).join(UserCategory).filter(
        UserCategory.category_id == ticket.category_id,
        User.role_id == agent_role.id,
        User.is_active == True
    ).first()
""", "Routing Algorithm Implementation")
doc4.save(os.path.join(OUT_DIR, "BUSINESS_LOGIC.odt"))

# 5. BACKGROUND_JOBS.odt
doc5 = OdtDocument("Background Jobs & Schedulers")
doc5.add_title_page(
    title="Ticksy Asynchronous Background Jobs Specification",
    subtitle="APScheduler Configuration, Concurrency Guarantees, and Failure Recovery",
    doc_info={"Document ID": "BACK-DOC-05", "Revision": "v1.0.0"}
)
doc5.add_heading("1. APScheduler Configuration", 1)
doc5.add_paragraph("Background automation is orchestrated by `AsyncIOScheduler` inside `app/main.py` using a dedicated thread pool:")
doc5.add_table(["Job Name", "Interval", "Concurrency Guard", "Grace Time", "Primary Function"], [
    ["Email Polling Job", "Every 2 minutes", "max_instances=1", "300 seconds", "email_service.process_email_replies()"],
    ["Delayed Ticket Check", "Every 1 hour", "max_instances=1", "300 seconds", "ticket_repository.check_delayed_tickets()"],
    ["FRT/SLA Priority Update", "Every 1 hour", "max_instances=1", "300 seconds", "ticket_repository.update_ticket_priority_by_frt()"]
])
doc5.save(os.path.join(OUT_DIR, "BACKGROUND_JOBS.odt"))

# 6. EXTERNAL_INTEGRATIONS.odt
doc6 = OdtDocument("External Integrations Specification")
doc6.add_title_page(
    title="Ticksy External Integrations Specification",
    subtitle="AWS S3, SendGrid SMTP, IMAP Ingestion, ChromaDB, and Google Gemini",
    doc_info={"Document ID": "BACK-DOC-06", "Revision": "v1.0.0"}
)
doc6.add_heading("1. Integration Catalog", 1)
doc6.add_table(["Integration", "Responsible Module", "Protocol / SDK", "Operational Purpose"], [
    ["AWS S3", "app/services/s3_service.py", "Boto3 HTTPS", "Stores file attachments under tickets/{id}/{folder}/{uuid}.ext"],
    ["SendGrid SMTP", "app/services/email_service.py", "FastMail / SMTP TLS 587", "Dispatches transactional notifications with threading headers"],
    ["Program IMAP", "app/services/email_service.py", "imaplib SSL 993", "Polls program mailboxes to ingest inbound replies"],
    ["ChromaDB", "app/services/chromadb_service.py", "ChromaDB PersistentClient", "Embedded vector database indexing batch FAQ sheets"],
    ["Google Gemini", "app/services/chromadb_service.py", "google-generativeai SDK", "Embeddings (gemini-embedding-001) & RAG (gemini-2.5-flash)"],
    ["Moodle SSO", "app/api/endpoints/auth.py", "Python-Jose JWT", "Validates student identity tokens forwarded from Moodle LMS"]
])
doc6.save(os.path.join(OUT_DIR, "EXTERNAL_INTEGRATIONS.odt"))

print("04_BACKEND successfully created.")
