# 05 — Complete API Reference

All routes are mounted under `/api` via `app/api/endpoints/api_router.py` (except `GET /` in `app/main.py`).

---

## 1. Root (`app/main.py`)
| Method | URL | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Welcome / basic liveness check (`{"message": "Welcome to Ticksy Internal Helpdesk!"}`) |

---

## 2. Authentication (`app/api/endpoints/auth.py`, prefix `/api/auth`)

| Method | URL | Auth / Rate Limit | Params / Body | Response | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/me` | `get_current_user` | — | `UserResponse` | Returns active logged-in user |
| `POST` | `/api/auth/login` | Public (`login_rate_limiter` 20/60s) | JSON `LoginRequest` (`email`, `password`) | `Token` | Verifies bcrypt password & `is_active`; returns JWT + user |
| `POST` | `/api/auth/login/form` | Public (`login_rate_limiter` 20/60s) | `OAuth2PasswordRequestForm` (`username`, `password`) | `Token` | Used by Swagger UI / OAuth2 form |
| `GET` | `/api/auth/moodle/sso` | Public + Moodle JWT (`MOODLE_SECRET_KEY`) | Query `token` | `RedirectResponse` | 503 if `MOODLE_SECRET_KEY` unset/mock; redirects to `FRONTEND_URL?sso_data=...` |
| `GET` | `/api/auth/email-login` | Public (`login_rate_limiter`) + JWT (`sub == "email_login"`) | Query `token` | `RedirectResponse` | Mints session JWT; redirects to `FRONTEND_URL` (`ticket_redirect` if `ticket_id` in token) |
| `POST` | `/api/auth/password-reset/request` | Public (`reset_rate_limiter` 8/60s) | JSON `PasswordResetRequest` (`email_address`) | `PasswordResetResponse` | Queues reset link email via `BackgroundTasks` if active user exists |
| `POST` | `/api/auth/password-reset/verify` | Public (`reset_rate_limiter`) | JSON `PasswordResetVerify` (`token`) | `PasswordResetResponse` | Verifies `sub == "password_reset"` & unused `jti` |
| `POST` | `/api/auth/password-reset/complete` | Public (`reset_rate_limiter`) | JSON `PasswordResetComplete` (`token`, `new_password`) | `PasswordResetResponse` | Atomically consumes `jti` in `used_password_reset_tokens` & updates bcrypt hash |

---

## 3. Users (`app/api/endpoints/users.py`, prefix `/api/users`)

| Method | URL | Auth | Params / Body | Response | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/users/` | `require_admin` | `UserCreate` | `UserCreateResponse` (201) | Generates random password if omitted & emails credentials |
| `POST` | `/api/users/agent` | `require_admin` | `AgentCreate` | `UserCreateResponse` (201) | Checks duplicate email; emails credentials |
| `GET` | `/api/users/` | `get_current_user` | Query `role`, `department_id`, `for_routing` | `List[UserResponse]` | Non-global viewers scoped to own `department_id` (unless `for_routing` + `is_initial_agent`) |
| `GET` | `/api/users/transfer-history` | `require_admin` | Query `user_id` | `List[Dict]` | Last 100 `UserTransferHistory` records |
| `PUT` | `/api/users/{user_id}` | `require_admin` | `UserUpdate` | `UserResponse` | Prevents admin from removing own `admin` role |
| `PUT` | `/api/users/{user_id}/role` | `require_admin` | `UserRoleUpdate` | `UserResponse` | Reassigns active tickets if needed & emails new assignees |
| `GET` | `/api/users/{user_id}/removal-impact` | `require_admin` | Path `user_id` | `Dict` | Shows assigned tickets & replacement candidates |
| `POST` | `/api/users/{user_id}/safe-remove` | `require_admin` | `SafeRemoveUserRequest` | `Dict` | Deactivates user, reassigns tickets or creates inline replacement |
| `GET` | `/api/users/{user_id}/transfer-preview` | `require_admin` | Query `new_department_id`, `new_team_id` | `Dict` | Lists incompatible tickets before transfer |
| `POST` | `/api/users/{user_id}/transfer` | `require_admin` | `TransferUserRequest` | `Dict` | Transfers dept/team, reassigns incompatible tickets, logs `UserTransferHistory` |
| `PUT` | `/api/users/agent/{user_id}` | `require_admin` | `AgentCreate` | `UserResponse` | Updates agent profile/role/dept |
| `DELETE` | `/api/users/{user_id}` | `require_admin` | Query `permanent: bool = False` | 204 | Soft-removes by default; hard-deletes if `permanent=true` |

