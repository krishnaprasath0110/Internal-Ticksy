from pydantic import BaseModel, Field
from typing import Optional

class CategoryBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=500)
    department_id: int
    tat_minutes: int = Field(default=1440, ge=1, description="TAT time in minutes")
    is_active: bool = True

class CategoryCreate(CategoryBase):
    pass

class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=500)
    department_id: Optional[int] = None
    tat_minutes: Optional[int] = Field(None, ge=1)
    is_active: Optional[bool] = None

class CategoryInDB(CategoryBase):
    id: int

    class Config:
        from_attributes = True

class CategoryResponse(CategoryInDB):
    pass
