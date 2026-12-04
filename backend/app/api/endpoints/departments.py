from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from app.db.session import get_db
from app.schemas.department_schema import (
    DepartmentCreate,
    DepartmentUpdate,
    DepartmentResponse
)
from app.repositories import department_repository, ticket_repository
from app.core.auth import get_current_user, require_admin
from app.db.models.user import User

router = APIRouter()

@router.post("/", response_model=DepartmentResponse)
def create_department(
    department: DepartmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Create a new department (Admin only)."""
    return department_repository.create_department(db, department)

@router.get("/", response_model=List[DepartmentResponse])
def get_departments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get all departments."""
    return department_repository.get_departments(db)

@router.get("/{department_id}", response_model=DepartmentResponse)
def get_department(
    department_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get a department by ID."""
    return department_repository.get_department(db, department_id)

@router.put("/{department_id}", response_model=DepartmentResponse)
async def update_department(
    department_id: int,
    department: DepartmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Update a department and immediately recalculate active tickets if TAT changed (Admin only)."""
    updated = department_repository.update_department(db, department_id, department)
    await ticket_repository.recalculate_active_tickets_sla(db, department_id=department_id)
    return updated

@router.delete("/{department_id}")
def delete_department(
    department_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Delete a department (Admin only)."""
    department_repository.delete_department(db, department_id)
    return {"message": "Department deleted successfully"}


@router.get("/{department_id}/programs")
def get_department_programs(
    department_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List optional course/program subdivisions under a department (0 for flat departments)."""
    from app.db.models.team import Team
    rows = (
        db.query(Team)
        .filter(Team.department_id == department_id, Team.is_active == True)
        .order_by(Team.name.asc())
        .all()
    )
    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "department_id": t.department_id,
            "is_active": bool(t.is_active),
        }
        for t in rows
    ]
