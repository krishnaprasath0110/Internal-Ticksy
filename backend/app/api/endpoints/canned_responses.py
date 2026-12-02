from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import List, Optional, Dict

from app.db.session import get_db
from app.core.auth import get_current_user, is_global_viewer
from app.db.models.user import User
from app.db.models.canned_response import CannedResponse

router = APIRouter()


class CannedResponseCreate(BaseModel):
    title: str
    content: str
    department_id: Optional[int] = None


@router.get("/", response_model=List[Dict])
def list_canned_responses(
    department_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(CannedResponse)
    if is_global_viewer(current_user):
        if department_id:
            query = query.filter(
                (CannedResponse.department_id == department_id) | (CannedResponse.department_id.is_(None))
            )
    else:
        if department_id and current_user.department_id and department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view canned responses for another department",
            )
        if current_user.department_id:
            query = query.filter(
                (CannedResponse.department_id == current_user.department_id) | (CannedResponse.department_id.is_(None))
            )
        else:
            query = query.filter(CannedResponse.department_id.is_(None))
    rows = query.order_by(CannedResponse.title.asc()).all()
    return [
        {
            "id": r.id,
            "department_id": r.department_id,
            "created_by": r.created_by,
            "title": r.title,
            "content": r.content,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_canned_response(
    payload: CannedResponseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role.name not in ("admin", "department-manager", "department-supervisor", "agent"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to create templates")
    dept_id = payload.department_id if current_user.role.name == "admin" else current_user.department_id
    row = CannedResponse(
        title=payload.title.strip(),
        content=payload.content.strip(),
        department_id=dept_id,
        created_by=current_user.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "department_id": row.department_id,
        "created_by": row.created_by,
        "title": row.title,
        "content": row.content,
        "created_at": row.created_at,
    }


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_canned_response(
    template_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    row = db.query(CannedResponse).filter(CannedResponse.id == template_id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    if current_user.role.name != "admin" and row.created_by != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this template")
    db.delete(row)
    db.commit()
    return None
