from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, and_, or_, case
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Optional
import asyncio
import math
import time

from app.db.session import transactional
from app.db.models.ticket import Ticket
from app.db.models.user import User
from app.db.models.role import Role
from app.db.models.category import Category
from app.db.models.department import Department
from app.db.models.team import Team
from app.db.models.status import Status
from app.db.models.thread import Thread
from app.db.models.ticket_activity import TicketActivity
from app.db.models.notification import Notification
from app.schemas.ticket_schema import TicketCreate
from app.services.email_service import EmailService
from app.repositories import settings_repository
from fastapi import HTTPException, status


def normalize_datetime(dt):
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_default_status(db: Session) -> Status:
    st = db.query(Status).filter(Status.name == "open").first()
    if not st:
        st = db.query(Status).order_by(Status.id.asc()).first()
    return st


def get_department_resolvers(db: Session, department_id: int, team_id: Optional[int] = None) -> List[User]:
    """
    Return active resolvers (agents, supervisors, managers) in the target department.
    When team_id is provided and that team has active resolvers, narrow notifications/list
    to ONLY that sub-team (+ unassigned department-managers) so other course supervisors aren't spammed.
    """
    if not department_id:
        return []
    resolvers = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
        .filter(
            User.department_id == department_id,
            User.is_active == True,
            Role.name.in_(["agent", "department-manager"]),
        )
        .order_by(User.name.asc())
        .all()
    )
    if team_id:
        team_matched = [u for u in resolvers if u.team_id == team_id]
        if team_matched:
            dept_wide_managers = [
                u for u in resolvers
                if u.team_id is None and u.role and u.role.name == "department-manager"
            ]
            seen_ids = set()
            scoped = []
            for u in team_matched + dept_wide_managers:
                if u.id not in seen_ids:
                    seen_ids.add(u.id)
                    scoped.append(u)
            return scoped
    return resolvers


def get_initial_group_agents(db: Session) -> List[User]:
    """Return active users belonging to Stage 1 Initial Support Group."""
    return (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.team))
        .filter(User.is_active == True, User.is_initial_agent == True)
        .order_by(User.name.asc())
        .all()
    )


def get_category_agents(db: Session, category_id: int, team_id: Optional[int] = None) -> List[User]:
    """Get active resolvers in the category's department (optionally scoped to a team)."""
    category = db.query(Category).filter(Category.id == category_id).first()
    if not category:
        return []
    return get_department_resolvers(db, category.department_id, team_id=team_id)


def _format_user_basic(user: Optional[User]) -> Optional[Dict]:
    if not user:
        return None
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "department_id": user.department_id,
        "department_name": user.department.name if getattr(user, "department", None) else None,
        "team_id": user.team_id,
        "team_name": user.team.name if getattr(user, "team", None) else None,
        "batch_info": None,
    }


def format_ticket(ticket: Ticket, db: Session = None, _resolver_cache: Optional[Dict] = None) -> Dict:
    """Format a Ticket ORM object into the dictionary expected by TicketResponse."""
    dept_resolvers = []
    if db and ticket.department_id:
        cache_key = ("dept", ticket.department_id, ticket.team_id)
        if _resolver_cache is not None and cache_key in _resolver_cache:
            dept_resolvers = _resolver_cache[cache_key]
        else:
            resolvers = get_department_resolvers(db, ticket.department_id, team_id=ticket.team_id)
            dept_resolvers = [_format_user_basic(u) for u in resolvers]
            if _resolver_cache is not None:
                _resolver_cache[cache_key] = dept_resolvers
    elif db and ticket.category_id:
        cache_key = ("cat", ticket.category_id, ticket.team_id)
        if _resolver_cache is not None and cache_key in _resolver_cache:
            dept_resolvers = _resolver_cache[cache_key]
        else:
            resolvers = get_category_agents(db, ticket.category_id, team_id=ticket.team_id)
            dept_resolvers = [_format_user_basic(u) for u in resolvers]
            if _resolver_cache is not None:
                _resolver_cache[cache_key] = dept_resolvers

    return {
        "id": ticket.id,
        "title": ticket.title,
        "description": ticket.description,
        "attachments": ticket.attachments or [],
        "created_by": _format_user_basic(ticket.creator),
        "assigned_to": _format_user_basic(ticket.assignee),
        "category_agents": dept_resolvers,
        "created_at": ticket.created_at,
        "updated_at": ticket.updated_at,
        "closed_at": ticket.closed_at,
        "archived_at": ticket.archived_at,
        "department_id": ticket.department_id,
        "department": {
            "id": ticket.department.id,
            "name": ticket.department.name,
            "tat_hours": getattr(ticket.department, "tat_hours", None),
        } if getattr(ticket, "department", None) else None,
        "team_id": ticket.team_id,
        "team_name": ticket.team.name if getattr(ticket, "team", None) else None,
        "routing_stage": getattr(ticket, "routing_stage", None) or "departmental",
        "source_email_account_id": getattr(ticket, "source_email_account_id", None),
        "sender_email": getattr(ticket, "sender_email", None),
        "sender_name": getattr(ticket, "sender_name", None),
        "email_message_id": getattr(ticket, "email_message_id", None),
        "email_conversation_id": getattr(ticket, "email_conversation_id", None),
        "email_references": getattr(ticket, "email_references", None),
        "email_received_at": getattr(ticket, "email_received_at", None),
        "category": {
            "id": ticket.category.id,
            "name": ticket.category.name,
            "description": ticket.category.description,
            "department_id": ticket.category.department_id,
            "tat_minutes": ticket.category.tat_minutes,
            "is_active": ticket.category.is_active,
        } if ticket.category else None,
        "status": {
            "id": ticket.status.id,
            "name": ticket.status.name,
            "description": ticket.status.description,
        } if ticket.status else None,
        "issue_type": None,
        "disposition": None,
        "is_delayed": bool(ticket.is_delayed),
        "is_archived": bool(getattr(ticket, "is_archived", False)),
        "priority": ticket.priority or "low",
    }


def format_tickets_batch(tickets: List[Ticket], db: Session = None) -> List[Dict]:
    """Format a batch of tickets sharing a per-call resolver cache to avoid N+1 queries."""
    resolver_cache: Dict = {}
    return [format_ticket(t, db, _resolver_cache=resolver_cache) for t in tickets]


def _base_ticket_query(db: Session):
    return db.query(Ticket).options(
        joinedload(Ticket.creator).joinedload(User.department),
        joinedload(Ticket.creator).joinedload(User.team),
        joinedload(Ticket.assignee).joinedload(User.department),
        joinedload(Ticket.assignee).joinedload(User.team),
        joinedload(Ticket.category),
        joinedload(Ticket.status),
        joinedload(Ticket.department),
        joinedload(Ticket.team),
    )


def _log_activity(db: Session, ticket_id: int, user_id: Optional[int], action: str, old_val: Optional[str], new_val: Optional[str]) -> None:
    db.add(TicketActivity(
        ticket_id=ticket_id,
        user_id=user_id,
        action=action,
        old_value=old_val,
        new_value=new_val,
    ))


def _create_notification(db: Session, user_id: int, ticket_id: int, title: str, message: str) -> None:
    if not user_id:
        return
    db.add(Notification(
        user_id=user_id,
        ticket_id=ticket_id,
        title=title,
        message=message,
    ))


def get_active_admins(db: Session) -> List[User]:
    return (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(User.is_active == True, func.lower(Role.name) == "admin")
        .all()
    )


def _notify_admins(
    db: Session,
    ticket_id: int,
    title: str,
    message: str,
    exclude_user_ids: Optional[set] = None,
) -> None:
    excluded = {uid for uid in (exclude_user_ids or set()) if uid is not None}
    for admin in get_active_admins(db):
        if admin.id not in excluded:
            _create_notification(db, admin.id, ticket_id, title, message)


