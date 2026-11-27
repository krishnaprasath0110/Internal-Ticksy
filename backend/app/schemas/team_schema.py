from pydantic import BaseModel
from typing import Optional


class TeamBase(BaseModel):
    name: str
    description: Optional[str] = None
    department_id: int
    is_active: bool = True


class TeamCreate(TeamBase):
    pass


class TeamUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    department_id: Optional[int] = None
    is_active: Optional[bool] = None


class TeamResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    department_id: int
    department_name: Optional[str] = None
    is_active: bool = True
    employee_count: int = 0

    class Config:
        from_attributes = True
