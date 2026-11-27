import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
UML_DIR = os.path.join(DOCS_DIR, "03_UML_DIAGRAMS")
MERMAID_DIR = os.path.join(UML_DIR, "mermaid")
DRAWIO_DIR = os.path.join(UML_DIR, "drawio")

os.makedirs(UML_DIR, exist_ok=True)
os.makedirs(MERMAID_DIR, exist_ok=True)
os.makedirs(DRAWIO_DIR, exist_ok=True)

# 1. USE CASE DIAGRAM
use_case_mmd = """graph TD
    subgraph Actors
        Candidate[Candidate / Student]
        Agent[Support Agent]
        Supervisor[Department Supervisor]
        Manager[Department Manager]
        Admin[System Administrator]
        Employee[Internal Employee]
    end

    subgraph Authentication
        UC_Login(Login via Password / Moodle SSO)
        UC_Reset(Reset Password)
        UC_Profile(Manage User Profile)
    end

    subgraph Ticket_Operations
        UC_CreateTicket(Create Support Ticket)
        UC_ViewTickets(View & Filter Tickets)
        UC_ReplyThread(Post Thread Reply & Attachments)
        UC_ChangeStatus(Update Status: Open/In-Progress/Closed/NA)
        UC_UpdatePriority(Set Ticket Priority)
        UC_ReassignTicket(Reassign Ticket Category/Agent)
        UC_ClassifyIssue(Set Issue Type & Disposition)
    end

    subgraph Analytics_Operations
        UC_ViewDashboard(View Executive Operational Dashboard)
        UC_ViewFRT(Analyze First Response Time Metrics)
        UC_ViewSLA(Monitor Closure SLA Health 72h/120h)
        UC_ViewAgentPerf(Evaluate Agent Workload & Performance)
    end

    subgraph Admin_Operations
        UC_ManageUsers(Manage Users & Bulk Import Candidates)
        UC_ManageOrg(Configure Departments & Categories)
        UC_ManageAcademics(Configure Universities, Programs, Batches)
        UC_ManageTemplates(Configure Team Access Templates)
        UC_UploadFAQ(Upload Batch FAQ Knowledge Base)
    end

    Candidate --> UC_Login
    Candidate --> UC_CreateTicket
    Candidate --> UC_ViewTickets
    Candidate --> UC_ReplyThread
    Candidate --> UC_Profile

    Employee --> UC_Login
    Employee --> UC_CreateTicket
    Employee --> UC_ViewTickets
    Employee --> UC_ReplyThread

    Agent --> UC_Login
    Agent --> UC_ViewTickets
    Agent --> UC_ReplyThread
    Agent --> UC_ChangeStatus
    Agent --> UC_UpdatePriority
    Agent --> UC_ClassifyIssue
    Agent --> UC_ViewAgentPerf

    Supervisor --> UC_Login
    Supervisor --> UC_ViewTickets
    Supervisor --> UC_ChangeStatus
    Supervisor --> UC_UpdatePriority
    Supervisor --> UC_ReassignTicket
    Supervisor --> UC_ViewDashboard
    Supervisor --> UC_ViewFRT
    Supervisor --> UC_ViewSLA

    Manager --> UC_Login
    Manager --> UC_ViewTickets
    Manager --> UC_ViewDashboard
    Manager --> UC_ViewFRT
    Manager --> UC_ViewSLA
    Manager --> UC_ViewAgentPerf

    Admin --> UC_Login
    Admin --> UC_ManageUsers
    Admin --> UC_ManageOrg
    Admin --> UC_ManageAcademics
    Admin --> UC_ManageTemplates
    Admin --> UC_UploadFAQ
    Admin --> UC_ViewDashboard
"""

with open(os.path.join(MERMAID_DIR, "use_case_diagram.mmd"), "w", encoding="utf-8") as f:
    f.write(use_case_mmd)