def _actor_label(db: Session, actor_user_id: Optional[int]) -> Optional[str]:
    if not actor_user_id:
        return None
    actor = db.query(User).filter(User.id == actor_user_id).first()
    if not actor:
        return None
    return actor.name or actor.email


def create_ticket(ticket: TicketCreate, current_user_id: Optional[int], db: Session) -> Dict:
    category = None
    if ticket.category_id is not None:
        category = db.query(Category).filter(Category.id == ticket.category_id).first()
        if not category:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    target_dept_id = ticket.department_id or (category.department_id if category else None)
    routing_stage = "departmental" if target_dept_id else "initial_triage"

    target_team_id = getattr(ticket, "team_id", None)
    if target_team_id is not None:
        if not target_dept_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Department is required when selecting a course/program")
        team_obj = db.query(Team).filter(Team.id == target_team_id, Team.is_active == True).first()
        if not team_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active course/program not found")
        if team_obj.department_id != target_dept_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Course/program does not belong to target department")

    default_status = get_default_status(db)
    status_id = ticket.status_id or (default_status.id if default_status else 1)

    with transactional(db):
        db_ticket = Ticket(
            title=ticket.title,
            description=ticket.description,
            attachments=ticket.attachments or [],
            created_by=current_user_id,
            department_id=target_dept_id,
            team_id=target_team_id,
            category_id=ticket.category_id,
            status_id=status_id,
            priority=(ticket.priority or "low").lower(),
            routing_stage=routing_stage,
            is_delayed=False,
        )
        db.add(db_ticket)
        db.flush()
        _log_activity(db, db_ticket.id, current_user_id, "TICKET_CREATED", None, f"stage={routing_stage},dept={target_dept_id}")
        if routing_stage == "initial_triage":
            notified_ids = {current_user_id}
            for init_agent in get_initial_group_agents(db):
                _create_notification(
                    db,
                    init_agent.id,
                    db_ticket.id,
                    f"New Initial Triage Ticket #{db_ticket.id}",
                    f"Created in Initial Support Group queue: {db_ticket.title}",
                )
                notified_ids.add(init_agent.id)
            _notify_admins(
                db,
                db_ticket.id,
                f"New Initial Triage Ticket #{db_ticket.id}",
                f"Created in Initial Support Group queue: {db_ticket.title}",
                exclude_user_ids=notified_ids,
            )
        else:
            dept_obj = db.query(Department).filter(Department.id == target_dept_id).first() if target_dept_id else None
            dept_label = dept_obj.name if dept_obj else "Department"
            _notify_admins(
                db,
                db_ticket.id,
                f"New ticket #{db_ticket.id} in {dept_label}",
                f"Created: {db_ticket.title}",
                exclude_user_ids={current_user_id},
            )

    return get_ticket_by_id(db_ticket.id, db)


def get_all_tickets(db: Session) -> List[Ticket]:
    return _base_ticket_query(db).order_by(Ticket.created_at.desc()).all()


def get_ticket_by_id(ticket_id: int, db: Session) -> Dict:
    ticket = _base_ticket_query(db).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    return format_ticket(ticket, db)


def get_ticket_activity(ticket_id: int, db: Session) -> List[Dict]:
    rows = (
        db.query(TicketActivity)
        .options(joinedload(TicketActivity.user))
        .filter(TicketActivity.ticket_id == ticket_id)
        .order_by(TicketActivity.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "ticket_id": r.ticket_id,
            "user_id": r.user_id,
            "user_name": r.user.name if r.user else "System",
            "action": r.action,
            "old_value": r.old_value,
            "new_value": r.new_value,
            "created_at": r.created_at,
        }
        for r in rows
    ]


def get_all_tickets_by_user_id(user_id: int, db: Session) -> List[Ticket]:
    return (
        _base_ticket_query(db)
        .filter(Ticket.created_by == user_id)
        .order_by(Ticket.created_at.desc())
        .all()
    )


def get_assigned_tickets(agent_id: int, db: Session) -> List[Dict]:
    tickets = (
        _base_ticket_query(db)
        .filter(Ticket.assigned_to == agent_id)
        .order_by(Ticket.created_at.desc())
        .all()
    )
    return format_tickets_batch(tickets, db)


def update_ticket_status(ticket_id: int, status_id: int, db: Session) -> Optional[Ticket]:
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None
    with transactional(db):
        ticket.status_id = status_id
        ticket.updated_at = datetime.now(timezone.utc)
    return get_ticket_by_id(ticket_id, db)


def update_ticket_status_by_id(
    ticket_id: int,
    status_id: int,
    closed_by_user_id: int,
    db: Session,
    closing_reason: Optional[str] = None
) -> Optional[Dict]:
    ticket = db.query(Ticket).options(joinedload(Ticket.status)).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None

    new_status = db.query(Status).filter(Status.id == status_id).first()
    if not new_status:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Status not found")

    old_status_name = ticket.status.name if ticket.status else "unknown"

    with transactional(db):
        ticket.status_id = status_id
        ticket.updated_at = datetime.now(timezone.utc)

        if new_status.name.lower() in ["closed", "resolved"]:
            ticket.closed_by = closed_by_user_id
            ticket.closed_at = datetime.now(timezone.utc)

        msg = f"Ticket status changed from {old_status_name} to {new_status.name}"
        if closing_reason:
            msg += f". Reason: {closing_reason}"

        db.add(Thread(ticket_id=ticket.id, user_id=closed_by_user_id, message=msg, is_system=True))
        _log_activity(db, ticket.id, closed_by_user_id, "STATUS_CHANGED", old_status_name, new_status.name)

        notified_ids = {closed_by_user_id}
        if ticket.created_by and ticket.created_by != closed_by_user_id:
            _create_notification(
                db,
                ticket.created_by,
                ticket.id,
                f"Ticket #{ticket.id} status updated",
                msg,
            )
            notified_ids.add(ticket.created_by)
        _notify_admins(
            db,
            ticket.id,
            f"Ticket #{ticket.id} status updated",
            msg,
            exclude_user_ids=notified_ids,
        )

    return get_ticket_by_id(ticket_id, db)


