from datetime import datetime, timezone
from pydantic import BaseModel, Field, field_validator
from app.schemas.user_schema import UserResponse
from typing import List, Optional

class ThreadBase(BaseModel):
    message: str
    attachments: List[str] | None = None
    is_system: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @field_validator("created_at", mode="after")
    @classmethod
    def ensure_utc_timezone(cls, v: datetime) -> datetime:
        if v is not None and v.tzinfo is None:
            return v.replace(tzinfo=timezone.utc)
        return v

class ThreadCreate(BaseModel):
    """Request body for creating a thread - only needs message"""
    message: str

class ThreadResponse(ThreadBase):
    """Response model includes all fields including ids and user data"""
    id: int
    ticket_id: int
    user: Optional[UserResponse] = None

    class Config:
        from_attributes = True
