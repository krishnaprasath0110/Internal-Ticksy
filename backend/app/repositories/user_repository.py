from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from datetime import datetime, timezone
import secrets
import string
from typing import List, Union, Optional, Dict
from fastapi import HTTPException, status

from app.db.session import transactional
from app.db.models.user import User
from app.db.models.role import Role
from app.db.models.department import Department
from app.db.models.team import Team
from app.db.models.ticket import Ticket
from app.db.models.status import Status
from app.db.models.thread import Thread
from app.db.models.ticket_activity import TicketActivity
from app.db.models.notification import Notification
from app.db.models.user_transfer_history import UserTransferHistory
from app.db.models.canned_response import CannedResponse
from app.core.security import get_password_hash
from app.schemas.user_schema import (
    UserCreate,
    UserUpdate,
    CandidateCreate,
    AgentCreate,
    EmployeeCreate,
    SafeRemoveUserRequest,
    TransferUserRequest,
)

def generate_password(length: int = 12) -> str:
    """Generate a secure random password."""
    characters = string.ascii_letters + string.digits
    return ''.join(secrets.choice(characters) for _ in range(length))

def get_all_users(
    db: Session,
    role_name: Optional[str] = None,
    category_id: Optional[int] = None,
    department_id: Optional[int] = None
) -> List[User]:
    """Get all users with optional filtering by role and department."""
    query = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .options(
            joinedload(User.role),
            joinedload(User.department),
            joinedload(User.team),
        )
        .order_by(User.id)
    )

    if role_name:
        query = query.filter(Role.name == role_name)

    if department_id:
        query = query.filter(User.department_id == department_id)

    return query.all()

def create_user(
    user: Union[UserCreate, CandidateCreate, AgentCreate, EmployeeCreate],
    db: Session,
    role_id: Optional[int] = None
):
    """Create a new internal user."""
    db_user = get_user_by_email(db, email=user.email)
    if db_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    password = user.password if getattr(user, "password", None) else generate_password()
    hashed_password = get_password_hash(password)

    # Resolve department_id from either department_id or first entry of department_ids
    dept_id = getattr(user, "department_id", None)
    if dept_id is None and getattr(user, "department_ids", None):
        dept_ids = user.department_ids
        if len(dept_ids) > 0:
            dept_id = dept_ids[0]
    team_id = getattr(user, "team_id", None)
    if team_id:
        team_obj = db.query(Team).filter(Team.id == team_id).first()
        if not team_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")
        if dept_id and team_obj.department_id != dept_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected team does not belong to the chosen department")
        if dept_id is None:
            dept_id = team_obj.department_id

    resolved_role_id = role_id if role_id is not None else getattr(user, "role_id", None)
    if resolved_role_id is None:
        default_role = db.query(Role).filter(Role.name == "agent").first()
        resolved_role_id = default_role.id if default_role else 2

    is_initial = bool(getattr(user, "is_initial_agent", False))

    try:
        db_user = User(
            name=user.name,
            email=user.email,
            password=hashed_password,
            role_id=resolved_role_id,
            department_id=dept_id,
            team_id=team_id,
            is_active=getattr(user, "is_active", True),
            is_initial_agent=is_initial,
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)

        db_user = get_user_by_id(db, db_user.id)
        return {
            "user": db_user,
            "generated_password": password if not getattr(user, "password", None) else None
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error creating user: {str(e)}"
        )