def route_ticket(
    ticket_id: int,
    department_id: int,
    db: Session,
    agent_id: Optional[int] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    category_provided: bool = False,
    reason: Optional[str] = None,
    actor_user_id: Optional[int] = None,
    reopen_if_closed: bool = False,
) -> Optional[Dict]:
    """
    Two-mode Stage 2/3 ticket routing:
    - Mandatory target `department_id`.
    - Mode 1 (`agent_id` set): validates active agent belongs to `department_id` (and `team_id` if applicable) and assigns directly.
    - Mode 2 (`agent_id` None): assigns ticket to the Department Unassigned Queue (`assigned_to = None`, `routing_stage = 'departmental'`).
    """
    if not department_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Department selection is mandatory when routing or escalating a ticket",
        )

    ticket = db.query(Ticket).options(joinedload(Ticket.status)).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target department not found")

    resolved_team_id = team_id
    if team_id is not None:
        team_obj = db.query(Team).filter(Team.id == team_id, Team.is_active == True).first()
        if not team_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active course/program not found")
        if team_obj.department_id != department_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected course/program does not belong to target department",
            )

    cat_obj = None
    if category_id is not None:
        cat_obj = db.query(Category).filter(Category.id == category_id).first()
        if not cat_obj:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected category not found")
        if cat_obj.department_id is not None and cat_obj.department_id != department_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected category does not belong to target department",
            )
        next_category_id = cat_obj.id
    elif category_provided:
        next_category_id = None
    elif ticket.department_id != department_id and ticket.category_id is not None:
        existing_cat = db.query(Category).filter(Category.id == ticket.category_id).first()
        next_category_id = None if (existing_cat and existing_cat.department_id != department_id) else ticket.category_id
    else:
        next_category_id = ticket.category_id

    agent = None
    if agent_id is not None:
        agent = db.query(User).filter(User.id == agent_id, User.is_active == True).first()
        if not agent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected agent not found or inactive")
        if agent.department_id != department_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected agent does not belong to the target department",
            )
        if team_id is not None and agent.team_id is not None and agent.team_id != team_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected agent belongs to a different course/program within this department",
            )
        if resolved_team_id is None and agent.team_id is not None:
            resolved_team_id = agent.team_id

    old_snapshot = f"stage={ticket.routing_stage},dept={ticket.department_id},cat={ticket.category_id},agent={ticket.assigned_to}"
    next_stage = "assigned" if agent is not None else "departmental"
    new_snapshot = f"stage={next_stage},dept={department_id},cat={next_category_id},agent={agent.id if agent else None}"

    with transactional(db):
        ticket.department_id = department_id
        ticket.team_id = resolved_team_id
        ticket.category_id = next_category_id
        ticket.assigned_to = agent.id if agent else None
        ticket.routing_stage = next_stage
        ticket.updated_at = datetime.now(timezone.utc)

        if ticket.is_archived:
            ticket.is_archived = False
            ticket.archived_at = None

        if reopen_if_closed and ticket.status and ticket.status.name.lower() in ("closed", "resolved"):
            in_prog = db.query(Status).filter(func.lower(Status.name) == "in-progress").first()
            open_st = db.query(Status).filter(func.lower(Status.name) == "open").first()
            next_st = in_prog or open_st
            if next_st:
                ticket.status_id = next_st.id
                ticket.closed_at = None
                ticket.closed_by = None

        action_name = "ROUTED_TO_AGENT" if agent else "ROUTED_TO_DEPARTMENT"
        _log_activity(db, ticket.id, actor_user_id, action_name, old_snapshot, new_snapshot)

        actor_name = _actor_label(db, actor_user_id)
        by_suffix = f" by {actor_name}" if actor_name else ""
        cat_suffix = f" ({cat_obj.name})" if cat_obj else ""
        if agent:
            summary = f"Ticket routed to {dept.name}{cat_suffix} and assigned to {agent.name}{by_suffix}"
        else:
            summary = f"Ticket routed to {dept.name}{cat_suffix} Department Queue (unassigned){by_suffix}"
        if reason and reason.strip():
            summary += f". Note: {reason.strip()}"
        db.add(Thread(
            ticket_id=ticket.id,
            user_id=actor_user_id,
            message=summary,
            is_system=True,
        ))

        notified_ids = {actor_user_id}
        if agent:
            _create_notification(
                db,
                agent.id,
                ticket.id,
                f"Ticket #{ticket.id} assigned to you",
                summary,
            )
            notified_ids.add(agent.id)
            _notify_admins(
                db,
                ticket.id,
                f"Ticket #{ticket.id} assigned to {agent.name}{by_suffix}",
                summary,
                exclude_user_ids=notified_ids,
            )
        else:
            resolvers = get_department_resolvers(db, department_id, team_id=resolved_team_id)
            for resolver in resolvers:
                _create_notification(
                    db,
                    resolver.id,
                    ticket.id,
                    f"New ticket #{ticket.id} in {dept.name} Queue",
                    summary,
                )
                notified_ids.add(resolver.id)
            _notify_admins(
                db,
                ticket.id,
                f"New ticket #{ticket.id} in {dept.name} Queue",
                summary,
                exclude_user_ids=notified_ids,
            )

    return get_ticket_by_id(ticket_id, db)


def resolve_ticket_directly(
    ticket_id: int,
    actor_user_id: int,
    db: Session,
    closing_reason: Optional[str] = None,
) -> Optional[Dict]:
    """Allow an authorized Initial Support Agent, Dept Agent, Manager, or Admin to resolve a ticket directly."""
    ticket = db.query(Ticket).options(joinedload(Ticket.status)).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

    resolved_status = db.query(Status).filter(func.lower(Status.name) == "resolved").first()
    if not resolved_status:
        resolved_status = db.query(Status).filter(func.lower(Status.name) == "closed").first()
    if not resolved_status:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resolved/Closed status not found")

    old_status_name = ticket.status.name if ticket.status else "open"
    note = (closing_reason or "").strip()

    with transactional(db):
        ticket.status_id = resolved_status.id
        ticket.closed_by = actor_user_id
        ticket.closed_at = datetime.now(timezone.utc)
        ticket.updated_at = datetime.now(timezone.utc)
        if ticket.routing_stage == "initial_triage" and ticket.department_id is None:
            ticket.routing_stage = "resolved_initial"

        msg = f"Ticket resolved directly ({old_status_name} -> {resolved_status.name})"
        if note:
            msg += f". Resolution note: {note}"
        db.add(Thread(ticket_id=ticket.id, user_id=actor_user_id, message=msg, is_system=True))
        _log_activity(db, ticket.id, actor_user_id, "TICKET_RESOLVED", old_status_name, resolved_status.name)

        notified_ids = {actor_user_id}
        if ticket.created_by and ticket.created_by != actor_user_id:
            _create_notification(db, ticket.created_by, ticket.id, f"Ticket #{ticket.id} resolved", msg)
            notified_ids.add(ticket.created_by)
        _notify_admins(
            db,
            ticket.id,
            f"Ticket #{ticket.id} resolved",
            msg,
            exclude_user_ids=notified_ids,
        )

    return get_ticket_by_id(ticket_id, db)


def reassign_ticket(ticket_id: int, category_id: int, db: Session, actor_user_id: Optional[int] = None) -> Optional[Dict]:
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None
    category = db.query(Category).filter(Category.id == category_id).first()
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    old_cat = str(ticket.category_id)
    with transactional(db):
        ticket.category_id = category_id
        ticket.department_id = category.department_id
        ticket.assigned_to = None
        ticket.routing_stage = "departmental"
        ticket.updated_at = datetime.now(timezone.utc)
        _log_activity(db, ticket.id, actor_user_id, "REASSIGNED", old_cat, f"cat={category_id},dept={category.department_id}")

    return get_ticket_by_id(ticket_id, db)


def assign_ticket_to_agent(
    ticket_id: int,
    agent_id: int,
    db: Session,
    actor_user_id: Optional[int] = None,
    reopen_if_closed: bool = False,
) -> Optional[Dict]:
    ticket = db.query(Ticket).options(joinedload(Ticket.status)).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None
    agent = db.query(User).filter(User.id == agent_id, User.is_active == True).first()
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignee user not found")

    old_assignee = str(ticket.assigned_to) if ticket.assigned_to else "unassigned"
    with transactional(db):
        ticket.assigned_to = agent_id
        ticket.routing_stage = "assigned"
        if agent.department_id and ticket.department_id != agent.department_id:
            ticket.department_id = agent.department_id
            ticket.team_id = agent.team_id
        elif agent.team_id is not None and ticket.team_id is None:
            ticket.team_id = agent.team_id
        ticket.updated_at = datetime.now(timezone.utc)
        if ticket.is_archived:
            ticket.is_archived = False
            ticket.archived_at = None
            _log_activity(db, ticket.id, actor_user_id, "UNARCHIVED", "true", "false")
        actor_name = _actor_label(db, actor_user_id)
        by_suffix = f" by {actor_name}" if actor_name else ""
        if reopen_if_closed and ticket.status and ticket.status.name.lower() in ("closed", "resolved"):
            in_prog = db.query(Status).filter(func.lower(Status.name) == "in-progress").first()
            open_st = db.query(Status).filter(func.lower(Status.name) == "open").first()
            next_st = in_prog or open_st
            if next_st:
                old_st = ticket.status.name
                ticket.status_id = next_st.id
                ticket.closed_at = None
                ticket.closed_by = None
                _log_activity(db, ticket.id, actor_user_id, "TICKET_REOPENED", old_st, next_st.name)
                db.add(Thread(
                    ticket_id=ticket.id,
                    user_id=actor_user_id or agent_id,
                    message=f"Ticket reopened and reassigned to {agent.name}{by_suffix}",
                    is_system=True,
                ))
        _log_activity(db, ticket.id, actor_user_id, "ASSIGNED", old_assignee, str(agent_id))
        _create_notification(
            db,
            agent_id,
            ticket.id,
            f"Ticket #{ticket.id} assigned to you",
            f"You were assigned to: {ticket.title}" + (f" (by {actor_name})" if actor_name else ""),
        )
        _notify_admins(
            db,
            ticket.id,
            f"Ticket #{ticket.id} assigned to {agent.name}{by_suffix}",
            f"Assigned to {agent.name}{by_suffix}: {ticket.title}",
            exclude_user_ids={agent_id, actor_user_id},
        )

    return get_ticket_by_id(ticket_id, db)


