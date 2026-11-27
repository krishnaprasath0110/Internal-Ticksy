from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, DateTime, func, UniqueConstraint
from sqlalchemy.orm import relationship
from app.db.base import Base


class Team(Base):
    """Sub-team / Course vertical scoped under a Department (e.g. Sales -> GenAI, Data Science)."""
    __tablename__ = "teams"
    __table_args__ = (
        UniqueConstraint("department_id", "name", name="uq_teams_dept_name"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(120), nullable=False)
    description = Column(String, nullable=True)
    department_id = Column(Integer, ForeignKey("departments.id", ondelete="CASCADE"), nullable=False, index=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    department = relationship("Department", back_populates="teams")
    employees = relationship("User", back_populates="team")
    tickets = relationship("Ticket", back_populates="team")

    def __repr__(self):
        return f"<Team(id={self.id}, name={self.name}, dept={self.department_id})>"
