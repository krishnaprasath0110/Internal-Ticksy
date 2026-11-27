import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "01_BUSINESS_DOCUMENTATION")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. PROJECT_OVERVIEW.odt
doc1 = OdtDocument("Project Overview & Problem Domain")
doc1.add_title_page(
    title="Ticksy Helpdesk: Business Overview & Problem Domain",
    subtitle="Enterprise Helpdesk Architecture for Multi-University Educational Programs",
    doc_info={"Document ID": "BIZ-DOC-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Business Problem & Justification",
    "Key Stakeholders & User Demographics",
    "Core Capabilities & Value Proposition",
    "Academic Hierarchy & Institutional Taxonomy",
    "Operational Metrics & Executive Dashboards"
])
doc1.add_heading("1. Business Problem & Justification", 1)
doc1.add_paragraph("Futurense Technologies operates high-intensity educational and bridge programs in collaboration with major academic institutions (universities). Hundreds of candidates (students) across multiple cohorts (batches) undergo training simultaneously.")
doc1.add_paragraph("Prior to Ticksy, support queries were handled through fragmented communication channels including uncoordinated email threads, WhatsApp messages, and LMS discussion forums. This fragmentation caused severe operational challenges:")
doc1.add_bullet("**Lack of Centralized Tracking:** Queries were lost or duplicated across multiple support representatives.")
doc1.add_bullet("**No SLA Accountability:** Without automated First Response Time (FRT) and turnaround time (TAT) monitoring, student inquiries lingered unresolved for days.")
doc1.add_bullet("**Absence of Academic Scoping:** Support staff lacked context regarding the student's enrolled program, specific batch, or university partner.")
doc1.add_bullet("**Inefficient Email Workflows:** Instructors and agents spent excessive hours manually triaging and routing basic repetitive queries.")
doc1.add_paragraph("Ticksy was engineered as an internal helpdesk platform to centralize, automate, and measure all support interactions across the entire student lifecycle.")

doc1.add_heading("2. Key Stakeholders & User Demographics", 1)
doc1.add_paragraph("Ticksy serves six distinct user personas across internal and external user groups:")
doc1.add_bullet("**Candidates (Students):** External users enrolled in academic programs. They create tickets for academic, technical, administrative, or fee-related issues and interact via ticket threads.")
doc1.add_bullet("**Support Agents:** Internal specialists assigned to specific ticket categories and batches. They diagnose issues, post replies, adjust statuses, and resolve tickets.")
doc1.add_bullet("**Department Supervisors:** Team leads who monitor agent performance, reassign tickets, review ageing queries, and oversee category queues.")
doc1.add_bullet("**Department Managers:** Operational leaders who track overall departmental health, FRT breach distributions, and closure SLA compliance.")
doc1.add_bullet("**Employees (Internal Staff):** Non-student staff members belonging to operational teams (e.g., HR, Finance) who submit internal helpdesk tickets.")
doc1.add_bullet("**System Administrators:** Full administrative control over users, departments, categories, universities, programs, batches, templates, and system configuration.")

doc1.add_heading("3. Academic Hierarchy & Institutional Taxonomy", 1)
doc1.add_paragraph("Ticksy models the real-world structure of Futurense's university partnerships through a strict three-tier relational hierarchy:")
doc1.add_diagram("Institutional Academic Hierarchy", """
┌────────────────────────────────────────────────────────┐
│                      University                        │
│          (e.g., IIT Jodhpur, Deakin University)        │
└───────────────────────────┬────────────────────────────┘
                            │ 1 : N
                            ▼
┌────────────────────────────────────────────────────────┐
│                        Program                         │
│     (e.g., BSc Applied AI, Executive MTech in DS)      │
│      - Configured with dedicated inbound email address │
└───────────────────────────┬────────────────────────────┘
                            │ 1 : N
                            ▼
┌────────────────────────────────────────────────────────┐
│                         Batch                          │
│          (e.g., Cohort 2024-B1, Weekend Cohort)        │
│          - Candidates and Agents assigned to Batch     │
└────────────────────────────────────────────────────────┘
""")
doc1.add_paragraph("This hierarchy enables precise query routing: an agent assigned to 'Technical Support' for 'Cohort 2024-B1' will automatically receive tickets created by candidates belonging to that exact batch.")
doc1.save(os.path.join(OUT_DIR, "PROJECT_OVERVIEW.odt"))