def claim_ticket_for_agent(
    ticket_id: int,
    actor: User,
    db: Session,
) -> Dict:
    """Allow an eligible agent/manager to self-assign an unassigned ticket atomically with row-level lock."""
    with transactional(db):
        ticket = (
            db.query(Ticket)
            .filter(Ticket.id == ticket_id)
            .with_for_update()
            .first()
        )
        if not ticket:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

        if ticket.assigned_to is not None:
            if ticket.assigned_to == actor.id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ticket is already assigned to you")
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ticket is already assigned to another agent")

        role_name = actor.role.name.lower() if getattr(actor, "role", None) and getattr(actor, "role", None) and getattr(actor.role, "name", None) else ""
        is_global = role_name in ("admin", "general-manager")
        is_initial = bool(getattr(actor, "is_initial_agent", False))

        if ticket.routing_stage == "initial_triage":
            if not (is_global or is_initial):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only Initial Support Group agents, GMs, or Admins can pick up Stage 1 intake tickets",
                )
        elif not (is_global or is_initial):
            if not actor.department_id or ticket.department_id != actor.department_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You can only self-assign unassigned tickets belonging to your department",
                )
            if role_name == "agent" and actor.team_id and ticket.team_id and ticket.team_id != actor.team_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This ticket belongs to a different course/program inside your department",
                )

        ticket.assigned_to = actor.id
        if ticket.department_id is not None and ticket.routing_stage in ("department_queue", "initial_triage"):
            ticket.routing_stage = "departmental"
        ticket.updated_at = datetime.now(timezone.utc)
        _log_activity(db, ticket.id, actor.id, "CLAIMED", "unassigned", str(actor.id))
        db.add(
            Thread(
                ticket_id=ticket.id,
                user_id=actor.id,
                message=f"Ticket claimed and self-assigned by {actor.name}",
                is_system=True,
            )
        )
        _notify_admins(
            db,
            ticket.id,
            f"Ticket #{ticket.id} claimed by {actor.name}",
            f"Claimed and self-assigned by {actor.name}: {ticket.title}",
            exclude_user_ids={actor.id},
        )

    return get_ticket_by_id(ticket_id, db)


def reopen_ticket(ticket_id: int, db: Session, actor_user_id: Optional[int] = None) -> Optional[Dict]:
    """Reopen and/or unarchive a solved/closed/archived ticket back into active queue."""
    ticket = db.query(Ticket).options(joinedload(Ticket.status)).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None
    open_st = db.query(Status).filter(func.lower(Status.name) == "open").first()
    old_st = ticket.status.name if ticket.status else "unknown"
    with transactional(db):
        if ticket.is_archived:
            ticket.is_archived = False
            ticket.archived_at = None
            _log_activity(db, ticket.id, actor_user_id, "UNARCHIVED", "true", "false")
        if open_st and old_st.lower() in ("closed", "resolved", "not-applicable"):
            ticket.status_id = open_st.id
            ticket.closed_at = None
            ticket.closed_by = None
            _log_activity(db, ticket.id, actor_user_id, "TICKET_REOPENED", old_st, open_st.name)
            db.add(Thread(
                ticket_id=ticket.id,
                user_id=actor_user_id or ticket.created_by,
                message=f"Ticket reopened (was {old_st})",
                is_system=True,
            ))
        ticket.updated_at = datetime.now(timezone.utc)
    return get_ticket_by_id(ticket_id, db)


def update_ticket_attachments(ticket_id: int, attachments: List[str], db: Session) -> Dict:
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    with transactional(db):
        existing = ticket.attachments or []
        ticket.attachments = existing + attachments
    return get_ticket_by_id(ticket_id, db)


def update_ticket_priority(ticket_id: int, priority: str, db: Session, actor_user_id: Optional[int] = None) -> Optional[Dict]:
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None
    normalized = priority.lower()
    if normalized not in ["high", "medium", "low", "urgent"]:
        raise HTTPException(status_code=400, detail="Priority must be high, medium, low, or urgent")
    old_prio = ticket.priority
    with transactional(db):
        ticket.priority = normalized
        ticket.updated_at = datetime.now(timezone.utc)
        _log_activity(db, ticket.id, actor_user_id, "PRIORITY_CHANGED", old_prio, normalized)
    return get_ticket_by_id(ticket_id, db)


def update_ticket_issue_classification(
    ticket_id: int,
    issue_type_id: Optional[int],
    disposition_id: Optional[int],
    db: Session
) -> Optional[Dict]:
    return get_ticket_by_id(ticket_id, db)


def _parse_date_bound(raw: Optional[str], is_end: bool = False) -> Optional[datetime]:
    """Parse YYYY-MM-DD or ISO-8601 datetime string into a UTC-aware datetime bound."""
    if not raw or not isinstance(raw, str):
        return None
    val = raw.strip()
    if not val:
        return None
    try:
        if len(val) == 10 and val[4] == "-" and val[7] == "-":
            base = datetime.strptime(val, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            if is_end:
                return base.replace(hour=23, minute=59, second=59, microsecond=999999)
            return base
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)
        return dt
    except ValueError:
        return None


