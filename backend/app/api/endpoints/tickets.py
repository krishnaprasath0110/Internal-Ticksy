from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks, Form, File, UploadFile, Query
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool
import mimetypes
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.schemas.ticket_schema import (
    TicketResponse,
    TicketCreate,
    TicketCreateResponse,
    TicketStatusUpdate,
    TicketPriorityUpdate,
    TicketIssueClassificationUpdate,
    TicketRouteRequest,
    TicketResolveRequest,
    PaginatedTicketResponse,
)
from app.repositories import ticket_repository, thread_repository, user_repository, settings_repository
from app.schemas.user_schema import UserResponse
from app.core.auth import (
    get_current_user,
    is_admin,
    is_gm,
    is_dept_manager,
    is_watcher,
    is_global_viewer,
    can_reassign_cross_dept,
    deny_watcher,
)
from app.schemas.thread_schema import ThreadResponse, ThreadCreate
from typing import List, Optional, Dict
from app.services.email_service import email_service
from app.services.s3_service import s3_service
from app.db.models.ticket import Ticket
from app.db.models.user import User
from app.db.models.category import Category
from app.db.models.status import Status
import threading
import logging
import asyncio

router = APIRouter()


def _ensure_ticket_access(ticket: Dict, current_user) -> None:
    """Ensure caller has read visibility: Global Viewer, creator/assignee, Initial Support Agent, or target department."""
    if is_global_viewer(current_user):
        return
    creator_id = ticket.get("created_by", {}).get("id") if isinstance(ticket.get("created_by"), dict) else None
    assignee_id = ticket.get("assigned_to", {}).get("id") if isinstance(ticket.get("assigned_to"), dict) else None
    if current_user.id in (creator_id, assignee_id):
        return
    if bool(getattr(current_user, "is_initial_agent", False)):
        return
    role_name = getattr(getattr(current_user, "role", None), "name", "")
    if (
        role_name in ("agent", "department-manager")
        and current_user.department_id
        and ticket.get("department_id") == current_user.department_id
    ):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Not authorized to access this ticket",
    )


def _ensure_resolver_access(ticket: Dict, current_user) -> None:
    """Ensure caller is authorized to resolve/update ticket status (Watcher blocked; GM limited to reassignment)."""
    if is_watcher(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Watcher role has read-only access")
    if is_admin(current_user):
        return
    role_name = getattr(getattr(current_user, "role", None), "name", "")
    if role_name == "general-manager":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="General Manager can monitor and reassign tickets, not close/edit ticket statuses directly",
        )
    if role_name not in ("agent", "department-manager"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only agents, department managers, or admins can modify this ticket",
        )
    assignee_id = ticket.get("assigned_to", {}).get("id") if isinstance(ticket.get("assigned_to"), dict) else None
    if role_name == "agent" and assignee_id is not None and assignee_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This ticket is assigned to another agent",
        )
    if bool(getattr(current_user, "is_initial_agent", False)):
        return
    if current_user.id == assignee_id:
        return
    if current_user.department_id and ticket.get("department_id") == current_user.department_id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only resolvers in the ticket's target department or Initial Support Group can perform this action",
    )


def _ensure_reassign_scope(
    current_user,
    ticket: Dict,
    target_department_id: Optional[int],
    assignee: Optional[User] = None,
) -> None:
    """
    Enterprise reassignment & escalation authorization:
    - Watcher: 403 always.
    - Admin & General Manager (`can_reassign_cross_dept`): unrestricted across departments & agents.
    - Initial Support Group agent (`is_initial_agent`): may assign/reassign across ANY target department (+ optional matching agent).
    - Department Manager: restricted strictly within their own `current_user.department_id`.
    - Regular Agent: 403 always (cannot assign/reassign tickets).
    """
    if is_watcher(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Watcher role has read-only access")
    if can_reassign_cross_dept(current_user):
        return

    if bool(getattr(current_user, "is_initial_agent", False)):
        if assignee is not None and target_department_id is not None and assignee.department_id != target_department_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected agent does not belong to target department",
            )
        return

    if not is_dept_manager(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Department Managers, General Managers, and Admins can assign or reassign tickets",
        )

    user_dept_id = getattr(current_user, "department_id", None)
    if not user_dept_id or ticket.get("department_id") != user_dept_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admin or General Manager can reassign tickets outside your department",
        )
    if target_department_id is not None and target_department_id != user_dept_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admin or General Manager can move tickets to another department",
        )
    if assignee is not None and assignee.department_id != user_dept_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot assign tickets to an agent in another department",
        )


