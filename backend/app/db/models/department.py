from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, func
from sqlalchemy.orm import relationship
from app.db.base import Base

class Department(Base):
    __tablename__ = 'departments'
    
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, nullable=False, unique=True)
    code = Column(String, nullable=False, unique=True)
    description = Column(String, nullable=True)
    tat_hours = Column(Float, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    # Relationships
    users = relationship("User", back_populates="department")
    teams = relationship("Team", back_populates="department", cascade="all, delete-orphan")
    categories = relationship("Category", back_populates="department", cascade="all, delete-orphan")
    tickets = relationship("Ticket", back_populates="department")

    def __repr__(self):
        return f"<Department(id={self.id}, name={self.name}, code={self.code})>"
