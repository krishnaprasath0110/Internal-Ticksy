from sqlalchemy import Column, Integer, Text, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.db.base import Base


class UserTransferHistory(Base):
    """Audit log of Admin-authorized agent department and course/program transfers."""
    __tablename__ = "user_transfer_history"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    old_department_id = Column(Integer, ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    new_department_id = Column(Integer, ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    old_team_id = Column(Integer, ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    new_team_id = Column(Integer, ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    reassigned_ticket_count = Column(Integer, nullable=False, default=0)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    actor = relationship("User", foreign_keys=[actor_id])
