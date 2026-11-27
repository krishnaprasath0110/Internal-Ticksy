from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, DateTime, func
from app.db.base import Base
from sqlalchemy.orm import relationship

class User(Base):
    __tablename__ = 'users'
    
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password = Column(String, nullable=False)
    role_id = Column(Integer, ForeignKey('roles.id'), nullable=False)
    department_id = Column(Integer, ForeignKey('departments.id'), nullable=True)
    team_id = Column(Integer, ForeignKey('teams.id'), nullable=True)
    is_active = Column(Boolean, default=True)
    is_initial_agent = Column(Boolean, default=False, nullable=False)
    is_delegated_admin = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    # Relationships
    role = relationship("Role", back_populates="users")
    department = relationship("Department", back_populates="users")
    team = relationship("Team", back_populates="employees")
    
    # Ticket relationships
    created_tickets = relationship("Ticket", back_populates="creator", foreign_keys="Ticket.created_by")
    assigned_tickets = relationship("Ticket", back_populates="assignee", foreign_keys="Ticket.assigned_to")
    closed_tickets = relationship("Ticket", back_populates="closer", foreign_keys="Ticket.closed_by")
    
    # Thread relationship
    threads = relationship("Thread", back_populates="user", cascade="all, delete-orphan")
    
    def __repr__(self):
        return f"<User(id={self.id}, name={self.name}, email={self.email})>"
