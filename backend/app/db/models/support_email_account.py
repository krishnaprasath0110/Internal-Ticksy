from sqlalchemy import Column, Integer, String, Boolean, DateTime, func
from app.db.base import Base


class SupportEmailAccount(Base):
    """Configured company support inbox polled via IMAP for inbound complaint tickets."""
    __tablename__ = "support_email_accounts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email_address = Column(String(255), nullable=False, unique=True, index=True)
    display_name = Column(String(255), nullable=True)
    imap_host = Column(String(255), nullable=False)
    imap_port = Column(Integer, nullable=False, default=993)
    imap_username = Column(String(255), nullable=False)
    imap_password = Column(String(512), nullable=False)
    use_ssl = Column(Boolean, nullable=False, default=True)
    is_active = Column(Boolean, nullable=False, default=True)
    last_checked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<SupportEmailAccount(id={self.id}, email={self.email_address})>"
