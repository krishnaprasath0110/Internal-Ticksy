# 03 — Module Dependency Graph

```mermaid
flowchart LR
    Config["core/config.py"] --> Session["db/session.py"]
    Config --> Security["core/security.py"]
    Config --> CoreAuth["core/auth.py"]
    Config --> S3["services/s3_service.py"]
    Config --> Email["services/email_service.py"]
    Config --> Templates["services/email_templates.py"]

    Security --> Templates
    Templates --> Email
    S3 --> Email
    SettingsRepo["repositories/settings_repository.py"] --> TicketRepo["repositories/ticket_repository.py"]
    SettingsRepo --> DashRepo["repositories/dashboard_repository.py"]
    SettingsRepo --> Email
    Email --> TicketRepo
    TicketRepo --> Email
    UserRepo["repositories/user_repository.py"] --> CoreAuth
    Session --> TicketRepo
    Session --> UserRepo
    Session --> DashRepo
    Session --> SettingsRepo
    Session --> Email
```