def update_user(user_id: int, user: UserUpdate, db: Session) -> User:
    """Update user details and department."""
    try:
        db_user = db.query(User).filter(User.id == user_id).first()
        if not db_user:
            raise HTTPException(status_code=404, detail="User not found")

        update_data = user.model_dump(exclude_unset=True)
        if "email" in update_data and update_data["email"] != db_user.email:
            existing_user = get_user_by_email(db, email=update_data["email"])
            if existing_user and existing_user.id != user_id:
                raise HTTPException(status_code=400, detail="Email already registered")
        if "password" in update_data and update_data["password"]:
            update_data["password"] = get_password_hash(update_data["password"])
        elif "password" in update_data:
            del update_data["password"]

        if "department_ids" in update_data:
            dept_ids = update_data.pop("department_ids")
            if dept_ids and "department_id" not in update_data:
                update_data["department_id"] = dept_ids[0]

        new_role_obj = None
        if "role_id" in update_data and update_data["role_id"] is not None:
            new_role_obj = db.query(Role).filter(Role.id == update_data["role_id"]).first()
            if not new_role_obj:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target role not found")
            if new_role_obj.name == "watcher":
                active_tickets = _get_active_assigned_tickets(db, user_id)
                impact = get_removal_impact(db, user_id)
                if active_tickets or impact["is_last_department_manager"]:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cannot demote to watcher while active assigned tickets or sole department manager ownership remain. Use Change Role with reassignment.",
                    )
                update_data["department_id"] = None
                update_data["team_id"] = None
                update_data["is_initial_agent"] = False
            elif new_role_obj.name == "general-manager":
                update_data["is_initial_agent"] = False

        next_dept_id = update_data.get("department_id", db_user.department_id)
        if "team_id" in update_data and update_data["team_id"] is not None:
            team_obj = db.query(Team).filter(Team.id == update_data["team_id"]).first()
            if not team_obj:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course/program not found")
            if next_dept_id and team_obj.department_id != next_dept_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected course/program does not belong to user's department")
        elif "department_id" in update_data and "team_id" not in update_data and db_user.team_id:
            old_team = db.query(Team).filter(Team.id == db_user.team_id).first()
            if old_team and old_team.department_id != update_data["department_id"]:
                update_data["team_id"] = None

        for field, value in update_data.items():
            if hasattr(db_user, field):
                setattr(db_user, field, value)

        db.commit()
        return get_user_by_id(db, user_id)
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

def get_user_by_email(db: Session, email: str) -> Optional[User]:
    """Get a user by email (case-insensitive) with role, department, and team loaded."""
    norm = (email or "").strip().lower()
    if not norm:
        return None
    return (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
        .filter(func.lower(User.email) == norm)
        .first()
    )

def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
    """Get a user by ID with role, department, and team loaded."""
    return (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
        .filter(User.id == user_id)
        .first()
    )

def get_user_roles(db: Session, user_id: int) -> List:
    """Get roles for a user including department scope."""
    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.id == user_id)
        .first()
    )
    if not user or not user.role:
        return []

    roles = [
        type('Role', (), {
            'name': user.role.name,
            'id': user.role.id,
            'description': user.role.description,
            'department_id': user.department_id
        })
    ]
    return roles

def get_all_agents(db: Session, department_id: Optional[int] = None) -> List[User]:
    """Get active operational resolvers/agents (optionally scoped to department)."""
    query = (
        db.query(User)
        .join(User.role)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
        .filter(User.is_active == True)
    )
    if department_id:
        query = query.filter(User.department_id == department_id, Role.name.in_(["agent", "department-manager"]))
    else:
        query = query.filter(Role.name.in_(["agent", "department-manager", "admin"]))

    return query.order_by(User.name.asc()).all()


