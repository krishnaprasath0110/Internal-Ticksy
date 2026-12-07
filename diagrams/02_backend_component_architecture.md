# 02 — Backend Component Architecture

```mermaid
flowchart TD
    Main["app/main.py (FastAPI + lifespan + CORSMiddleware + Error Handlers)"] --> ApiRouter["app/api/endpoints/api_router.py (/api)"]
    ApiRouter --> AuthEP["auth.py"]
    ApiRouter --> UsersEP["users.py"]
    ApiRouter --> TicketsEP["tickets.py"]
    ApiRouter --> DashEP["dashboard.py"]
    ApiRouter --> OrgEP["departments.py / teams.py / categories.py"]
    ApiRouter --> AdminEP["settings.py / support_emails.py / canned_responses.py / notifications.py"]

    AuthEP --> Core["app/core/ (config.py, auth.py, security.py, rate_limit.py)"]
    TicketsEP --> TicketRepo["ticket_repository.py"]
    TicketsEP --> ThreadRepo["thread_repository.py"]
    TicketsEP --> S3Svc["s3_service.py"]
    TicketsEP --> EmailSvc["email_service.py"]
    UsersEP --> UserRepo["user_repository.py"]
    DashEP --> DashRepo["dashboard_repository.py"]
    AdminEP --> SettingsRepo["settings_repository.py"]

    TicketRepo --> DB["app/db/session.py (SessionLocal + get_db + transactional)"]
    UserRepo --> DB
    DashRepo --> DB
    SettingsRepo --> DB
    ThreadRepo --> DB
    EmailSvc --> DB
    DB --> Models["app/db/models/ (14 active + 4 unused AI models)"]
```
