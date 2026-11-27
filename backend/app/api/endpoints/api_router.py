from fastapi import APIRouter
from app.api.endpoints import (
    users, tickets, categories, departments, auth, roles, statuses, dashboard,
    notifications, canned_responses, settings, teams, support_emails
)

api_router = APIRouter(
    prefix="/api",
)

api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(users.router, prefix="/users", tags=["users"])
api_router.include_router(tickets.router, prefix="/tickets", tags=["tickets"])
api_router.include_router(statuses.router, prefix="/statuses", tags=["statuses"])
api_router.include_router(roles.router, prefix="/roles", tags=["roles"])
api_router.include_router(categories.router, prefix="/categories", tags=["categories"])
api_router.include_router(departments.router, prefix="/departments", tags=["departments"])
api_router.include_router(teams.router, prefix="/teams", tags=["teams"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["dashboard"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["notifications"])
api_router.include_router(canned_responses.router, prefix="/canned-responses", tags=["canned-responses"])
api_router.include_router(settings.router, prefix="/settings", tags=["settings"])
api_router.include_router(support_emails.router, prefix="/support-emails", tags=["support-emails"])