---

## 4. Tickets (`app/api/endpoints/tickets.py`, prefix `/api/tickets`)

| Method | URL | Auth | Params / Body | Response | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/tickets/` | `deny_watcher` (also blocks `general-manager`) | Form: `title`, `description`, `category_id`, `department_id`, `team_id`, `status_id`; Files: `attachments` | `TicketCreateResponse` (201) | Validates/uploads max 5 files x 5MB; notifies Stage 1 or target dept |
| `GET` | `/api/tickets/` | `get_current_user` | Query filters + `scope`, `skip`, `limit<=3000` | `List[TicketResponse]` | Syncs SLA if due; scoped by role/dept |
| `GET` | `/api/tickets/paginated` | `get_current_user` | Query: `department_id`, `team_id`, `category_id`, `agent_id`, `routing_stage`, `resolution_time_range`, `ageing`, `frt_bucket`, `closure_sla`, `priority`, `status` (supports `breached`), `delayed`, `search`, `start_date`, `end_date`, `include_archived`, `archived_only`, `scope` (`initial_triage`, `department_queue`, `assigned_to_me`, `all`, `archived`), `page`, `page_size<=100` | `PaginatedTicketResponse` | `scope=archived` / `archived_only` restricted to Admin, GM, Watcher, Dept Manager (strictly own dept for Dept Manager) |
| `GET` | `/api/tickets/{ticket_id}` | `get_current_user` + `_ensure_ticket_access` | Path `ticket_id` | `TicketResponse` | |
| `GET` | `/api/tickets/{ticket_id}/attachments/{folder}/{filename}` | `get_current_user` + `_ensure_ticket_access` | Path `ticket_id`, `folder`, `filename` | Binary `Response` | `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` |
| `POST` | `/api/tickets/{ticket_id}/threads` | `deny_watcher` + `_ensure_ticket_access` | Form `message`; Files `attachments` | `ThreadResponse` | Persists reply + attachments; queues email notifications |
| `GET` | `/api/tickets/{ticket_id}/threads` | `get_current_user` + `_ensure_ticket_access` | Path `ticket_id` | `List[ThreadResponse]` | |
| `GET` | `/api/tickets/{ticket_id}/threads/{thread_id}` | `get_current_user` + `_ensure_ticket_access` | Path `ticket_id`, `thread_id` | `ThreadResponse` | |
| `PUT` | `/api/tickets/{ticket_id}/route` | `deny_watcher` + `_ensure_reassign_scope` | JSON `TicketRouteRequest` (`department_id`, `agent_id`, `team_id`, `category_id`, `reason`, `reopen`) | `TicketResponse` | Stage 1/2/3 routing to agent or dept queue; validates category belongs to dept |
| `POST` | `/api/tickets/{ticket_id}/resolve` | `deny_watcher` + `_ensure_resolver_access` | JSON `TicketResolveRequest` (`closing_reason`) | `TicketResponse` | Direct Stage-1 or resolver resolution + email notification |
| `POST` | `/api/tickets/{ticket_id}/claim` | `deny_watcher` + resolver roles | Path `ticket_id` | `TicketResponse` | Atomic `SELECT ... FOR UPDATE` claim |
| `PUT` | `/api/tickets/{ticket_id}/assign-agent/{agent_id}` | `deny_watcher` + `_ensure_reassign_scope` | Path `ticket_id`, `agent_id`; Query `reopen` | `TicketResponse` | Direct agent assignment |
| `PUT` | `/api/tickets/{ticket_id}/reassign/{category_id}` | `deny_watcher` + `_ensure_reassign_scope` | Path `ticket_id`, `category_id`; Query `agent_id`, `reopen`, `reason` | `TicketResponse` | Routes via category's department |
| `PUT` | `/api/tickets/{ticket_id}/reopen` | `deny_watcher` + `_ensure_resolver_access` | Path `ticket_id` | `TicketResponse` | Unarchives if archived & sets `in-progress`/`open` |
| `PUT` | `/api/tickets/{ticket_id}/status` | `deny_watcher` + `_ensure_resolver_access` | JSON `TicketStatusUpdate` (`status_id`, `closing_reason`) | `TicketResponse` | `closing_reason` mandatory for `closed` |
| `PUT` | `/api/tickets/{ticket_id}/priority` | `deny_watcher` + `_ensure_resolver_access` | JSON `TicketPriorityUpdate` (`priority`) | `TicketResponse` | Updates `high`/`medium`/`low` |
| `PUT` | `/api/tickets/{ticket_id}/issue-classification` | `deny_watcher` + `_ensure_resolver_access` | JSON `TicketIssueClassificationUpdate` | `TicketResponse` | Stub no-op returning current ticket |
| `GET` | `/api/tickets/agent/{agent_id}/dashboard` | `get_current_user` + `_ensure_agent_query_allowed` | Path `agent_id`; Query `skip`, `limit`, `program_id`, `batch_id` | `Dict` | Agent counts + category breakdown |
| `GET` | `/api/tickets/category/{category_id}/agents` | `get_current_user` | Path `category_id`; Query `team_id` | `List[Dict]` | Active agents/managers in category's dept |
| `GET` | `/api/tickets/{ticket_id}/activity` | `get_current_user` + `_ensure_ticket_access` | Path `ticket_id` | `List[Dict]` | Audit trail from `ticket_activity` |
| `GET` | `/api/tickets/frt/overall` | `get_current_user` | Query `program_id`, `batch_id` | `Dict` | Overall FRT metrics |
| `GET` | `/api/tickets/frt/agents` | `get_current_user` | Query `program_id`, `batch_id` | `List[Dict]` | Per-agent FRT metrics |

---

## 5. Dashboard (`app/api/endpoints/dashboard.py`, prefix `/api/dashboard`)

| Method | URL | Auth | Response | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/ticket-counts` | `get_current_user` | `DashboardTicketCounts` | Syncs SLA if due; scoped by role/dept |
| `GET` | `/api/dashboard/overview` | `is_global_viewer` | `DashboardOverviewResponse` | Combined org-wide metrics |
| `GET` | `/api/dashboard/departments` | `is_global_viewer` | `List[DepartmentMetrics]` | Per-department ticket counts |
| `GET` | `/api/dashboard/categories` | `is_global_viewer` | `List[CategoryMetrics]` | Per-category ticket counts |
| `GET` | `/api/dashboard/agents` | `is_global_viewer` or `is_dept_manager` | `List[AgentMetrics]` | Dept-scoped for Dept Manager |
| `GET` | `/api/dashboard/resolution-time` | `get_current_user` | `ResolutionTimeMetrics` | Query `start_date`, `end_date`, `program_id`, `batch_id` |
| `GET` | `/api/dashboard/resolution-time/agents` | `get_current_user` | `List[Dict]` | Per-agent resolution buckets |
| `GET` | `/api/dashboard/open-ticket-ageing` | `get_current_user` | `OpenTicketAgeingMetrics` | Uses `SystemSetting` FRT thresholds |
| `GET` | `/api/dashboard/open-ticket-ageing/agents` | `get_current_user` | `List[Dict]` | Per-agent open ticket ageing |
| `GET` | `/api/dashboard/priority-metrics` | Role in `agent`, `department-manager`, `general-manager`, `watcher`, `admin` | `PriorityMetrics` | High/Medium/Low counts |
| `GET` | `/api/dashboard/priority-metrics/agents` | Same 5 roles | `List[AgentPriorityMetrics]` | Per-agent priority counts |
| `GET` | `/api/dashboard/closure-sla` | Role in `department-manager`, `general-manager`, `watcher`, `admin` | `ClosureSlaMetrics` | `resolution_72h` buckets + `thresholds` |

