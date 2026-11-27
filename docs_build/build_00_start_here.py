import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
os.makedirs(os.path.join(DOCS_DIR, "00_START_HERE"), exist_ok=True)

# 1. README.md
readme_path = os.path.join(DOCS_DIR, "00_START_HERE", "README.md")
with open(readme_path, "w", encoding="utf-8") as f:
    f.write("""# Ticksy Enterprise Helpdesk — Master Documentation Portal

Welcome to the definitive architectural, operational, and development documentation repository for **Ticksy by Futurense**.

## Documentation Repository Index

| Directory | Topic | Key Deliverables |
|:---|:---|:---|
| **00_START_HERE** | Developer entry point & terminology | `DEVELOPER_ONBOARDING.odt`, `PROJECT_GLOSSARY.odt` |
| **01_BUSINESS_DOCUMENTATION** | Problem domain, user roles, lifecycle | `PROJECT_OVERVIEW.odt`, `BUSINESS_WORKFLOWS.odt`, `USER_ROLES_AND_PERMISSIONS.odt`, `TICKET_LIFECYCLE.odt` |
| **02_ARCHITECTURE** | System designs, C4 model, ADRs | `SYSTEM_ARCHITECTURE.odt`, `C4_ARCHITECTURE.odt`, `COMPONENT_ARCHITECTURE.odt`, `DEPLOYMENT_ARCHITECTURE.odt`, `ARCHITECTURE_DECISIONS.odt` |
| **03_UML_DIAGRAMS** | UML diagrams (Use Case, Class, Sequence, etc.) | `UML_DIAGRAMS.odt`, Markdown specs, Mermaid `.mmd`, Draw.io `.xml` |
| **04_BACKEND** | FastAPI internals, APIs, auth, background jobs | `BACKEND_ARCHITECTURE.odt`, `API_REFERENCE.odt` (96 endpoints), `AUTHENTICATION_AND_SECURITY.odt`, `BUSINESS_LOGIC.odt`, `BACKGROUND_JOBS.odt`, `EXTERNAL_INTEGRATIONS.odt` |
| **05_FRONTEND** | React 18 SPA, context, routing, UI components | `FRONTEND_ARCHITECTURE.odt`, `COMPONENT_HIERARCHY.odt`, `ROUTING_AND_AUTHENTICATION.odt`, `API_INTEGRATION.odt` |
| **06_DATABASE** | PostgreSQL schema (20 tables), query & index analysis | `DATABASE_ARCHITECTURE.odt`, `DATABASE_SCHEMA.odt`, `ER_DIAGRAM.md`, `QUERY_ANALYSIS.odt`, `INDEX_ANALYSIS.odt` |
| **07_DEVOPS** | Environments, setup, Firebase/AWS deployment | `LOCAL_SETUP.odt`, `ENVIRONMENT_CONFIGURATION.odt`, `PRODUCTION_DEPLOYMENT.odt`, `TROUBLESHOOTING.odt` |
| **08_QUALITY_AND_AUDIT** | Security, performance, testing, technical debt | `SECURITY_AUDIT.odt`, `PERFORMANCE_AUDIT.odt`, `TESTING_STRATEGY.odt`, `TECHNICAL_DEBT.odt` |
| **09_FUTURE_IMPROVEMENTS** | Architectural roadmap & refactoring plan | `RECOMMENDATIONS.odt`, `FUTURE_ARCHITECTURE.odt` |
| **Root Master Document** | Consolidated comprehensive manual | `TICKSY_COMPLETE_TECHNICAL_DOCUMENTATION.odt` |

---
**Maintained by:** Futurense Technologies Platform Engineering Team  
**Verification Date:** November 2026
""")
print(f"Generated: {readme_path}")

