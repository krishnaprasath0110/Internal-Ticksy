from fastapi import APIRouter, Depends, HTTPException, Query, status, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List, Optional, Dict

from app.db.session import get_db
from app.schemas.user_schema import (
    UserResponse,
    AgentCreate,
    UserCreateResponse,
    UserUpdate,
    UserCreate,
    UserRoleUpdate,
    SafeRemoveUserRequest,
    TransferUserRequest,
)
from app.repositories import user_repository
from app.core.auth import (
    get_current_user,
    require_admin,
    is_admin,
    is_global_viewer,
)
from app.services.email_service import email_service
from app.services import email_templates
from app.core.config import settings
from app.db.models.role import Role
from app.db.models.user import User
from app.db.models.department import Department
from app.db.models.user_transfer_history import UserTransferHistory

router = APIRouter()


@router.post('/', response_model=UserCreateResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    user: UserCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin)
):
    """Create a new internal user with any enterprise role and optional department/program (Admin only)."""
    if user.department_id and not db.query(Department.id).filter(Department.id == user.department_id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")

    result = user_repository.create_user(user, db=db)
    db_user = result["user"]

    if result["generated_password"]:
        body = email_templates.get_new_user_credentials_template(
            user_name=db_user.name,
            email=db_user.email,
            password=result["generated_password"],
            website_url=settings.FRONTEND_URL,
            reset_url=f"{settings.FRONTEND_URL}/forgot-password"
        )
        background_tasks.add_task(
            email_service.send_email,
            recipients=[db_user.email],
            subject="Welcome to Ticksy - Your Account Credentials",
            body=body
        )

    return {
        "user": UserResponse.model_validate(db_user, from_attributes=True),
        "generated_password": result["generated_password"]
    }


@router.post('/agent', response_model=UserCreateResponse, status_code=status.HTTP_201_CREATED)
def create_agent(
    user: AgentCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin)
):
    """Create an agent / manager / enterprise staff user (Admin only)."""
    if user_repository.get_user_by_email(email=user.email, db=db):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already exists")

    result = user_repository.create_user(user, db=db)
    db_user = result["user"]

    if result["generated_password"]:
        body = email_templates.get_new_user_credentials_template(
            user_name=db_user.name,
            email=db_user.email,
            password=result["generated_password"],
            website_url=settings.FRONTEND_URL,
            reset_url=f"{settings.FRONTEND_URL}/forgot-password"
        )
        background_tasks.add_task(
            email_service.send_email,
            recipients=[db_user.email],
            subject="Welcome to Ticksy - Your Account Credentials",
            body=body
        )

    return {
        "user": UserResponse.model_validate(db_user, from_attributes=True),
        "generated_password": result["generated_password"]
    }


@router.get('/', response_model=List[UserResponse])
def get_all_users(
    role: Optional[str] = None,
    department_id: Optional[int] = None,
    for_routing: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    List users:
    - Admin, General Manager, Watcher: organization-wide visibility (optional filter by role/department).
    - Initial Support Agent with `for_routing=True`: read active agents across target departments for Stage 1 escalation.
    - Department Manager / Dept Agent: scoped to their own department.
    """
    scoped_dept_id = department_id
    can_view_cross_dept = is_global_viewer(current_user) or (for_routing and bool(getattr(current_user, "is_initial_agent", False)))
    if not can_view_cross_dept:
        scoped_dept_id = current_user.department_id or -1
    return user_repository.get_all_users(db, role_name=role, department_id=scoped_dept_id)


@router.get('/transfer-history', response_model=List[Dict])
def list_transfer_history(
    user_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Admin-only audit log of department and course/program transfers."""
    q = db.query(UserTransferHistory).order_by(UserTransferHistory.created_at.desc())
    if user_id is not None:
        q = q.filter(UserTransferHistory.user_id == user_id)
    rows = q.limit(100).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "actor_id": r.actor_id,
            "old_department_id": r.old_department_id,
            "new_department_id": r.new_department_id,
            "old_team_id": r.old_team_id,
            "new_team_id": r.new_team_id,
            "reassigned_ticket_count": r.reassigned_ticket_count,
            "reason": r.reason,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.put('/{user_id}', response_model=UserResponse)
def update_user(
    user_id: int,
    user: UserUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin)
):
    target_user = user_repository.get_user_by_id(db, user_id)
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if target_user.id == current_admin.id and user.role_id is not None:
        role_row = db.query(Role).filter(Role.id == user.role_id).first()
        if role_row and role_row.name != "admin":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Admin cannot remove their own admin role")
    return user_repository.update_user(user_id, user, db=db)


