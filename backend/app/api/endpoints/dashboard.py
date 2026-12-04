from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from sqlalchemy.orm import Session
from datetime import datetime

from app.db.session import get_db
from app.schemas.dashboard_schema import (
    TicketMetrics,
    DepartmentMetrics,
    CategoryMetrics,
    AgentMetrics,
    DashboardOverviewResponse,
    DashboardTicketCounts,
    ResolutionTimeMetrics,
    OpenTicketAgeingMetrics,
    PriorityMetrics,
    AgentPriorityMetrics,
    ClosureSlaMetrics,
)
from app.repositories import dashboard_repository, user_repository, ticket_repository
from app.core.auth import get_current_user, is_global_viewer, is_admin, is_gm, is_watcher, is_dept_manager
from app.schemas.user_schema import UserResponse as UserSchema

router = APIRouter()


def _resolve_department_ids(db: Session, current_user: UserSchema) -> Optional[List[int]]:
    """
    Global monitoring roles (Admin, General Manager, Watcher) and Initial Support Agents
    see organization-wide metrics (None).
    Department Managers and regular Agents are scoped to their own department_id.
    """
    if is_global_viewer(current_user) or bool(getattr(current_user, "is_initial_agent", False)):
        return None

    return [current_user.department_id] if getattr(current_user, "department_id", None) else []


def _program_batch_kwargs(program_id: Optional[int], batch_id: Optional[int]) -> dict:
    kw = {}
    if program_id is not None:
        kw["program_id"] = program_id
    if batch_id is not None:
        kw["batch_id"] = batch_id
    return kw