# 2. DEVELOPER_ONBOARDING.odt
doc = OdtDocument("Developer Onboarding Guide")
doc.add_title_page(
    title="Developer Onboarding & Engineering Handbook",
    subtitle="Comprehensive Step-by-Step Guide for Engineering New Hires",
    doc_info={
        "Target Audience": "Senior, Mid-level & Junior Backend/Frontend Engineers",
        "Prerequisites": "Python 3.11+, Node.js 18+, PostgreSQL 14+, AWS CLI, Firebase CLI",
        "Document Version": "v1.0.0"
    }
)
doc.add_toc([
    "Executive Overview & Technology Stack",
    "Local Development Environment Setup",
    "Backend Configuration & Bootstrapping",
    "Frontend Configuration & Bootstrapping",
    "Database Initialization & Seed Data",
    "End-to-End Verification & Sanity Testing",
    "Core Codebase Navigation Guide",
    "Debugging, Logging & Troubleshooting Workflows",
    "Feature Development & Testing Lifecycle"
])

doc.add_heading("1. Executive Overview & Technology Stack", 1)
doc.add_paragraph("Welcome to the **Ticksy** development team at Futurense Technologies. Ticksy is our mission-critical enterprise helpdesk and academic support ticketing platform. It connects candidates, employees, academic supervisors, department managers, agents, and platform administrators.")
doc.add_paragraph("As an engineer maintaining or extending Ticksy, you will be working with a modern two-tier decoupled architecture:")
doc.add_bullet("**Backend Application:** FastAPI (Python 3.11+) asynchronous framework providing REST APIs under `/api`, SQLAlchemy ORM for relational persistence, APScheduler for scheduled background automation, SendGrid SMTP / IMAP for email synchronization, Boto3 for AWS S3 attachments, and Google Gemini / ChromaDB for AI-powered automated ticket replies.")
doc.add_bullet("**Frontend Single Page Application:** React 18, React Router v6, Material-UI (MUI v5), Tailwind CSS, Recharts for visual analytics, and Axios for HTTP/JWT client communication.")
doc.add_bullet("**Databases & Storage:** PostgreSQL 14+ (hosted on AWS RDS in production), AWS S3 bucket (`fut-helpdesk`) for user attachments, and local persistent ChromaDB embeddings.")
doc.add_bullet("**Hosting Infrastructure:** Frontend deployed to Firebase Hosting (`helpdesk-edfa3`), backend deployed to AWS EC2 / ECS running Uvicorn.")

doc.add_heading("2. Local Development Environment Setup", 1)
doc.add_paragraph("To run Ticksy on your local machine, ensure you have the following prerequisites installed:")
doc.add_bullet("Python 3.11.x or 3.12.x (installed and accessible in PATH)")
doc.add_bullet("Node.js 18.x or 20.x with npm 9+")
doc.add_bullet("PostgreSQL 14 or 15 server running locally on port 5432")
doc.add_bullet("Git version control")

doc.add_heading("3. Backend Configuration & Bootstrapping", 1)
doc.add_paragraph("Follow these exact steps to prepare and launch the FastAPI backend:")
doc.add_code_block("""# Navigate to backend directory
cd Internal-Ticksy/backend

# Create Python virtual environment
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\\venv\\Scripts\\Activate.ps1
# Linux/macOS:
source venv/bin/activate

# Install all backend dependencies
pip install -r requirements.txt

# Create .env configuration file in backend/.env
# Example configuration:
DATABASE_URL=postgresql://postgres:password@localhost:5432/fut_helpdesk
SECRET_KEY=ticksy-super-secret-developer-key-32chars
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
BACKEND_CORS_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]
API_URL=http://localhost:8000/api
FRONTEND_URL=http://localhost:3000
AWS_ACCESS_KEY_ID=mock_or_dev_key
AWS_SECRET_ACCESS_KEY=mock_or_dev_secret
AWS_REGION=ap-south-1
AWS_S3_BUCKET=fut-helpdesk
GEMINI_API_KEY=mock_or_dev_gemini_key
MOODLE_SECRET_KEY=mock_moodle_secret
MOODLE_ISSUER=moodle

# Launch backend with Uvicorn auto-reload
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
""", "Backend Bootstrap Commands")