def _ensure_agent_query_allowed(agent_id: int, current_user, db: Session) -> None:
    """Prevent users from querying tickets of agents outside their authorized scope."""
    if is_global_viewer(current_user) or current_user.id == agent_id:
        return
    if is_dept_manager(current_user):
        target = user_repository.get_user_by_id(db, agent_id)
        if target and current_user.department_id and target.department_id == current_user.department_id:
            return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Not authorized to view another user's ticket queue",
    )


# CREATE Operations
@router.post('/', response_model=TicketCreateResponse, status_code=status.HTTP_201_CREATED)
async def create_ticket(
    background_tasks: BackgroundTasks,
    title: str = Form(...),
    description: str = Form(...),
    category_id: Optional[int] = Form(None),
    department_id: Optional[int] = Form(None),
    team_id: Optional[int] = Form(None),
    status_id: int = Form(1),
    priority: str = Form("low"),
    attachments: List[UploadFile] = File(None),
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db)
):
    if is_gm(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="General Manager is for monitoring and ticket reassignment",
        )

    norm_priority = (priority or "low").strip().lower()
    if norm_priority not in {"low", "medium", "high"}:
        norm_priority = "low"

    ticket = TicketCreate(
        title=title,
        description=description,
        category_id=category_id,
        department_id=department_id,
        team_id=team_id,
        status_id=status_id,
        priority=norm_priority,
    )
    validated_files = await s3_service.read_and_validate_files(attachments, 'new') if attachments else []
    db_ticket = await run_in_threadpool(ticket_repository.create_ticket, ticket, current_user.id, db)

    if validated_files:
        s3_urls = await run_in_threadpool(s3_service.upload_validated_files, validated_files, db_ticket['id'], 'new')
        if s3_urls:
            db_ticket = await run_in_threadpool(ticket_repository.update_ticket_attachments, db_ticket['id'], s3_urls, db)

    if db_ticket.get("routing_stage") == "initial_triage":
        notify_enabled = bool(getattr(settings_repository.get_settings(db), "notify_initial_agents_email", False))
        if notify_enabled:
            initial_agents = ticket_repository.get_initial_group_agents(db)
            seen = set()
            for init_agent in initial_agents:
                addr = (init_agent.email or "").strip().lower()
                if not addr or addr in seen:
                    continue
                seen.add(addr)
                background_tasks.add_task(
                    email_service.send_ticket_assignment_email,
                    ticket_id=db_ticket["id"],
                    title=db_ticket.get("title", ""),
                    description=db_ticket.get("description", ""),
                    agent_name=init_agent.name or "Initial Agent",
                    agent_email=init_agent.email,
                    department_name="Initial Support Group",
                    sender_info=f"{current_user.name} <{current_user.email}>",
                    assigned_by=current_user.name,
                    is_queue_broadcast=True,
                )
    else:
        _queue_assignment_emails(background_tasks, db_ticket, current_user.name, db=db)

    return db_ticket


# READ Operations
@router.get('/', response_model=List[TicketResponse])
async def get_my_tickets(
    current_user: UserResponse = Depends(get_current_user),
    db: Session = Depends(get_db),
    department_id: Optional[int] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    agent_id: Optional[int] = None,
    routing_stage: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    scope: Optional[str] = "all",
    skip: int = Query(0, ge=0),
    limit: int = Query(500, ge=1, le=3000),
):
    await ticket_repository.sync_active_tickets_sla_if_due(db)
    if agent_id:
        _ensure_agent_query_allowed(agent_id, current_user, db)
        return ticket_repository.get_tickets_by_agent_categories(
            agent_id=agent_id,
            db=db,
            department_id=department_id,
            team_id=team_id,
            category_id=category_id,
            routing_stage=routing_stage,
            skip=skip,
            limit=limit,
            resolution_time_range=resolution_time_range,
            ageing=ageing,
            priority=priority,
            status=status,
            delayed=delayed,
            scope=scope,
        )

    if is_dept_manager(current_user) and department_id and current_user.department_id and department_id != current_user.department_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view another department's tickets",
        )

    if is_global_viewer(current_user) and scope in (None, "all"):
        return ticket_repository.get_filtered_tickets(
            db=db,
            department_id=department_id,
            team_id=team_id,
            category_id=category_id,
            routing_stage=routing_stage,
            resolution_time_range=resolution_time_range,
            ageing=ageing,
            priority=priority,
            status=status,
            delayed=delayed,
            skip=skip,
            limit=limit,
        )

    return ticket_repository.get_tickets_by_agent_categories(
        agent_id=current_user.id,
        db=db,
        department_id=department_id,
        team_id=team_id,
        category_id=category_id,
        routing_stage=routing_stage,
        skip=skip,
        limit=limit,
        resolution_time_range=resolution_time_range,
        ageing=ageing,
        priority=priority,
        status=status,
        delayed=delayed,
        scope=scope,
    )


