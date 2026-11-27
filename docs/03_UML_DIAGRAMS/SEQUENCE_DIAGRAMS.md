# Ticksy Sequence Diagrams Specification

Presents complete runtime interaction flows from user browser actions to database commit.

## Ticket Creation & Automated Assignment Sequence
```mermaid
sequenceDiagram
    autonumber
    actor Candidate
    participant SPA as React Frontend
    participant API as FastAPI Router
    participant Sec as Security / Auth
    participant Repo as TicketRepository
    participant S3 as AWS S3 Service
    participant DB as PostgreSQL
    participant Mail as EmailService

    Candidate->>SPA: Fill Ticket Form (Title, Description, Category, Files)
    SPA->>API: POST /api/tickets/ (multipart/form-data with Bearer Token)
    API->>Sec: get_current_user(token)
    Sec->>DB: Query User by decoded email
    DB-->>Sec: Return User instance
    Sec-->>API: Authorized User

    alt File Attachments Present
        API->>S3: upload_files(files, ticket_id)
        S3-->>API: List of S3 HTTPS URLs
    end

    API->>Repo: create_ticket(data, current_user.id)
    Repo->>DB: Query Candidate Batch from user_batches
    DB-->>Repo: batch_id
    Repo->>Repo: get_agent_by_batch_and_category(batch_id, category_id)
    alt Matching Batch+Category Agent Found
        Repo-->>Repo: Assign to matched Agent
    else Fallback to Category Pool
        Repo->>DB: Query first agent handling category_id
        DB-->>Repo: Fallback Agent
    end

    Repo->>DB: INSERT INTO tickets (status='open', priority='low', ...)
    DB-->>Repo: Ticket created with ID
    Repo-->>API: Formatted Ticket Response

    API->>Mail: send_ticket_creation_notification(candidate, agent)
    Mail-->>Candidate: Email Confirmation
    Mail-->>Agent: New Ticket Assignment Email

    API-->>SPA: 201 Created (Ticket JSON)
    SPA-->>Candidate: Redirect to /tickets/:id with Success Toast

```

## Email Ingestion & Reply Thread Sequence
```mermaid
sequenceDiagram
    autonumber
    participant IMAP as Mailbox (imap.gmail.com)
    participant Scheduler as APScheduler (Every 2m)
    participant Worker as email_service._process_email_account
    participant Parser as Python email.Parser
    participant DB as PostgreSQL
    participant API as FastAPI Internal Endpoint
    participant S3 as AWS S3

    Scheduler->>Worker: Trigger process_emails_wrapper()
    Worker->>DB: SELECT * FROM programs WHERE email IS NOT NULL
    DB-->>Worker: List of configured programs
    loop For Each Program Account
        Worker->>IMAP: SSL Connect & Login(username, password)
        Worker->>IMAP: SEARCH UNSEEN SINCE last 5 minutes
        IMAP-->>Worker: List of Message IDs
        loop For Each Message
            Worker->>IMAP: FETCH (RFC822)
            IMAP-->>Worker: Raw MIME Message
            Worker->>Parser: Parse headers & content
            Worker->>DB: Verify sender exists and role='employee'
            alt Sender is Employee
                Worker->>Worker: Check subject for [Ticket #ID]
                alt Existing Ticket
                    Worker->>Worker: _clean_reply(content)
                    Worker->>DB: INSERT INTO ticket_threads
                    Worker->>Mail: send_thread_notification to assigned agent
                else New Ticket
                    Worker->>DB: Assign to General Department Agent
                    Worker->>DB: INSERT INTO tickets
                end
                Worker->>IMAP: STORE +FLAGS (\Seen)
            else Non-Employee
                Worker->>Worker: Reject & keep UNSEEN
            end
        end
    end
```