doc.add_alert("When the backend starts, APScheduler automatically registers 3 background jobs: email processing (every 2m), delayed ticket check (every 1h), and FRT/SLA priority update (every 1h).", "important", "Scheduler Lifespan")

doc.add_heading("4. Frontend Configuration & Bootstrapping", 1)
doc.add_paragraph("To set up the React client:")
doc.add_code_block("""# Navigate to frontend directory
cd Internal-Ticksy/frontend

# Install dependencies
npm install

# Verify src/config.js points to your local backend:
# export const API_URL = 'http://localhost:8000/api';
# export const APP_NAME = 'Ticksy By Futurense';

# Start React development server
npm start
""", "Frontend Bootstrap Commands")

doc.add_paragraph("The frontend development server will launch at `http://localhost:3000`.")

doc.add_heading("5. Database Initialization & Seed Data", 1)
doc.add_paragraph("Ticksy uses SQLAlchemy declarative models (`backend/app/db/models`). If setting up a fresh database, execute the table creations and migrations in order:")
doc.add_bullet("1. Run initial schema setup using your PostgreSQL client or SQLAlchemy create_all.")
doc.add_bullet("2. Run migration scripts located in `backend/app/db/migrations/`:")
doc.add_code_block("""python -m app.db.migrations.add_priority_to_tickets
python -m app.db.migrations.add_internal_teams
python -m app.db.migrations.add_templates
python -m app.db.migrations.add_system_flag_to_ticket_threads
python -m app.db.migrations.add_closed_by_and_closed_at_to_tickets
""", "Migration Commands")
doc.add_bullet("3. Ensure initial core records exist in `roles` (admin, agent, candidate, department-manager, department-supervisor, employee) and `ticket_statuses` (open, in-progress, closed, not-applicable).")

doc.add_heading("6. Core Codebase Navigation Guide", 1)
doc.add_paragraph("To navigate the codebase productively, understand these critical file anchors:")
doc.add_table(["Functional Layer", "Primary File Path", "Architectural Responsibility"], [
    ["App Lifespan & Jobs", "backend/app/main.py", "FastAPI app factory, CORS setup, APScheduler jobs"],
    ["Central Router", "backend/app/api/endpoints/api_router.py", "Aggregates all 14 endpoint modules under /api"],
    ["Authentication Dep", "backend/app/core/auth.py", "OAuth2 password bearer, JWT verification, role checks"],
    ["Security Utilities", "backend/app/core/security.py", "Passlib bcrypt hashing, token encoders"],
    ["Ticket Repository", "backend/app/repositories/ticket_repository.py", "Ticket creation, routing, FRT, SLA, priority"],
    ["Dashboard Repository", "backend/app/repositories/dashboard_repository.py", "Aggregations for FRT buckets, SLA, age metrics"],
    ["Email Service", "backend/app/services/email_service.py", "IMAP poller, SendGrid notifications, HTML templates"],
    ["AI / RAG Service", "backend/app/services/chromadb_service.py", "Gemini embedding generation, ChromaDB similarity"],
    ["Frontend Routing", "frontend/src/App.js", "Route definitions, PrivateRoute and DefaultRoute guards"],
    ["Auth Context", "frontend/src/context/AuthContext.jsx", "User state, token persistence, checkAuth lifecycle"],
    ["Ticket Detail View", "frontend/src/pages/tickets/TicketView.jsx", "Thread conversation, priority, assignment, attachments"]
])

doc.add_heading("7. Debugging, Logging & Troubleshooting Workflows", 1)
doc.add_bullet("**Interactive Swagger UI:** Visit `http://localhost:8000/docs` to test any REST API endpoint directly. Authenticate using the Authorize button using OAuth2 form login (`/api/auth/login/form`).")
doc.add_bullet("**Browser Network Tab:** Inspect API requests to verify `Authorization: Bearer <jwt_token>` is attached. If a 401 Unauthorized occurs, `api.js` automatically clears localStorage and redirects to `/login`.")
doc.add_bullet("**Backend Log Levels:** Configured in `app/main.py` at `INFO` level. Scheduler jobs run quietly at `DEBUG` or `WARNING` level to prevent terminal log pollution.")