def _apply_common_filters(
    query,
    department_id: Optional[int] = None,
    department_ids: Optional[List[int]] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    created_by: Optional[int] = None,
    routing_stage: Optional[str] = None,
    priority: Optional[str] = None,
    status_name: Optional[str] = None,
    delayed: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    frt_bucket: Optional[str] = None,
    closure_sla: Optional[str] = None,
    include_archived: Optional[bool] = False,
    archived_only: Optional[bool] = False,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Optional[Session] = None,
):
    if archived_only:
        query = query.filter(Ticket.is_archived == True)
    elif not include_archived:
        query = query.filter(Ticket.is_archived == False)

    if department_id:
        query = query.filter(Ticket.department_id == department_id)
    elif department_ids is not None:
        if len(department_ids) == 0:
            query = query.filter(Ticket.id == -1)
        else:
            query = query.filter(Ticket.department_id.in_(department_ids))

    if routing_stage:
        stage_list = [s.strip().lower() for s in routing_stage.split(",") if s.strip()]
        query = query.filter(func.lower(Ticket.routing_stage).in_(stage_list))

    if created_by is not None:
        query = query.filter(or_(Ticket.created_by == created_by, Ticket.assigned_to == created_by))

    if team_id:
        query = query.filter(Ticket.team_id == team_id)

    if category_id:
        query = query.filter(Ticket.category_id == category_id)

    if priority:
        query = query.filter(Ticket.priority == priority.lower())

    if status_name:
        status_list = [s.strip().lower() for s in status_name.split(",") if s.strip()]
        has_breached = "breached" in status_list
        real_statuses = [s for s in status_list if s != "breached"]
        if has_breached and not real_statuses:
            query = query.filter(Ticket.is_delayed == True)
        elif has_breached and real_statuses:
            query = query.join(Status, Ticket.status_id == Status.id).filter(
                or_(Ticket.is_delayed == True, func.lower(Status.name).in_(real_statuses))
            )
        elif real_statuses:
            query = query.join(Status, Ticket.status_id == Status.id).filter(func.lower(Status.name).in_(real_statuses))

    if delayed and delayed.lower() == "true":
        query = query.filter(Ticket.is_delayed == True)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Ticket.title.ilike(pattern),
                Ticket.description.ilike(pattern),
                Ticket.sender_email.ilike(pattern),
                Ticket.sender_name.ilike(pattern),
            )
        )

    start_dt = _parse_date_bound(start_date, is_end=False)
    end_dt = _parse_date_bound(end_date, is_end=True)
    if start_dt is not None:
        query = query.filter(Ticket.created_at >= start_dt)
    if end_dt is not None:
        query = query.filter(Ticket.created_at <= end_dt)

    now = datetime.now(timezone.utc)
    if ageing:
        if ageing == "24h":
            query = query.filter(Ticket.created_at >= now - timedelta(hours=24))
        elif ageing == "48h":
            query = query.filter(
                Ticket.created_at < now - timedelta(hours=24),
                Ticket.created_at >= now - timedelta(hours=48)
            )
        elif ageing == "beyond_48h":
            query = query.filter(Ticket.created_at < now - timedelta(hours=48))

    if (frt_bucket or closure_sla) and db is not None:
        cfg = settings_repository.get_settings(db)
        if frt_bucket:
            b = frt_bucket.strip().lower()
            if b == "low":
                query = query.filter(Ticket.created_at >= now - timedelta(hours=cfg.frt_low_max_hours))
            elif b == "medium":
                query = query.filter(
                    Ticket.created_at < now - timedelta(hours=cfg.frt_low_max_hours),
                    Ticket.created_at >= now - timedelta(hours=cfg.frt_medium_max_hours),
                )
            elif b == "high":
                query = query.filter(
                    Ticket.created_at < now - timedelta(hours=cfg.frt_medium_max_hours),
                    Ticket.created_at >= now - timedelta(hours=cfg.frt_high_max_hours),
                )
            elif b == "breached":
                query = query.filter(Ticket.created_at < now - timedelta(hours=cfg.frt_high_max_hours))

        if closure_sla:
            bucket_part = closure_sla.split(":")[-1].strip().lower()
            if bucket_part == "low":
                query = query.filter(Ticket.created_at >= now - timedelta(hours=cfg.sla_low_max_hours))
            elif bucket_part == "medium":
                query = query.filter(
                    Ticket.created_at < now - timedelta(hours=cfg.sla_low_max_hours),
                    Ticket.created_at >= now - timedelta(hours=cfg.sla_medium_max_hours),
                )
            elif bucket_part == "high":
                query = query.filter(
                    Ticket.created_at < now - timedelta(hours=cfg.sla_medium_max_hours),
                    Ticket.created_at >= now - timedelta(hours=cfg.sla_high_max_hours),
                )
            elif bucket_part == "breached":
                query = query.filter(Ticket.created_at < now - timedelta(hours=cfg.sla_high_max_hours))

    if resolution_time_range:
        query = query.filter(Ticket.closed_at.isnot(None))
        hours_expr = func.extract("epoch", Ticket.closed_at - Ticket.created_at) / 3600.0
        if resolution_time_range == "8h":
            query = query.filter(hours_expr <= 8)
        elif resolution_time_range == "24h":
            query = query.filter(hours_expr > 8, hours_expr <= 24)
        elif resolution_time_range == "48h":
            query = query.filter(hours_expr > 24, hours_expr <= 48)
        elif resolution_time_range == "beyond_48h":
            query = query.filter(hours_expr > 48)

    return query


def _apply_scope_filter(query, user: User, scope: Optional[str]):
    """
    Enterprise queue visibility:
    - 'initial_triage': Stage 1 unassigned incoming email tickets (Admin, GM, Watcher, or is_initial_agent).
    - 'department_queue': Unassigned departmental tickets waiting in department queue.
    - 'assigned_to_me': Tickets assigned directly to user.
    - 'my_requests': Tickets raised by user.
    - 'all' / None: role-scoped full view (Global for Admin/GM/Watcher; Own Dept for Dept Manager; Assigned + Own Dept + Initial Group if flagged for Agent).
    """
    role_name = user.role.name.lower() if getattr(user, "role", None) and getattr(user.role, "name", None) else ""
    is_global = role_name in ("admin", "general-manager", "watcher")
    is_initial = bool(getattr(user, "is_initial_agent", False))

    if scope == "my_requests":
        return query.filter(Ticket.created_by == user.id)
    if scope == "assigned_to_me":
        return query.filter(Ticket.assigned_to == user.id)
    if scope == "initial_triage":
        if is_global or is_initial:
            return query.filter(Ticket.routing_stage == "initial_triage")
        return query.filter(Ticket.id == -1)
    if scope == "department_queue":
        if is_global or is_initial:
            return query.filter(Ticket.assigned_to.is_(None), Ticket.department_id.isnot(None))
        if user.department_id:
            q = query.filter(Ticket.department_id == user.department_id, Ticket.assigned_to.is_(None))
            if role_name == "agent" and user.team_id:
                q = q.filter(or_(Ticket.team_id == user.team_id, Ticket.team_id.is_(None)))
            return q
        return query.filter(Ticket.id == -1)

    if is_global or is_initial:
        return query

    if role_name == "department-manager":
        if user.department_id:
            return query.filter(Ticket.department_id == user.department_id)
        return query.filter(Ticket.id == -1)

    conds = [Ticket.created_by == user.id, Ticket.assigned_to == user.id]
    if user.department_id:
        conds.append(Ticket.department_id == user.department_id)
    return query.filter(or_(*conds))


def get_filtered_tickets(
    db: Session,
    department_id: Optional[int] = None,
    department_ids: Optional[List[int]] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    created_by: Optional[int] = None,
    routing_stage: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    skip: int = 0,
    limit: int = 3000,
) -> List[Dict]:
    query = _base_ticket_query(db)
    query = _apply_common_filters(
        query,
        department_id=department_id,
        department_ids=department_ids,
        team_id=team_id,
        category_id=category_id,
        created_by=created_by,
        routing_stage=routing_stage,
        priority=priority,
        status_name=status,
        delayed=delayed,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
    )
    tickets = query.order_by(Ticket.created_at.desc()).offset(skip).limit(limit).all()
    return format_tickets_batch(tickets, db)