---

## 6. Organization, Templates & Admin Settings

### Departments (`/api/departments` — `departments.py`)
- `POST /api/departments/` (`require_admin`) -> `DepartmentResponse`
- `GET /api/departments/` (`get_current_user`) -> `List[DepartmentResponse]`
- `GET /api/departments/{department_id}` (`get_current_user`) -> `DepartmentResponse`
- `PUT /api/departments/{department_id}` (`require_admin`, async) -> updates dept + calls `recalculate_active_tickets_sla`
- `DELETE /api/departments/{department_id}` (`require_admin`)
- `GET /api/departments/{department_id}/programs` (`get_current_user`) -> active `Team` list

### Teams / Courses (`/api/teams` — `teams.py`)
- `GET /api/teams/` (`get_current_user`, query `department_id`, `include_inactive`) -> `List[TeamResponse]`
- `POST /api/teams/` (`require_admin`) -> `TeamResponse` (201)
- `PUT /api/teams/{team_id}` (`require_admin`) -> `TeamResponse`
- `DELETE /api/teams/{team_id}` (`require_admin`) -> soft-deactivates if referenced, else deletes

### Categories (`/api/categories` — `categories.py`)
- `POST /api/categories/` (`require_admin`) -> `CategoryResponse`
- `GET /api/categories/` (`get_current_user`, query `department_id`) -> `List[CategoryResponse]`
- `GET /api/categories/{category_id}` (`get_current_user`) -> `CategoryResponse`
- `PUT /api/categories/{category_id}` (`require_admin`, async) -> updates category + calls `recalculate_active_tickets_sla`
- `DELETE /api/categories/{category_id}` (`require_admin`)

