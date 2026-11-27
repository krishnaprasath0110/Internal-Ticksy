# Ticksy Data Flow Diagrams (Level 0 & Level 1)

Represents system external entities, processes, data stores, and data flows.

```mermaid
graph TD
    Candidate((Candidate))
    Agent((Support Agent))
    EmailServer((External Mail Server))

    subgraph DFD_Level_1
        P1[1.0 Authenticate & Resolve Role]
        P2[2.0 Ingest & Assign Ticket]
        P3[3.0 Manage Threads & S3 Attachments]
        P4[4.0 Monitor SLA, FRT & Priorities]
        P5[5.0 Aggregate Dashboard Analytics]
    end

    D1[(D1: Users & Roles)]
    D2[(D2: Tickets & Threads)]
    D3[(D3: Academic Structure)]
    D4[(D4: S3 Bucket)]

    Candidate -->|Email & Password / Token| P1
    P1 <--> D1
    P1 -->|JWT Claims| Candidate

    Candidate -->|Ticket Data + Files| P2
    EmailServer -->|Inbound Email RFC822| P2
    P2 <--> D3
    P2 <--> D1
    P2 -->|Create Ticket Record| D2
    P2 -->|File Blobs| D4

    Agent -->|Reply Message + Files| P3
    Candidate -->|Reply Message + Files| P3
    P3 -->|New Thread Record| D2
    P3 -->|File Blobs| D4

    P4 <--> D2
    P4 -->|Hourly Priority Updates| D2

    Agent -->|Filter Parameters| P5
    P5 <--> D2
    P5 <--> D1
    P5 -->|Metrics JSON| Agent

```