def get_filtered_tickets_paginated(
    db: Session,
    department_id: Optional[int] = None,
    department_ids: Optional[List[int]] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    created_by: Optional[int] = None,
    routing_stage: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    frt_bucket: Optional[str] = None,
    closure_sla: Optional[str] = None,
    include_archived: Optional[bool] = False,
    archived_only: Optional[bool] = False,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    **kwargs
) -> Dict:
    query = _base_ticket_query(db)
    query = _apply_common_filters(
        query,
        department_id=department_id,
        department_ids=department_ids,
        team_id=team_id,
        category_id=category_id,
        created_by=created_by,
        routing_stage=routing_stage,
        priority=priority,
        status_name=status,
        delayed=delayed,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
        frt_bucket=frt_bucket,
        closure_sla=closure_sla,
        include_archived=include_archived,
        archived_only=archived_only,
        search=search,
        start_date=start_date,
        end_date=end_date,
        db=db,
    )
    total = query.count()
    offset = (page - 1) * page_size
    tickets = query.order_by(Ticket.created_at.desc()).offset(offset).limit(page_size).all()
    total_pages = max(1, math.ceil(total / page_size)) if page_size > 0 else 1

    return {
        "tickets": format_tickets_batch(tickets, db),
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_tickets_by_agent_categories(
    agent_id: int,
    db: Session,
    skip: int = 0,
    limit: int = 3000,
    department_id: Optional[int] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    routing_stage: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    scope: Optional[str] = "all",
) -> List[Dict]:
    agent = db.query(User).options(joinedload(User.role)).filter(User.id == agent_id).first()
    if not agent:
        return []

    query = _apply_scope_filter(_base_ticket_query(db), agent, scope)
    query = _apply_common_filters(
        query,
        department_id=department_id,
        team_id=team_id,
        category_id=category_id,
        routing_stage=routing_stage,
        priority=priority,
        status_name=status,
        delayed=delayed,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
    )
    tickets = query.order_by(Ticket.created_at.desc()).offset(skip).limit(limit).all()
    return format_tickets_batch(tickets, db)


def get_tickets_by_agent_categories_paginated(
    agent_id: int,
    db: Session,
    page: int = 1,
    page_size: int = 20,
    department_id: Optional[int] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    routing_stage: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    frt_bucket: Optional[str] = None,
    closure_sla: Optional[str] = None,
    include_archived: Optional[bool] = False,
    archived_only: Optional[bool] = False,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    scope: Optional[str] = "all",
    **kwargs
) -> Dict:
    agent = db.query(User).options(joinedload(User.role)).filter(User.id == agent_id).first()
    if not agent:
        return {"tickets": [], "total": 0, "page": page, "page_size": page_size, "total_pages": 1}

    effective_scope = "all" if scope == "archived" else scope
    query = _apply_scope_filter(_base_ticket_query(db), agent, effective_scope)
    if scope == "archived" or archived_only or include_archived:
        role_name = getattr(getattr(agent, "role", None), "name", None)
        if role_name == "department-manager":
            # Department managers can view archived records strictly within their own department,
            # even if they also carry the is_initial_agent routing flag.
            if agent.department_id:
                query = query.filter(Ticket.department_id == agent.department_id)
            else:
                query = query.filter(Ticket.id == -1)
    query = _apply_common_filters(
        query,
        department_id=department_id,
        team_id=team_id,
        category_id=category_id,
        routing_stage=routing_stage,
        priority=priority,
        status_name=status,
        delayed=delayed,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
        frt_bucket=frt_bucket,
        closure_sla=closure_sla,
        include_archived=include_archived,
        archived_only=(archived_only or scope == "archived"),
        search=search,
        start_date=start_date,
        end_date=end_date,
        db=db,
    )
    total = query.count()
    offset = (page - 1) * page_size
    tickets = query.order_by(Ticket.created_at.desc()).offset(offset).limit(page_size).all()
    total_pages = max(1, math.ceil(total / page_size)) if page_size > 0 else 1

    return {
        "tickets": format_tickets_batch(tickets, db),
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_tickets_by_user(
    user_id: int,
    db: Session,
    skip: int = 0,
    limit: int = 3000,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
) -> List[Dict]:
    query = _base_ticket_query(db).filter(
        or_(Ticket.created_by == user_id, Ticket.assigned_to == user_id)
    )
    query = _apply_common_filters(
        query,
        priority=priority,
        status_name=status,
        delayed=delayed,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
    )
    tickets = query.order_by(Ticket.created_at.desc()).offset(skip).limit(limit).all()
    return format_tickets_batch(tickets, db)


def get_tickets_by_user_paginated(
    user_id: int,
    db: Session,
    page: int = 1,
    page_size: int = 20,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    search: Optional[str] = None,
    **kwargs
) -> Dict:
    query = _base_ticket_query(db).filter(
        or_(Ticket.created_by == user_id, Ticket.assigned_to == user_id)
    )
    query = _apply_common_filters(
        query,
        priority=priority,
        status_name=status,
        delayed=delayed,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
        search=search,
    )
    total = query.count()
    offset = (page - 1) * page_size
    tickets = query.order_by(Ticket.created_at.desc()).offset(offset).limit(page_size).all()
    total_pages = max(1, math.ceil(total / page_size)) if page_size > 0 else 1

    return {
        "tickets": format_tickets_batch(tickets, db),
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_tickets_by_department(department_id: int, db: Session, skip: int = 0, limit: int = 100) -> List[Dict]:
    tickets = (
        _base_ticket_query(db)
        .filter(Ticket.department_id == department_id)
        .order_by(Ticket.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return format_tickets_batch(tickets, db)


def get_tickets_by_category(category_id: int, db: Session, skip: int = 0, limit: int = 100) -> List[Dict]:
    tickets = (
        _base_ticket_query(db)
        .filter(Ticket.category_id == category_id)
        .order_by(Ticket.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return format_tickets_batch(tickets, db)


def get_tickets_by_agent(agent_id: int, db: Session, skip: int = 0, limit: int = 100) -> List[Dict]:
    tickets = (
        _base_ticket_query(db)
        .filter(Ticket.assigned_to == agent_id)
        .order_by(Ticket.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return format_tickets_batch(tickets, db)


def get_agent_ticket_dashboard(agent_id: int, db: Session, skip: int = 0, limit: int = 3000, **kwargs) -> Dict:
    agent = db.query(User).options(joinedload(User.role)).filter(User.id == agent_id).first()
    role_name = agent.role.name if agent and agent.role else ""
    scope = "my_requests" if role_name in ("employee", "candidate") else "assigned_to_me"
    tickets = get_tickets_by_agent_categories(agent_id, db, skip=skip, limit=limit, scope=scope)
    open_count = sum(1 for t in tickets if t["status"] and t["status"]["name"].lower() == "open")
    in_prog_count = sum(1 for t in tickets if t["status"] and t["status"]["name"].lower() == "in-progress")
    closed_count = sum(1 for t in tickets if t["status"] and t["status"]["name"].lower() in ["closed", "resolved"])

    cat_map: Dict[str, Dict] = {}
    for t in tickets:
        cat_name = t["category"]["name"] if t.get("category") else "General"
        dept_name = t["department"]["name"] if t.get("department") else "General"
        if cat_name not in cat_map:
            cat_map[cat_name] = {
                "name": cat_name,
                "category": cat_name,
                "department_name": dept_name,
                "total": 0,
                "open": 0,
                "in_progress": 0,
                "closed": 0,
                "not_applicable": 0,
                "delayed": 0,
            }
        cat_map[cat_name]["total"] += 1
        st = t["status"]["name"].lower() if t.get("status") else "open"
        if st == "open":
            cat_map[cat_name]["open"] += 1
        elif st == "in-progress":
            cat_map[cat_name]["in_progress"] += 1
        elif st in ["closed", "resolved"]:
            cat_map[cat_name]["closed"] += 1
        elif st == "not-applicable":
            cat_map[cat_name]["not_applicable"] += 1
        if t.get("is_delayed"):
            cat_map[cat_name]["delayed"] += 1

    return {
        "total": len(tickets),
        "open": open_count,
        "in_progress": in_prog_count,
        "closed": closed_count,
        "tickets": tickets,
        "category_breakdown": list(cat_map.values()),
    }


def _frt_ticket_pairs(db: Session, current_user=None, start_date=None, end_date=None):
    """Return (tickets, {ticket_id: first_reply_hours}) scoped to current_user's role/department."""
    from app.core.auth import is_global_viewer

    q = db.query(Ticket).filter(Ticket.is_archived == False)
    is_initial = bool(getattr(current_user, "is_initial_agent", False)) if current_user is not None else False
    if current_user is not None and not is_global_viewer(current_user) and not is_initial:
        dept_id = getattr(current_user, "department_id", None)
        if not dept_id:
            return [], {}
        q = q.filter(Ticket.department_id == dept_id)
    if start_date:
        q = q.filter(Ticket.created_at >= start_date)
    if end_date:
        q = q.filter(Ticket.created_at <= end_date)

    tickets = q.all()
    if not tickets:
        return [], {}

    ticket_ids = [t.id for t in tickets]
    creator_by_tid = {t.id: t.created_by for t in tickets}
    created_by_tid = {t.id: normalize_datetime(t.created_at) for t in tickets}

    replies = (
        db.query(Thread.ticket_id, Thread.user_id, Thread.created_at)
        .filter(Thread.ticket_id.in_(ticket_ids), Thread.is_system == False)
        .order_by(Thread.created_at.asc())
        .all()
    )
    first_reply_hours: Dict[int, float] = {}
    for tid, uid, reply_at in replies:
        if tid in first_reply_hours or uid == creator_by_tid.get(tid):
            continue
        t_created = created_by_tid.get(tid)
        r_dt = normalize_datetime(reply_at)
        if t_created and r_dt:
            first_reply_hours[tid] = max(0.0, (r_dt - t_created).total_seconds() / 3600.0)

    return tickets, first_reply_hours


def get_overall_frt_metrics(db: Session, current_user=None, start_date=None, end_date=None, **kwargs) -> Dict:
    tickets, first_reply_hours = _frt_ticket_pairs(db, current_user, start_date, end_date)
    total = len(tickets)
    responded = len(first_reply_hours)
    avg_frt = round(sum(first_reply_hours.values()) / responded, 2) if responded else 0.0
    return {
        "average_frt_hours": avg_frt,
        "total_tickets": total,
        "responded_tickets": responded,
        "pending_tickets": max(0, total - responded),
    }


def get_agent_frt_metrics(db: Session, current_user=None, start_date=None, end_date=None, **kwargs) -> List[Dict]:
    tickets, first_reply_hours = _frt_ticket_pairs(db, current_user, start_date, end_date)
    assigned_ids = {t.assigned_to for t in tickets if t.assigned_to}
    if not assigned_ids:
        return []

    users_by_id = {u.id: u for u in db.query(User).filter(User.id.in_(assigned_ids)).all()}
    agg: Dict[int, Dict] = {}
    for t in tickets:
        aid = t.assigned_to
        if not aid or aid not in users_by_id:
            continue
        if aid not in agg:
            u = users_by_id[aid]
            agg[aid] = {
                "agent_id": aid,
                "agent_name": u.name,
                "agent_email": u.email,
                "total_tickets": 0,
                "responded_tickets": 0,
                "_hours_sum": 0.0,
            }
        agg[aid]["total_tickets"] += 1
        if t.id in first_reply_hours:
            agg[aid]["responded_tickets"] += 1
            agg[aid]["_hours_sum"] += first_reply_hours[t.id]

    res = []
    for entry in agg.values():
        hrs = entry.pop("_hours_sum")
        resp = entry["responded_tickets"]
        entry["pending_tickets"] = max(0, entry["total_tickets"] - resp)
        entry["average_frt_hours"] = round(hrs / resp, 2) if resp else 0.0
        res.append(entry)
    res.sort(key=lambda x: x["average_frt_hours"], reverse=True)
    return res


def _effective_sla_limits(ticket: Ticket, cfg) -> tuple[float, float, float]:
    """
    Return (medium_hours, high_hours, overdue_hours) for progressive Low -> Medium -> High escalation:
    - When ticket's Department sets `tat_hours` (> 0):
      * Stage 2 (Low -> Medium) triggers after `tat_hours` (first TAT threshold)
      * Stage 3 (Medium -> High & Overbreached) triggers after `2 * tat_hours` (next TAT window)
    - Otherwise uses global Admin SLA settings (`sla_low_max_hours`, `sla_medium_max_hours`, `sla_high_max_hours`).
    - Tightens to Category.tat_minutes when stricter.
    """
    dept_tat_hours = (
        float(ticket.department.tat_hours)
        if getattr(ticket, "department", None) and getattr(ticket.department, "tat_hours", None)
        else None
    )
    if dept_tat_hours and dept_tat_hours > 0:
        med_hours = dept_tat_hours
        high_hours = dept_tat_hours * 2.0
        overdue_hours = dept_tat_hours * 2.0
    else:
        med_hours = float(cfg.sla_low_max_hours)
        high_hours = float(cfg.sla_medium_max_hours)
        overdue_hours = float(cfg.sla_high_max_hours)

    cat_tat_hours = (
        ticket.category.tat_minutes / 60.0
        if getattr(ticket, "category", None) and getattr(ticket.category, "tat_minutes", None)
        else None
    )
    if cat_tat_hours and cat_tat_hours > 0 and cat_tat_hours < overdue_hours:
        return (
            min(med_hours, round(cat_tat_hours * 0.5, 2)),
            min(high_hours, round(cat_tat_hours * 0.85, 2)),
            cat_tat_hours,
        )
    return med_hours, high_hours, overdue_hours


async def _notify_sla_breach_managers(
    db: Session,
    ticket: Ticket,
    cfg,
    now: datetime,
    overdue_limit: float,
    mailer: EmailService,
) -> bool:
    """Send a single SLA breach alert email and notification exclusively to the ticket's assigned Department Manager(s)."""
    if not getattr(cfg, "auto_escalate_overbreached", True) or ticket.sla_breach_notified_at is not None or not ticket.department_id:
        return False

    manager_query = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(
            User.is_active == True,
            User.department_id.isnot(None),
            User.department_id == ticket.department_id,
            func.lower(Role.name) == "department-manager",
        )
    )
    if ticket.team_id is not None:
        manager_query = manager_query.filter(
            or_(User.team_id.is_(None), User.team_id == ticket.team_id)
        )
    managers = manager_query.all()
    seen_emails = []
    for m in managers:
        em = (getattr(m, "email", None) or "").strip()
        if em and em.lower() not in {x.lower() for x in seen_emails}:
            seen_emails.append(em)

    if not seen_emails:
        return False

    dept_name = ticket.department.name if getattr(ticket, "department", None) else f"Department #{ticket.department_id}"
    agent_name = (ticket.assignee.name if getattr(ticket, "assignee", None) else None) or "Unassigned"
    breach_time_str = now.strftime("%Y-%m-%d %H:%M:%S UTC")
    manager_label = (managers[0].name or "Department Manager") if len(managers) == 1 else "Department Manager"
    sent = await mailer.send_sla_breach_escalation_email(
        ticket_id=ticket.id,
        title=ticket.title,
        department_name=dept_name,
        assigned_agent_name=agent_name,
        breach_time=breach_time_str,
        manager_name=manager_label,
        manager_emails=seen_emails,
    )
    if sent:
        ticket.sla_breach_notified_at = now
        _log_activity(db, ticket.id, None, "SLA_BREACH_ESCALATED", "unnotified", ", ".join(seen_emails))
        notified_ids = set()
        for m in managers:
            _create_notification(
                db,
                m.id,
                ticket.id,
                f"SLA Breach: Ticket #{ticket.id} escalated to High",
                f"{ticket.title} ({dept_name}) exceeded {overdue_limit:g}h SLA.",
            )
            notified_ids.add(m.id)
        _notify_admins(
            db,
            ticket.id,
            f"SLA Breach: Ticket #{ticket.id} escalated to High",
            f"{ticket.title} ({dept_name}) exceeded {overdue_limit:g}h SLA.",
            exclude_user_ids=notified_ids,
        )
        return True
    return False


async def check_delayed_tickets(db: Session, email_service: EmailService = None) -> List[Ticket]:
    """Mark active tickets overdue on SLA breach, escalate priority to high, and notify department managers when enabled."""
    from app.services.email_service import email_service as default_email_service

    cfg = settings_repository.get_settings(db)
    mailer = email_service or default_email_service
    now = datetime.now(timezone.utc)
    rank = {"low": 1, "medium": 2, "high": 3, "urgent": 4}
    active_tickets = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.category),
            joinedload(Ticket.department),
            joinedload(Ticket.assignee),
        )
        .join(Status, Ticket.status_id == Status.id)
        .filter(
            func.lower(Status.name).in_(["open", "in-progress", "in progress"]),
            or_(Ticket.is_delayed == False, Ticket.sla_breach_notified_at.is_(None)),
            Ticket.is_archived == False,
        )
        .all()
    )
    delayed = []
    changed = False
    for t in active_tickets:
        created = normalize_datetime(t.created_at)
        if not created:
            continue
        _, _, overdue_limit = _effective_sla_limits(t, cfg)
        if (now - created).total_seconds() / 3600.0 > overdue_limit:
            if not t.is_delayed:
                t.is_delayed = True
                _log_activity(db, t.id, None, "MARKED_OVERDUE", "false", f">{overdue_limit:g}h")
                delayed.append(t)
                changed = True

            current_priority = (t.priority or "low").lower()
            if rank.get(current_priority, 1) < rank["high"]:
                t.priority = "high"
                _log_activity(db, t.id, None, "PRIORITY_ESCALATED", current_priority, "high")
                changed = True

            if await _notify_sla_breach_managers(db, t, cfg, now, overdue_limit, mailer):
                changed = True
    if changed:
        with transactional(db):
            pass
    return delayed


async def recalculate_active_tickets_sla(
    db: Session,
    category_id: Optional[int] = None,
    department_id: Optional[int] = None,
    email_service: EmailService = None,
) -> Dict:
    """
    Immediately recalculate overdue status, priority, and Department Manager breach alerts
    for all active (Open / In Progress) tickets after an Admin updates global SLA/TAT, Department TAT, or Category TAT.
    Resolved and Closed tickets are left untouched.
    """
    global _last_sla_sync_monotonic
    from app.services.email_service import email_service as default_email_service

    cfg = settings_repository.get_settings(db)
    mailer = email_service or default_email_service
    now = datetime.now(timezone.utc)
    rank = {"low": 1, "medium": 2, "high": 3, "urgent": 4}

    query = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.category),
            joinedload(Ticket.department),
            joinedload(Ticket.assignee),
        )
        .join(Status, Ticket.status_id == Status.id)
        .filter(
            func.lower(Status.name).in_(["open", "in-progress", "in progress"]),
            Ticket.is_archived == False,
        )
    )
    if category_id is not None:
        query = query.filter(Ticket.category_id == category_id)
    if department_id is not None:
        query = query.filter(Ticket.department_id == department_id)

    active_tickets = query.all()
    changed = False
    delayed_count = 0
    cleared_count = 0
    escalated_count = 0
    notified_count = 0

    for t in active_tickets:
        created = normalize_datetime(t.created_at)
        if not created:
            continue
        age_hours = (now - created).total_seconds() / 3600.0
        med_hours, high_hours, overdue_limit = _effective_sla_limits(t, cfg)
        current_prio = (t.priority or "low").lower()

        if age_hours > overdue_limit:
            if not t.is_delayed:
                t.is_delayed = True
                _log_activity(db, t.id, None, "MARKED_OVERDUE", "false", f">{overdue_limit:g}h")
                delayed_count += 1
                changed = True

            if rank.get(current_prio, 1) < rank["high"]:
                t.priority = "high"
                _log_activity(db, t.id, None, "PRIORITY_ESCALATED", current_prio, "high")
                escalated_count += 1
                changed = True

            if await _notify_sla_breach_managers(db, t, cfg, now, overdue_limit, mailer):
                notified_count += 1
                changed = True
        else:
            if t.is_delayed:
                t.is_delayed = False
                t.sla_breach_notified_at = None
                _log_activity(db, t.id, None, "OVERDUE_CLEARED", "true", f"<={overdue_limit:g}h")
                cleared_count += 1
                changed = True

            if cfg.auto_escalate_priority:
                if age_hours > high_hours:
                    target = "high"
                elif age_hours > med_hours:
                    target = "medium"
                else:
                    target = "low"
                if rank.get(target, 1) > rank.get(current_prio, 1):
                    t.priority = target
                    _log_activity(db, t.id, None, "PRIORITY_AUTO_ESCALATED", current_prio, target)
                    escalated_count += 1
                    changed = True

    if changed:
        with transactional(db):
            pass
    _last_sla_sync_monotonic = time.monotonic()

    return {
        "recalculated_count": len(active_tickets),
        "delayed_count": delayed_count,
        "cleared_count": cleared_count,
        "escalated_count": escalated_count,
        "notified_count": notified_count,
    }


_last_sla_sync_monotonic: float = 0.0
_sla_sync_lock: Optional[asyncio.Lock] = None


async def sync_active_tickets_sla_if_due(
    db: Session,
    min_interval_seconds: int = 15,
    force: bool = False,
) -> None:
    """
    Keep active Open / In Progress ticket priorities (Low -> Medium -> High) and breach alerts
    up to date on login / dashboard refresh, throttled to prevent redundant concurrent DB scans.
    """
    global _last_sla_sync_monotonic, _sla_sync_lock
    now_mono = time.monotonic()
    if not force and (now_mono - _last_sla_sync_monotonic) < min_interval_seconds:
        return
    if _sla_sync_lock is None:
        _sla_sync_lock = asyncio.Lock()
    async with _sla_sync_lock:
        if not force and (time.monotonic() - _last_sla_sync_monotonic) < min_interval_seconds:
            return
        update_ticket_priority_by_frt(db)
        await check_delayed_tickets(db)
        _last_sla_sync_monotonic = time.monotonic()


def update_ticket_priority_by_frt(db: Session) -> List[Dict]:
    """
    Auto-escalate active ticket priority (Low -> Medium -> High) based on Department TAT,
    global Admin SLA aging hours, or stricter Category.tat_minutes.
    Never auto-closes tickets.
    """
    cfg = settings_repository.get_settings(db)
    if not cfg.auto_escalate_priority:
        return []

    now = datetime.now(timezone.utc)
    active_tickets = (
        db.query(Ticket)
        .options(joinedload(Ticket.category), joinedload(Ticket.department))
        .join(Status, Ticket.status_id == Status.id)
        .filter(
            func.lower(Status.name).in_(["open", "in-progress", "in progress"]),
            Ticket.is_archived == False,
        )
        .all()
    )

    rank = {"low": 1, "medium": 2, "high": 3, "urgent": 4}
    updated = []
    for t in active_tickets:
        created = normalize_datetime(t.created_at)
        if not created:
            continue
        age_hours = (now - created).total_seconds() / 3600.0
        med_hours, high_hours, _ = _effective_sla_limits(t, cfg)
        if age_hours > high_hours:
            target = "high"
        elif age_hours > med_hours:
            target = "medium"
        else:
            target = "low"

        current_prio = (t.priority or "low").lower()
        if rank.get(target, 1) > rank.get(current_prio, 1):
            t.priority = target
            _log_activity(db, t.id, None, "PRIORITY_AUTO_ESCALATED", current_prio, target)
            updated.append({"ticket_id": t.id, "old": current_prio, "new": target})

    if updated:
        with transactional(db):
            pass
    return updated


def archive_resolved_tickets(db: Session) -> List[int]:
    """
    Soft-archive closed/resolved tickets past Admin-configured retention window.
    Always preserves full DB record, threads, and activity history; does nothing when toggle is OFF.
    """
    cfg = settings_repository.get_settings(db)
    if not cfg.auto_archive_enabled:
        return []

    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=cfg.auto_archive_after_hours)
    candidates = (
        db.query(Ticket)
        .join(Status, Ticket.status_id == Status.id)
        .filter(
            func.lower(Status.name).in_(["closed", "resolved"]),
            Ticket.is_archived == False,
            func.coalesce(Ticket.closed_at, Ticket.updated_at) <= cutoff,
        )
        .all()
    )
    archived_ids = []
    for t in candidates:
        t.is_archived = True
        t.archived_at = now
        _log_activity(db, t.id, None, "TICKET_ARCHIVED", "false", f"after_{cfg.auto_archive_after_hours}h")
        archived_ids.append(t.id)

    if archived_ids:
        with transactional(db):
            pass
    return archived_ids