# 2. BUSINESS_WORKFLOWS.odt
doc2 = OdtDocument("Business Workflows Specification")
doc2.add_title_page(
    title="Ticksy Business Workflows & Interaction Architecture",
    subtitle="End-to-End Operational Workflows Across Web, Email, and Automated Channels",
    doc_info={"Document ID": "BIZ-DOC-02", "Revision": "v1.0.0"}
)
doc2.add_toc([
    "Candidate Ticket Creation Workflow",
    "Intelligent Multi-Tier Ticket Assignment Workflow",
    "Conversation & Multi-Channel Reply Workflow",
    "Inbound Email Processing & Threading Workflow",
    "Ticket Resolution, Classification & Closure Workflow",
    "Automated Priority Calculation & Escalation Workflow"
])
doc2.add_heading("1. Candidate Ticket Creation Workflow", 1)
doc2.add_paragraph("A candidate initiates support by navigating to `/tickets/new` in the React frontend. The step-by-step workflow unfolds as follows:")
doc2.add_bullet("1. **Frontend Validation:** The candidate selects a Category (e.g., 'Fee Receipt') and inputs Title and Description. Attachments (PDF, PNG, JPG) are optionally attached.")
doc2.add_bullet("2. **REST Invocation:** The client submits a `multipart/form-data` POST request to `/api/tickets/` with bearer authentication.")
doc2.add_bullet("3. **S3 Attachment Persistence:** If files were uploaded, `s3_service.upload_files()` uploads them to S3 under `tickets/{ticket_id}/new/{uuid}.ext`.")
doc2.add_bullet("4. **Batch-Aware Agent Routing:** The backend queries `user_batches` for the candidate's batch. It executes `get_agent_by_batch_and_category()` to find an agent matching both the batch and category. If found, the ticket is assigned directly. Otherwise, it falls back to any agent handling the category (`get_default_agent`).")
doc2.add_bullet("5. **Initial Status Assignment:** The ticket is created with status 'open' (ID: 1).")
doc2.add_bullet("6. **Asynchronous Notifications:** `email_service.send_ticket_creation_notification()` dispatches confirmation emails to both the candidate and the assigned agent.")
doc2.add_bullet("7. **AI Auto-Response (RAG):** If the candidate's batch has an active FAQ collection, a background task generates an AI reply using Gemini and ChromaDB vector search.")

doc2.add_heading("2. Intelligent Multi-Tier Ticket Assignment Workflow", 1)
doc2.add_paragraph("Ticksy implements an intelligent two-tier assignment mechanism documented in `SIMPLIFIED_AGENT_BATCH_IMPLEMENTATION.md`:")
doc2.add_table(["Tier", "Assignment Method", "Database Mechanism", "Outcome"], [
    ["Tier 1 (Preferred)", "Batch + Category Intersection", "JOIN `user_batches` and `user_categories` on user_id where role='agent'", "Assigns ticket to agent dedicated to candidate's cohort"],
    ["Tier 2 (Fallback)", "Category General Pool", "SELECT from `user_categories` where category_id=ticket.category_id", "Assigns ticket to first available category agent"],
    ["Tier 3 (Inbound Email)", "General Department Pool", "Category 'General' (or ID 3) in Department 'General'", "Assigns ticket to dedicated general triage agent"]
])
doc2.save(os.path.join(OUT_DIR, "BUSINESS_WORKFLOWS.odt"))

