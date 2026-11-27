from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from typing import Optional

from app.core.auth import require_admin, get_current_user
from app.db.models.department import Department
from app.db.models.team import Team
from app.db.models.ticket import Ticket
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.team_schema import TeamCreate, TeamResponse, TeamUpdate

router = APIRouter()


def format_team(team: Team) -> dict:
    return {
        "id": team.id,
        "name": team.name,
        "description": team.description,
        "department_id": team.department_id,
        "department_name": team.department.name if team.department else None,
        "is_active": bool(team.is_active),
        "employee_count": len(team.employees) if team.employees is not None else 0,
    }


@router.get("/", response_model=list[TeamResponse])
def get_teams(
    department_id: Optional[int] = None,
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List teams/course groups (all active by default; Admin can include inactive)."""
    query = db.query(Team).options(joinedload(Team.department), joinedload(Team.employees))
    if department_id:
        query = query.filter(Team.department_id == department_id)
    if not include_inactive or current_user.role.name != "admin":
        query = query.filter(Team.is_active == True)
    teams = query.order_by(Team.department_id.asc(), Team.name.asc()).all()
    return [format_team(team) for team in teams]


@router.post("/", response_model=TeamResponse, status_code=status.HTTP_201_CREATED)
def create_team(
    payload: TeamCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
    name_clean = payload.name.strip()
    if not name_clean:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Team name is required")
    dup = (
        db.query(Team)
        .filter(Team.department_id == payload.department_id, Team.name.ilike(name_clean))
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A team with this name already exists in the selected department",
        )
    team = Team(
        name=name_clean,
        description=payload.description.strip() if payload.description else None,
        department_id=payload.department_id,
        is_active=payload.is_active,
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    team = (
        db.query(Team)
        .options(joinedload(Team.department), joinedload(Team.employees))
        .filter(Team.id == team.id)
        .first()
    )
    return format_team(team)


@router.put("/{team_id}", response_model=TeamResponse)
def update_team(
    team_id: int,
    payload: TeamUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")

    target_dept = payload.department_id if payload.department_id is not None else team.department_id
    target_name = payload.name.strip() if payload.name is not None else team.name

    if payload.department_id is not None:
        if not db.query(Department.id).filter(Department.id == payload.department_id).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")

    dup = (
        db.query(Team)
        .filter(Team.department_id == target_dept, Team.name.ilike(target_name), Team.id != team_id)
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A team with this name already exists in the selected department",
        )

    team.name = target_name
    team.department_id = target_dept
    if payload.description is not None:
        team.description = payload.description.strip() or None
    if payload.is_active is not None:
        team.is_active = payload.is_active

    db.commit()
    team = (
        db.query(Team)
        .options(joinedload(Team.department), joinedload(Team.employees))
        .filter(Team.id == team.id)
        .first()
    )
    return format_team(team)


@router.delete("/{team_id}")
def delete_or_deactivate_team(
    team_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Hard-delete unused team; soft-deactivate if tickets or users still reference it."""
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")

    has_users = db.query(User.id).filter(User.team_id == team_id).first() is not None
    has_tickets = db.query(Ticket.id).filter(Ticket.team_id == team_id).first() is not None
    if has_users or has_tickets:
        team.is_active = False
        db.commit()
        return {"message": "Team deactivated to preserve historical users and tickets", "is_active": False}

    db.delete(team)
    db.commit()
    return {"message": "Team deleted permanently", "is_active": False}
