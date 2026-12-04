from fastapi import APIRouter, Depends, HTTPException, status
from starlette.concurrency import run_in_threadpool
from sqlalchemy.orm import Session
from typing import Dict

from app.core.auth import get_current_user, require_admin, is_admin
from app.core.config import settings as app_config
from app.db.models.user import User
from app.db.session import get_db
from app.repositories import settings_repository, ticket_repository
from app.schemas.settings_schema import SystemSettingsResponse, SystemSettingsUpdate

router = APIRouter()


def _serialize_settings(row, include_mail_meta: bool = False) -> SystemSettingsResponse:
    email_ok = bool(app_config.SENDGRID_API_KEY and not app_config.SENDGRID_API_KEY.startswith("mock_"))
    return SystemSettingsResponse(
        id=row.id,
        frt_low_max_hours=row.frt_low_max_hours,
        frt_medium_max_hours=row.frt_medium_max_hours,
        frt_high_max_hours=row.frt_high_max_hours,
        sla_low_max_hours=row.sla_low_max_hours,
        sla_medium_max_hours=row.sla_medium_max_hours,
        sla_high_max_hours=row.sla_high_max_hours,
        auto_escalate_priority=bool(row.auto_escalate_priority),
        auto_escalate_overbreached=bool(getattr(row, "auto_escalate_overbreached", True)),
        auto_archive_enabled=bool(row.auto_archive_enabled),
        auto_archive_after_hours=row.auto_archive_after_hours,
        notify_initial_agents_email=bool(getattr(row, "notify_initial_agents_email", False)),
        updated_at=row.updated_at,
        email_configured=email_ok if include_mail_meta else False,
        smtp_host=app_config.SMTP_HOST if include_mail_meta else None,
        emails_from_email=app_config.EMAILS_FROM_EMAIL if include_mail_meta else None,
    )


@router.get("/", response_model=SystemSettingsResponse)
def get_system_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return active SLA/FRT thresholds & archive settings (readable by all signed-in users)."""
    row = settings_repository.get_settings(db)
    return _serialize_settings(row, include_mail_meta=is_admin(current_user))


@router.put("/", response_model=SystemSettingsResponse)
async def update_system_settings(
    payload: SystemSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Update SLA/FRT thresholds, priority auto-escalation, and archive policy, and recalculate active tickets."""
    row = settings_repository.update_settings(db, payload)
    await ticket_repository.recalculate_active_tickets_sla(db)
    return _serialize_settings(row, include_mail_meta=True)


@router.post("/run-maintenance", response_model=Dict)
async def run_maintenance_now(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Admin action to immediately evaluate SLA/TAT/FRT escalation, overdue flags, and auto-archive."""
    escalated = await run_in_threadpool(ticket_repository.update_ticket_priority_by_frt, db)
    delayed = await ticket_repository.check_delayed_tickets(db)
    archived = await run_in_threadpool(ticket_repository.archive_resolved_tickets, db)
    return {
        "escalated_count": len(escalated),
        "delayed_count": len(delayed),
        "archived_count": len(archived),
    }
