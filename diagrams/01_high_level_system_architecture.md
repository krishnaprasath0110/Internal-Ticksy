# 01 — High-Level System Architecture

```mermaid
flowchart TB
    Browser["Web Browser (React 18 SPA)"] -->|HTTPS| Nginx["Nginx Reverse Proxy (EC2)"]
    Nginx -->|"/api/* -> 127.0.0.1:8000"| FastAPI["FastAPI + Uvicorn (--workers 1)"]
    FastAPI --> Auth["JWT Auth & RBAC (app/core/auth.py)"]
    FastAPI --> Repos["Repositories (app/repositories/)"]
    FastAPI --> Services["Services (email_service.py, s3_service.py)"]
    Scheduler["APScheduler (2m / 5m / 60m jobs)"] --> Repos
    Scheduler --> Services
    Repos --> RDS["AWS RDS PostgreSQL"]
    Services --> RDS
    Services --> S3["AWS S3 (or backend/uploads fallback)"]
    Services --> SendGrid["SendGrid v3 HTTP / FastMail SMTP"]
    Services --> Inbound["IMAP Mailboxes & MS Graph API"]
```
