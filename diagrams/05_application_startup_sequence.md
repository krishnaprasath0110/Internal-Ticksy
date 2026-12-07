# 05 — Application Startup Sequence

```mermaid
sequenceDiagram
    participant Uvicorn
    participant Config as core/config.py
    participant Engine as db/session.py
    participant Lifespan as main.py lifespan
    participant SettingsRepo as settings_repository
    participant Sched as AsyncIOScheduler

    Uvicorn->>Config: Load Settings() from backend/.env
    Uvicorn->>Engine: Create SQLAlchemy engine (pool_size=20, max_overflow=20)
    Uvicorn->>Lifespan: Enter lifespan(app)
    Lifespan->>Engine: Open init_db = SessionLocal()
    Lifespan->>SettingsRepo: ensure_schema_ready(init_db)
    alt Schema DDL succeeds
        SettingsRepo-->>Lifespan: Tables, columns, indexes, roles ready
        Lifespan->>SettingsRepo: get_settings(init_db)
    else Schema DDL fails
        SettingsRepo-->>Lifespan: Exception
        Lifespan->>Engine: init_db.rollback() & log warning
    end
    Lifespan->>Engine: Close init_db
    Lifespan->>Sched: Add 2m email, 5m priority, 5m delayed, 60m archive jobs
    Lifespan->>Sched: scheduler.start()
    Lifespan-->>Uvicorn: App ready to serve requests
```
