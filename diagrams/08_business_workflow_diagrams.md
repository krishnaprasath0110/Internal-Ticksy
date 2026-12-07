# 08 — Major Business Workflow Diagrams

## Three-Stage Ticket Routing & SLA Lifecycle

```mermaid
stateDiagram-v2
    [*] --> initial_triage : "Created via Email or UI (no dept)"
    [*] --> departmental : "Created via UI with dept"
    initial_triage --> resolved_initial : "POST /tickets/{id}/resolve"
    initial_triage --> departmental : "PUT /tickets/{id}/route (Queue mode)"
    initial_triage --> assigned : "PUT /tickets/{id}/route (Agent mode) or /claim"
    departmental --> assigned : "PUT /tickets/{id}/route or /claim"
    assigned --> departmental : "PUT /tickets/{id}/route (Queue mode)"
    assigned --> Closed_or_Resolved : "PUT /status or POST /resolve"
    departmental --> Closed_or_Resolved : "PUT /status or POST /resolve"
    Closed_or_Resolved --> Archived : "auto_archive_enabled after N hours"
    Archived --> assigned : "PUT /reopen or PUT /route (reopen=true)"
```