@router.get('/paginated', response_model=PaginatedTicketResponse)
async def get_tickets_paginated(
    current_user: UserResponse = Depends(get_current_user),
    db: Session = Depends(get_db),
    department_id: Optional[int] = None,
    team_id: Optional[int] = None,
    category_id: Optional[int] = None,
    agent_id: Optional[int] = None,
    routing_stage: Optional[str] = None,
    resolution_time_range: Optional[str] = None,
    ageing: Optional[str] = None,
    frt_bucket: Optional[str] = None,
    closure_sla: Optional[str] = None,
    priority: Optional[str] = None,
    status: Optional[str] = None,
    delayed: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    include_archived: Optional[bool] = False,
    archived_only: Optional[bool] = False,
    scope: Optional[str] = "all",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    await ticket_repository.sync_active_tickets_sla_if_due(db)
    if (scope == "archived" or archived_only or include_archived) and not (
        is_global_viewer(current_user) or is_dept_manager(current_user)
    ):
        raise HTTPException(
            status_code=403,
            detail="Only Admin, General Manager, Watcher, or Department Managers can view archived tickets",
        )
    common_params = dict(
        resolution_time_range=resolution_time_range,
        ageing=ageing,
        frt_bucket=frt_bucket,
        closure_sla=closure_sla,
        include_archived=bool(include_archived),
        archived_only=bool(archived_only),
        priority=priority,
        status=status,
        delayed=delayed,
        search=search,
        start_date=start_date,
        end_date=end_date,
        routing_stage=routing_stage,
        page=page,
        page_size=page_size,
    )

    if agent_id:
        _ensure_agent_query_allowed(agent_id, current_user, db)
        return ticket_repository.get_tickets_by_agent_categories_paginated(
            agent_id=agent_id,
            db=db,
            department_id=department_id,
            team_id=team_id,
            category_id=category_id,
            scope=scope,
            **common_params,
        )

    if is_dept_manager(current_user) and department_id and current_user.department_id and department_id != current_user.department_id:
        raise HTTPException(status_code=403, detail="Not authorized to view this department's tickets")

    if is_global_viewer(current_user):
        if scope in ("my_requests", "assigned_to_me", "department_queue", "initial_triage"):
            return ticket_repository.get_tickets_by_agent_categories_paginated(
                agent_id=current_user.id,
                db=db,
                department_id=department_id,
                team_id=team_id,
                category_id=category_id,
                scope=scope,
                **common_params,
            )
        admin_params = dict(common_params)
        if scope == "archived":
            admin_params["archived_only"] = True
        return ticket_repository.get_filtered_tickets_paginated(
            db=db,
            department_id=department_id,
            team_id=team_id,
            category_id=category_id,
            **admin_params,
        )

    return ticket_repository.get_tickets_by_agent_categories_paginated(
        agent_id=current_user.id,
        db=db,
        department_id=department_id,
        team_id=team_id,
        category_id=category_id,
        scope=scope,
        **common_params,
    )


@router.get('/{ticket_id}', response_model=TicketResponse)
def get_ticket_by_id(
    ticket_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)
    return ticket


@router.get('/{ticket_id}/attachments/{folder}/{filename}')
def download_ticket_attachment(
    ticket_id: int,
    folder: str,
    filename: str,
    current_user: UserResponse = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Serve ticket attachment only to authorized users with safe download headers."""
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)
    data = s3_service.get_file_bytes(ticket_id, folder, filename)
    if data is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")
    media_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/{ticket_id}/threads", response_model=ThreadResponse)
async def create_thread(
    background_tasks: BackgroundTasks,
    ticket_id: int,
    message: str = Form(...),
    attachments: List[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(deny_watcher)
):
    """Create a reply thread on a ticket (blocked for read-only Watcher)."""
    ticket = await run_in_threadpool(ticket_repository.get_ticket_by_id, ticket_id, db)
    _ensure_ticket_access(ticket, current_user)

    has_files = bool(attachments and any(attachment.filename for attachment in attachments))
    validated_files = await s3_service.read_and_validate_files(attachments, 'thread') if has_files else []

    thread = ThreadCreate(message=message)
    db_thread = await run_in_threadpool(thread_repository.create_thread, db, thread, ticket_id, current_user.id)

    if validated_files:
        s3_urls = await run_in_threadpool(s3_service.upload_validated_files, validated_files, ticket_id, 'thread')
        if s3_urls:
            db_thread = await run_in_threadpool(thread_repository.update_thread_attachments, db_thread.id, s3_urls, db)

    creator = ticket.get('created_by')
    requester_email = creator.get('email') if isinstance(creator, dict) else ticket.get('sender_email')
    requester_name = creator.get('name') if isinstance(creator, dict) else (ticket.get('sender_name') or requester_email or "User")
    msg_id = ticket.get('email_message_id')
    msg_refs = ticket.get('email_references')
    if requester_email and requester_email.lower() != (current_user.email or "").lower():
        background_tasks.add_task(
            email_service.send_thread_notification,
            background_tasks=background_tasks,
            ticket_id=ticket_id,
            title=ticket['title'],
            sender_name=current_user.name,
            message=message,
            recipient_name=requester_name,
            recipient_email=requester_email,
            is_agent_recipient=False,
            email_message_id=msg_id,
            email_references=msg_refs,
            attachments=validated_files or None,
        )

    if ticket.get('assigned_to'):
        agent_email = ticket['assigned_to']['email']
        if agent_email and agent_email.lower() != (current_user.email or "").lower():
            background_tasks.add_task(
                email_service.send_thread_notification,
                background_tasks=background_tasks,
                ticket_id=ticket_id,
                title=ticket['title'],
                sender_name=current_user.name,
                message=message,
                recipient_name=ticket['assigned_to']['name'],
                recipient_email=agent_email,
                is_agent_recipient=True,
                email_message_id=msg_id,
                email_references=msg_refs,
                attachments=validated_files or None,
            )
    elif ticket.get('department_id'):
        agents = ticket_repository.get_department_resolvers(
            db,
            ticket['department_id'],
            team_id=ticket.get('team_id'),
        )
        for agent in agents:
            if agent.email and agent.email.lower() != (current_user.email or "").lower():
                background_tasks.add_task(
                    email_service.send_thread_notification,
                    background_tasks=background_tasks,
                    ticket_id=ticket_id,
                    title=ticket['title'],
                    sender_name=current_user.name,
                    message=message,
                    recipient_name=agent.name,
                    recipient_email=agent.email,
                    is_agent_recipient=True,
                    email_message_id=msg_id,
                    email_references=msg_refs,
                    attachments=validated_files or None,
                )

    return db_thread


@router.get("/{ticket_id}/threads", response_model=List[ThreadResponse])
def get_ticket_threads(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(get_current_user)
):
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)
    return thread_repository.get_threads_by_ticket(ticket_id, db)


@router.get("/{ticket_id}/threads/{thread_id}", response_model=ThreadResponse)
def get_ticket_thread(
    ticket_id: int,
    thread_id: int,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(get_current_user)
):
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)
    thread = thread_repository.get_thread_by_id(thread_id, db)
    if not thread or thread.ticket_id != ticket_id:
        raise HTTPException(status_code=404, detail="Thread not found")
    return thread


def _queue_assignment_emails(
    background_tasks: BackgroundTasks,
    ticket_dict: Dict,
    assigned_by_name: str,
    note: Optional[str] = None,
    db: Optional[Session] = None,
) -> None:
    """
    Dispatch email notification(s) via BackgroundTasks whenever a ticket is assigned:
    - Controlled by Admin setting `notify_initial_agents_email`.
    - Direct assignment (`assigned_to` present): notify the assigned agent.
    - Department queue routing (`assigned_to` None): notify all active resolvers in `category_agents`.
    """
    if not ticket_dict:
        return
    if db is not None and not bool(getattr(settings_repository.get_settings(db), "notify_initial_agents_email", False)):
        return
    assigned_to = ticket_dict.get("assigned_to")
    is_queue_broadcast = assigned_to is None
    recipients = [assigned_to] if assigned_to else (ticket_dict.get("category_agents") or [])
    if not recipients:
        return

    dept_info = ticket_dict.get("department")
    dept_name = dept_info.get("name") if isinstance(dept_info, dict) else None
    team_name = ticket_dict.get("team_name")
    creator = ticket_dict.get("created_by")
    sender_email = ticket_dict.get("sender_email") or (creator.get("email") if isinstance(creator, dict) else None)
    sender_name = ticket_dict.get("sender_name") or (creator.get("name") if isinstance(creator, dict) else None)
    if sender_name and sender_email:
        sender_info = f"{sender_name} <{sender_email}>"
    else:
        sender_info = sender_email or sender_name

    seen_emails = set()
    for rec in recipients:
        email_addr = (rec.get("email") or "").strip().lower() if isinstance(rec, dict) else None
        if not email_addr or email_addr in seen_emails:
            continue
        seen_emails.add(email_addr)
        background_tasks.add_task(
            email_service.send_ticket_assignment_email,
            ticket_id=ticket_dict["id"],
            title=ticket_dict.get("title", ""),
            description=ticket_dict.get("description", ""),
            agent_name=rec.get("name") or "Agent",
            agent_email=rec["email"],
            department_name=dept_name,
            team_name=team_name,
            sender_info=sender_info,
            assigned_by=assigned_by_name,
            note=note,
            is_queue_broadcast=is_queue_broadcast,
        )


# ROUTING / ESCALATION / RESOLUTION Operations
@router.put('/{ticket_id}/route', response_model=TicketResponse)
def route_ticket_endpoint(
    ticket_id: int,
    payload: TicketRouteRequest,
    background_tasks: BackgroundTasks,
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db),
):
    """
    Stage 1/2/3 Two-Mode Ticket Routing:
    - Mandatory `department_id`.
    - Sub-option 1 (`agent_id` set): assign to validated active agent in `department_id`.
    - Sub-option 2 (`agent_id` null): send to Target Department Queue (`assigned_to = NULL`).
    Allowed for Admin, General Manager (any dept), Initial Support Group (from Stage 1), or Dept Manager/Agent (within own dept).
    """
    if current_user.role.name not in ("admin", "general-manager", "department-manager", "agent"):
        raise HTTPException(status_code=403, detail="Not authorized to route tickets")

    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)

    assignee = None
    if payload.agent_id is not None:
        assignee = user_repository.get_user_by_id(db, payload.agent_id)
        if not assignee or not assignee.is_active:
            raise HTTPException(status_code=404, detail="Target agent not found or inactive")
        if not assignee.role or assignee.role.name.lower() != "agent":
            raise HTTPException(status_code=400, detail="Tickets can only be assigned to Support Agents")

    _ensure_reassign_scope(current_user, ticket, payload.department_id, assignee=assignee)
    fields_set = getattr(payload, "model_fields_set", getattr(payload, "__fields_set__", set()))
    updated_ticket = ticket_repository.route_ticket(
        ticket_id=ticket_id,
        department_id=payload.department_id,
        db=db,
        agent_id=payload.agent_id,
        team_id=payload.team_id,
        category_id=payload.category_id,
        category_provided=("category_id" in fields_set),
        reason=payload.reason,
        actor_user_id=current_user.id,
        reopen_if_closed=bool(payload.reopen),
    )
    _queue_assignment_emails(background_tasks, updated_ticket, current_user.name, note=payload.reason, db=db)
    return updated_ticket


def _queue_status_notification(
    background_tasks: BackgroundTasks,
    updated_ticket: Dict,
    closing_reason: Optional[str],
) -> None:
    """Send in-thread Resolved/Closed email notification to requester (and assigned agent)."""
    status_name = ((updated_ticket.get("status") or {}).get("name") or "").strip().lower()
    if status_name not in ("resolved", "closed"):
        return
    creator = updated_ticket.get("created_by")
    requester_email = creator.get("email") if isinstance(creator, dict) else updated_ticket.get("sender_email")
    requester_name = (
        creator.get("name")
        if isinstance(creator, dict)
        else (updated_ticket.get("sender_name") or requester_email or "there")
    )
    assignee = updated_ticket.get("assigned_to")
    agent_email = assignee.get("email") if isinstance(assignee, dict) else None
    agent_name = assignee.get("name") if isinstance(assignee, dict) else None
    if not requester_email and not agent_email:
        return
    background_tasks.add_task(
        email_service.send_ticket_closed_notification,
        background_tasks=background_tasks,
        ticket_id=updated_ticket["id"],
        title=updated_ticket.get("title", ""),
        closing_reason=closing_reason or "",
        requester_name=requester_name,
        requester_email=requester_email,
        agent_name=agent_name,
        agent_email=agent_email,
        status_label=status_name,
        email_message_id=updated_ticket.get("email_message_id"),
        email_references=updated_ticket.get("email_references"),
    )


@router.post('/{ticket_id}/resolve', response_model=TicketResponse)
def resolve_ticket_endpoint(
    ticket_id: int,
    payload: TicketResolveRequest,
    background_tasks: BackgroundTasks,
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db),
):
    """Stage 1 Option A or Departmental direct resolution."""
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_resolver_access(ticket, current_user)
    updated_ticket = ticket_repository.resolve_ticket_directly(
        ticket_id=ticket_id,
        actor_user_id=current_user.id,
        db=db,
        closing_reason=payload.closing_reason,
    )
    _queue_status_notification(background_tasks, updated_ticket, payload.closing_reason)
    return updated_ticket


@router.post('/{ticket_id}/claim', response_model=TicketResponse)
def claim_ticket_endpoint(
    ticket_id: int,
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db),
):
    """Self-assign an unassigned ticket from the user's authorized queue (never reassigns other agents' tickets)."""
    if current_user.role.name not in ("agent", "admin", "general-manager", "department-manager"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to claim tickets")
    return ticket_repository.claim_ticket_for_agent(ticket_id, current_user, db)


@router.put('/{ticket_id}/assign-agent/{agent_id}', response_model=TicketResponse)
def assign_ticket_to_agent(
    ticket_id: int,
    agent_id: int,
    background_tasks: BackgroundTasks,
    reopen: Optional[bool] = Query(False),
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db)
):
    """Assign/reassign a ticket to an active agent (Admin, General Manager, Initial Agent, or own-dept Department Manager)."""
    is_initial = bool(getattr(current_user, "is_initial_agent", False))
    if current_user.role.name not in ("admin", "general-manager", "department-manager") and not is_initial:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Department Managers, General Managers, Initial Agents, and Admins can assign or reassign tickets",
        )

    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)

    agent = user_repository.get_user_by_id(db, agent_id)
    if not agent or not agent.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User {agent_id} not found or inactive",
        )
    if not agent.role or agent.role.name.lower() != "agent":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tickets can only be assigned to Support Agents",
        )
    _ensure_reassign_scope(current_user, ticket, ticket.get("department_id"), assignee=agent)

    updated_ticket = ticket_repository.assign_ticket_to_agent(
        ticket_id,
        agent_id,
        db,
        actor_user_id=current_user.id,
        reopen_if_closed=bool(reopen),
    )
    _queue_assignment_emails(background_tasks, updated_ticket, current_user.name, db=db)
    return updated_ticket


@router.put('/{ticket_id}/reassign/{category_id}', response_model=TicketResponse)
def reassign_ticket(
    ticket_id: int,
    category_id: int,
    background_tasks: BackgroundTasks,
    agent_id: Optional[int] = Query(None),
    reopen: Optional[bool] = Query(False),
    reason: Optional[str] = Query(None),
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db)
):
    """Reassign a ticket by category/department (Admin, General Manager, Initial Agent, or own-dept Department Manager)."""
    is_initial = bool(getattr(current_user, "is_initial_agent", False))
    if current_user.role.name not in ("admin", "general-manager", "department-manager") and not is_initial:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Department Managers, General Managers, Initial Agents, and Admins can reassign tickets",
        )
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)

    target_cat = db.query(Category).filter(Category.id == category_id).first()
    if not target_cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target category not found")

    assignee = None
    if agent_id is not None:
        assignee = user_repository.get_user_by_id(db, agent_id)
        if not assignee or not assignee.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"User {agent_id} not found or inactive")
        if not assignee.role or assignee.role.name.lower() != "agent":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tickets can only be assigned to Support Agents")
    _ensure_reassign_scope(current_user, ticket, target_cat.department_id, assignee=assignee)

    updated_ticket = ticket_repository.route_ticket(
        ticket_id=ticket_id,
        department_id=target_cat.department_id,
        db=db,
        agent_id=agent_id,
        reason=reason,
        actor_user_id=current_user.id,
        reopen_if_closed=bool(reopen),
    )
    _queue_assignment_emails(background_tasks, updated_ticket, current_user.name, note=reason, db=db)
    return updated_ticket


@router.put('/{ticket_id}/reopen', response_model=TicketResponse)
def reopen_ticket_endpoint(
    ticket_id: int,
    current_user: UserResponse = Depends(deny_watcher),
    db: Session = Depends(get_db)
):
    """Reopen a closed/resolved ticket (Admin, Department Manager, or Agent in scope)."""
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_resolver_access(ticket, current_user)
    return ticket_repository.reopen_ticket(ticket_id, db, actor_user_id=current_user.id)


@router.put('/{ticket_id}/status', response_model=TicketResponse)
def update_ticket_status(
    ticket_id: int,
    status_update: TicketStatusUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(deny_watcher)
):
    """Update ticket status (Admin, Department Manager, Agent in scope; blocked for Watcher/GM)."""
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_resolver_access(ticket, current_user)

    status_obj = db.query(Status).filter(Status.id == status_update.status_id).first()
    if not status_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Status not found")

    if status_obj.name.lower() == "closed" and not status_update.closing_reason:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A closing reason is required when closing a ticket",
        )

    updated_ticket = ticket_repository.update_ticket_status_by_id(
        ticket_id,
        status_update.status_id,
        current_user.id,
        db,
        closing_reason=status_update.closing_reason,
    )
    _queue_status_notification(background_tasks, updated_ticket, status_update.closing_reason)
    return updated_ticket


@router.put('/{ticket_id}/priority', response_model=TicketResponse)
def update_ticket_priority(
    ticket_id: int,
    priority_update: TicketPriorityUpdate,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(deny_watcher)
):
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_resolver_access(ticket, current_user)
    return ticket_repository.update_ticket_priority(ticket_id, priority_update.priority, db, actor_user_id=current_user.id)


@router.put('/{ticket_id}/issue-classification', response_model=TicketResponse)
def update_ticket_issue_classification(
    ticket_id: int,
    payload: TicketIssueClassificationUpdate,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(deny_watcher)
):
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_resolver_access(ticket, current_user)
    return ticket_repository.update_ticket_issue_classification(
        ticket_id,
        payload.issue_type_id,
        payload.disposition_id,
        db,
    )

@router.get("/agent/{agent_id}/dashboard", response_model=Dict)
def get_agent_ticket_dashboard(
    agent_id: int,
    skip: int = 0,
    limit: int = 3000,
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get a comprehensive view of tickets for an agent (strictly scoped by role and department).
    """
    _ensure_agent_query_allowed(agent_id, current_user, db)

    return ticket_repository.get_agent_ticket_dashboard(
        agent_id, db, skip, limit, program_id=program_id, batch_id=batch_id
    )


# READ Operation
@router.get('/category/{category_id}/agents')
def get_agents_by_category(
    category_id: int,
    team_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(get_current_user)
):
    """Get active agents/resolvers for a category's department (optionally scoped to team)."""
    agents = ticket_repository.get_category_agents(db, category_id, team_id=team_id)
    
    return [
        {
            "id": agent.id,
            "name": agent.name,
            "email": agent.email,
            "department_id": agent.department_id,
            "team_id": agent.team_id,
            "team_name": agent.team.name if getattr(agent, "team", None) else None,
            "batches": []
        }
        for agent in agents
    ]

@router.get('/{ticket_id}/activity', response_model=List[Dict])
def get_ticket_activity(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: UserResponse = Depends(get_current_user)
):
    """Get audit log timeline for a ticket"""
    ticket = ticket_repository.get_ticket_by_id(ticket_id, db)
    _ensure_ticket_access(ticket, current_user)
    return ticket_repository.get_ticket_activity(ticket_id, db)


@router.get('/frt/overall', response_model=Dict)
def get_overall_frt(
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get overall First Response Time (FRT) metrics.
    Managers and supervisors see metrics for their departments only.
    Admins see all metrics.
    """
    return ticket_repository.get_overall_frt_metrics(
        db, current_user, program_id=program_id, batch_id=batch_id
    )

@router.get('/frt/agents', response_model=List[Dict])
def get_agent_frt(
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get First Response Time (FRT) metrics for all agents.
    Managers and supervisors see metrics for agents in their departments only.
    Admins see all agent metrics.
    """
    return ticket_repository.get_agent_frt_metrics(
        db, current_user, program_id=program_id, batch_id=batch_id
    )