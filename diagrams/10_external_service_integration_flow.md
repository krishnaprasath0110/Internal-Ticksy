# 10 — External Service Integration Flow

```mermaid
flowchart LR
    Ticksy["Ticksy Backend (EmailService & S3Service)"] -->|SendGrid host + key| SG["SendGrid v3 HTTP API (timeout=20s)"]
    Ticksy -->|Other SMTP host| SMTP["FastMail SMTP"]
    Ticksy -->|IMAP timeout=30s| IMAP["IMAP Mailboxes (SupportEmailAccount / .env)"]
    Ticksy -->|OAuth2 client_credentials| Entra["Microsoft Entra ID (login.microsoftonline.com)"]
    Entra -->|Access Token| Graph["Microsoft Graph Mail API (graph.microsoft.com)"]
    Ticksy -->|boto3 S3 key set| S3["AWS S3 Bucket"]
    Ticksy -->|dev_mock key or S3 error| Disk["Local Disk (backend/uploads/)"]
```
