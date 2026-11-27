# Ticksy Relational Entity Relationship Diagram (ERD)

Visualizes the 20 relational database tables, foreign keys, and cardinalities.

```mermaid
erDiagram
    ROLES ||--o{ USERS : classifies
    TEAMS ||--o{ USERS : contains
    TEMPLATES ||--o{ USERS : configures
    
    USERS ||--o{ TICKETS : "creates (created_by)"
    USERS ||--o{ TICKETS : "assigned (assigned_to)"
    USERS ||--o{ TICKETS : "closes (closed_by)"
    USERS ||--o{ TICKET_THREADS : authors

    DEPARTMENTS ||--o{ CATEGORIES : groups
    CATEGORIES ||--o{ TICKETS : categorises

    UNIVERSITIES ||--o{ PROGRAMS : hosts
    PROGRAMS ||--o{ BATCHES : runs
    
    USERS ||--o{ USER_DEPARTMENTS : maps
    DEPARTMENTS ||--o{ USER_DEPARTMENTS : maps

    USERS ||--o{ USER_CATEGORIES : maps
    CATEGORIES ||--o{ USER_CATEGORIES : maps

    USERS ||--o{ USER_BATCHES : maps
    BATCHES ||--o{ USER_BATCHES : maps

    TICKET_STATUSES ||--o{ TICKETS : sets
    TICKETS ||--o{ TICKET_THREADS : contains

    ISSUE_TYPES ||--o{ DISPOSITIONS : defines
    ISSUE_TYPES ||--o{ TICKETS : classifies
    DISPOSITIONS ||--o{ TICKETS : resolves

    TEMPLATES ||--o{ TEMPLATE_DEPARTMENTS : presets
    DEPARTMENTS ||--o{ TEMPLATE_DEPARTMENTS : presets

    TEMPLATES ||--o{ TEMPLATE_CATEGORIES : presets
    CATEGORIES ||--o{ TEMPLATE_CATEGORIES : presets

    TEMPLATES ||--o{ TEMPLATE_BATCHES : presets
    BATCHES ||--o{ TEMPLATE_BATCHES : presets

    TICKETS {
        int id PK
        string title
        string description
        json attachments
        int created_by FK
        int status_id FK
        int category_id FK
        int issue_type_id FK
        int disposition_id FK
        int assigned_to FK
        bool is_delayed
        string priority
        timestamp created_at
        timestamp updated_at
        timestamp closed_at
    }

    TICKET_THREADS {
        int id PK
        int ticket_id FK
        int user_id FK
        string message
        json attachments
        bool is_system
        timestamp created_at
    }

    USERS {
        int id PK
        string name
        string email UK
        string password
        int role_id FK
        int template_id FK
        int team_id FK
        bool is_active
    }
```
