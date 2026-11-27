"""
Import all active models here to ensure proper loading order.
"""
from app.db.base import Base

from app.db.models.role import Role
from app.db.models.status import Status
from app.db.models.department import Department
from app.db.models.team import Team
from app.db.models.category import Category
from app.db.models.user import User
from app.db.models.ticket import Ticket
from app.db.models.thread import Thread
from app.db.models.ticket_activity import TicketActivity
from app.db.models.notification import Notification
from app.db.models.canned_response import CannedResponse
from app.db.models.system_setting import SystemSetting
from app.db.models.support_email_account import SupportEmailAccount
from app.db.models.user_transfer_history import UserTransferHistory
from app.db.models.ai_readiness import (
    TicketEmbedding,
    KnowledgeDocument,
    KnowledgeDocumentChunk,
    KnowledgeEmbedding,
)
