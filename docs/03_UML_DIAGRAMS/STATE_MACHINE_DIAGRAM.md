# Ticksy Ticket State Machine Specification

Documents verified status transitions, preconditions, and transition actions.

```mermaid
stateDiagram-v2
    [*] --> Open: Ticket Created (Status ID: 1)
    
    Open --> InProgress: Agent First Response / Status Update (Status ID: 2)
    Open --> Closed: Immediate Resolution (Status ID: 3)
    Open --> NotApplicable: Invalid or Duplicate (Status ID: 4)

    InProgress --> Closed: Final Resolution (Status ID: 3)
    InProgress --> NotApplicable: Deemed Not Applicable (Status ID: 4)

    Closed --> InProgress: Customer Replies to Closed Ticket (Re-opened)
    
    Closed --> [*]
    NotApplicable --> [*]

```
