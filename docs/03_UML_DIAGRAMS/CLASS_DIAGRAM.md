# Ticksy Backend SQLAlchemy Class Diagram

Represents the object-relational mapping (ORM) structure of all core entities in `backend/app/db/models/`.

```mermaid
classDiagram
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

```
