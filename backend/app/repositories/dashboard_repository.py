from sqlalchemy.orm import Session
from sqlalchemy import func, case, and_, or_
from typing import List, Optional, Dict
from datetime import datetime, timezone

from app.db.models.ticket import Ticket
from app.db.models.status import Status
from app.db.models.department import Department
from app.db.models.category import Category
from app.db.models.user import User
from app.db.models.role import Role
from app.repositories import settings_repository


def _apply_scope(
    query,
    department_ids: Optional[List[int]] = None,
    agent_id: Optional[int] = None,
    user_id: Optional[int] = None,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    db: Session = None,
):
    if department_ids is not None:
        if len(department_ids) == 0:
            query = query.filter(Ticket.id == -1)
        else:
            query = query.filter(Ticket.department_id.in_(department_ids))
    elif agent_id is not None and db is not None:
        agent = db.query(User).filter(User.id == agent_id).first()
        if agent and agent.department_id:
            query = query.filter(
                or_(Ticket.department_id == agent.department_id, Ticket.assigned_to == agent_id)
            )
        else:
            query = query.filter(Ticket.assigned_to == agent_id)
    elif user_id is not None:
        query = query.filter(or_(Ticket.created_by == user_id, Ticket.assigned_to == user_id))

    if start_dt:
        query = query.filter(Ticket.created_at >= start_dt)
    if end_dt:
        query = query.filter(Ticket.created_at <= end_dt)

    query = query.filter(Ticket.is_archived == False)
    return query


def get_dashboard_ticket_counts(
    db: Session,
    department_ids: Optional[List[int]] = None,
    agent_id: Optional[int] = None,
    user_id: Optional[int] = None,
    **kwargs,
) -> Dict:
    q = db.query(
        func.count(Ticket.id).label("total"),
        func.coalesce(func.sum(case((func.lower(Status.name) == "open", 1), else_=0)), 0).label("open"),
        func.coalesce(func.sum(case((func.lower(Status.name).in_(["in-progress", "in progress"]), 1), else_=0)), 0).label("in_progress"),
        func.coalesce(func.sum(case((func.lower(Status.name) == "resolved", 1), else_=0)), 0).label("resolved"),
        func.coalesce(func.sum(case((func.lower(Status.name) == "closed", 1), else_=0)), 0).label("closed"),
        func.coalesce(func.sum(case((func.lower(Status.name) == "not-applicable", 1), else_=0)), 0).label("not_applicable"),
        func.coalesce(func.sum(case((Ticket.is_delayed == True, 1), else_=0)), 0).label("delayed"),
        func.coalesce(func.sum(case((and_(Ticket.is_delayed == True, func.lower(Status.name) == "open"), 1), else_=0)), 0).label("delayed_open"),
        func.coalesce(func.sum(case((and_(Ticket.is_delayed == True, func.lower(Status.name).in_(["in-progress", "in progress"])), 1), else_=0)), 0).label("delayed_in_progress"),
        func.coalesce(func.sum(case((and_(Ticket.is_delayed == True, func.lower(Status.name).in_(["closed", "resolved"])), 1), else_=0)), 0).label("delayed_closed"),
    ).join(Status, Ticket.status_id == Status.id).filter(Ticket.is_archived == False)

    q = _apply_scope(q, department_ids=department_ids, agent_id=agent_id, user_id=user_id, db=db)
    row = q.one()
    return {
        "total": int(row.total or 0),
        "open": int(row.open or 0),
        "in_progress": int(row.in_progress or 0),
        "resolved": int(row.resolved or 0),
        "closed": int(row.closed or 0),
        "not_applicable": int(row.not_applicable or 0),
        "delayed": int(row.delayed or 0),
        "delayed_open": int(row.delayed_open or 0),
        "delayed_in_progress": int(row.delayed_in_progress or 0),
        "delayed_closed": int(row.delayed_closed or 0),
    }


def get_ticket_metrics(db: Session) -> Dict:
    counts = get_dashboard_ticket_counts(db)
    return {
        "total": counts["total"],
        "open": counts["open"] + counts["in_progress"],
        "closed": counts["closed"],
        "not_applicable": counts["not_applicable"],
    }