@router.put('/{user_id}/role', response_model=UserResponse)
def update_user_role_endpoint(
    user_id: int,
    payload: UserRoleUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Admin-only role change (assign, promote, or demote Watcher & other roles) and Initial Support Group toggle."""
    res = user_repository.update_user_role(
        db=db,
        user_id=user_id,
        actor_id=current_admin.id,
        role_id=payload.role_id,
        role_name=payload.role_name,
        is_initial_agent=payload.is_initial_agent,
        department_id=payload.department_id,
        team_id=payload.team_id,
        reassign_to_user_id=payload.reassign_to_user_id,
        reason=payload.reason,
    )
    rep_user = res.get("reassign_to_user")
    if rep_user and res.get("reassigned_tickets"):
        for t_info in res["reassigned_tickets"]:
            background_tasks.add_task(
                email_service.send_ticket_assignment_email,
                ticket_id=t_info["id"],
                title=t_info["title"],
                description=t_info["description"],
                agent_name=rep_user.name,
                agent_email=rep_user.email,
                department_name=t_info.get("department_name"),
                team_name=t_info.get("team_name"),
                assigned_by=current_admin.name,
                note=payload.reason,
                is_queue_broadcast=False,
            )
    return res["user"]


@router.get('/{user_id}/removal-impact', response_model=Dict)
def get_user_removal_impact_endpoint(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Admin-only removal impact check (active assigned tickets & sole dept-manager protection)."""
    return user_repository.get_removal_impact(db, user_id)


@router.post('/{user_id}/safe-remove', response_model=Dict)
def safe_remove_user_endpoint(
    user_id: int,
    payload: SafeRemoveUserRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """
    Admin-only atomic removal/deactivation:
    - Blocks (409) if user has active assigned tickets or is the sole active department manager without replacement.
    - Supports selecting an existing active replacement or creating a replacement inline atomically.
    """
    result = user_repository.safe_remove_user(
        db=db,
        user_id=user_id,
        actor_id=current_admin.id,
        payload=payload,
    )
    rep = (
        user_repository.get_user_by_id(db, result["replacement_user_id"])
        if result.get("replacement_user_id")
        else None
    )
    if result.get("generated_password") and rep:
        body = email_templates.get_new_user_credentials_template(
            user_name=rep.name,
            email=rep.email,
            password=result["generated_password"],
            website_url=settings.FRONTEND_URL,
            reset_url=f"{settings.FRONTEND_URL}/forgot-password",
        )
        background_tasks.add_task(
            email_service.send_email,
            recipients=[rep.email],
            subject="Welcome to Ticksy - Your Account Credentials",
            body=body,
        )
    if rep and result.get("reassigned_tickets"):
        for t_info in result["reassigned_tickets"]:
            background_tasks.add_task(
                email_service.send_ticket_assignment_email,
                ticket_id=t_info["id"],
                title=t_info["title"],
                description=t_info["description"],
                agent_name=rep.name,
                agent_email=rep.email,
                department_name=t_info.get("department_name"),
                team_name=t_info.get("team_name"),
                assigned_by=current_admin.name,
                note=payload.reason,
                is_queue_broadcast=False,
            )
    result.pop("reassigned_tickets", None)
    return result


@router.get('/{user_id}/transfer-preview', response_model=Dict)
def get_user_transfer_preview_endpoint(
    user_id: int,
    new_department_id: Optional[int] = None,
    new_team_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """Admin-only preview of unresolved tickets that conflict with the target department/course transfer."""
    return user_repository.get_transfer_preview(
        db=db,
        user_id=user_id,
        new_department_id=new_department_id,
        new_team_id=new_team_id,
    )


@router.post('/{user_id}/transfer', response_model=Dict)
def transfer_user_endpoint(
    user_id: int,
    payload: TransferUserRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    """
    Admin-only transfer of an agent/manager across departments and/or course/program subdivisions.
    Reassigns incompatible active tickets atomically and logs `user_transfer_history`.
    """
    res = user_repository.transfer_user(
        db=db,
        user_id=user_id,
        actor_id=current_admin.id,
        payload=payload,
    )
    reassign_user = res.get("reassign_to_user")
    if reassign_user and res.get("reassigned_tickets"):
        for t_info in res["reassigned_tickets"]:
            background_tasks.add_task(
                email_service.send_ticket_assignment_email,
                ticket_id=t_info["id"],
                title=t_info["title"],
                description=t_info["description"],
                agent_name=reassign_user.name,
                agent_email=reassign_user.email,
                department_name=t_info.get("department_name"),
                team_name=t_info.get("team_name"),
                assigned_by=current_admin.name,
                note=payload.reason,
                is_queue_broadcast=False,
            )
    return {
        "user": UserResponse.model_validate(res["user"], from_attributes=True),
        "reassigned_ticket_count": res["reassigned_ticket_count"],
        "old_department_id": res["old_department_id"],
        "new_department_id": res["new_department_id"],
        "old_team_id": res["old_team_id"],
        "new_team_id": res["new_team_id"],
    }


@router.put('/agent/{user_id}', response_model=UserResponse)
def update_agent(
    user_id: int,
    user: AgentCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin)
):
    target_user = user_repository.get_user_by_id(db, user_id)
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user_update = UserUpdate(
        name=user.name,
        email=user.email,
        role_id=user.role_id,
        department_id=user.department_id or (user.department_ids[0] if user.department_ids else None),
        team_id=user.team_id,
        is_active=user.is_active,
        is_initial_agent=user.is_initial_agent,
    )
    return user_repository.update_user(user_id, user_update, db=db)


@router.delete('/{user_id}', status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    permanent: bool = Query(False, description="If true and user has no assigned tickets, permanently delete from DB"),
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin)
):
    """Safe deactivation entrypoint, or permanent DB deletion when permanent=true and no tickets are assigned."""
    if permanent:
        user_repository.hard_delete_user(
            db=db,
            user_id=user_id,
            actor_id=current_admin.id,
        )
        return None
    user_repository.safe_remove_user(
        db=db,
        user_id=user_id,
        actor_id=current_admin.id,
        payload=SafeRemoveUserRequest(),
    )
    return None
