from pydantic import BaseModel, Field
from typing import Optional

class DepartmentBase(BaseModel):
    name: str
    code: Optional[str] = None
    description: Optional[str] = None
    tat_hours: Optional[float] = Field(default=None, gt=0)
    is_active: bool = True

class DepartmentCreate(DepartmentBase):
    pass

class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    tat_hours: Optional[float] = Field(default=None, gt=0)
    is_active: Optional[bool] = None

class DepartmentResponse(DepartmentBase):
    id: int

    class Config:
        from_attributes = True