# 3. USER_ROLES_AND_PERMISSIONS.odt
doc3 = OdtDocument("User Roles & Permissions Specification")
doc3.add_title_page(
    title="Ticksy Role-Based Access Control (RBAC) Specification",
    subtitle="Detailed Authorization Matrix, Scope Boundaries, and Security Enforcement",
    doc_info={"Document ID": "BIZ-DOC-03", "Revision": "v1.0.0"}
)
doc3.add_toc([
    "Role Hierarchy & Conceptual Model",
    "Comprehensive Permissions Matrix",
    "Department & Batch Data Scoping",
    "Security Enforcement Mechanisms"
])
doc3.add_heading("1. Role Hierarchy & Conceptual Model", 1)
doc3.add_paragraph("Ticksy defines six distinct roles stored in the `roles` table. Authorization is enforced at both the API router level via FastAPI dependencies and the frontend via React route guards.")
doc3.add_table(["Role Name", "Display Name", "Primary Purpose", "Default Landing Page"], [
    ["admin", "Administrator", "Global system management, user provisioning, org taxonomy", "/dashboard"],
    ["department-manager", "Department Manager", "Departmental metrics oversight, reporting, agent monitoring", "/dashboard"],
    ["department-supervisor", "Department Supervisor", "Operational queue management, reassignment, SLA monitoring", "/dashboard"],
    ["agent", "Support Agent", "Ticket investigation, customer replies, resolution", "/dashboard"],
    ["employee", "Internal Employee", "Internal operational tickets submission and tracking", "/tickets"],
    ["candidate", "Student Candidate", "Academic and operational query submission", "/tickets"]
])
doc3.add_heading("2. Comprehensive Permissions Matrix", 1)
doc3.add_table(["Functional Capability", "Admin", "Dept Manager", "Dept Supervisor", "Agent", "Employee", "Candidate"], [
    ["View All Tickets (Global)", "YES", "NO", "NO", "NO", "NO", "NO"],
    ["View Department Tickets", "YES", "YES", "YES (Scoped)", "NO", "NO", "NO"],
    ["View Assigned Tickets", "YES", "YES", "YES", "YES", "NO", "NO"],
    ["View Own Created Tickets", "YES", "YES", "YES", "YES", "YES", "YES"],
    ["Update Ticket Priority", "YES", "YES", "YES", "YES", "NO", "NO"],
    ["Change Ticket Status", "YES", "YES", "YES", "YES", "NO", "NO"],
    ["Reassign Ticket Agent/Category", "YES", "YES", "YES", "NO", "NO", "NO"],
    ["Set Issue Classification/Disposition", "YES", "YES", "YES", "YES", "NO", "NO"],
    ["Manage Users & Bulk Import", "YES", "NO", "NO", "NO", "NO", "NO"],
    ["Manage Universities/Programs/Batches", "YES", "NO", "NO", "NO", "NO", "NO"],
    ["Upload Batch FAQ Documents", "YES", "NO", "NO", "NO", "NO", "NO"],
    ["Access Operational Dashboards", "YES", "YES", "YES", "YES (Own)", "NO", "NO"]
])
doc3.add_alert("Candidates are strictly restricted from seeing ticket priority values. Priority selectors and table columns are hidden on the UI and sanitized from candidate views.", "important", "Information Disclosure Guard")
doc3.save(os.path.join(OUT_DIR, "USER_ROLES_AND_PERMISSIONS.odt"))

