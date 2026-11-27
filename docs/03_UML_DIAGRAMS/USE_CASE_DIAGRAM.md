# Ticksy Enterprise Use Case Specification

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
graph TD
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

```