with open(os.path.join(UML_DIR, "USE_CASE_DIAGRAM.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Enterprise Use Case Specification

This document models the functional interactions between actors (roles) and the capabilities exposed by the Ticksy system.

## Actor Taxonomy
- **Candidate:** External student persona creating academic/operational queries.
- **Support Agent:** Frontline triage and resolution team member.
- **Department Supervisor:** Operational lead managing queues, reassignments, and TAT.
- **Department Manager:** Executive lead analyzing high-level metrics and SLA compliance.
- **System Administrator:** Superuser with unrestricted management permissions.
- **Internal Employee:** Staff member submitting internal organizational queries.

## Mermaid Use Case Diagram
```mermaid
{use_case_mmd}
```
""")

# 2. CLASS DIAGRAM
class_mmd = """classDiagram
    class User {
        +int id
        +string name
        +string email
        +string password
        +int role_id
        +int template_id
        +int team_id
        +bool is_active
        +__repr__()
    }

    class Role {
        +int id
        +string name
        +string description
    }

    class Team {
        +int id
        +string name
        +string description
    }

    class Department {
        +int id
        +string name
        +string description
    }

    class Category {
        +int id
        +string name
        +string description
        +int department_id
        +int tat_minutes
    }

    class University {
        +int id
        +string name
        +string description
    }

    class Program {
        +int id
        +string name
        +string description
        +int university_id
        +string email
        +string email_password
    }

    class Batch {
        +int id
        +string name
        +string description
        +int program_id
    }

    class Ticket {
        +int id
        +string title
        +string description
        +JSON attachments
        +int created_by
        +int status_id
        +int category_id
        +int issue_type_id
        +int disposition_id
        +int assigned_to
        +bool is_delayed
        +string email_message_id
        +int closed_by
        +string priority
        +datetime created_at
        +datetime updated_at
        +datetime closed_at
    }

    class Thread {
        +int id
        +int ticket_id
        +int user_id
        +string message
        +JSON attachments
        +bool is_system
        +datetime created_at
    }

    class Status {
        +int id
        +string name
        +string description
    }

    class IssueType {
        +int id
        +string name
        +string description
        +bool is_active
    }

    class Disposition {
        +int id
        +int issue_type_id
        +string name
        +string description
        +bool is_active
    }

    class Template {
        +int id
        +string name
        +datetime created_at
        +datetime updated_at
    }

    User --> Role : has
    User --> Team : belongs to
    User --> Template : configured by
    User "1" --> "*" Ticket : creates
    User "1" --> "*" Ticket : assigned
    User "1" --> "*" Ticket : closes
    User "1" --> "*" Thread : authors
    Ticket --> Status : in status
    Ticket --> Category : categorised under
    Ticket --> IssueType : classified under
    Ticket --> Disposition : resolved via
    Ticket "1" --> "*" Thread : contains
    Category --> Department : belongs to
    University "1" --> "*" Program : hosts
    Program "1" --> "*" Batch : runs
    IssueType "1" --> "*" Disposition : defines
"""

with open(os.path.join(MERMAID_DIR, "class_diagram.mmd"), "w", encoding="utf-8") as f:
    f.write(class_mmd)

with open(os.path.join(UML_DIR, "CLASS_DIAGRAM.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Backend SQLAlchemy Class Diagram

Represents the object-relational mapping (ORM) structure of all core entities in `backend/app/db/models/`.

```mermaid
{class_mmd}
```
""")

# 3. SEQUENCE DIAGRAMS
seq_mmd = """sequenceDiagram
    autonumber
    actor Candidate
    participant SPA as React Frontend
    participant API as FastAPI Router
    participant Sec as Security / Auth
    participant Repo as TicketRepository
    participant S3 as AWS S3 Service
    participant DB as PostgreSQL
    participant Mail as EmailService

    Candidate->>SPA: Fill Ticket Form (Title, Description, Category, Files)
    SPA->>API: POST /api/tickets/ (multipart/form-data with Bearer Token)
    API->>Sec: get_current_user(token)
    Sec->>DB: Query User by decoded email
    DB-->>Sec: Return User instance
    Sec-->>API: Authorized User

    alt File Attachments Present
        API->>S3: upload_files(files, ticket_id)
        S3-->>API: List of S3 HTTPS URLs
    end

    API->>Repo: create_ticket(data, current_user.id)
    Repo->>DB: Query Candidate Batch from user_batches
    DB-->>Repo: batch_id
    Repo->>Repo: get_agent_by_batch_and_category(batch_id, category_id)
    alt Matching Batch+Category Agent Found
        Repo-->>Repo: Assign to matched Agent
    else Fallback to Category Pool
        Repo->>DB: Query first agent handling category_id
        DB-->>Repo: Fallback Agent
    end

    Repo->>DB: INSERT INTO tickets (status='open', priority='low', ...)
    DB-->>Repo: Ticket created with ID
    Repo-->>API: Formatted Ticket Response

    API->>Mail: send_ticket_creation_notification(candidate, agent)
    Mail-->>Candidate: Email Confirmation
    Mail-->>Agent: New Ticket Assignment Email

    API-->>SPA: 201 Created (Ticket JSON)
    SPA-->>Candidate: Redirect to /tickets/:id with Success Toast
"""

with open(os.path.join(MERMAID_DIR, "sequence_ticket_creation.mmd"), "w", encoding="utf-8") as f:
    f.write(seq_mmd)

with open(os.path.join(UML_DIR, "SEQUENCE_DIAGRAMS.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Sequence Diagrams Specification

Presents complete runtime interaction flows from user browser actions to database commit.

## Ticket Creation & Automated Assignment Sequence
```mermaid
{seq_mmd}
```

## Email Ingestion & Reply Thread Sequence
```mermaid
sequenceDiagram
    autonumber
    participant IMAP as Mailbox (imap.gmail.com)
    participant Scheduler as APScheduler (Every 2m)
    participant Worker as email_service._process_email_account
    participant Parser as Python email.Parser
    participant DB as PostgreSQL
    participant API as FastAPI Internal Endpoint
    participant S3 as AWS S3

    Scheduler->>Worker: Trigger process_emails_wrapper()
    Worker->>DB: SELECT * FROM programs WHERE email IS NOT NULL
    DB-->>Worker: List of configured programs
    loop For Each Program Account
        Worker->>IMAP: SSL Connect & Login(username, password)
        Worker->>IMAP: SEARCH UNSEEN SINCE last 5 minutes
        IMAP-->>Worker: List of Message IDs
        loop For Each Message
            Worker->>IMAP: FETCH (RFC822)
            IMAP-->>Worker: Raw MIME Message
            Worker->>Parser: Parse headers & content
            Worker->>DB: Verify sender exists and role='employee'
            alt Sender is Employee
                Worker->>Worker: Check subject for [Ticket #ID]
                alt Existing Ticket
                    Worker->>Worker: _clean_reply(content)
                    Worker->>DB: INSERT INTO ticket_threads
                    Worker->>Mail: send_thread_notification to assigned agent
                else New Ticket
                    Worker->>DB: Assign to General Department Agent
                    Worker->>DB: INSERT INTO tickets
                end
                Worker->>IMAP: STORE +FLAGS (\\Seen)
            else Non-Employee
                Worker->>Worker: Reject & keep UNSEEN
            end
        end
    end
```
""")

# 4. ACTIVITY DIAGRAMS
activity_mmd = """stateDiagram-v2
    [*] --> Ticket_Submitted: Candidate / Employee creates ticket
    Ticket_Submitted --> Evaluate_Batch: Query user_batches for creator
    state Assignment_Fork <<choice>>
    Evaluate_Batch --> Assignment_Fork

    Assignment_Fork --> Cohort_Agent: Match found in user_batches & user_categories
    Assignment_Fork --> Category_Agent: No batch match; select first category agent
    Assignment_Fork --> General_Agent: Inbound email without category

    Cohort_Agent --> Ticket_Open: Status = 'open'
    Category_Agent --> Ticket_Open: Status = 'open'
    General_Agent --> Ticket_Open: Status = 'open'

    Ticket_Open --> Agent_Responding: Agent views and replies
    Agent_Responding --> Ticket_InProgress: Status = 'in-progress' (FRT recorded)

    state Resolution_Fork <<choice>>
    Ticket_InProgress --> Resolution_Fork

    Resolution_Fork --> Query_Resolved: Issue solved
    Resolution_Fork --> Query_Invalid: Spam / Not applicable

    Query_Resolved --> Classify_Issue: Select IssueType & Disposition
    Classify_Issue --> Ticket_Closed: Status = 'closed' (closed_at set)
    Query_Invalid --> Ticket_NA: Status = 'not-applicable'

    Ticket_Closed --> [*]
    Ticket_NA --> [*]
"""

with open(os.path.join(MERMAID_DIR, "activity_ticket_lifecycle.mmd"), "w", encoding="utf-8") as f:
    f.write(activity_mmd)

with open(os.path.join(UML_DIR, "ACTIVITY_DIAGRAMS.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Activity & Process Flow Diagrams

Captures end-to-end operational workflows and state decisions.

```mermaid
{activity_mmd}
```
""")

# 5. STATE MACHINE DIAGRAM
state_mmd = """stateDiagram-v2
    [*] --> Open: Ticket Created (Status ID: 1)
    
    Open --> InProgress: Agent First Response / Status Update (Status ID: 2)
    Open --> Closed: Immediate Resolution (Status ID: 3)
    Open --> NotApplicable: Invalid or Duplicate (Status ID: 4)

    InProgress --> Closed: Final Resolution (Status ID: 3)
    InProgress --> NotApplicable: Deemed Not Applicable (Status ID: 4)

    Closed --> InProgress: Customer Replies to Closed Ticket (Re-opened)
    
    Closed --> [*]
    NotApplicable --> [*]
"""

with open(os.path.join(MERMAID_DIR, "state_machine_diagram.mmd"), "w", encoding="utf-8") as f:
    f.write(state_mmd)

with open(os.path.join(UML_DIR, "STATE_MACHINE_DIAGRAM.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Ticket State Machine Specification

Documents verified status transitions, preconditions, and transition actions.

```mermaid
{state_mmd}
```
""")

# 6. COMPONENT DIAGRAM
component_mmd = """graph TD
    subgraph Frontend_SPA
        Router[React Router 6]
        AuthContext[Auth Context & State]
        AxiosClient[Axios API Client + Bearer Interceptor]
        UIViews[Pages: Dashboard, Tickets, Admin]
    end

    subgraph Backend_FastAPI
        Main[FastAPI Gateway / Lifespan]
        AuthDep[OAuth2 / JWT Verification]
        Routers[14 Domain REST Routers]
        Repo[SQLAlchemy Repositories]
        Services[Integration Services: S3, Email, AI]
        Scheduler[APScheduler In-Process Daemon]
    end

    subgraph External_Storage_Services
        Postgres[(PostgreSQL RDS - 20 Tables)]
        S3[(AWS S3: fut-helpdesk)]
        SendGrid[SendGrid SMTP API]
        IMAPServer[IMAP Gmail Host]
        GeminiAI[Google Gemini 2.5 Flash]
        ChromaStore[(Local ChromaDB Vector Store)]
    end

    UIViews --> Router
    Router --> AuthContext
    AuthContext --> AxiosClient
    AxiosClient -->|HTTPS REST| Main
    Main --> AuthDep
    AuthDep --> Routers
    Routers --> Repo
    Routers --> Services
    Scheduler --> Services
    Scheduler --> Repo
    Repo --> Postgres
    Services --> S3
    Services --> SendGrid
    Services --> IMAPServer
    Services --> GeminiAI
    Services --> ChromaStore
"""

with open(os.path.join(MERMAID_DIR, "component_diagram.mmd"), "w", encoding="utf-8") as f:
    f.write(component_mmd)

with open(os.path.join(UML_DIR, "COMPONENT_DIAGRAM.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Component Diagram Specification

Illustrates the structural relationship between frontend React modules, backend FastAPI layers, repositories, and external cloud services.

```mermaid
{component_mmd}
```
""")

# 7. DEPLOYMENT DIAGRAM
deploy_mmd = """graph TD
    subgraph Client_Tier
        Browser[User Web Browser]
    end

    subgraph Google_Firebase
        FirebaseCDN[Firebase Hosting CDN: helpdesk-edfa3]
        FirebaseRewrite[SPA Rewrite Rules: ** -> index.html]
    end

    subgraph AWS_Cloud
        ALB[Application Load Balancer / TLS 443]
        EC2[AWS Compute: FastAPI + Uvicorn Port 8000]
        RDS[(AWS RDS PostgreSQL 14 - Multi-AZ)]
        S3Bucket[(AWS S3 Bucket: fut-helpdesk)]
    end

    subgraph Third_Party_Integrations
        SendGridSMTP[SendGrid SMTP: smtp.sendgrid.net:587]
        GmailIMAP[IMAP Program Accounts: imap.gmail.com:993]
        GoogleGemini[Gemini API: generativelanguage.googleapis.com]
    end

    Browser -->|HTTPS / Custom Domain| FirebaseCDN
    FirebaseCDN --> FirebaseRewrite
    Browser -->|HTTPS API Requests / Bearer JWT| ALB
    ALB --> EC2
    EC2 --> RDS
    EC2 --> S3Bucket
    EC2 --> SendGridSMTP
    EC2 --> GmailIMAP
    EC2 --> GoogleGemini
"""

with open(os.path.join(MERMAID_DIR, "deployment_diagram.mmd"), "w", encoding="utf-8") as f:
    f.write(deploy_mmd)

with open(os.path.join(UML_DIR, "DEPLOYMENT_DIAGRAM.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Deployment Diagram Specification

Documents multi-cloud hosting across Firebase Hosting and AWS infrastructure.

```mermaid
{deploy_mmd}
```
""")

# 8. DATA FLOW DIAGRAMS
dfd_mmd = """graph TD
    Candidate((Candidate))
    Agent((Support Agent))
    EmailServer((External Mail Server))

    subgraph DFD_Level_1
        P1[1.0 Authenticate & Resolve Role]
        P2[2.0 Ingest & Assign Ticket]
        P3[3.0 Manage Threads & S3 Attachments]
        P4[4.0 Monitor SLA, FRT & Priorities]
        P5[5.0 Aggregate Dashboard Analytics]
    end

    D1[(D1: Users & Roles)]
    D2[(D2: Tickets & Threads)]
    D3[(D3: Academic Structure)]
    D4[(D4: S3 Bucket)]

    Candidate -->|Email & Password / Token| P1
    P1 <--> D1
    P1 -->|JWT Claims| Candidate

    Candidate -->|Ticket Data + Files| P2
    EmailServer -->|Inbound Email RFC822| P2
    P2 <--> D3
    P2 <--> D1
    P2 -->|Create Ticket Record| D2
    P2 -->|File Blobs| D4

    Agent -->|Reply Message + Files| P3
    Candidate -->|Reply Message + Files| P3
    P3 -->|New Thread Record| D2
    P3 -->|File Blobs| D4

    P4 <--> D2
    P4 -->|Hourly Priority Updates| D2

    Agent -->|Filter Parameters| P5
    P5 <--> D2
    P5 <--> D1
    P5 -->|Metrics JSON| Agent
"""

with open(os.path.join(MERMAID_DIR, "data_flow_diagram.mmd"), "w", encoding="utf-8") as f:
    f.write(dfd_mmd)

with open(os.path.join(UML_DIR, "DATA_FLOW_DIAGRAMS.md"), "w", encoding="utf-8") as f:
    f.write(f"""# Ticksy Data Flow Diagrams (Level 0 & Level 1)

Represents system external entities, processes, data stores, and data flows.

```mermaid
{dfd_mmd}
```
""")

# 9. Generate Draw.io XML templates
drawio_xml = """<mxfile host="app.diagrams.net" modified="2026-11-20T00:00:00.000Z" agent="Ticksy Reverse Engineering" version="21.0.0" type="device">
  <diagram id="ticksy-architecture" name="Ticksy System Architecture">
    <mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" background="#ffffff">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="client" value="React 18 SPA&#xa;(Firebase Hosting)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dbeafe;strokeColor=#2563eb;fontStyle=1" vertex="1" parent="1">
          <mxGeometry x="120" y="240" width="160" height="80" as="geometry"/>
        </mxCell>
        <mxCell id="api" value="FastAPI Backend&#xa;(AWS Uvicorn :8000)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dcfce7;strokeColor=#16a34a;fontStyle=1" vertex="1" parent="1">
          <mxGeometry x="440" y="240" width="180" height="80" as="geometry"/>
        </mxCell>
        <mxCell id="db" value="PostgreSQL 14&#xa;(AWS RDS Multi-AZ)" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=15;fillColor=#fef3c7;strokeColor=#d97706;fontStyle=1" vertex="1" parent="1">
          <mxGeometry x="780" y="160" width="140" height="100" as="geometry"/>
        </mxCell>
        <mxCell id="s3" value="AWS S3 Bucket&#xa;(fut-helpdesk)" style="shape=folder;fontStyle=1;tabWidth=110;tabHeight=30;tabPosition=left;html=1;boundedLbl=1;fillColor=#fee2e2;strokeColor=#dc2626;" vertex="1" parent="1">
          <mxGeometry x="780" y="320" width="140" height="90" as="geometry"/>
        </mxCell>
        <mxCell id="edge1" value="HTTPS / JWT" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;entryX=0;entryY=0.5;entryDx=0;entryDy=0;" edge="1" parent="1" source="client" target="api">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="edge2" value="SQLAlchemy" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;entryX=0;entryY=0.5;entryDx=0;entryDy=0;entryPerimeter=0;" edge="1" parent="1" source="api" target="db">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="edge3" value="Boto3 Uploads" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;entryX=0;entryY=0.5;entryDx=0;entryDy=0;" edge="1" parent="1" source="api" target="s3">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>"""

with open(os.path.join(DRAWIO_DIR, "ticksy_architecture.drawio"), "w", encoding="utf-8") as f:
    f.write(drawio_xml)

with open(os.path.join(DRAWIO_DIR, "ticksy_architecture.xml"), "w", encoding="utf-8") as f:
    f.write(drawio_xml)

# 10. Master UML_DIAGRAMS.odt
doc_uml = OdtDocument("Comprehensive UML Specification")
doc_uml.add_title_page(
    title="Ticksy Unified Modeling Language (UML) Specification",
    subtitle="Complete Catalog of Structural, Behavioral, and Interaction Diagrams",
    doc_info={"Document ID": "UML-DOC-01", "Revision": "v1.0.0"}
)
doc_uml.add_toc([
    "Use Case Model & Operational Boundary",
    "Class Diagram & ORM Entity Architecture",
    "Sequence Diagrams: Ticket Creation & Email Ingestion",
    "Activity Diagrams: End-to-End Resolution Process",
    "State Machine Diagram: Ticket Status Transitions",
    "Component Diagram: Subsystem Interconnectivity",
    "Deployment Diagram: Multi-Cloud Infrastructure",
    "Data Flow Diagrams: Level 0 and Level 1"
])

doc_uml.add_heading("1. Use Case Model & Operational Boundary", 1)
doc_uml.add_paragraph("The Ticksy Use Case Model defines interactions across 6 distinct user roles (Candidate, Agent, Supervisor, Manager, Admin, Employee).")
doc_uml.add_diagram("Ticksy Operational Use Case Hierarchy", """
[Candidate] ---> (Create Ticket) / (View Own Tickets) / (Post Reply)
[Agent]     ---> (Resolve Ticket) / (Set Priority) / (Classify Issue)
[Supervisor]---> (Reassign Ticket) / (Monitor FRT Buckets) / (Monitor 72h/120h SLA)
[Manager]   ---> (View Executive Dashboard) / (Review Agent Performance)
[Admin]     ---> (Manage Users & Bulk Import) / (Manage Academics & Org Taxonomy)
[Employee]  ---> (Submit Operational Ticket via Web or Email)
""")

doc_uml.add_heading("2. Class Diagram & ORM Entity Architecture", 1)
doc_uml.add_paragraph("The Class Diagram reflects the 20 SQLAlchemy declarative models defined across `backend/app/db/models`:")
doc_uml.add_table(["Primary Class", "Mapped Table", "Key Relationships"], [
    ["User", "users", "Belongs to Role, Team, Template. Has many UserBatch, UserCategory, UserDepartment"],
    ["Ticket", "tickets", "Belongs to Status, Category, IssueType, Disposition, Creator, Assignee, Closer"],
    ["Thread", "ticket_threads", "Belongs to Ticket and User. Stores message, attachments JSON, is_system"],
    ["Category", "categories", "Belongs to Department. Has many Tickets and UserCategory associations"],
    ["Batch", "batches", "Belongs to Program. Has many UserBatch associations"],
    ["Program", "programs", "Belongs to University. Configured with inbound email and password"],
    ["IssueType", "issue_types", "One-to-many relationship with Disposition"]
])

doc_uml.add_heading("3. Sequence Diagrams: Creation & Processing", 1)
doc_uml.add_paragraph("The ticket creation sequence encapsulates multipart form parsing, S3 attachment uploads, batch-aware agent routing, and asynchronous notifications.")
doc_uml.add_diagram("Sequence: Web Ticket Creation", """
Client               FastAPI Router         TicketRepository         PostgreSQL           AWS S3
  │                        │                        │                     │                 │
  ├─── POST /tickets/ ────>│                        │                     │                 │
  │                        ├── upload_files() ─────────────────────────────────────────────>│
  │                        │<── file URLs ──────────────────────────────────────────────────┤
  │                        ├── create_ticket() ────>│                     │                 │
  │                        │                        ├── Query Batch ─────>│                 │
  │                        │                        │<── batch_id ────────┤                 │
  │                        │                        ├── Match Agent ─────>│                 │
  │                        │                        │<── agent_id ────────┤                 │
  │                        │                        ├── INSERT Ticket ───>│                 │
  │                        │                        │<── ticket.id ───────┤                 │
  │                        │<── Formatted Ticket ───┤                     │                 │
  │<── 201 Created ────────┤                        │                     │                 │
""")

doc_uml.add_heading("4. State Machine Diagram: Ticket Status Transitions", 1)
doc_uml.add_table(["Initial State", "Trigger / Event", "Target State", "Guard Condition / Side Effect"], [
    ["None", "POST /api/tickets/", "Open", "Ticket instantiated; assigned to agent"],
    ["Open", "First agent thread reply", "In-Progress", "FRT duration frozen; status updated"],
    ["Open / In-Progress", "PUT /status (closed)", "Closed", "closed_by and closed_at recorded"],
    ["Open / In-Progress", "PUT /status (NA)", "Not-Applicable", "Marked invalid/spam; excluded from averages"],
    ["Closed", "Inbound email reply", "In-Progress", "Reopened for follow-up investigation"]
])

doc_uml.save(os.path.join(UML_DIR, "UML_DIAGRAMS.odt"))

print("03_UML_DIAGRAMS successfully created.")
