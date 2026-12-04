from sqlalchemy import Column, Integer, String, Text, ForeignKey, Boolean, DateTime, JSON
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.db.base import Base
from datetime import datetime, timezone

class Ticket(Base):
    __tablename__ = 'tickets'
    
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String, index=True, nullable=False)
    description = Column(String, nullable=False)
    attachments = Column(JSON, nullable=True, default=list)
    created_by = Column(Integer, ForeignKey('users.id'), nullable=True)
    assigned_to = Column(Integer, ForeignKey('users.id'), nullable=True)
    closed_by = Column(Integer, ForeignKey('users.id'), nullable=True)
    department_id = Column(Integer, ForeignKey('departments.id'), nullable=True)
    team_id = Column(Integer, ForeignKey('teams.id'), nullable=True)
    category_id = Column(Integer, ForeignKey('categories.id'), nullable=True)
    status_id = Column(Integer, ForeignKey('ticket_statuses.id'), nullable=False, default=1)
    priority = Column(String(20), default='low')
    routing_stage = Column(String(30), nullable=False, default='initial_triage', index=True)
    source_email_account_id = Column(Integer, ForeignKey('support_email_accounts.id', ondelete='SET NULL'), nullable=True)
    sender_email = Column(String(255), nullable=True, index=True)
    sender_name = Column(String(255), nullable=True)
    email_message_id = Column(String(512), nullable=True, index=True)
    email_conversation_id = Column(String(512), nullable=True, index=True)
    email_references = Column(Text, nullable=True)
    email_received_at = Column(DateTime(timezone=True), nullable=True)
    is_delayed = Column(Boolean, default=False)
    sla_breach_notified_at = Column(DateTime(timezone=True), nullable=True)
    is_archived = Column(Boolean, default=False, nullable=False)
    
    ai_predicted_priority = Column(String(20), nullable=True)
    ai_sentiment = Column(String(30), nullable=True)

    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    closed_at = Column(DateTime(timezone=True), nullable=True)
    archived_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    status = relationship("Status", back_populates="tickets")
    department = relationship("Department", back_populates="tickets")
    team = relationship("Team", back_populates="tickets")
    category = relationship("Category", back_populates="tickets")
    threads = relationship("Thread", back_populates="ticket", cascade="all, delete-orphan")
    creator = relationship("User", foreign_keys=[created_by], back_populates="created_tickets")
    assignee = relationship("User", foreign_keys=[assigned_to], back_populates="assigned_tickets")
    closer = relationship("User", foreign_keys=[closed_by], back_populates="closed_tickets")
    
    def __repr__(self):
        return f"<Ticket(id={self.id}, title={self.title})>"
