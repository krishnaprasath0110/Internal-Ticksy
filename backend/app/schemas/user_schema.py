from pydantic import BaseModel, EmailStr
from typing import Optional, List
from app.schemas.role_schema import Role

class DepartmentInfo(BaseModel):
    id: int
    name: str
    code: Optional[str] = None
    description: Optional[str] = None

    class Config:
        from_attributes = True

class TeamInfo(BaseModel):
    id: int
    name: str
    department_id: int
    is_active: bool = True

    class Config:
        from_attributes = True


class CategoryInfo(BaseModel):
    id: int
    name: str
    description: Optional[str] = None

    class Config:
        from_attributes = True

class UserBase(BaseModel):
    name: str
    email: EmailStr
    role_id: int
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    is_active: bool = True
    is_initial_agent: bool = False

class AgentCreate(UserBase):
    password: Optional[str] = None
    department_ids: List[int] = []
    category_ids: List[int] = []

class UserCreate(BaseModel):
    name: str
    email: EmailStr
    role_id: int
    is_active: bool = True
    is_initial_agent: bool = False
    password: Optional[str] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    department_ids: Optional[List[int]] = []

class CandidateCreate(UserCreate):
    pass

class EmployeeCreate(BaseModel):
    name: str
    email: EmailStr
    password: Optional[str] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    role_id: Optional[int] = None
    is_active: bool = True

class EmployeeUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    is_active: Optional[bool] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    role_id: Optional[int] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    role_id: Optional[int] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    is_active: Optional[bool] = None
    is_initial_agent: Optional[bool] = None
    password: Optional[str] = None
    department_ids: Optional[List[int]] = None

class UserDepartment(BaseModel):
    department: DepartmentInfo

    class Config:
        from_attributes = True

class UserCreateResponse(BaseModel):
    user: 'UserResponse'
    generated_password: Optional[str] = None

    class Config:
        from_attributes = True

class UserResponse(UserBase):
    id: int
    role: Role
    department: Optional[DepartmentInfo] = None
    team: Optional[TeamInfo] = None
    is_initial_agent: bool = False
    is_delegated_admin: bool = False

    class Config:
        from_attributes = True


class UserRoleUpdate(BaseModel):
    role_id: Optional[int] = None
    role_name: Optional[str] = None
    is_initial_agent: Optional[bool] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    reassign_to_user_id: Optional[int] = None
    reason: Optional[str] = None


class InlineReplacementUserCreate(BaseModel):
    name: str
    email: EmailStr
    password: Optional[str] = None
    department_id: Optional[int] = None
    team_id: Optional[int] = None
    role_id: Optional[int] = None
    is_initial_agent: bool = False


class SafeRemoveUserRequest(BaseModel):
    replacement_user_id: Optional[int] = None
    create_replacement_user: Optional[InlineReplacementUserCreate] = None
    reason: Optional[str] = None


class TransferUserRequest(BaseModel):
    new_department_id: Optional[int] = None
    new_team_id: Optional[int] = None
    reassign_to_user_id: Optional[int] = None
    reason: Optional[str] = None