doc.save(os.path.join(DOCS_DIR, "00_START_HERE", "DEVELOPER_ONBOARDING.odt"))

# 3. PROJECT_GLOSSARY.odt
glossary_doc = OdtDocument("Project Glossary & Terminology")
glossary_doc.add_title_page(
    title="Ticksy Project Glossary & Domain Terminology",
    subtitle="Standardized Dictionary of Business, Academic, and Technical Concepts",
    doc_info={
        "Scope": "Ticksy Enterprise Helpdesk System",
        "Document Version": "v1.0.0"
    }
)
glossary_doc.add_heading("1. Business & Domain Terminology", 1)
glossary_doc.add_table(["Term", "Definition", "Code Representation"], [
    ["Candidate", "A student enrolled in a Futurense academic program who creates support tickets.", "Role 'candidate', users.role_id"],
    ["Agent", "A support representative assigned to resolve tickets in specific categories and batches.", "Role 'agent', user_categories, user_batches"],
    ["Department Supervisor", "A supervisor overseeing agents and tickets within specific department categories.", "Role 'department-supervisor'"],
    ["Department Manager", "A manager with analytical and oversight responsibility across entire departments.", "Role 'department-manager'"],
    ["Employee", "Internal staff member who submits internal operational tickets via email or web.", "Role 'employee', users.team_id"],
    ["Team", "Internal organizational team (e.g., HR, Finance, Operations) grouping employees.", "Model Team, table teams"],
    ["Category", "Subject classification for tickets with specific turnaround time limits (e.g., Fee Inquiry, LMS).", "Model Category, table categories"],
    ["TAT (Turnaround Time)", "Target resolution duration allocated to a category, stored in tat_minutes (hours).", "Category.tat_minutes"],
    ["FRT (First Response Time)", "Time duration from ticket creation until the first agent response is posted.", "calculate_first_response_time()"],
    ["Resolution SLA", "Target age threshold for closing active tickets (72h default, 120h Academic Affairs).", "get_closure_sla_metrics()"],
    ["Delayed Ticket", "A ticket whose elapsed lifetime exceeds its category's configured TAT limit.", "Ticket.is_delayed, check_delayed_tickets()"],
    ["Template", "Preconfigured permission preset mapping a group of departments, categories, and batches.", "Model Template, table templates"],
    ["Issue Classification", "Secondary taxonomy tagging root cause and resolution outcome on resolved tickets.", "Model IssueType, Model Disposition"]
])

glossary_doc.add_heading("2. Technical & Architectural Terminology", 1)
glossary_doc.add_table(["Technical Term", "Definition in Ticksy", "Implementation Context"], [
    ["Lifespan Context", "FastAPI async context manager initializing and shutting down APScheduler background jobs.", "backend/app/main.py:lifespan"],
    ["Joinedload", "SQLAlchemy eager loading strategy issuing SQL JOINs to prevent N+1 query performance degradation.", "options(joinedload(Ticket.creator))"],
    ["Moodle SSO", "Single Sign-On authentication integration decoding JWT tokens generated by Moodle LMS.", "/api/auth/moodle/sso"],
    ["ChromaDB", "Embedded vector database storing FAQ question embeddings for automated semantic search.", "chromadb_service.py"],
    ["Gemini Embedding", "Google Generative AI model (`gemini-embedding-001`) converting text into dense vector representations.", "generate_embeddings() in chromadb_service.py"],
    ["FastMail", "Asynchronous Python email delivery client communicating with SendGrid over SMTP TLS.", "email_service.py:FastMail"],
    ["IMAP Poller", "Scheduled background task logging into program mailboxes to ingest inbound replies as threads.", "email_service.py:process_email_replies()"]
])
glossary_doc.save(os.path.join(DOCS_DIR, "00_START_HERE", "PROJECT_GLOSSARY.odt"))

print("00_START_HERE documents successfully created.")