### Statuses, Roles, Notifications, Canned Responses
- `GET /api/statuses/` (`get_current_user`) -> `List[StatusResponse]`
- `GET /api/roles/` (`get_current_user`) -> `List[Role]`
- `GET /api/roles/{role_id}` (`get_current_user`) -> `Role`
- `GET /api/notifications/` (`get_current_user`, query `unread_only`, `limit<=100`) -> `List[Dict]`
- `PUT /api/notifications/{notification_id}/read` (`get_current_user`)
- `PUT /api/notifications/read-all` (`get_current_user`)
- `GET /api/canned-responses/` (`get_current_user`, query `department_id`) -> scoped templates
- `POST /api/canned-responses/` (`get_current_user`, roles `admin`, `department-manager`, `department-supervisor`, `agent`) -> 201
- `DELETE /api/canned-responses/{template_id}` (`get_current_user`, admin or `created_by`) -> 204

### System Settings (`/api/settings` — `settings.py`)
- `GET /api/settings/` (`get_current_user`) -> `SystemSettingsResponse` (SMTP fields masked unless admin)
- `PUT /api/settings/` (`require_admin`, async) -> updates `SystemSetting(id=1)` + calls `recalculate_active_tickets_sla`
- `POST /api/settings/run-maintenance` (`require_admin`, async) -> runs `update_ticket_priority_by_frt`, `check_delayed_tickets`, `archive_resolved_tickets`

### Support Emails (`/api/support-emails` — `support_emails.py`, all `require_admin`)
- `GET /api/support-emails/` -> `List[dict]` (masks `imap_password` as `has_password`)
- `POST /api/support-emails/` -> `dict` (201)
- `PUT /api/support-emails/{account_id}` -> `dict`
- `DELETE /api/support-emails/{account_id}` -> 204
- `POST /api/support-emails/poll-now` (async) -> triggers `email_service.process_email_replies(background_tasks)`