def update_user_role(
    db: Session,
    user_id: int,
    actor_id: int,
    role_id: Optional[int] = None,
    role_name: Optional[str] = None,
    is_initial_agent: Optional[bool] = None,
    department_id: Optional[int] = None,
    team_id: Optional[int] = None,
    reassign_to_user_id: Optional[int] = None,
    reason: Optional[str] = None,
) -> Dict:
    """
    Admin-only role promotion/demotion (including assigning, promoting, or demoting `watcher`)
    and Initial Support Group flag update, with active-ticket & sole-manager reassignment safeguards.
    """
    target = get_user_by_id(db, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    new_role = None
    if role_id is not None:
        new_role = db.query(Role).filter(Role.id == role_id).first()
    elif role_name:
        new_role = db.query(Role).filter(func.lower(Role.name) == role_name.strip().lower()).first()

    if (role_id is not None or role_name) and not new_role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target role not found")

    if target.id == actor_id and new_role and new_role.name != "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Admin cannot demote their own admin account")

    target_role_name = new_role.name if new_role else (target.role.name if target.role else "")
    resolved_dept_id = target.department_id
    if department_id is not None:
        if department_id != 0 and not db.query(Department.id).filter(Department.id == department_id).first():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
        resolved_dept_id = None if department_id == 0 else department_id

    if target_role_name == "department-manager" and not resolved_dept_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Department Manager role requires a department assignment",
        )

    impact = get_removal_impact(db, user_id)
    active_tickets = _get_active_assigned_tickets(db, user_id)
    role_changed = new_role is not None and (not target.role or new_role.id != target.role.id)
    leaving_manager = bool(target.role and target.role.name == "department-manager" and target_role_name != "department-manager")
    demoting_to_watcher = bool(role_changed and target_role_name == "watcher")

    needs_reassignment = (
        (demoting_to_watcher and len(active_tickets) > 0)
        or ((demoting_to_watcher or leaving_manager) and impact["is_last_department_manager"])
    )
    if needs_reassignment and reassign_to_user_id is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot change {target.name}'s role to {target_role_name}: "
                + f"{len(active_tickets)} unresolved ticket(s) assigned"
                + (" and user is the sole active department manager" if impact["is_last_department_manager"] else "")
                + ". Specify reassign_to_user_id."
            ),
        )

    rep_user = None
    if reassign_to_user_id is not None:
        if reassign_to_user_id == user_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Replacement user cannot be the target user")
        rep_user = get_user_by_id(db, reassign_to_user_id)
        if not rep_user or not rep_user.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Replacement user not found or inactive")
        if rep_user.role and rep_user.role.name == "watcher":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Watcher cannot take ticket or manager ownership")

    reassigned_tickets_payload = []
    with transactional(db):
        if rep_user and needs_reassignment:
            if impact["is_last_department_manager"]:
                if rep_user.department_id != target.department_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Replacement manager must belong to the same department",
                    )
                if rep_user.role and rep_user.role.name != "department-manager":
                    rep_user.role_id = target.role_id

            for t in active_tickets:
                t.assigned_to = rep_user.id
                t.routing_stage = "assigned"
                t.updated_at = datetime.now(timezone.utc)
                db.add(TicketActivity(
                    ticket_id=t.id,
                    user_id=actor_id,
                    action="REASSIGNED_ON_ROLE_CHANGE",
                    old_value=str(user_id),
                    new_value=str(rep_user.id),
                ))
                db.add(Thread(
                    ticket_id=t.id,
                    user_id=actor_id,
                    message=f"Ticket reassigned from {target.name} to {rep_user.name} during role change to {target_role_name}"
                            + (f" ({reason.strip()})" if reason and reason.strip() else ""),
                    is_system=True,
                ))
                db.add(Notification(
                    user_id=rep_user.id,
                    ticket_id=t.id,
                    title=f"Ticket #{t.id} reassigned to you",
                    message=f"Transferred from {target.name} ({t.title})",
                ))
                reassigned_tickets_payload.append({
                    "id": t.id,
                    "title": t.title,
                    "description": t.description,
                    "department_name": t.department.name if t.department else None,
                    "team_name": t.team.name if t.team else None,
                })

        if target_role_name == "watcher":
            target.department_id = None
            target.team_id = None
            target.is_initial_agent = False
        else:
            if department_id is not None:
                target.department_id = resolved_dept_id
                if target.team_id:
                    t_obj = db.query(Team).filter(Team.id == target.team_id).first()
                    if not t_obj or t_obj.department_id != target.department_id:
                        target.team_id = None

            if team_id is not None:
                if team_id == 0:
                    target.team_id = None
                else:
                    t_obj = db.query(Team).filter(Team.id == team_id).first()
                    if not t_obj:
                        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course/program not found")
                    if target.department_id and t_obj.department_id != target.department_id:
                        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Course/program does not belong to user's department")
                    target.team_id = team_id

            if is_initial_agent is not None:
                target.is_initial_agent = False if target_role_name == "general-manager" else bool(is_initial_agent)

        if new_role:
            target.role_id = new_role.id
            if new_role.name in ("watcher", "general-manager"):
                target.is_initial_agent = False

    return {
        "user": get_user_by_id(db, user_id),
        "reassign_to_user": rep_user,
        "reassigned_tickets": reassigned_tickets_payload,
    }


