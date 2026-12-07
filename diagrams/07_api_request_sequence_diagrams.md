# 07 — API Request Sequence Diagrams

## A. Paginated Ticket List (`GET /api/tickets/paginated`)

```mermaid
sequenceDiagram
    participant UI as React TicketsPage
    participant EP as tickets.py get_tickets_paginated
    participant Auth as core/auth.py
    participant Repo as ticket_repository.py
    participant DB as PostgreSQL

    UI->>EP: GET /api/tickets/paginated?scope=archived&page=1
    EP->>Auth: get_current_user()
    EP->>Repo: sync_active_tickets_sla_if_due(db)
    EP->>EP: Check scope=archived RBAC (Admin/GM/Watcher/DeptMgr only)
    alt is_global_viewer
        EP->>Repo: get_filtered_tickets_paginated(archived_only=True)
    else Department Manager / Agent
        EP->>Repo: get_tickets_by_agent_categories_paginated(scope)
        Note over Repo: Dept Manager strictly filtered to own department_id
    end
    Repo->>DB: _apply_common_filters (status/breached, dates, search) + COUNT + LIMIT/OFFSET
    DB-->>Repo: Ticket rows
    Repo-->>EP: format_tickets_batch(tickets, db)
    EP-->>UI: 200 PaginatedTicketResponse
```

## B. Atomic Ticket Claim (`POST /api/tickets/{id}/claim`)

```mermaid
sequenceDiagram
    participant Agent
    participant EP as tickets.py claim_ticket_endpoint
    participant Repo as ticket_repository.claim_ticket_for_agent
    participant DB as PostgreSQL

    Agent->>EP: POST /api/tickets/42/claim
    EP->>Repo: claim_ticket_for_agent(42, current_user, db)
    Repo->>DB: SELECT * FROM tickets WHERE id=42 FOR UPDATE
    alt Already assigned
        Repo-->>EP: HTTP 409 Conflict
    else Unassigned & authorized
        Repo->>DB: UPDATE assigned_to, routing_stage='assigned' + TicketActivity
        Repo-->>EP: Updated Ticket
    end
```
