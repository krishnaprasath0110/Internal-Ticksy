from pydantic import BaseModel, Field, model_validator
from typing import Optional
from datetime import datetime


class SystemSettingsBase(BaseModel):
    frt_low_max_hours: int = Field(default=12, ge=1, le=720)
    frt_medium_max_hours: int = Field(default=20, ge=2, le=1000)
    frt_high_max_hours: int = Field(default=24, ge=3, le=2000)

    sla_low_max_hours: int = Field(default=20, ge=1, le=2000)
    sla_medium_max_hours: int = Field(default=45, ge=2, le=3000)
    sla_high_max_hours: int = Field(default=70, ge=3, le=5000)

    auto_escalate_priority: bool = True
    auto_escalate_overbreached: bool = True
    auto_archive_enabled: bool = False
    auto_archive_after_hours: int = Field(default=168, ge=1, le=8760)
    notify_initial_agents_email: bool = False

    @model_validator(mode="after")
    def validate_thresholds(self):
        if not (0 < self.frt_low_max_hours < self.frt_medium_max_hours < self.frt_high_max_hours):
            raise ValueError(
                "FRT thresholds must strictly increase: Low < Medium < High."
            )
        if not (0 < self.sla_low_max_hours < self.sla_medium_max_hours < self.sla_high_max_hours):
            raise ValueError(
                "SLA thresholds must strictly increase: Low < Medium < High."
            )
        return self


class SystemSettingsUpdate(SystemSettingsBase):
    pass


class SystemSettingsResponse(SystemSettingsBase):
    id: int = 1
    updated_at: Optional[datetime] = None
    email_configured: bool = False
    smtp_host: Optional[str] = None
    emails_from_email: Optional[str] = None

    class Config:
        from_attributes = True