def _get_active_assigned_tickets(db: Session, user_id: int) -> List[Ticket]:
    return (
        db.query(Ticket)
        .options(joinedload(Ticket.status), joinedload(Ticket.department), joinedload(Ticket.team))
        .join(Status, Ticket.status_id == Status.id)
        .filter(
            Ticket.assigned_to == user_id,
            Ticket.is_archived == False,
            func.lower(Status.name).notin_(["closed", "resolved"]),
        )
        .order_by(Ticket.id.asc())
        .all()
    )


def get_removal_impact(db: Session, user_id: int) -> Dict:
    target = get_user_by_id(db, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    active_tickets = _get_active_assigned_tickets(db, user_id)
    role_name = target.role.name if target.role else ""

    other_managers = 0
    is_last_manager = False
    if role_name == "department-manager" and target.department_id:
        other_managers = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(
                User.id != user_id,
                User.is_active == True,
                User.department_id == target.department_id,
                Role.name == "department-manager",
            )
            .count()
        )
        is_last_manager = other_managers == 0

    candidates_q = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
        .filter(User.id != user_id, User.is_active == True, Role.name.notin_(["watcher"]))
    )
    all_candidates = candidates_q.order_by(User.name.asc()).all()
    all_candidates.sort(
        key=lambda u: (
            0 if (target.department_id and u.department_id == target.department_id) else 1,
            0 if (u.role and u.role.name == "agent") else 1,
            (u.department.name if u.department else "zzz"),
            u.name.lower(),
        )
    )
    eligible_candidates = [
        {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "role_name": u.role.name if u.role else "",
            "department_id": u.department_id,
            "department_name": u.department.name if u.department else None,
            "team_id": u.team_id,
            "team_name": u.team.name if u.team else None,
        }
        for u in all_candidates
    ]

    return {
        "user_id": target.id,
        "name": target.name,
        "email": target.email,
        "role_name": role_name,
        "department_id": target.department_id,
        "department_name": target.department.name if target.department else None,
        "team_id": target.team_id,
        "team_name": target.team.name if target.team else None,
        "active_ticket_count": len(active_tickets),
        "active_tickets": [
            {
                "id": t.id,
                "title": t.title,
                "status_name": t.status.name if t.status else "open",
                "department_id": t.department_id,
                "department_name": t.department.name if t.department else None,
                "team_id": t.team_id,
                "team_name": t.team.name if t.team else None,
            }
            for t in active_tickets
        ],
        "other_active_managers_count": other_managers,
        "is_last_department_manager": is_last_manager,
        "requires_ticket_reassignment": len(active_tickets) > 0,
        "requires_manager_replacement": is_last_manager,
        "can_remove_directly": len(active_tickets) == 0 and not is_last_manager,
        "eligible_replacements": eligible_candidates,
    }