@router.get("/ticket-counts", response_model=DashboardTicketCounts)
async def get_dashboard_ticket_counts(
    program_id: Optional[int] = Query(None),
    batch_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Role-aware dashboard ticket counts:
    - Admin, General Manager, Watcher: organization-wide totals.
    - Department Manager: their assigned department.
    - Agent: assigned / department / initial triage queue.
    """
    await ticket_repository.sync_active_tickets_sla_if_due(db)
    pb = _program_batch_kwargs(program_id, batch_id)
    if is_global_viewer(current_user) or bool(getattr(current_user, "is_initial_agent", False)):
        return dashboard_repository.get_dashboard_ticket_counts(db, **pb)

    if is_dept_manager(current_user):
        department_ids = (
            [current_user.department_id]
            if getattr(current_user, "department_id", None)
            else []
        )
        return dashboard_repository.get_dashboard_ticket_counts(
            db, department_ids=department_ids, **pb
        )

    return dashboard_repository.get_dashboard_ticket_counts(
        db, agent_id=current_user.id, **pb
    )


@router.get("/overview", response_model=DashboardOverviewResponse)
def get_dashboard_overview(
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """Organization-wide dashboard overview (Admin, General Manager, Watcher)."""
    if not is_global_viewer(current_user):
        raise HTTPException(status_code=403, detail="Only Admin, General Manager, or Watcher can access organization-wide dashboard data")
    
    return {
        "metrics": dashboard_repository.get_ticket_metrics(db),
        "departments": dashboard_repository.get_department_metrics(db),
        "categories": dashboard_repository.get_category_metrics(db),
        "agents": dashboard_repository.get_agent_metrics(db),
        "resolution_time": dashboard_repository.get_resolution_time_metrics(db)
    }

@router.get("/departments", response_model=List[DepartmentMetrics])
def get_department_metrics(
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """Get ticket metrics grouped by department (Admin, General Manager, Watcher)."""
    if not is_global_viewer(current_user):
        raise HTTPException(status_code=403, detail="Only Admin, General Manager, or Watcher can access department metrics")
    
    return dashboard_repository.get_department_metrics(db)

@router.get("/categories", response_model=List[CategoryMetrics])
def get_category_metrics(
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """Get ticket metrics grouped by category (Admin, General Manager, Watcher)."""
    if not is_global_viewer(current_user):
        raise HTTPException(status_code=403, detail="Only Admin, General Manager, or Watcher can access category metrics")
    
    return dashboard_repository.get_category_metrics(db)

@router.get("/agents", response_model=List[AgentMetrics])
def get_agent_metrics(
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """Get ticket metrics grouped by agent (Admin, General Manager, Watcher; dept-scoped for Dept Manager)."""
    if is_global_viewer(current_user):
        return dashboard_repository.get_agent_metrics(db)
    if is_dept_manager(current_user):
        return dashboard_repository.get_agent_metrics(
            db, department_id=getattr(current_user, "department_id", None)
        )
    raise HTTPException(status_code=403, detail="Not authorized to access agent workload metrics")

@router.get("/resolution-time", response_model=ResolutionTimeMetrics)
def get_resolution_time_metrics(
    start_date: Optional[str] = Query(None, description="Start date in YYYY-MM-DD format"),
    end_date: Optional[str] = Query(None, description="End date in YYYY-MM-DD format"),
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Get ticket resolution time metrics for closed tickets.
    Optionally filter by date range.
    Role-based: Supervisors/Managers see only their department's data, Admins see all
    """
    # Parse dates if provided
    start_dt = None
    end_dt = None
    
    if start_date:
        try:
            start_dt = datetime.strptime(start_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    if end_date:
        try:
            end_dt = datetime.strptime(end_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
    
    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_resolution_time_metrics(
        db, start_dt, end_dt, department_ids=department_ids, **pb
    )

@router.get("/resolution-time/agents")
def get_agent_resolution_time_metrics(
    start_date: Optional[str] = Query(None, description="Start date in YYYY-MM-DD format"),
    end_date: Optional[str] = Query(None, description="End date in YYYY-MM-DD format"),
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Get agent-wise resolution time metrics for closed tickets.
    Optionally filter by date range.
    Role-based: Supervisors/Managers see only their department's agents, Admins see all agents
    """
    # Parse dates if provided
    start_dt = None
    end_dt = None
    
    if start_date:
        try:
            start_dt = datetime.strptime(start_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    if end_date:
        try:
            end_dt = datetime.strptime(end_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
    
    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_agent_resolution_time_metrics(
        db, start_dt, end_dt, department_ids=department_ids, **pb
    )

@router.get("/open-ticket-ageing", response_model=OpenTicketAgeingMetrics)
def get_open_ticket_ageing_metrics(
    start_date: Optional[str] = Query(None, description="Start date in YYYY-MM-DD format"),
    end_date: Optional[str] = Query(None, description="End date in YYYY-MM-DD format"),
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Get open ticket ageing metrics (0-24h, 24-48h, 48+h).
    Optionally filter by date range.
    Role-based: Supervisors/Managers see only their department's data, Admins see all
    """
    # Parse dates if provided
    start_dt = None
    end_dt = None
    
    if start_date:
        try:
            start_dt = datetime.strptime(start_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    if end_date:
        try:
            end_dt = datetime.strptime(end_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
    
    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_open_ticket_ageing_metrics(
        db, start_dt, end_dt, department_ids=department_ids, **pb
    )

@router.get("/open-ticket-ageing/agents")
def get_agent_open_ticket_ageing_metrics(
    start_date: Optional[str] = Query(None, description="Start date in YYYY-MM-DD format"),
    end_date: Optional[str] = Query(None, description="End date in YYYY-MM-DD format"),
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Get agent-wise open ticket ageing metrics.
    Optionally filter by date range.
    Role-based: Supervisors/Managers see only their department's agents, Admins see all agents
    """
    # Parse dates if provided
    start_dt = None
    end_dt = None
    
    if start_date:
        try:
            start_dt = datetime.strptime(start_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    if end_date:
        try:
            end_dt = datetime.strptime(end_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
    
    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_agent_open_ticket_ageing_metrics(
        db, start_dt, end_dt, department_ids=department_ids, **pb
    )

@router.get("/priority-metrics", response_model=PriorityMetrics)
def get_priority_metrics(
    start_date: Optional[str] = Query(None, description="Start date in YYYY-MM-DD format"),
    end_date: Optional[str] = Query(None, description="End date in YYYY-MM-DD format"),
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Get overall priority metrics for tickets
    Only for internal users (agents, managers, supervisors, admin)
    Filtered by department for managers/supervisors
    """
    # Check if user is internal
    allowed_roles = ['agent', 'department-manager', 'general-manager', 'watcher', 'admin']
    if current_user.role.name not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Only authorized enterprise users can view priority metrics"
        )
    
    # Validate date formats
    if start_date:
        try:
            datetime.strptime(start_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    if end_date:
        try:
            datetime.strptime(end_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
    
    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_priority_metrics(
        db, start_date, end_date, department_ids=department_ids, **pb
    )

@router.get("/priority-metrics/agents", response_model=List[AgentPriorityMetrics])
def get_agent_priority_metrics(
    start_date: Optional[str] = Query(None, description="Start date in YYYY-MM-DD format"),
    end_date: Optional[str] = Query(None, description="End date in YYYY-MM-DD format"),
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user)
):
    """
    Get agent-wise priority metrics
    Only for internal users (agents, managers, supervisors, admin)
    Filtered by department for managers/supervisors
    """
    # Check if user is internal
    allowed_roles = ['agent', 'department-manager', 'general-manager', 'watcher', 'admin']
    if current_user.role.name not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Only authorized enterprise users can view priority metrics"
        )
    
    # Validate date formats
    if start_date:
        try:
            datetime.strptime(start_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    if end_date:
        try:
            datetime.strptime(end_date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD")
    
    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_agent_priority_metrics(
        db, start_date, end_date, department_ids=department_ids, **pb
    )


@router.get("/closure-sla", response_model=ClosureSlaMetrics)
def get_closure_sla_metrics(
    program_id: Optional[int] = Query(None, description="Filter by ticket creator's program"),
    batch_id: Optional[int] = Query(None, description="Filter by ticket creator's batch"),
    db: Session = Depends(get_db),
    current_user: UserSchema = Depends(get_current_user),
):
    """
    Closure / resolution SLA health for active tickets (open + in-progress).
    72h scheme for standard categories; 120h scheme for Academic Affairs (TAT >= 120h).
    """
    allowed_roles = ['department-manager', 'general-manager', 'watcher', 'admin']
    if current_user.role.name not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Only managers, GMs, watchers, and admins can view closure SLA metrics",
        )

    department_ids = _resolve_department_ids(db, current_user)
    pb = _program_batch_kwargs(program_id, batch_id)
    return dashboard_repository.get_closure_sla_metrics(
        db, department_ids=department_ids, **pb
    )
