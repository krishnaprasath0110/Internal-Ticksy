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
        func.coalesce(func.sum(case((func.lower(Status.name).in_(["closed", "resolved"]), 1), else_=0)), 0).label("closed"),
        func.coalesce(func.sum(case((func.lower(Status.name) == "not-applicable", 1), else_=0)), 0).label("not_applicable"),
        func.coalesce(func.sum(case((Ticket.is_delayed == True, 1), else_=0)), 0).label("delayed"),
        func.coalesce(func.sum(case((and_(Ticket.is_delayed == True, func.lower(Status.name) == "open"), 1), else_=0)), 0).label("delayed_open"),
        func.coalesce(func.sum(case((and_(Ticket.is_delayed == True, func.lower(Status.name).in_(["in-progress", "in progress"])), 1), else_=0)), 0).label("delayed_in_progress"),
        func.coalesce(func.sum(case((and_(Ticket.is_delayed == True, func.lower(Status.name).in_(["closed", "resolved"])), 1), else_=0)), 0).label("delayed_closed"),
    ).join(Status, Ticket.status_id == Status.id)

    q = _apply_scope(q, department_ids=department_ids, agent_id=agent_id, user_id=user_id, db=db)
    row = q.one()
    return {
        "total": int(row.total or 0),
        "open": int(row.open or 0),
        "in_progress": int(row.in_progress or 0),
        "closed": int(row.closed or 0),
        "not_applicable": int(row.not_applicable or 0),
        "delayed": int(row.delayed or 0),
        "delayed_open": int(row.delayed_open or 0),
        "delayed_in_progress": int(row.delayed_in_progress or 0),
        "delayed_closed": int(row.delayed_closed or 0),
    }


async def get_ticket_metrics(db: Session) -> Dict:
    counts = get_dashboard_ticket_counts(db)
    return {
        "total": counts["total"],
        "open": counts["open"] + counts["in_progress"],
        "closed": counts["closed"],
        "not_applicable": counts["not_applicable"],
    }


async def get_department_metrics(db: Session) -> List[Dict]:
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


async def get_category_metrics(db: Session) -> List[Dict]:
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


async def get_agent_metrics(db: Session, department_id: Optional[int] = None) -> List[Dict]:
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


async def get_resolution_time_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> Dict:
    q = db.query(Ticket).filter(Ticket.closed_at.isnot(None))
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    closed_tickets = q.all()

    w8 = w24 = w48 = b48 = 0
    total_hours = 0.0
    for t in closed_tickets:
        hours = max(0.0, (t.closed_at - t.created_at).total_seconds() / 3600.0)
        total_hours += hours
        if hours <= 8:
            w8 += 1
        elif hours <= 24:
            w24 += 1
        elif hours <= 48:
            w48 += 1
        else:
            b48 += 1

    total_closed = len(closed_tickets)
    return {
        "within_8_hours": w8,
        "within_24_hours": w24,
        "within_48_hours": w48,
        "beyond_48_hours": b48,
        "total_closed": total_closed,
        "average_resolution_hours": round(total_hours / total_closed, 2) if total_closed else 0.0,
    }


async def get_agent_resolution_time_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> List[Dict]:
    q = db.query(Ticket).filter(Ticket.closed_at.isnot(None), Ticket.assigned_to.isnot(None))
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    tickets = q.all()

    by_agent: Dict[int, Dict] = {}
    for t in tickets:
        aid = t.assigned_to
        if aid not in by_agent:
            u = db.query(User).filter(User.id == aid).first()
            by_agent[aid] = {
                "agent_id": aid,
                "agent_name": u.name if u else f"User {aid}",
                "within_8_hours": 0,
                "within_24_hours": 0,
                "within_48_hours": 0,
                "beyond_48_hours": 0,
                "total_closed": 0,
                "_hours": 0.0,
            }
        hours = max(0.0, (t.closed_at - t.created_at).total_seconds() / 3600.0)
        entry = by_agent[aid]
        entry["total_closed"] += 1
        entry["_hours"] += hours
        if hours <= 8:
            entry["within_8_hours"] += 1
        elif hours <= 24:
            entry["within_24_hours"] += 1
        elif hours <= 48:
            entry["within_48_hours"] += 1
        else:
            entry["beyond_48_hours"] += 1

    res = []
    for entry in by_agent.values():
        hrs = entry.pop("_hours")
        entry["average_resolution_hours"] = round(hrs / entry["total_closed"], 2) if entry["total_closed"] else 0.0
        res.append(entry)
    return res


async def get_open_ticket_ageing_metrics(
    db: Session,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    department_ids: Optional[List[int]] = None,
    **kwargs,
) -> Dict:
    now = datetime.now(timezone.utc)
    q = (
        db.query(Ticket, Status.name)
        .join(Status, Ticket.status_id == Status.id)
        .filter(func.lower(Status.name).in_(["open", "in-progress", "in progress"]))
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    rows = q.all()

    cfg = settings_repository.get_settings(db)
    low_max = cfg.frt_low_max_hours
    med_max = cfg.frt_medium_max_hours
    high_max = cfg.frt_high_max_hours

    open_cnt = in_prog_cnt = low = med = high = breached = 0
    for t, st_name in rows:
        if st_name.lower() == "open":
            open_cnt += 1
        else:
            in_prog_cnt += 1
        age_hours = (now - t.created_at).total_seconds() / 3600.0
        if age_hours <= low_max:
            low += 1
        elif age_hours <= med_max:
            med += 1
        elif age_hours <= high_max:
            high += 1
        else:
            breached += 1

    return {
        "open": open_cnt,
        "in_progress": in_prog_cnt,
        "total_active": len(rows),
        "frt_low": low,
        "frt_medium": med,
        "frt_high": high,
        "frt_breached": breached,
        "average_response_hours": 0.0,
        "thresholds": {
            "low_max": low_max,
            "medium_max": med_max,
            "high_max": high_max,
        },
    }


async def get_agent_open_ticket_ageing_metrics(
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


async def get_closure_sla_metrics(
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
    q = (
        db.query(Ticket)
        .join(Status, Ticket.status_id == Status.id)
        .filter(func.lower(Status.name).in_(["open", "in-progress", "in progress"]))
    )
    q = _apply_scope(q, department_ids=department_ids, start_dt=start_dt, end_dt=end_dt, db=db)
    active_tickets = q.all()

    low = med = high = breached = 0
    for t in active_tickets:
        created = t.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        age_hours = max(0.0, (now - created).total_seconds() / 3600.0)
        if age_hours <= low_max:
            low += 1
        elif age_hours <= med_max:
            med += 1
        elif age_hours <= high_max:
            high += 1
        else:
            breached += 1

    sla_bucket = {
        "low": low,
        "medium": med,
        "high": high,
        "breached": breached,
        "total": len(active_tickets),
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
