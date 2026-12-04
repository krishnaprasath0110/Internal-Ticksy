from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List, Dict
from app.schemas.category_schema import CategoryResponse
from app.schemas.status_schema import StatusResponse

class UserBasicInfo(BaseModel):
    id: int
    name: str
    email: str
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    batch_info: Optional[Dict] = None  # Kept optional for frontend compatibility

    class Config:
        from_attributes = True

class TicketBase(BaseModel):
    title: str
    description: str
    attachments: Optional[List[str]] = None

class TicketCreate(TicketBase):
    category_id: Optional[int] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    status_id: int = Field(default=1)
    priority: Optional[str] = Field(default="low")

    class Config:
        from_attributes = True

class TicketResponse(TicketBase):
    id: int
    created_by: Optional[UserBasicInfo] = None
    assigned_to: Optional[UserBasicInfo] = None
    category_agents: Optional[List[UserBasicInfo]] = []
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    archived_at: Optional[datetime] = None
    department_id: Optional[int] = None
    department: Optional[Dict] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    routing_stage: str = "departmental"
    source_email_account_id: Optional[int] = None
    sender_email: Optional[str] = None
    sender_name: Optional[str] = None
    email_message_id: Optional[str] = None
    email_received_at: Optional[datetime] = None
    category: Optional[CategoryResponse] = None
    status: Optional[StatusResponse] = None
    issue_type: Optional[Dict] = None
    disposition: Optional[Dict] = None
    is_delayed: bool = False
    is_archived: bool = False
    priority: Optional[str] = "medium"

    class Config:
        from_attributes = True

class TicketCreateResponse(BaseModel):
    id: int

    class Config:
        from_attributes = True

class TicketStatusUpdate(BaseModel):
    status_id: int
    closing_reason: Optional[str] = None

    class Config:
        from_attributes = True

class TicketPriorityUpdate(BaseModel):
    priority: str  # 'high', 'medium', or 'low'

    class Config:
        from_attributes = True

class TicketIssueClassificationUpdate(BaseModel):
    issue_type_id: Optional[int] = None
    disposition_id: Optional[int] = None

    class Config:
        from_attributes = True

class PaginatedTicketResponse(BaseModel):
    tickets: List[TicketResponse]
    total: int
    page: int
    page_size: int
    total_pages: int

    class Config:
        from_attributes = True


class TicketRouteRequest(BaseModel):
    department_id: int
    agent_id: Optional[int] = None
    team_id: Optional[int] = None
    category_id: Optional[int] = None
    reason: Optional[str] = None
    reopen: Optional[bool] = False


class TicketResolveRequest(BaseModel):
    closing_reason: Optional[str] = None