def get_department_metrics(db: Session) -> List[Dict]:
    rows = (
        db.query(
            Department.id.label("department_id"),
            Department.name.label("department_name"),
            func.count(Ticket.id).label("total"),
            func.coalesce(func.sum(case((func.lower(Status.name).in_(["open", "in-progress", "in progress"]), 1), else_=0)), 0).label("open"),
            func.coalesce(func.sum(case((func.lower(Status.name).in_(["closed", "resolved"]), 1), else_=0)), 0).label("closed"),
            func.coalesce(func.sum(case((func.lower(Status.name) == "not-applicable", 1), else_=0)), 0).label("not_applicable"),
        )
        .outerjoin(Ticket, Ticket.department_id == Department.id)
        .outerjoin(Status, Ticket.status_id == Status.id)
        .group_by(Department.id, Department.name)
        .order_by(Department.name.asc())
        .all()
    )
    return [
        {
            "department_id": r.department_id,
            "department_name": r.department_name,
            "total": int(r.total or 0),
            "open": int(r.open or 0),
            "closed": int(r.closed or 0),
            "not_applicable": int(r.not_applicable or 0),
        }
        for r in rows
    ]


def get_category_metrics(db: Session) -> List[Dict]:
    rows = (
        db.query(
            Category.id.label("category_id"),
            Category.name.label("category_name"),
            Department.name.label("department_name"),
            func.count(Ticket.id).label("total"),
            func.coalesce(func.sum(case((func.lower(Status.name).in_(["open", "in-progress", "in progress"]), 1), else_=0)), 0).label("open"),
            func.coalesce(func.sum(case((func.lower(Status.name).in_(["closed", "resolved"]), 1), else_=0)), 0).label("closed"),
            func.coalesce(func.sum(case((func.lower(Status.name) == "not-applicable", 1), else_=0)), 0).label("not_applicable"),
        )
        .join(Department, Category.department_id == Department.id)
        .outerjoin(Ticket, Ticket.category_id == Category.id)
        .outerjoin(Status, Ticket.status_id == Status.id)
        .group_by(Category.id, Category.name, Department.name)
        .order_by(Category.name.asc())
        .all()
    )
    return [
        {
            "category_id": r.category_id,
            "category_name": r.category_name,
            "department_name": r.department_name,
            "total": int(r.total or 0),
            "open": int(r.open or 0),
            "closed": int(r.closed or 0),
            "not_applicable": int(r.not_applicable or 0),
        }
        for r in rows
    ]


def get_agent_metrics(db: Session, department_id: Optional[int] = None) -> List[Dict]:
    q = (
        db.query(
            User.id.label("agent_id"),
            User.name.label("agent_name"),
            func.coalesce(Department.name, "Initial Triage").label("department_name"),
            func.count(Ticket.id).label("total"),
            func.coalesce(func.sum(case((func.lower(Status.name).in_(["open", "in-progress", "in progress"]), 1), else_=0)), 0).label("open"),
            func.coalesce(func.sum(case((func.lower(Status.name).in_(["closed", "resolved"]), 1), else_=0)), 0).label("closed"),
            func.coalesce(func.sum(case((func.lower(Status.name) == "not-applicable", 1), else_=0)), 0).label("not_applicable"),
        )
        .outerjoin(Department, User.department_id == Department.id)
        .outerjoin(Ticket, Ticket.assigned_to == User.id)
        .outerjoin(Status, Ticket.status_id == Status.id)
        .filter(User.is_active == True)
    )
    if department_id is not None:
        q = q.filter(User.department_id == department_id)
    rows = (
        q.group_by(User.id, User.name, Department.name)
        .order_by(User.name.asc())
        .all()
    )
    return [
        {
            "agent_id": r.agent_id,
            "agent_name": r.agent_name,
            "department_name": r.department_name,
            "total": int(r.total or 0),
            "open": int(r.open or 0),
            "closed": int(r.closed or 0),
            "not_applicable": int(r.not_applicable or 0),
        }
        for r in rows
    ]


def get_resolution_time_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> Dict:
    hours_expr = func.greatest(0.0, func.extract("epoch", Ticket.closed_at - Ticket.created_at) / 3600.0)
    q = db.query(
        func.count(Ticket.id).label("total_closed"),
        func.coalesce(func.sum(case((hours_expr <= 8, 1), else_=0)), 0).label("w8"),
        func.coalesce(func.sum(case((and_(hours_expr > 8, hours_expr <= 24), 1), else_=0)), 0).label("w24"),
        func.coalesce(func.sum(case((and_(hours_expr > 24, hours_expr <= 48), 1), else_=0)), 0).label("w48"),
        func.coalesce(func.sum(case((hours_expr > 48, 1), else_=0)), 0).label("b48"),
        func.coalesce(func.avg(hours_expr), 0.0).label("avg_hours"),
    ).filter(Ticket.closed_at.isnot(None))
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    row = q.one()
    total_closed = int(row.total_closed or 0)
    return {
        "within_8_hours": int(row.w8 or 0),
        "within_24_hours": int(row.w24 or 0),
        "within_48_hours": int(row.w48 or 0),
        "beyond_48_hours": int(row.b48 or 0),
        "total_closed": total_closed,
        "average_resolution_hours": round(float(row.avg_hours or 0.0), 2) if total_closed else 0.0,
    }