def safe_remove_user(
    db: Session,
    user_id: int,
    actor_id: int,
    payload: SafeRemoveUserRequest,
) -> Dict:
    """
    Atomically verify impact, create/select replacement if required, reassign all unresolved
    tickets, protect against 0-manager departments, and deactivate the target user.
    """
    if user_id == actor_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own account")

    target = get_user_by_id(db, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    impact = get_removal_impact(db, user_id)
    needs_replacement = impact["requires_ticket_reassignment"] or impact["requires_manager_replacement"]

    if needs_replacement and not payload.replacement_user_id and not payload.create_replacement_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot remove {target.name}: {impact['active_ticket_count']} unresolved ticket(s) assigned"
                + (" and user is the sole active department manager" if impact["is_last_department_manager"] else "")
                + ". Specify replacement_user_id or create_replacement_user."
            ),
        )

    generated_password = None
    replacement_user = None
    active_tickets = _get_active_assigned_tickets(db, user_id)

    with transactional(db):
        if payload.create_replacement_user:
            inline = payload.create_replacement_user
            dup = db.query(User).filter(func.lower(User.email) == inline.email.strip().lower()).first()
            if dup:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Replacement email is already registered")

            rep_role_id = inline.role_id
            if rep_role_id is None:
                if impact["is_last_department_manager"]:
                    rep_role_id = target.role_id
                else:
                    agent_role = db.query(Role).filter(Role.name == "agent").first()
                    rep_role_id = agent_role.id if agent_role else target.role_id

            rep_dept_id = inline.department_id if inline.department_id is not None else target.department_id
            rep_team_id = inline.team_id if inline.team_id is not None else target.team_id
            if rep_team_id is not None:
                t_obj = db.query(Team).filter(Team.id == rep_team_id).first()
                if not t_obj or (rep_dept_id and t_obj.department_id != rep_dept_id):
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Replacement team invalid for department")

            raw_pw = inline.password or generate_password()
            if not inline.password:
                generated_password = raw_pw

            replacement_user = User(
                name=inline.name.strip(),
                email=inline.email.strip().lower(),
                password=get_password_hash(raw_pw),
                role_id=rep_role_id,
                department_id=rep_dept_id,
                team_id=rep_team_id,
                is_active=True,
                is_initial_agent=bool(inline.is_initial_agent),
            )
            db.add(replacement_user)
            db.flush()

        elif payload.replacement_user_id:
            if payload.replacement_user_id == user_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Replacement user cannot be the user being removed")
            replacement_user = get_user_by_id(db, payload.replacement_user_id)
            if not replacement_user or not replacement_user.is_active:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Replacement user not found or inactive")
            if replacement_user.role and replacement_user.role.name == "watcher":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Watcher cannot take ticket or manager ownership")

            if impact["is_last_department_manager"]:
                if replacement_user.department_id != target.department_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Replacement manager must belong to the same department",
                    )
                if replacement_user.role and replacement_user.role.name != "department-manager":
                    replacement_user.role_id = target.role_id

        for ticket in active_tickets:
            ticket.assigned_to = replacement_user.id
            ticket.routing_stage = "assigned"
            ticket.updated_at = datetime.now(timezone.utc)
            db.add(TicketActivity(
                ticket_id=ticket.id,
                user_id=actor_id,
                action="REASSIGNED_ON_USER_REMOVAL",
                old_value=str(user_id),
                new_value=str(replacement_user.id),
            ))
            db.add(Thread(
                ticket_id=ticket.id,
                user_id=actor_id,
                message=f"Ticket reassigned from {target.name} to {replacement_user.name} during Admin user removal"
                        + (f" ({payload.reason.strip()})" if payload.reason and payload.reason.strip() else ""),
                is_system=True,
            ))
            db.add(Notification(
                user_id=replacement_user.id,
                ticket_id=ticket.id,
                title=f"Ticket #{ticket.id} reassigned to you",
                message=f"Transferred from {target.name} ({ticket.title})",
            ))

        target.is_active = False
        target.is_initial_agent = False
        target.is_delegated_admin = False

    reassigned_tickets_payload = [
        {
            "id": t.id,
            "title": t.title,
            "description": t.description,
            "department_name": t.department.name if t.department else None,
            "team_name": t.team.name if t.team else None,
        }
        for t in active_tickets
    ]

    return {
        "removed_user_id": target.id,
        "replacement_user_id": replacement_user.id if replacement_user else None,
        "reassigned_ticket_count": len(active_tickets),
        "reassigned_tickets": reassigned_tickets_payload,
        "generated_password": generated_password,
        "is_active": False,
    }


