# Ticksy Activity & Process Flow Diagrams

Captures end-to-end operational workflows and state decisions.

```mermaid
stateDiagram-v2
    [*] --> Ticket_Submitted: Candidate / Employee creates ticket
    Ticket_Submitted --> Evaluate_Batch: Query user_batches for creator
    state Assignment_Fork <<choice>>
    Evaluate_Batch --> Assignment_Fork

    Assignment_Fork --> Cohort_Agent: Match found in user_batches & user_categories
    Assignment_Fork --> Category_Agent: No batch match; select first category agent
    Assignment_Fork --> General_Agent: Inbound email without category

    Cohort_Agent --> Ticket_Open: Status = 'open'
    Category_Agent --> Ticket_Open: Status = 'open'
    General_Agent --> Ticket_Open: Status = 'open'

    Ticket_Open --> Agent_Responding: Agent views and replies
    Agent_Responding --> Ticket_InProgress: Status = 'in-progress' (FRT recorded)

    state Resolution_Fork <<choice>>
    Ticket_InProgress --> Resolution_Fork

    Resolution_Fork --> Query_Resolved: Issue solved
    Resolution_Fork --> Query_Invalid: Spam / Not applicable

    Query_Resolved --> Classify_Issue: Select IssueType & Disposition
    Classify_Issue --> Ticket_Closed: Status = 'closed' (closed_at set)
    Query_Invalid --> Ticket_NA: Status = 'not-applicable'

    Ticket_Closed --> [*]
    Ticket_NA --> [*]

```
