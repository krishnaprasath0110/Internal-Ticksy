from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.core.auth import require_admin
from app.db.session import get_db
from app.db.models.support_email_account import SupportEmailAccount
from app.services.email_service import email_service

router = APIRouter()


class SupportEmailCreate(BaseModel):
    email_address: str = Field(..., min_length=3, max_length=255)
    display_name: Optional[str] = None
    imap_host: str = Field(..., min_length=2, max_length=255)
    imap_port: int = Field(default=993, ge=1, le=65535)
    imap_username: str = Field(..., min_length=1, max_length=255)
    imap_password: str = Field(..., min_length=1, max_length=512)
    use_ssl: bool = True
    is_active: bool = True


class SupportEmailUpdate(BaseModel):
    email_address: Optional[str] = Field(None, min_length=3, max_length=255)
    display_name: Optional[str] = None
    imap_host: Optional[str] = Field(None, min_length=2, max_length=255)
    imap_port: Optional[int] = Field(None, ge=1, le=65535)
    imap_username: Optional[str] = Field(None, min_length=1, max_length=255)
    imap_password: Optional[str] = Field(None, min_length=1, max_length=512)
    use_ssl: Optional[bool] = None
    is_active: Optional[bool] = None


def _serialize(row: SupportEmailAccount) -> dict:
    return {
        "id": row.id,
        "email_address": row.email_address,
        "display_name": row.display_name,
        "imap_host": row.imap_host,
        "imap_port": row.imap_port,
        "imap_username": row.imap_username,
        "has_password": bool(row.imap_password),
        "use_ssl": row.use_ssl,
        "is_active": row.is_active,
        "last_checked_at": row.last_checked_at,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


@router.get("/", response_model=List[dict])
def list_support_emails(
    db: Session = Depends(get_db),
    current_admin=Depends(require_admin),
):
    rows = db.query(SupportEmailAccount).order_by(SupportEmailAccount.id.asc()).all()
    return [_serialize(r) for r in rows]


@router.post("/", response_model=dict, status_code=status.HTTP_201_CREATED)
def create_support_email(
    payload: SupportEmailCreate,
    db: Session = Depends(get_db),
    current_admin=Depends(require_admin),
):
    email_norm = payload.email_address.strip().lower()
    existing = (
        db.query(SupportEmailAccount)
        .filter(SupportEmailAccount.email_address == email_norm)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Support email address already configured",
        )
    row = SupportEmailAccount(
        email_address=email_norm,
        display_name=payload.display_name,
        imap_host=payload.imap_host.strip(),
        imap_port=payload.imap_port,
        imap_username=payload.imap_username.strip(),
        imap_password=payload.imap_password,
        use_ssl=payload.use_ssl,
        is_active=payload.is_active,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.put("/{account_id}", response_model=dict)
def update_support_email(
    account_id: int,
    payload: SupportEmailUpdate,
    db: Session = Depends(get_db),
    current_admin=Depends(require_admin),
):
    row = db.query(SupportEmailAccount).filter(SupportEmailAccount.id == account_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Support email account not found")
    updates = payload.model_dump(exclude_unset=True)
    if "email_address" in updates and updates["email_address"]:
        updates["email_address"] = updates["email_address"].strip().lower()
    for field, val in updates.items():
        setattr(row, field, val)
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_support_email(
    account_id: int,
    db: Session = Depends(get_db),
    current_admin=Depends(require_admin),
):
    row = db.query(SupportEmailAccount).filter(SupportEmailAccount.id == account_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Support email account not found")
    db.delete(row)
    db.commit()
    return None


@router.post("/poll-now")
async def poll_support_emails_now(
    background_tasks: BackgroundTasks,
    current_admin=Depends(require_admin),
):
    summary = await email_service.process_email_replies(background_tasks)
    return summary or {"status": "completed"}