# 4. TICKET_LIFECYCLE.odt
doc4 = OdtDocument("Ticket Lifecycle & SLA Engine")
doc4.add_title_page(
    title="Ticksy Ticket Lifecycle, SLA & Priority Engine Specification",
    subtitle="Mathematical Formulations, State Transitions, and Escalation Rules",
    doc_info={"Document ID": "BIZ-DOC-04", "Revision": "v1.0.0"}
)
doc4.add_toc([
    "Ticket State Machine & Status Taxonomy",
    "First Response Time (FRT) Engine",
    "Resolution Turnaround Time (TAT) & Delayed Detection",
    "Closure SLA Health Monitoring (72h vs 120h Schemes)",
    "Automatic Priority Matrix Formulation"
])
doc4.add_heading("1. Ticket State Machine & Status Taxonomy", 1)
doc4.add_paragraph("Ticksy tickets transition through four discrete lifecycle states stored in `ticket_statuses`:")
doc4.add_table(["Status Name", "ID", "Active State?", "Description & Meaning"], [
    ["open", "1", "Active", "Newly created ticket awaiting initial triage or initial agent response."],
    ["in-progress", "2", "Active", "Agent has acknowledged or responded; active investigation in progress."],
    ["closed", "3", "Terminal", "Query resolved by agent; `closed_by` and `closed_at` timestamps recorded."],
    ["not-applicable", "4", "Terminal", "Invalid, test, or spam query marked N/A; excluded from resolution averages."]
])
doc4.add_heading("2. First Response Time (FRT) Engine", 1)
doc4.add_paragraph("First Response Time (FRT) measures the speed at which an agent acknowledges a customer's inquiry:")
doc4.add_bullet("**When Agent Responded:** `FRT = (first_agent_thread_created_at - ticket_created_at)` in hours.")
doc4.add_bullet("**When No Agent Has Responded:** `FRT = (current_time - ticket_created_at)` in hours (active aging).")
doc4.add_table(["FRT Urgency Bucket", "Elapsed Hours Without First Response", "Operational Health Status"], [
    ["Low", "< 12 hours", "Optimal — on track"],
    ["Medium", "12 to 20 hours", "Moderate — attention required"],
    ["High", "20 to 24 hours", "Critical — approaching breach limit"],
    ["Breached", "> 24 hours", "Breached — immediate supervisor intervention"]
])

doc4.add_heading("3. Resolution Turnaround Time (TAT) & Delayed Detection", 1)
doc4.add_paragraph("Every Category has a designated `tat_minutes` value in the database (representing hours). An APScheduler background job executes every hour via `check_delayed_tickets()`:")
doc4.add_code_block("""# Delayed Ticket Evaluation Logic (app/repositories/ticket_repository.py)
threshold_time = ticket.created_at + timedelta(hours=ticket.category.tat_minutes)
if current_time > threshold_time:
    ticket.is_delayed = True
    # Dispatches email notification to assigned agent and department supervisors
""", "Delayed Ticket Trigger")

doc4.add_heading("4. Closure SLA Health Monitoring (72h vs 120h Schemes)", 1)
doc4.add_paragraph("Closure SLA monitors overall elapsed time from ticket creation until full resolution for active tickets:")
doc4.add_table(["Scheme", "Scope", "Low Bucket", "Medium Bucket", "High Bucket", "Breached Bucket"], [
    ["Standard 72h", "All general departments and categories", "< 36h", "36h – 60h", "60h – 72h", "> 72h"],
    ["Academic 120h", "Academic Affairs department exclusively", "< 60h", "60h – 96h", "96h – 120h", "> 120h"]
])

doc4.add_heading("5. Automatic Priority Matrix Formulation", 1)
doc4.add_paragraph("Ticksy updates ticket priority automatically every hour using the worst-case combination of FRT and Closure SLA:")
doc4.add_paragraph("`Final Priority = max_urgency(FRT_Priority, Closure_SLA_Priority)` where `High > Medium > Low`.")
doc4.add_alert("If a ticket received an immediate agent response (FRT = Low) but has remained open for 80 hours (SLA = Breached), its priority automatically escalates to High.", "important", "Urgency Dominance Rule")
doc4.save(os.path.join(OUT_DIR, "TICKET_LIFECYCLE.odt"))

print("01_BUSINESS_DOCUMENTATION successfully created.")