def hard_delete_user(db: Session, user_id: int, actor_id: int) -> Dict:
    """
    Permanently delete a user from the database when they have NO assigned tickets
    and are not the sole active Department Manager or an Admin.
    Preserves historical ticket/thread records by nulling non-assigned user references.
    """
    target = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.id == user_id)
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if target.id == actor_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot delete your own account")

    role_name = target.role.name.lower() if getattr(target, "role", None) and target.role.name else ""
    if role_name == "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Admin accounts cannot be permanently deleted")

    active_assigned_count = len(_get_active_assigned_tickets(db, target.id))
    if active_assigned_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot permanently delete {target.name}: {active_assigned_count} active unresolved ticket(s) assigned to this user. Use Safe Remove to reassign/deactivate instead.",
        )

    if role_name == "department-manager" and target.department_id:
        other_managers = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(
                User.department_id == target.department_id,
                User.is_active == True,
                User.id != target.id,
                func.lower(Role.name) == "department-manager",
            )
            .count()
        )
        if other_managers == 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cannot permanently delete {target.name}: sole active Department Manager for this department.",
            )

    deleted_id = target.id
    deleted_name = target.name
    with transactional(db):
        db.query(Ticket).filter(Ticket.assigned_to == deleted_id).update({Ticket.assigned_to: None}, synchronize_session=False)
        db.query(Ticket).filter(Ticket.created_by == deleted_id).update({Ticket.created_by: None}, synchronize_session=False)
        db.query(Ticket).filter(Ticket.closed_by == deleted_id).update({Ticket.closed_by: None}, synchronize_session=False)
        db.query(Thread).filter(Thread.user_id == deleted_id).update({Thread.user_id: None}, synchronize_session=False)
        db.query(TicketActivity).filter(TicketActivity.user_id == deleted_id).update({TicketActivity.user_id: None}, synchronize_session=False)
        db.query(UserTransferHistory).filter(UserTransferHistory.actor_id == deleted_id).update({UserTransferHistory.actor_id: None}, synchronize_session=False)
        db.query(CannedResponse).filter(CannedResponse.created_by == deleted_id).update({CannedResponse.created_by: actor_id}, synchronize_session=False)
        db.query(Notification).filter(Notification.user_id == deleted_id).delete(synchronize_session=False)
        db.query(UserTransferHistory).filter(UserTransferHistory.user_id == deleted_id).delete(synchronize_session=False)
        db.delete(target)

    return {"deleted_user_id": deleted_id, "name": deleted_name, "permanent": True}


def _find_incompatible_tickets_for_transfer(
    db: Session,
    target: User,
    new_department_id: Optional[int],
    new_team_id: Optional[int],
) -> List[Ticket]:
    active = _get_active_assigned_tickets(db, target.id)
    incompatible = []
    for t in active:
        if new_department_id is not None and t.department_id != new_department_id:
            incompatible.append(t)
        elif target.team_id != new_team_id and t.team_id is not None and t.team_id != new_team_id:
            incompatible.append(t)
    return incompatible


def get_transfer_preview(
    db: Session,
    user_id: int,
    new_department_id: Optional[int] = None,
    new_team_id: Optional[int] = None,
) -> Dict:
    target = get_user_by_id(db, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    resolved_dept_id = new_department_id if new_department_id is not None else target.department_id
    incompatible = _find_incompatible_tickets_for_transfer(db, target, resolved_dept_id, new_team_id)

    eligible = []
    if incompatible:
        old_dept_id = target.department_id
        peers = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
            .filter(
                User.id != user_id,
                User.is_active == True,
                Role.name.in_(["agent", "department-manager", "admin"]),
            )
            .order_by(User.name.asc())
            .all()
        )
        for u in peers:
            if old_dept_id and u.department_id != old_dept_id and (not u.role or u.role.name != "admin"):
                continue
            eligible.append({
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "role_name": u.role.name if u.role else "",
                "department_id": u.department_id,
                "department_name": u.department.name if u.department else None,
                "team_id": u.team_id,
                "team_name": u.team.name if u.team else None,
            })

    return {
        "user_id": target.id,
        "name": target.name,
        "old_department_id": target.department_id,
        "old_department_name": target.department.name if target.department else None,
        "old_team_id": target.team_id,
        "old_team_name": target.team.name if target.team else None,
        "new_department_id": resolved_dept_id,
        "new_team_id": new_team_id,
        "incompatible_ticket_count": len(incompatible),
        "requires_reassignment": len(incompatible) > 0,
        "incompatible_tickets": [
            {
                "id": t.id,
                "title": t.title,
                "status_name": t.status.name if t.status else "open",
                "department_id": t.department_id,
                "department_name": t.department.name if t.department else None,
                "team_id": t.team_id,
                "team_name": t.team.name if t.team else None,
            }
            for t in incompatible
        ],
        "eligible_assignees": eligible,
    }