def get_agent_resolution_time_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> List[Dict]:
    hours_expr = func.greatest(0.0, func.extract("epoch", Ticket.closed_at - Ticket.created_at) / 3600.0)
    q = (
        db.query(
            User.id.label("agent_id"),
            User.name.label("agent_name"),
            func.count(Ticket.id).label("total_closed"),
            func.coalesce(func.sum(case((hours_expr <= 8, 1), else_=0)), 0).label("w8"),
            func.coalesce(func.sum(case((and_(hours_expr > 8, hours_expr <= 24), 1), else_=0)), 0).label("w24"),
            func.coalesce(func.sum(case((and_(hours_expr > 24, hours_expr <= 48), 1), else_=0)), 0).label("w48"),
            func.coalesce(func.sum(case((hours_expr > 48, 1), else_=0)), 0).label("b48"),
            func.coalesce(func.avg(hours_expr), 0.0).label("avg_hours"),
        )
        .join(User, Ticket.assigned_to == User.id)
        .filter(Ticket.closed_at.isnot(None), Ticket.assigned_to.isnot(None))
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    rows = q.group_by(User.id, User.name).all()
    return [
        {
            "agent_id": r.agent_id,
            "agent_name": r.agent_name,
            "within_8_hours": int(r.w8 or 0),
            "within_24_hours": int(r.w24 or 0),
            "within_48_hours": int(r.w48 or 0),
            "beyond_48_hours": int(r.b48 or 0),
            "total_closed": int(r.total_closed or 0),
            "average_resolution_hours": round(float(r.avg_hours or 0.0), 2) if r.total_closed else 0.0,
        }
        for r in rows
    ]


def get_open_ticket_ageing_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> Dict:
    cfg = settings_repository.get_settings(db)
    low_max = cfg.frt_low_max_hours
    med_max = cfg.frt_medium_max_hours
    high_max = cfg.frt_high_max_hours

    now = datetime.now(timezone.utc)
    age_hours_expr = func.greatest(0.0, func.extract("epoch", now - Ticket.created_at) / 3600.0)
    q = (
        db.query(
            func.count(Ticket.id).label("total_active"),
            func.coalesce(func.sum(case((func.lower(Status.name) == "open", 1), else_=0)), 0).label("open_cnt"),
            func.coalesce(func.sum(case((func.lower(Status.name) != "open", 1), else_=0)), 0).label("in_prog_cnt"),
            func.coalesce(func.sum(case((age_hours_expr <= low_max, 1), else_=0)), 0).label("low"),
            func.coalesce(func.sum(case((and_(age_hours_expr > low_max, age_hours_expr <= med_max), 1), else_=0)), 0).label("med"),
            func.coalesce(func.sum(case((and_(age_hours_expr > med_max, age_hours_expr <= high_max), 1), else_=0)), 0).label("high"),
            func.coalesce(func.sum(case((age_hours_expr > high_max, 1), else_=0)), 0).label("breached"),
        )
        .join(Status, Ticket.status_id == Status.id)
        .filter(func.lower(Status.name).in_(["open", "in-progress", "in progress"]))
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    row = q.one()

    return {
        "open": int(row.open_cnt or 0),
        "in_progress": int(row.in_prog_cnt or 0),
        "total_active": int(row.total_active or 0),
        "frt_low": int(row.low or 0),
        "frt_medium": int(row.med or 0),
        "frt_high": int(row.high or 0),
        "frt_breached": int(row.breached or 0),
        "average_response_hours": 0.0,
        "thresholds": {
            "low_max": low_max,
            "medium_max": med_max,
            "high_max": high_max,
        },
    }


def get_agent_open_ticket_ageing_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> List[Dict]:
    q = (
        db.query(
            User.id.label("agent_id"),
            User.name.label("agent_name"),
            Department.name.label("dept_name"),
            func.coalesce(func.sum(case((func.lower(Status.name) == "open", 1), else_=0)), 0).label("open"),
            func.coalesce(
                func.sum(case((func.lower(Status.name).in_(["in-progress", "in progress"]), 1), else_=0)),
                0,
            ).label("in_progress"),
        )
        .outerjoin(Department, User.department_id == Department.id)
        .join(Ticket, Ticket.assigned_to == User.id)
        .join(Status, Ticket.status_id == Status.id)
        .filter(func.lower(Status.name).in_(["open", "in-progress", "in progress"]))
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    rows = q.group_by(User.id, User.name, Department.name).all()
    result = []
    for r in rows:
        open_cnt = int(r.open or 0)
        in_prog_cnt = int(r.in_progress or 0)
        result.append(
            {
                "agent_id": r.agent_id,
                "agent_name": r.agent_name,
                "departments": [r.dept_name] if r.dept_name else [],
                "open": open_cnt,
                "in_progress": in_prog_cnt,
                "total_active": open_cnt + in_prog_cnt,
            }
        )
    result.sort(key=lambda x: x["total_active"], reverse=True)
    return result


def get_priority_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> Dict:
    q = db.query(
        func.coalesce(func.sum(case((func.lower(Ticket.priority).in_(["high", "urgent"]), 1), else_=0)), 0).label("high"),
        func.coalesce(func.sum(case((func.lower(Ticket.priority) == "medium", 1), else_=0)), 0).label("medium"),
        func.coalesce(func.sum(case((func.lower(Ticket.priority) == "low", 1), else_=0)), 0).label("low"),
        func.count(Ticket.id).label("total"),
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    row = q.one()
    return {
        "high": int(row.high or 0),
        "medium": int(row.medium or 0),
        "low": int(row.low or 0),
        "total": int(row.total or 0),
    }


def get_agent_priority_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> List[Dict]:
    q = (
        db.query(
            User.id.label("agent_id"),
            User.name.label("agent_name"),
            Department.name.label("dept_name"),
            func.coalesce(func.sum(case((func.lower(Ticket.priority).in_(["high", "urgent"]), 1), else_=0)), 0).label("high"),
            func.coalesce(func.sum(case((func.lower(Ticket.priority) == "medium", 1), else_=0)), 0).label("medium"),
            func.coalesce(func.sum(case((func.lower(Ticket.priority) == "low", 1), else_=0)), 0).label("low"),
            func.count(Ticket.id).label("total"),
        )
        .outerjoin(Department, User.department_id == Department.id)
        .join(Ticket, Ticket.assigned_to == User.id)
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    rows = q.group_by(User.id, User.name, Department.name).all()
    return [
        {
            "agent_id": r.agent_id,
            "agent_name": r.agent_name,
            "departments": [r.dept_name] if r.dept_name else [],
            "high": int(r.high or 0),
            "medium": int(r.medium or 0),
            "low": int(r.low or 0),
            "total": int(r.total or 0),
        }
        for r in rows
    ]


def get_closure_sla_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> Dict:
    cfg = settings_repository.get_settings(db)
    low_max = cfg.sla_low_max_hours
    med_max = cfg.sla_medium_max_hours
    high_max = cfg.sla_high_max_hours

    now = datetime.now(timezone.utc)
    age_hours_expr = func.greatest(0.0, func.extract("epoch", now - Ticket.created_at) / 3600.0)
    q = (
        db.query(
            func.count(Ticket.id).label("total"),
            func.coalesce(func.sum(case((age_hours_expr <= low_max, 1), else_=0)), 0).label("low"),
            func.coalesce(func.sum(case((and_(age_hours_expr > low_max, age_hours_expr <= med_max), 1), else_=0)), 0).label("med"),
            func.coalesce(func.sum(case((and_(age_hours_expr > med_max, age_hours_expr <= high_max), 1), else_=0)), 0).label("high"),
            func.coalesce(func.sum(case((age_hours_expr > high_max, 1), else_=0)), 0).label("breached"),
        )
        .join(Status, Ticket.status_id == Status.id)
        .filter(func.lower(Status.name).in_(["open", "in-progress", "in progress"]))
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    row = q.one()

    sla_bucket = {
        "low": int(row.low or 0),
        "medium": int(row.med or 0),
        "high": int(row.high or 0),
        "breached": int(row.breached or 0),
        "total": int(row.total or 0),
    }
    return {
        "resolution_72h": sla_bucket,
        "academic_affairs_120h": {"low": 0, "medium": 0, "high": 0, "breached": 0, "total": 0},
        "thresholds": {
            "low_max": low_max,
            "medium_max": med_max,
            "high_max": high_max,
        },
    }
