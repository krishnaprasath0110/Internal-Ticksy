from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List, Dict

from app.db.session import get_db
from app.core.auth import get_current_user, is_global_viewer, is_dept_manager
from app.db.models.user import User
from app.db.models.ticket import Ticket
from app.db.models.notification import Notification

router = APIRouter()


def _can_view_ticket(ticket: Ticket, user: User) -> bool:
    if not ticket:
        return False
    if is_global_viewer(user):
        return True
    if is_dept_manager(user):
        return bool(user.department_id and ticket.department_id == user.department_id)
    if ticket.created_by == user.id or ticket.assigned_to == user.id:
        return True
    if user.department_id and ticket.department_id == user.department_id:
        return True
    if getattr(user, "is_initial_agent", False) and ticket.routing_stage == "initial_triage":
        return True
    return False


@router.get("/", response_model=List[Dict])
def get_my_notifications(
    unread_only: bool = False,
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        query = query.filter(Notification.is_read == False)
    rows = query.order_by(Notification.created_at.desc()).limit(limit * 3).all()

    ticket_ids = {n.ticket_id for n in rows if n.ticket_id is not None}
    tickets_by_id = (
        {t.id: t for t in db.query(Ticket).filter(Ticket.id.in_(ticket_ids)).all()}
        if ticket_ids
        else {}
    )

    visible = []
    for n in rows:
        if n.ticket_id is not None and not _can_view_ticket(tickets_by_id.get(n.ticket_id), current_user):
            continue
        visible.append({
            "id": n.id,
            "ticket_id": n.ticket_id,
            "title": n.title,
            "message": n.message,
            "is_read": n.is_read,
            "created_at": n.created_at,
        })
        if len(visible) >= limit:
            break
    return visible


@router.put("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    notif = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    notif.is_read = True
    db.commit()
    return {"message": "Notification marked as read"}


@router.put("/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).update({"is_read": True})
    db.commit()
    return {"message": "All notifications marked as read"}