def transfer_user(
    db: Session,
    user_id: int,
    actor_id: int,
    payload: TransferUserRequest,
) -> Dict:
    target = get_user_by_id(db, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    resolved_dept_id = payload.new_department_id if payload.new_department_id is not None else target.department_id
    if not resolved_dept_id or not db.query(Department.id).filter(Department.id == resolved_dept_id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target department not found")

    resolved_team_id = payload.new_team_id
    if resolved_team_id is not None:
        team_obj = db.query(Team).filter(Team.id == resolved_team_id, Team.is_active == True).first()
        if not team_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active target course/program not found")
        if team_obj.department_id != resolved_dept_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target course/program does not belong to target department")

    incompatible = _find_incompatible_tickets_for_transfer(db, target, resolved_dept_id, resolved_team_id)
    if len(incompatible) > 0 and payload.reassign_to_user_id is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot transfer {target.name}: {len(incompatible)} active ticket(s) must be reassigned first",
        )

    reassign_user = None
    if payload.reassign_to_user_id is not None:
        if payload.reassign_to_user_id == user_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot reassign tickets back to the transferred agent")
        reassign_user = get_user_by_id(db, payload.reassign_to_user_id)
        if not reassign_user or not reassign_user.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reassignment agent not found or inactive")
        if reassign_user.role and reassign_user.role.name == "watcher":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Watcher cannot own tickets")

    old_dept = target.department_id
    old_team = target.team_id

    with transactional(db):
        if reassign_user and incompatible:
            for ticket in incompatible:
                ticket.assigned_to = reassign_user.id
                ticket.routing_stage = "assigned"
                ticket.updated_at = datetime.now(timezone.utc)
                db.add(TicketActivity(
                    ticket_id=ticket.id,
                    user_id=actor_id,
                    action="REASSIGNED_ON_TRANSFER",
                    old_value=str(user_id),
                    new_value=str(reassign_user.id),
                ))
                db.add(Thread(
                    ticket_id=ticket.id,
                    user_id=actor_id,
                    message=f"Ticket reassigned from {target.name} to {reassign_user.name} prior to department/course transfer"
                            + (f" ({payload.reason.strip()})" if payload.reason and payload.reason.strip() else ""),
                    is_system=True,
                ))
                db.add(Notification(
                    user_id=reassign_user.id,
                    ticket_id=ticket.id,
                    title=f"Ticket #{ticket.id} reassigned to you",
                    message=f"Transferred prior to {target.name}'s move ({ticket.title})",
                ))

        target.department_id = resolved_dept_id
        target.team_id = resolved_team_id

        db.add(UserTransferHistory(
            user_id=target.id,
            actor_id=actor_id,
            old_department_id=old_dept,
            new_department_id=resolved_dept_id,
            old_team_id=old_team,
            new_team_id=resolved_team_id,
            reassigned_ticket_count=len(incompatible),
            reason=payload.reason,
        ))

    reassigned_tickets_payload = (
        [
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "department_name": t.department.name if t.department else None,
                "team_name": t.team.name if t.team else None,
            }
            for t in incompatible
        ]
        if (reassign_user and incompatible)
        else []
    )

    return {
        "user": get_user_by_id(db, user_id),
        "reassigned_ticket_count": len(incompatible),
        "reassigned_tickets": reassigned_tickets_payload,
        "reassign_to_user": reassign_user,
        "old_department_id": old_dept,
        "new_department_id": resolved_dept_id,
        "old_team_id": old_team,
        "new_team_id": resolved_team_id,
    }
