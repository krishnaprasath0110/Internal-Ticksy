# 08 — Authentication & Security

## 1. Password Hashing & JWT Tokens (`app/core/security.py`, `app/core/auth.py`)

- **Password Hashing:** `passlib.context.CryptContext(schemes=["bcrypt"], deprecated="auto")` in `app/core/security.py`.
- **Session JWT (`create_access_token` in `app/core/auth.py`):**
  - Signed with `settings.SECRET_KEY` and `settings.ALGORITHM` (`HS256`).
  - Payload: `{"sub": user.email, "role": user.role.name, "exp": <UTC timestamp>}`.
  - Login routes (`endpoints/auth.py`) pass `expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)` (default `1440` minutes = 24 hours in `.env.example`).
- **Email Auto-Login JWT (`create_email_login_token` in `app/core/security.py`):**
  - Default 7-day expiry, payload `{"exp": ..., "email": email, "sub": "email_login", "ticket_id": ...}`.
  - `GET /api/auth/email-login` explicitly verifies `payload.get("sub") == "email_login"` so password reset tokens cannot be exchanged for login sessions.
- **Password Reset JWT (`create_password_reset_token` in `app/core/security.py`):**
  - 1-hour expiry, payload `{"exp": ..., "email": email, "sub": "password_reset", "jti": <random 16-byte urlsafe>}`.
  - `POST /api/auth/password-reset/complete` atomically claims `jti` via `INSERT INTO used_password_reset_tokens ... ON CONFLICT (jti) DO NOTHING RETURNING jti`, preventing replay.
- **Moodle SSO (`GET /api/auth/moodle/sso`):**
  - Disabled with HTTP `503` unless `MOODLE_SECRET_KEY` is non-empty and does not start with `"mock_"`.

---

## 2. Authentication Dependency Chain (`app/core/auth.py`)

```mermaid
flowchart TD
    Req["Incoming Request + Authorization: Bearer JWT"] --> Decode["get_current_user(): jwt.decode(SECRET_KEY)"]
    Decode -->|Invalid / Expired| E401["HTTP 401 Unauthorized"]
    Decode -->|Valid sub email| Lookup["user_repository.get_user_by_email(db, email)"]
    Lookup -->|Not found or not user.is_active| E401
    Lookup -->|Active User| Guards{"Route Dependency"}
    Guards -->|get_current_user| Allow["Proceed"]
    Guards -->|require_admin| AdminCheck{"role == 'admin'?"}
    AdminCheck -->|No| E403["HTTP 403 Forbidden"]
    AdminCheck -->|Yes| Allow
    Guards -->|deny_watcher| WatchCheck{"role == 'watcher'?"}
    WatchCheck -->|Yes| E403
    WatchCheck -->|No| Allow
```

Note: `get_current_user` queries the database on **every authenticated request**, so deactivating a user (`is_active = False`) takes effect immediately without waiting for JWT expiry.

---

## 3. Roles & Permissions Matrix (Verified from Code)

| Role (`roles.name`) | View Tickets | Create / Reply | Route / Reassign | Status / Priority / Resolve | Admin Pages (`/users`, `/settings`, `/departments`, `/categories`, `/teams`, `/support-emails`) | Archived Records |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`admin`** | All org tickets | Yes | Cross-department | Yes | Full access (`require_admin`) | All departments |
| **`general-manager`** | All org tickets | Blocked on `POST /tickets/`, `POST /threads` allowed | Cross-department | Blocked by `_ensure_resolver_access` | Blocked (`403`) | All departments |
| **`watcher`** | All org tickets (read-only) | Blocked (`deny_watcher` `403`) | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | All departments |
| **`department-manager`** | Own department (or all if `is_initial_agent=True`) | Yes (within access scope) | Strictly own department (`_ensure_reassign_scope`) | Own department | Blocked (`403`) | **Strictly own department** (even if `is_initial_agent=True`) |
| **`agent`** | Created/assigned/own department (or all if `is_initial_agent=True`) | Yes (within access scope) | Blocked unless `is_initial_agent=True` | Own dept / assigned (or all if `is_initial_agent=True`) | Blocked (`403`) | Blocked (`403`) |

---

## 4. Rate Limiting & Attachment Security

- **Rate Limiting (`app/core/rate_limit.py`):**
  - `login_rate_limiter`: max 20 requests / 60s per `(scope, client_ip, identifier)`.
  - `reset_rate_limiter`: max 8 requests / 60s per `(scope, client_ip, identifier)`.
  - Reads `X-Forwarded-For` leftmost IP, falling back to `request.client.host`.
- **Attachment Security (`app/services/s3_service.py` & `app/api/endpoints/tickets.py`):**
  - Allowlisted extensions only (`ALLOWED_EXTENSIONS` — blocks `.html`, `.svg`, scripts/executables).
  - Max 5 files per request, max 5 MB per file (`MAX_FILE_BYTES + 1` bounded read).
  - UUID filenames prevent collisions and path traversal (`get_file_bytes` validates `os.path.basename` and `ALLOWED_FOLDERS`).
  - Downloads require `_ensure_ticket_access` and return `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.
