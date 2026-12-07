# 06 — Authentication and Authorization Flow

```mermaid
sequenceDiagram
    participant Client
    participant AuthEP as endpoints/auth.py
    participant RL as rate_limit.py
    participant CoreAuth as core/auth.py
    participant Sec as core/security.py
    participant DB as PostgreSQL

    Client->>AuthEP: POST /api/auth/login (email, password)
    AuthEP->>RL: login_rate_limiter.check(request, "login", email)
    AuthEP->>DB: Query User by lower(email) + Role + Department
    AuthEP->>Sec: verify_password(plain, user.password)
    AuthEP->>AuthEP: Check user.is_active == True
    AuthEP->>CoreAuth: create_access_token({"sub": email, "role": role})
    AuthEP-->>Client: 200 {access_token, token_type: "bearer", user}

    Client->>CoreAuth: Protected Request + Bearer JWT
    CoreAuth->>CoreAuth: jwt.decode(SECRET_KEY, HS256)
    CoreAuth->>DB: Fetch User by email & check user.is_active
    alt Inactive or Missing User
        CoreAuth-->>Client: 401 Unauthorized
    else Active User
        CoreAuth->>CoreAuth: Check require_admin / deny_watcher / _ensure_ticket_access
        CoreAuth-->>Client: 200 OK or 403 Forbidden
    end
```
