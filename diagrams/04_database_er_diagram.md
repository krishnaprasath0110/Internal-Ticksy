# 04 — Database ER Diagram

```mermaid
erDiagram
    roles ||--o{ users : "has"
    departments ||--o{ users : "contains"
    departments ||--o{ teams : "owns"
    departments ||--o{ categories : "owns"
    departments ||--o{ tickets : "assigned to"
    departments ||--o{ canned_responses : "scopes"
    teams ||--o{ users : "groups"
    teams ||--o{ tickets : "tags"
    categories ||--o{ tickets : "categorizes"
    ticket_statuses ||--o{ tickets : "status"
    support_email_accounts ||--o{ tickets : "source inbox"
    users ||--o{ tickets : "creates / assigned / closes"
    tickets ||--o{ ticket_threads : "contains"
    users ||--o{ ticket_threads : "authors"
    tickets ||--o{ ticket_activity : "audits"
    users ||--o{ ticket_activity : "acts"
    tickets ||--o{ notifications : "notifies"
    users ||--o{ notifications : "receives"
    users ||--o{ canned_responses : "authors"
    users ||--o{ user_transfer_history : "transfers"
```
