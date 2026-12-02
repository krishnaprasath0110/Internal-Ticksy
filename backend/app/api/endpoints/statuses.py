from fastapi import APIRouter, Depends
from app.db.session import get_db
from app.core.auth import get_current_user
from app.repositories import status_repository
from app.schemas.status_schema import StatusResponse
from sqlalchemy.orm import Session

router = APIRouter()

@router.get("/", response_model=list[StatusResponse])
def get_all_ticket_statuses(
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user),
):
    """
    Get all available ticket statuses (authenticated).
    """
    return status_repository.get_all_statuses(db)
