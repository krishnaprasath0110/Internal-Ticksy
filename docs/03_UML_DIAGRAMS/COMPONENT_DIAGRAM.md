# Ticksy Component Diagram Specification

Illustrates the structural relationship between frontend React modules, backend FastAPI layers, repositories, and external cloud services.

```mermaid
graph TD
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

```
