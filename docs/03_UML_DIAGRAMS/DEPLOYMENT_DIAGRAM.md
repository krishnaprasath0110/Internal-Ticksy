# Ticksy Deployment Diagram Specification

Documents multi-cloud hosting across Firebase Hosting and AWS infrastructure.

```mermaid
graph TD
    subgraph Client_Tier
        Browser[User Web Browser]
    end

    subgraph Google_Firebase
        FirebaseCDN[Firebase Hosting CDN: helpdesk-edfa3]
        FirebaseRewrite[SPA Rewrite Rules: ** -> index.html]
    end

    subgraph AWS_Cloud
        ALB[Application Load Balancer / TLS 443]
        EC2[AWS Compute: FastAPI + Uvicorn Port 8000]
        RDS[(AWS RDS PostgreSQL 14 - Multi-AZ)]
        S3Bucket[(AWS S3 Bucket: fut-helpdesk)]
    end

    subgraph Third_Party_Integrations
        SendGridSMTP[SendGrid SMTP: smtp.sendgrid.net:587]
        GmailIMAP[IMAP Program Accounts: imap.gmail.com:993]
        GoogleGemini[Gemini API: generativelanguage.googleapis.com]
    end

    Browser -->|HTTPS / Custom Domain| FirebaseCDN
    FirebaseCDN --> FirebaseRewrite
    Browser -->|HTTPS API Requests / Bearer JWT| ALB
    ALB --> EC2
    EC2 --> RDS
    EC2 --> S3Bucket
    EC2 --> SendGridSMTP
    EC2 --> GmailIMAP
    EC2 --> GoogleGemini

```
