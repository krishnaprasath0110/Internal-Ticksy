from sqlalchemy import Column, Integer, Boolean, DateTime, func
from app.db.base import Base


class SystemSetting(Base):
    """Singleton configuration row editable from the Admin UI without redeploying."""
    __tablename__ = 'system_settings'

    id = Column(Integer, primary_key=True, index=True, default=1)

    # First Response Time (FRT) bucket thresholds (hours)
    frt_low_max_hours = Column(Integer, nullable=False, default=12)
    frt_medium_max_hours = Column(Integer, nullable=False, default=20)
    frt_high_max_hours = Column(Integer, nullable=False, default=24)

    # Ticket Aging / SLA thresholds (hours): 0-20 Low, 20-45 Medium, 45-70 High, >70 Overdue (never auto-closes)
    sla_low_max_hours = Column(Integer, nullable=False, default=20)
    sla_medium_max_hours = Column(Integer, nullable=False, default=45)
    sla_high_max_hours = Column(Integer, nullable=False, default=70)

    # Auto-escalate priority based on SLA aging hours (never closes tickets)
    auto_escalate_priority = Column(Boolean, nullable=False, default=True)
    # Escalate overbreached tickets via Department Manager alert email
    auto_escalate_overbreached = Column(Boolean, nullable=False, default=True)

    # Auto-archive ("hide from active queue", always keeping DB records intact)
    auto_archive_enabled = Column(Boolean, nullable=False, default=False)
    auto_archive_after_hours = Column(Integer, nullable=False, default=168)

    # Whether Stage-1 Initial Triage agents receive email notifications for every new email ticket
    notify_initial_agents_email = Column(Boolean, nullable=False, default=False)

    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
