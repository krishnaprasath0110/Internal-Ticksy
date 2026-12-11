from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
from fastapi import BackgroundTasks
from starlette.datastructures import Headers, UploadFile
from email.parser import Parser
from email.header import decode_header
from email.utils import parseaddr, parsedate_to_datetime
from io import BytesIO
import mimetypes
import os
import imaplib
import email
import base64
import html
import re
import logging
from typing import Optional, List, Dict, Any
from sqlalchemy import and_, or_, func, text
from sqlalchemy.exc import IntegrityError
from app.core.config import settings
from app.db.session import SessionLocal
from app.db.models.ticket import Ticket
from app.db.models.thread import Thread
from app.db.models.user import User
from app.db.models.role import Role
from app.db.models.department import Department
from app.db.models.status import Status
from app.db.models.ticket_activity import TicketActivity
from app.db.models.notification import Notification
from app.db.models.support_email_account import SupportEmailAccount
from app.services.s3_service import s3_service
from datetime import datetime, timedelta, timezone
from . import email_templates
import hashlib

logger = logging.getLogger(__name__)


def _notify_active_admins(db, ticket_id: int, title: str, message: str, exclude_user_ids: Optional[set] = None) -> None:
    excluded = {uid for uid in (exclude_user_ids or set()) if uid is not None}
    admin_users = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(User.is_active == True, func.lower(Role.name) == "admin")
        .all()
    )
    for adm in admin_users:
        if adm.id not in excluded:
            db.add(Notification(
                user_id=adm.id,
                ticket_id=ticket_id,
                title=title,
                message=message,
            ))

class EmailService:
    def __init__(self):
        self.config = {
            'MAIL_USERNAME': settings.SMTP_USER,
            'MAIL_PASSWORD': settings.SENDGRID_API_KEY,
            'MAIL_FROM': settings.EMAILS_FROM_EMAIL,
            'MAIL_PORT': settings.SMTP_PORT,
            'MAIL_SERVER': settings.SMTP_HOST,
            'MAIL_FROM_NAME': settings.EMAILS_FROM_NAME,
            'MAIL_STARTTLS': settings.SMTP_TLS,
            'MAIL_SSL_TLS': False,
            'USE_CREDENTIALS': True,
            'VALIDATE_CERTS': True
        }
        self.connection_config = ConnectionConfig(**self.config)
        self.fastmail = FastMail(self.connection_config)

    async def send_email(
        self, 
        subject: str, 
        recipients: List[str], 
        body: str, 
        references: Optional[List[str]] = None,
        in_reply_to: Optional[str] = None,
        html: bool = True,
        attachments: Optional[List[tuple]] = None,
    ):
        """Generic method to send emails with threading and optional attachment support"""
        try:
            # Only set References and In-Reply-To headers if provided
            headers = {}
            if references:
                headers["References"] = " ".join(references)
            if in_reply_to:
                headers["In-Reply-To"] = in_reply_to

            valid_attachments = [
                (fname, data, ctype or mimetypes.guess_type(fname)[0] or "application/octet-stream")
                for fname, data, ctype in (attachments or [])
                if fname and data
            ]
            
            if settings.SMTP_HOST == "smtp.sendgrid.net" and settings.SENDGRID_API_KEY:
                import httpx

                payload = {
                    "personalizations": [{"to": [{"email": r} for r in recipients]}],
                    "from": {"email": settings.EMAILS_FROM_EMAIL, "name": settings.EMAILS_FROM_NAME},
                    "subject": subject,
                    "content": [{"type": "text/html" if html else "text/plain", "value": body}],
                }
                if headers:
                    payload["headers"] = headers
                if valid_attachments:
                    payload["attachments"] = [
                        {
                            "content": base64.b64encode(data).decode("ascii"),
                            "type": ctype,
                            "filename": fname,
                            "disposition": "attachment",
                        }
                        for fname, data, ctype in valid_attachments
                    ]

                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(
                        "https://api.sendgrid.com/v3/mail/send",
                        headers={
                            "Authorization": f"Bearer {settings.SENDGRID_API_KEY}",
                            "Content-Type": "application/json",
                        },
                        json=payload,
                    )
                    resp.raise_for_status()
                logger.info(f"Email sent via SendGrid API to {recipients} with subject: {subject}")
                return True

            fm_attachments = [
                UploadFile(
                    filename=fname,
                    file=BytesIO(data),
                    headers=Headers({"content-type": ctype}),
                )
                for fname, data, ctype in valid_attachments
            ]
            message = MessageSchema(
                subject=subject,
                recipients=recipients,
                body=body,
                subtype="html" if html else "plain",
                headers=headers,
                attachments=fm_attachments,
            )
            
            await self.fastmail.send_message(message)
            logger.info(f"Email sent to {recipients} with subject: {subject}")
            return True
        except Exception:
            logger.exception("Failed to send email")
            return False
    
    async def send_ticket_creation_notification(
        self,
        background_tasks: BackgroundTasks,
        ticket_id: int,
        title: str,
        description: str,
        creator_name: str,
        creator_email: str,
        agent_name: str,
        agent_email: str
    ):
        """Send ticket creation notifications to both candidate and agent"""
        # Prepare email content
        candidate_subject = f"[Ticket #{ticket_id}] Your ticket has been created"
        candidate_body = email_templates.get_ticket_creation_candidate_template(
            ticket_id=ticket_id,
            title=title,
            description=description,
            creator_name=creator_name,
            creator_email=creator_email
        )
        
        agent_subject = f"[Ticket #{ticket_id}] New ticket assigned to you"
        agent_body = email_templates.get_ticket_creation_agent_template(
            ticket_id=ticket_id,
            title=title,
            description=description,
            creator_name=creator_name,
            agent_name=agent_name,
            agent_email=agent_email
        )
        
        # Send email once to requester + once per agent (instead of duplicate requester emails)
        if creator_email:
            await self.send_email(
                candidate_subject,
                [creator_email],
                candidate_body
            )
        
        if agent_email:
            await self.send_email(
                agent_subject,
                [agent_email],
                agent_body
            )

    @staticmethod
    def _wrap_angle_brackets(msg_id: Optional[str]) -> Optional[str]:
        val = (msg_id or "").strip()
        if not val or val.startswith("generated-"):
            return None
        if not (val.startswith("<") and val.endswith(">")):
            return f"<{val}>"
        return val

    @classmethod
    def _build_thread_headers(
        cls,
        email_message_id: Optional[str] = None,
        email_references: Optional[str] = None,
    ) -> tuple[Optional[List[str]], Optional[str]]:
        """Build RFC 5322 References and In-Reply-To headers so replies stay in the original email thread."""
        refs: List[str] = []
        for token in (email_references or "").split():
            wrapped = cls._wrap_angle_brackets(token)
            if wrapped and wrapped not in refs:
                refs.append(wrapped)
        root_id = cls._wrap_angle_brackets(email_message_id)
        if root_id and root_id not in refs:
            refs.append(root_id)
        in_reply_to = refs[-1] if refs else root_id
        return (refs or None), in_reply_to

    @staticmethod
    def _build_thread_subject(ticket_id: int, title: str, is_email_thread: bool = False) -> str:
        """Preserve exact Re: <title> for email threads (Gmail/Outlook grouping) and [Ticket #id] for web tickets."""
        base = re.sub(r"^(?:re:\s*)+", "", (title or "Ticket Inquiry").strip(), flags=re.IGNORECASE).strip()
        if is_email_thread:
            return f"Re: {base}"
        tag = "" if f"[Ticket #{ticket_id}]" in base else f"[Ticket #{ticket_id}] "
        return f"Re: {tag}{base}"

    async def send_thread_notification(
        self,
        background_tasks: BackgroundTasks,
        ticket_id: int,
        title: str,
        sender_name: str,
        message: str,
        recipient_name: str,
        recipient_email: str,
        is_agent_recipient: bool,
        email_message_id: Optional[str] = None,
        email_references: Optional[str] = None,
        attachments: Optional[List[tuple]] = None,
    ):
        """Send thread reply notification inside the original email thread (In-Reply-To / References)."""
        if not recipient_email:
            return
        refs, in_reply_to = self._build_thread_headers(email_message_id, email_references)
        subject = self._build_thread_subject(ticket_id, title, is_email_thread=bool(in_reply_to))
        
        # Use different templates based on recipient type
        body = (
            email_templates.get_thread_reply_agent_template(
                ticket_id=ticket_id,
                title=title,
                sender_name=sender_name,
                recipient_name=recipient_name,
                recipient_email=recipient_email,
                message=message
            ) if is_agent_recipient else
            email_templates.get_thread_reply_candidate_template(
                ticket_id=ticket_id,
                title=title,
                sender_name=sender_name,
                recipient_name=recipient_name,
                recipient_email=recipient_email,
                message=message
            )
        )
        
        try:
            await self.send_email(
                subject,
                [recipient_email],
                body,
                references=refs,
                in_reply_to=in_reply_to,
                attachments=attachments,
            )
        except Exception:
            logger.exception(f"Thread notification email failed for Ticket #{ticket_id} -> {recipient_email}")

    async def send_reassign_notification(
        self,
        background_tasks: BackgroundTasks,
        ticket_id: int,
        title: str,
        recipients: List[str]
    ):
        """Send notification to agent when a ticket is reassigned to them"""
        subject = f"""[Ticket #{ticket_id}] {title} - Reassigned to You"""
        body = email_templates.get_reassign_template(
            ticket_id=ticket_id,
            title=title,
            recipient_email=recipients[0]
        )
        await self.send_email(
            subject,
            recipients,
            body
        )

    async def send_ticket_assignment_email(
        self,
        *,
        ticket_id: int,
        title: str,
        description: str,
        agent_name: str,
        agent_email: str,
        department_name: Optional[str] = None,
        team_name: Optional[str] = None,
        sender_info: Optional[str] = None,
        assigned_by: Optional[str] = None,
        note: Optional[str] = None,
        is_queue_broadcast: bool = False,
    ) -> bool:
        """Send detailed assignment notification email to an agent (direct assignment or queue routing)."""
        subject = (
            f"[Ticket #{ticket_id}] {title} - New Ticket in {department_name or 'Department'} Queue"
            if is_queue_broadcast
            else f"[Ticket #{ticket_id}] {title} - Assigned to You"
        )
        body = email_templates.get_ticket_assignment_agent_template(
            ticket_id=ticket_id,
            title=title,
            description=description,
            agent_name=agent_name,
            agent_email=agent_email,
            department_name=department_name,
            team_name=team_name,
            sender_info=sender_info,
            assigned_by=assigned_by,
            note=note,
            is_queue_broadcast=is_queue_broadcast,
        )
        return await self.send_email(subject=subject, recipients=[agent_email], body=body)

    async def send_ticket_closed_notification(
        self,
        background_tasks: BackgroundTasks,
        ticket_id: int,
        title: str,
        closing_reason: str,
        requester_name: str,
        requester_email: Optional[str],
        agent_name: Optional[str] = None,
        agent_email: Optional[str] = None,
        status_label: str = "closed",
        email_message_id: Optional[str] = None,
        email_references: Optional[str] = None,
    ):
        """Send notifications when a ticket is resolved or closed to requester (in-thread) and assigned agent."""
        refs, in_reply_to = self._build_thread_headers(email_message_id, email_references)
        label_clean = (status_label or "closed").strip().lower()
        status_title = "Resolved" if label_clean == "resolved" else "Closed"
        base_subject = self._build_thread_subject(ticket_id, title, is_email_thread=bool(in_reply_to))
        subject = base_subject if in_reply_to else f"[Ticket #{ticket_id}] {title} - Ticket {status_title}"

        if requester_email:
            requester_body = email_templates.get_ticket_closed_requester_template(
                ticket_id=ticket_id,
                title=title,
                closing_reason=closing_reason,
                requester_name=requester_name or "there",
                requester_email=requester_email,
                status_label=label_clean,
            )
            await self.send_email(
                subject,
                [requester_email],
                requester_body,
                references=refs,
                in_reply_to=in_reply_to,
            )

        if agent_email and agent_email != requester_email:
            agent_subject = f"[Ticket #{ticket_id}] {title} - Ticket {status_title}"
            agent_body = email_templates.get_ticket_closed_agent_template(
                ticket_id=ticket_id,
                title=title,
                closing_reason=closing_reason,
                agent_name=agent_name or "Agent",
                agent_email=agent_email,
                status_label=label_clean,
            )
            await self.send_email(
                agent_subject,
                [agent_email],
                agent_body,
            )

    async def send_tat_exceeded_notification(
        self,
        background_tasks: BackgroundTasks,
        ticket_id: int,
        title: str,
        created_at: datetime,
        tat_hours: int,
        recipients: List[str]
    ):
        """Send TAT exceeded notification"""
        subject = f"Ticket #{ticket_id} - \"{title}\" Has Exceeded Resolution Time"
        body = email_templates.get_tat_exceeded_template(
            ticket_id=ticket_id,
            title=title,
            created_at=created_at.strftime("%Y-%m-%d %H:%M:%S"),
            tat_hours=tat_hours,
            recipient_email=recipients[0] if recipients else "",
        )
        await self.send_email(
            subject,
            recipients,
            body
        )

    async def send_sla_breach_escalation_email(
        self,
        ticket_id: int,
        title: str,
        department_name: str,
        assigned_agent_name: str,
        breach_time: str,
        manager_name: str,
        manager_emails: List[str],
    ) -> bool:
        """Send SLA overbreach escalation alert email to Department Manager(s)."""
        recipients = [e.strip() for e in (manager_emails or []) if e and e.strip()]
        if not recipients:
            return False
        subject = f"[SLA BREACH] Ticket #{ticket_id} - \"{title}\" Escalated to High Priority"
        body = email_templates.get_sla_breach_escalation_template(
            ticket_id=ticket_id,
            title=title,
            department_name=department_name,
            assigned_agent_name=assigned_agent_name,
            breach_time=breach_time,
            manager_name=manager_name,
            manager_email=recipients[0],
        )
        return await self.send_email(subject, recipients, body)

    _EXTERNAL_BANNER_PHRASE_PATTERNS = [
        re.compile(
            r"(?:(?:\[)?(?:CAUTION|EXTERNAL(?:\s+EMAIL)?|WARNING)\s*[:\-\]]\s*)?"
            r"This\s+(?:email|message)\s+originated\s+from\s+outside(?:\s+of)?\s+the\s+organization\.\s*"
            r"Do\s+not\s+click\s+links\s+or\s+open\s+attachments\s+unless\s+you\s+recognize\s+the\s+sender\s+and\s+know\s+the\s+content\s+is\s+safe\.?",
            re.IGNORECASE,
        ),
        re.compile(
            r"(?:(?:\[)?(?:CAUTION|EXTERNAL(?:\s+EMAIL)?|WARNING)\s*[:\-\]]\s*)?"
            r"This\s+(?:email|message)\s+came\s+from\s+outside(?:\s+of)?\s+(?:the|our)\s+organization\.\s*"
            r"Do\s+not\s+click\s+links\s+or\s+open\s+attachments\s+unless\s+you\s+recognize\s+the\s+sender\s+and\s+know\s+the\s+content\s+is\s+safe\.?",
            re.IGNORECASE,
        ),
    ]

    _EXTERNAL_BANNER_HTML_CONTAINER_PATTERN = re.compile(
        r"<(table|div|p|td|tr)\b[^>]*>(?:(?!</\1>).)*?"
        r"This\s+(?:email|message)\s+(?:originated|came)\s+from\s+outside(?:\s+of)?\s+(?:the|our)\s+organization\.\s*"
        r"Do\s+not\s+click\s+links\s+or\s+open\s+attachments\s+unless\s+you\s+recognize\s+the\s+sender\s+and\s+know\s+the\s+content\s+is\s+safe\.?"
        r"(?:(?!</\1>).)*?</\1>",
        re.IGNORECASE | re.DOTALL,
    )

    @classmethod
    def _strip_external_security_html(cls, html_text: str) -> str:
        """Remove HTML external-sender warning containers whose text is only the boilerplate disclaimer."""
        if not html_text:
            return ""
        cleaned = html_text
        for _ in range(3):
            def _replace_if_disclaimer_only(match: re.Match) -> str:
                block_html = match.group(0)
                inner_text = html.unescape(re.sub(r"<[^>]+>", " ", block_html))
                inner_text = re.sub(r"[\s\xa0]+", " ", inner_text).strip()
                remainder = cls._strip_external_security_banners(inner_text).strip(" -|:\t\r\n")
                return " " if not remainder else block_html

            updated = cls._EXTERNAL_BANNER_HTML_CONTAINER_PATTERN.sub(_replace_if_disclaimer_only, cleaned)
            if updated == cleaned:
                break
            cleaned = updated
        return cleaned

    @classmethod
    def _strip_external_security_banners(cls, text: str) -> str:
        """Strip exact organization external-sender disclaimer banners while preserving legitimate 'caution' text."""
        if not text:
            return ""
        cleaned = text.replace("\xa0", " ")
        for pattern in cls._EXTERNAL_BANNER_PHRASE_PATTERNS:
            cleaned = pattern.sub(" ", cleaned)
        cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
        cleaned = re.sub(r" *\n *", "\n", cleaned)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        return cleaned.strip()

    def _clean_reply(self, content: str) -> str:
        """Clean up email reply by removing quoted text and signatures"""
        content = self._strip_external_security_banners(content or "")
        # Remove quoted text (lines starting with >)
        # Remove quoted text (lines starting with >)
        lines = content.split('\n')
        clean_lines = [line for line in lines if not line.strip().startswith('>')]
        
        # Join lines back together
        content = '\n'.join(clean_lines)
        
        # Handle Gmail's "On [date], [sender] wrote:" pattern specifically
        # This pattern often appears with the format:
        # 
        # User's new message
        # 
        # On Tue, Aug 12, 2025 at 4:54 PM Sender <sender@example.com> wrote:
        # > Original message
        
        gmail_pattern = r'\s*\n\s*On\s+[A-Za-z]{3},\s+[A-Za-z]{3}\s+\d{1,2},\s+\d{4}\s+at\s+\d{1,2}:\d{2}\s+[APM]{2}\s+.+?wrote:.*$'
        content = re.sub(gmail_pattern, '', content, flags=re.DOTALL | re.IGNORECASE)
        
        # Remove common email client reply headers
        reply_headers = [
            "On .* wrote:",  # Other email clients
            "-+Original Message-+",
            "From: .*\nSent: .*\nTo: .*\nSubject: .*",
            "From: .*\nDate: .*\nSubject: .*\nTo: .*",
            "-----Original Appointment-----"
        ]
        
        for header in reply_headers:
            content = re.split(header, content, flags=re.IGNORECASE | re.DOTALL)[0]
        
        # Remove everything after common email signature markers
        signature_markers = [
            '--\n', 
            '___',
            'Best regards',
            'Kind regards', 
            'Regards',
            'Thanks & Regards',
            'Thank you',
            'Sincerely',
            'Cheers',
            '\nOn ',  # Common reply indicator
            '\n\nSent from',  # Mobile signatures
            '\n\nGet Outlook',  # Outlook signatures
            '\n\nFrom:',  # Another reply format
        ]
        
        for marker in signature_markers:
            if marker in content:
                content = content.split(marker)[0]
        
        # Advanced signature detection using regex patterns
        # Match common patterns like phone numbers, social media links, etc.
        signature_patterns = [
            # Phone numbers
            r'\+\d{1,3}[-\s]?\d{3,}[-\s]?\d{3,}',
            # Social media links
            r'https?://(?:www\.)?(?:facebook|linkedin|twitter|instagram|youtube)\.com/\S+',
            # Email addresses at the end of a line
            r'\n[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\s*$',
            # Common signature dividers
            r'\n-{3,}',
            r'\n_{3,}',
            r'\n\*{3,}',
            # Job titles and company names pattern (typical in signatures)
            r'\n[A-Z][a-z]+ (?:[A-Z][a-z]+ )*(?:Engineer|Manager|Director|CEO|CTO|Officer|Developer|Designer|Analyst|Consultant)\s*\n',
            # Location and address patterns
            r'\n[A-Z][a-z]+,\s+[A-Z][a-z]+\s*$',  # City, State pattern
        ]
        
        # Find the earliest signature pattern match
        earliest_pos = len(content)
        for pattern in signature_patterns:
            matches = list(re.finditer(pattern, content, re.MULTILINE))
            if matches:
                # Find the position of the first line containing the signature pattern
                for match in matches:
                    # Get the position of the beginning of the line containing the match
                    line_start = content.rfind('\n', 0, match.start()) + 1
                    if line_start > 0 and line_start < earliest_pos:
                        # Found an earlier signature marker
                        earliest_pos = line_start
        
        # Trim content at the earliest signature position if found
        if earliest_pos < len(content):
            content = content[:earliest_pos]
        
        # Remove consecutive blank lines (more than 2)
        content = re.sub(r'\n{3,}', '\n\n', content)
        
        # Final cleanup - remove any trailing "Thanks," or similar
        thanks_patterns = [
            r'\s*Thanks,\s*$',
            r'\s*Thank you,\s*$',
            r'\s*Regards,\s*$',
            r'\s*Best,\s*$',
            r'\s*Cheers,\s*$',
        ]
        
        for pattern in thanks_patterns:
            content = re.sub(pattern, '', content, flags=re.IGNORECASE)
            
        return content.strip()

    @staticmethod
    def _decode_mime_header(raw_val: Optional[str]) -> str:
        if not raw_val:
            return ""
        decoded_parts = decode_header(raw_val)
        out = []
        for content, encoding in decoded_parts:
            if isinstance(content, bytes):
                out.append(content.decode(encoding or "utf-8", errors="ignore"))
            else:
                out.append(str(content))
        return "".join(out).strip()

    @staticmethod
    def _extract_email_body(msg) -> str:
        raw_text = ""
        if msg.is_multipart():
            html_fallback = ""
            for part in msg.walk():
                ctype = (part.get_content_type() or "").lower()
                disp = str(part.get("Content-Disposition") or "").lower()
                if "attachment" in disp:
                    continue
                payload = part.get_payload(decode=True)
                if payload is None:
                    continue
                charset = part.get_content_charset() or "utf-8"
                text = payload.decode(charset, errors="ignore")
                if ctype == "text/plain":
                    raw_text = text
                    break
                if ctype == "text/html" and not html_fallback:
                    cleaned_html = EmailService._strip_external_security_html(text)
                    html_fallback = html.unescape(re.sub(r"<[^>]+>", " ", cleaned_html))
                    html_fallback = EmailService._strip_external_security_banners(html_fallback)
            if not raw_text:
                raw_text = html_fallback
        else:
            payload = msg.get_payload(decode=True)
            if isinstance(payload, bytes):
                charset = msg.get_content_charset() or "utf-8"
                raw_text = payload.decode(charset, errors="ignore")
            else:
                raw_text = str(msg.get_payload() or "")
        raw_text = EmailService._strip_external_security_banners(raw_text)
        return raw_text.strip()

    _INLINE_SIGNATURE_ICON_RE = re.compile(
        r"^(?:outlook-|spacer|pixel|logo|icon|banner|signature|fb|facebook|linkedin|twitter|instagram|youtube|whatsapp|image\d{3,}).*\.(?:png|jpe?g|gif|bmp|ico|webp)$",
        re.IGNORECASE,
    )

    @classmethod
    def _is_inline_signature_icon(
        cls,
        is_inline: bool,
        filename: str,
        size: int,
        content_type: Optional[str],
    ) -> bool:
        """Ignore inline email signature icons / tracking pixels while keeping real attachments."""
        if not is_inline:
            return False
        ctype = (content_type or "").lower()
        is_image = ctype.startswith("image/") or os.path.splitext(filename or "")[1].lower() in {
            ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".webp",
        }
        if not is_image:
            return False
        if size < 3 * 1024:
            return True
        if size < 100 * 1024 and cls._INLINE_SIGNATURE_ICON_RE.match((filename or "").strip()):
            return True
        return False

    @classmethod
    def _extract_email_attachments(cls, msg) -> List[tuple]:
        """Extract real file attachments from MIME email parts as (filename, bytes, content_type)."""
        if not msg or not msg.is_multipart():
            return []
        regular_files: List[tuple] = []
        inline_files: List[tuple] = []
        inline_idx = 0
        for part in msg.walk():
            if part.get_content_maintype() == "multipart":
                continue
            disp = str(part.get("Content-Disposition") or "").lower()
            ctype = (part.get_content_type() or "").lower() or None
            raw_filename = part.get_filename()
            filename = cls._decode_mime_header(raw_filename) if raw_filename else ""
            is_inline = disp.startswith("inline") or (bool(part.get("Content-ID")) and "attachment" not in disp)
            if not filename:
                if (disp.startswith("attachment") or is_inline) and ctype and not ctype.startswith("text/"):
                    inline_idx += 1
                    guessed_ext = mimetypes.guess_extension(ctype) or ".bin"
                    filename = f"email-attachment-{inline_idx}{guessed_ext}"
                else:
                    continue
            payload = part.get_payload(decode=True)
            if not payload:
                continue
            if cls._is_inline_signature_icon(is_inline, filename, len(payload), ctype):
                logger.info(f"Skipped inline signature icon '{filename}' ({len(payload)} bytes)")
                continue
            if is_inline:
                inline_files.append((filename, payload, ctype))
            else:
                regular_files.append((filename, payload, ctype))
        return regular_files + inline_files

    @staticmethod
    def _clean_message_id(raw_id: Optional[str], fallback_seed: str = "") -> str:
        val = (raw_id or "").strip()
        if val.startswith("<") and val.endswith(">"):
            val = val[1:-1].strip()
        if not val and fallback_seed:
            val = "generated-" + hashlib.sha256(fallback_seed.encode("utf-8")).hexdigest()[:48]
        return val[:510]

    @staticmethod
    def _find_reply_ticket(
        db,
        subject: str,
        references: str,
        in_reply_to: str,
        conversation_id: Optional[str] = None,
    ) -> Optional[Ticket]:
        ticket_id_match = re.search(r"\[Ticket #(\d+)\]", subject or "")
        if ticket_id_match:
            t = db.query(Ticket).filter(Ticket.id == int(ticket_id_match.group(1))).first()
            if t:
                return t

        if conversation_id:
            t = (
                db.query(Ticket)
                .filter(Ticket.email_conversation_id == conversation_id)
                .order_by(Ticket.id.desc())
                .first()
            )
            if t:
                return t

        raw_refs = []
        if references:
            raw_refs.extend([r.strip() for r in references.split() if r.strip()])
        if in_reply_to:
            val = in_reply_to.strip()
            if val and val not in raw_refs:
                raw_refs.append(val)

        candidates = set()
        for r in raw_refs:
            candidates.add(r)
            if r.startswith("<") and r.endswith(">"):
                candidates.add(r[1:-1])
            else:
                candidates.add(f"<{r}>")

        if candidates:
            return db.query(Ticket).filter(Ticket.email_message_id.in_(list(candidates))).first()
        return None

    async def ingest_parsed_email(
        self,
        db,
        *,
        source_account_id: Optional[int],
        support_email: Optional[str],
        sender_email: str,
        sender_name: Optional[str],
        subject: str,
        body: str,
        message_id: Optional[str] = None,
        in_reply_to: Optional[str] = None,
        references: Optional[str] = None,
        conversation_id: Optional[str] = None,
        received_at: Optional[datetime] = None,
        raw_attachments: Optional[List[tuple]] = None,
        background_tasks: Optional[BackgroundTasks] = None,
    ) -> Dict[str, Any]:
        """
        Idempotently ingest a parsed email into Stage 1 Initial Triage (`initial_triage`)
        or attach it as a thread reply onto an existing ticket.
        """
        norm_sender = (sender_email or "").strip().lower()
        if not norm_sender:
            return {"action": "skipped_empty_sender"}

        clean_subject = (subject or "").strip() or "Email Inquiry"
        raw_body_stripped = self._strip_external_security_banners(body or "")
        clean_body = self._clean_reply(raw_body_stripped) or ("(Attachment)" if raw_attachments else "(No message body)")
        clean_msg_id = self._clean_message_id(
            message_id,
            fallback_seed=f"{norm_sender}|{clean_subject}|{received_at or ''}|{clean_body[:200]}",
        )

        # Deduplicate strictly on Message-ID before creating any ticket
        existing = db.query(Ticket).filter(Ticket.email_message_id == clean_msg_id).first()
        if existing:
            logger.info(f"Duplicate email ignored (Message-ID={clean_msg_id}, ticket_id={existing.id})")
            return {"action": "skipped_duplicate", "ticket_id": existing.id}

        sender_user = (
            db.query(User)
            .filter(func.lower(User.email) == norm_sender, User.is_active == True)
            .first()
        )

        # Check reply threading (Ticket tag -> Graph conversationId -> In-Reply-To/References)
        reply_ticket = self._find_reply_ticket(
            db,
            clean_subject,
            references or "",
            in_reply_to or "",
            conversation_id=conversation_id,
        )
        if reply_ticket:
            if conversation_id and not getattr(reply_ticket, "email_conversation_id", None):
                reply_ticket.email_conversation_id = conversation_id
            wrapped_latest = self._wrap_angle_brackets(clean_msg_id)
            if wrapped_latest:
                existing_refs = [r for r in (reply_ticket.email_references or "").split() if r]
                if wrapped_latest not in existing_refs:
                    existing_refs.append(wrapped_latest)
                reply_ticket.email_references = " ".join(existing_refs[-20:])
            reply_ticket.updated_at = datetime.now(timezone.utc)

            sender_label = (sender_name or "").strip()
            msg_text = clean_body
            if not sender_user:
                display_who = f"{sender_label} <{norm_sender}>" if sender_label else norm_sender
                msg_text = f"[Email reply from {display_who}]\n\n{clean_body}"

            reply_urls = (
                s3_service.upload_raw_bytes(raw_attachments, reply_ticket.id, folder="thread")
                if raw_attachments
                else []
            )
            db.add(Thread(
                ticket_id=reply_ticket.id,
                user_id=sender_user.id if sender_user else None,
                message=msg_text,
                attachments=reply_urls,
                is_system=False,
            ))
            db.add(TicketActivity(
                ticket_id=reply_ticket.id,
                user_id=sender_user.id if sender_user else None,
                action="EMAIL_REPLY_RECEIVED",
                old_value=reply_ticket.routing_stage,
                new_value=norm_sender,
            ))
            notified_ids = set()
            if reply_ticket.assigned_to:
                db.add(Notification(
                    user_id=reply_ticket.assigned_to,
                    ticket_id=reply_ticket.id,
                    title=f"New reply on Ticket #{reply_ticket.id}",
                    message=f"Email reply received from {sender_label or norm_sender}",
                ))
                notified_ids.add(reply_ticket.assigned_to)
            elif reply_ticket.routing_stage == "initial_triage":
                init_agents = db.query(User).filter(User.is_active == True, User.is_initial_agent == True).all()
                for ag in init_agents:
                    db.add(Notification(
                        user_id=ag.id,
                        ticket_id=reply_ticket.id,
                        title=f"New reply on Ticket #{reply_ticket.id}",
                        message=f"Email reply received from {sender_label or norm_sender}",
                    ))
                    notified_ids.add(ag.id)
            elif reply_ticket.department_id:
                dept_users = db.query(User).filter(
                    User.is_active == True,
                    User.department_id == reply_ticket.department_id,
                ).all()
                for ag in dept_users:
                    db.add(Notification(
                        user_id=ag.id,
                        ticket_id=reply_ticket.id,
                        title=f"New reply on Ticket #{reply_ticket.id}",
                        message=f"Email reply received from {sender_label or norm_sender}",
                    ))
                    notified_ids.add(ag.id)
            _notify_active_admins(
                db,
                reply_ticket.id,
                f"New reply on Ticket #{reply_ticket.id}",
                f"Email reply received from {sender_label or norm_sender}",
                exclude_user_ids=notified_ids,
            )
            db.commit()
            return {"action": "reply_added", "ticket_id": reply_ticket.id}

        open_status = db.query(Status).filter(func.lower(Status.name) == "open").first()
        if not open_status:
            open_status = db.query(Status).order_by(Status.id.asc()).first()

        new_ticket = Ticket(
            title=clean_subject[:250],
            description=clean_body,
            attachments=[],
            created_by=sender_user.id if sender_user else None,
            assigned_to=None,
            department_id=None,
            team_id=None,
            category_id=None,
            status_id=open_status.id if open_status else 1,
            priority="low",
            routing_stage="initial_triage",
            source_email_account_id=source_account_id,
            sender_email=norm_sender,
            sender_name=(sender_name or "").strip() or None,
            email_message_id=clean_msg_id,
            email_conversation_id=conversation_id or None,
            email_references=references or None,
            email_received_at=received_at or datetime.now(timezone.utc),
        )
        db.add(new_ticket)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            dup = db.query(Ticket).filter(Ticket.email_message_id == clean_msg_id).first()
            return {"action": "skipped_duplicate", "ticket_id": dup.id if dup else None}

        if raw_attachments:
            saved_urls = s3_service.upload_raw_bytes(raw_attachments, new_ticket.id, folder="new")
            if saved_urls:
                new_ticket.attachments = saved_urls

        db.add(TicketActivity(
            ticket_id=new_ticket.id,
            user_id=sender_user.id if sender_user else None,
            action="EMAIL_INGESTED",
            old_value=support_email or "",
            new_value="initial_triage",
        ))

        initial_agents = (
            db.query(User)
            .filter(User.is_active == True, User.is_initial_agent == True)
            .all()
        )
        notified_ids = set()
        for agent in initial_agents:
            db.add(Notification(
                user_id=agent.id,
                ticket_id=new_ticket.id,
                title=f"New Initial Triage Ticket #{new_ticket.id}",
                message=f"Email from {sender_name or norm_sender}: {clean_subject[:120]}",
            ))
            notified_ids.add(agent.id)

        _notify_active_admins(
            db,
            new_ticket.id,
            f"New Initial Triage Ticket #{new_ticket.id}",
            f"Email from {sender_name or norm_sender}: {clean_subject[:120]}",
            exclude_user_ids=notified_ids,
        )

        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            dup = db.query(Ticket).filter(Ticket.email_message_id == clean_msg_id).first()
            return {"action": "skipped_duplicate", "ticket_id": dup.id if dup else None}
        db.refresh(new_ticket)

        from app.db.models.system_setting import SystemSetting
        sys_cfg = db.query(SystemSetting).filter(SystemSetting.id == 1).first()
        notify_initial = bool(getattr(sys_cfg, "notify_initial_agents_email", False))

        sender_display = f"{(sender_name or '').strip()} <{norm_sender}>" if (sender_name or '').strip() else norm_sender
        if notify_initial:
            for agent in initial_agents:
                if not agent.email:
                    continue
                try:
                    sent = await self.send_ticket_assignment_email(
                        ticket_id=new_ticket.id,
                        title=new_ticket.title,
                        description=new_ticket.description,
                        agent_name=agent.name,
                        agent_email=agent.email,
                        department_name="Initial Support Group",
                        sender_info=sender_display,
                        is_queue_broadcast=True,
                    )
                    logger.info(f"Initial agent email to {agent.email} for Ticket #{new_ticket.id}: sent={sent}")
                except Exception:
                    logger.exception(f"Failed notifying initial agent {agent.email} for Ticket #{new_ticket.id}")

        return {"action": "created", "ticket_id": new_ticket.id, "routing_stage": "initial_triage"}

    async def process_email_replies(self, background_tasks: Optional[BackgroundTasks] = None):
        """Poll all active configured inboxes guarded by a PostgreSQL advisory lock."""
        EMAIL_POLL_LOCK_ID = 8842101
        lock_db = SessionLocal()
        acquired = False
        try:
            acquired = bool(
                lock_db.execute(
                    text("SELECT pg_try_advisory_lock(:lock_id)"),
                    {"lock_id": EMAIL_POLL_LOCK_ID},
                ).scalar()
            )
            if not acquired:
                logger.info("Email polling skipped: another worker/request holds the poll lock.")
                return {"status": "skipped_locked"}

            with SessionLocal() as db:
                accounts = (
                    db.query(SupportEmailAccount)
                    .filter(SupportEmailAccount.is_active == True)
                    .order_by(SupportEmailAccount.id.asc())
                    .all()
                )
                account_configs = [
                    {
                        "id": acc.id,
                        "email": acc.email_address,
                        "host": acc.imap_host,
                        "port": acc.imap_port,
                        "username": acc.imap_username,
                        "password": acc.imap_password,
                        "use_ssl": acc.use_ssl,
                    }
                    for acc in accounts
                ]

            for cfg in account_configs:
                if not cfg["password"] or cfg["password"].startswith("mock_"):
                    continue
                try:
                    await self._process_email_account(
                        background_tasks=background_tasks,
                        host=cfg["host"],
                        port=cfg["port"],
                        username=cfg["username"],
                        password=cfg["password"],
                        use_ssl=cfg["use_ssl"],
                        source_account_id=cfg["id"],
                        support_email=cfg["email"],
                    )
                except Exception as exc:
                    logger.warning(f"IMAP polling failed for {cfg['email']}: {exc}")

            configured_emails = {cfg["email"].strip().lower() for cfg in account_configs if cfg.get("email")}
            env_imap_user = (settings.IMAP_USER or "").strip()
            if (
                env_imap_user
                and env_imap_user.lower() != "apikey"
                and env_imap_user.lower() not in configured_emails
                and settings.IMAP_PASSWORD
                and not settings.IMAP_PASSWORD.startswith("mock_")
            ):
                try:
                    await self._process_email_account(
                        background_tasks=background_tasks,
                        host=settings.IMAP_HOST,
                        port=settings.IMAP_PORT,
                        username=env_imap_user,
                        password=settings.IMAP_PASSWORD,
                        use_ssl=True,
                        source_account_id=None,
                        support_email=env_imap_user,
                    )
                except Exception as exc:
                    logger.warning(f".env IMAP polling failed for {env_imap_user}: {exc}")

            if (
                settings.AZURE_TENANT_ID
                and settings.AZURE_CLIENT_ID
                and settings.AZURE_CLIENT_SECRET
                and settings.GRAPH_MAILBOX_EMAIL
            ):
                try:
                    await self._poll_graph_mailbox(background_tasks=background_tasks)
                except Exception as exc:
                    logger.warning(f"Microsoft Graph polling failed for {settings.GRAPH_MAILBOX_EMAIL}: {exc}")
        finally:
            if acquired:
                try:
                    lock_db.execute(
                        text("SELECT pg_advisory_unlock(:lock_id)"),
                        {"lock_id": EMAIL_POLL_LOCK_ID},
                    )
                except Exception:
                    pass
            lock_db.close()

    async def _get_graph_access_token(self) -> str:
        """Obtain an app-only OAuth2 access token from Microsoft Entra ID."""
        import httpx

        token_url = f"https://login.microsoftonline.com/{settings.AZURE_TENANT_ID}/oauth2/v2.0/token"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                token_url,
                data={
                    "client_id": settings.AZURE_CLIENT_ID,
                    "client_secret": settings.AZURE_CLIENT_SECRET,
                    "scope": "https://graph.microsoft.com/.default",
                    "grant_type": "client_credentials",
                },
            )
            resp.raise_for_status()
            return resp.json()["access_token"]

    def _get_or_init_graph_checkpoint(self, db, mailbox: str) -> datetime:
        """Return the mailbox's last_received_at checkpoint, initializing to now on first run."""
        row = db.execute(
            text("SELECT last_received_at FROM graph_mailbox_checkpoints WHERE mailbox = :mb"),
            {"mb": mailbox},
        ).fetchone()
        if row and row[0]:
            dt = row[0]
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)

        now_utc = datetime.now(timezone.utc)
        db.execute(
            text(
                "INSERT INTO graph_mailbox_checkpoints (mailbox, last_received_at) "
                "VALUES (:mb, :ts) ON CONFLICT (mailbox) DO NOTHING"
            ),
            {"mb": mailbox, "ts": now_utc},
        )
        db.commit()
        return now_utc

    def _get_seen_graph_message_ids(self, db, candidate_ids: List[str]) -> set:
        """Return the subset of candidate_ids already recorded in processed_emails."""
        if not candidate_ids:
            return set()
        rows = db.execute(
            text("SELECT message_id FROM processed_emails WHERE message_id = ANY(:ids)"),
            {"ids": list(candidate_ids)},
        ).fetchall()
        return {r[0] for r in rows}

    def _record_graph_message_processed(
        self,
        db,
        mailbox: str,
        message_id: str,
        received_dt: Optional[datetime],
    ) -> None:
        """Persist a processed Graph email ID and advance the mailbox checkpoint."""
        db.execute(
            text(
                "INSERT INTO processed_emails (mailbox, message_id, received_at) "
                "VALUES (:mb, :mid, :rcv) ON CONFLICT (message_id) DO NOTHING"
            ),
            {"mb": mailbox, "mid": message_id, "rcv": received_dt},
        )
        if received_dt is not None:
            db.execute(
                text(
                    "INSERT INTO graph_mailbox_checkpoints (mailbox, last_received_at, updated_at) "
                    "VALUES (:mb, :ts, CURRENT_TIMESTAMP) "
                    "ON CONFLICT (mailbox) DO UPDATE SET "
                    "last_received_at = GREATEST(graph_mailbox_checkpoints.last_received_at, EXCLUDED.last_received_at), "
                    "updated_at = CURRENT_TIMESTAMP"
                ),
                {"mb": mailbox, "ts": received_dt},
            )
        db.commit()

    async def _fetch_graph_attachments(
        self,
        client,
        headers: Dict[str, str],
        mailbox: str,
        msg_id: str,
    ) -> List[tuple]:
        """Download file attachments for a Graph message as (filename, bytes, content_type)."""
        att_url: Optional[str] = f"https://graph.microsoft.com/v1.0/users/{mailbox}/messages/{msg_id}/attachments"
        items: List[Dict[str, Any]] = []
        pages = 0
        try:
            while att_url and pages < 10:
                pages += 1
                resp = await client.get(att_url, headers=headers)
                resp.raise_for_status()
                data = resp.json()
                items.extend(data.get("value", []))
                att_url = data.get("@odata.nextLink")
        except Exception as exc:
            logger.warning(f"Failed to fetch Graph attachments for message {msg_id}: {exc}")
            if not items:
                return []

        regular_files: List[tuple] = []
        inline_files: List[tuple] = []
        for item in items:
            if item.get("@odata.type") != "#microsoft.graph.fileAttachment":
                continue
            b64 = item.get("contentBytes")
            name = item.get("name")
            if not b64 or not name:
                continue
            try:
                raw_bytes = base64.b64decode(b64)
            except Exception as exc:
                logger.warning(f"Failed to decode attachment '{name}' on message {msg_id}: {exc}")
                continue
            is_inline = bool(item.get("isInline"))
            size = int(item.get("size") or len(raw_bytes))
            ctype = item.get("contentType")
            if self._is_inline_signature_icon(is_inline, name, size, ctype):
                continue
            if is_inline:
                inline_files.append((name, raw_bytes, ctype))
            else:
                regular_files.append((name, raw_bytes, ctype))
        return regular_files + inline_files

    async def _poll_graph_mailbox(self, background_tasks: Optional[BackgroundTasks] = None):
        """Fetch new emails read-only (Mail.Read) from Microsoft 365 mailboxes via Graph API."""
        import httpx

        mailboxes = [m.strip() for m in settings.GRAPH_MAILBOX_EMAIL.split(",") if m.strip()]
        if not mailboxes:
            return
        mailbox_set = {m.lower() for m in mailboxes}
        token = await self._get_graph_access_token()
        headers = {"Authorization": f"Bearer {token}"}

        async with httpx.AsyncClient(timeout=30.0) as client:
            for mailbox in mailboxes:
                with SessionLocal() as db:
                    checkpoint_dt = self._get_or_init_graph_checkpoint(db, mailbox)

                # Small 5-minute overlap prevents boundary misses; processed_emails deduplicates.
                since_iso = (checkpoint_dt - timedelta(minutes=5)).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                next_url = (
                    f"https://graph.microsoft.com/v1.0/users/{mailbox}/mailFolders/inbox/messages"
                    f"?$filter=receivedDateTime ge {since_iso}&$top=50&$orderby=receivedDateTime asc"
                    "&$select=id,subject,body,uniqueBody,bodyPreview,from,internetMessageId,internetMessageHeaders,conversationId,receivedDateTime,hasAttachments"
                )
                pages = 0
                while next_url and pages < 10:
                    pages += 1
                    try:
                        resp = await client.get(next_url, headers=headers)
                        resp.raise_for_status()
                        data = resp.json()
                        messages = data.get("value", [])
                        next_url = data.get("@odata.nextLink")
                    except Exception as exc:
                        logger.warning(f"Microsoft Graph polling failed for {mailbox}: {exc}")
                        break

                    candidate_ids = [
                        (m.get("internetMessageId") or m.get("id"))
                        for m in messages
                        if (m.get("internetMessageId") or m.get("id"))
                    ]
                    with SessionLocal() as db:
                        seen_ids = self._get_seen_graph_message_ids(db, candidate_ids)

                    for msg in messages:
                        msg_id = msg.get("id")
                        internet_msg_id = msg.get("internetMessageId") or msg_id
                        if not internet_msg_id or internet_msg_id in seen_ids:
                            continue

                        received_raw = msg.get("receivedDateTime")
                        received_dt = None
                        if received_raw:
                            try:
                                received_dt = datetime.fromisoformat(received_raw.replace("Z", "+00:00"))
                            except ValueError:
                                received_dt = None

                        subject = msg.get("subject") or "Email Inquiry"
                        from_info = (msg.get("from") or {}).get("emailAddress") or {}
                        sender_email = (from_info.get("address") or "").strip()
                        sender_name = (from_info.get("name") or "").strip()
                        body_obj = msg.get("uniqueBody") or msg.get("body") or {}
                        body_content = body_obj.get("content") or ""
                        if not body_content.strip() and msg.get("body"):
                            body_obj = msg.get("body") or {}
                            body_content = body_obj.get("content") or ""
                        if body_obj.get("contentType", "").lower() == "html":
                            body_content = self._strip_external_security_html(body_content)
                            body_content = re.sub(r"<[^>]+>", " ", body_content)
                            body_content = html.unescape(body_content)
                            body_content = re.sub(r"\s+", " ", body_content).strip()
                        body_content = self._strip_external_security_banners(body_content)
                        if not body_content and msg.get("bodyPreview"):
                            body_content = self._strip_external_security_banners(msg.get("bodyPreview") or "")

                        if not sender_email or sender_email.lower() in mailbox_set:
                            with SessionLocal() as db:
                                self._record_graph_message_processed(db, mailbox, internet_msg_id, received_dt)
                            seen_ids.add(internet_msg_id)
                            continue

                        raw_attachments = await self._fetch_graph_attachments(client, headers, mailbox, msg_id)
                        hdr_map = {
                            (h.get("name") or "").lower(): (h.get("value") or "")
                            for h in (msg.get("internetMessageHeaders") or [])
                        }

                        with SessionLocal() as db:
                            await self.ingest_parsed_email(
                                db,
                                source_account_id=None,
                                support_email=mailbox,
                                sender_email=sender_email,
                                sender_name=sender_name,
                                subject=subject,
                                body=body_content,
                                message_id=internet_msg_id,
                                in_reply_to=hdr_map.get("in-reply-to") or None,
                                references=hdr_map.get("references") or None,
                                conversation_id=msg.get("conversationId") or None,
                                received_at=received_dt,
                                raw_attachments=raw_attachments,
                                background_tasks=background_tasks,
                            )
                            self._record_graph_message_processed(db, mailbox, internet_msg_id, received_dt)
                        seen_ids.add(internet_msg_id)

    async def _process_email_account(
        self,
        background_tasks: Optional[BackgroundTasks],
        host: str,
        port: int,
        username: str,
        password: str,
        use_ssl: bool = True,
        source_account_id: Optional[int] = None,
        support_email: Optional[str] = None,
    ):
        """Fetch unread emails from an IMAP inbox and ingest into Ticksy."""
        mail = None
        inbox_selected = False
        try:
            mail = imaplib.IMAP4_SSL(host, port, timeout=30) if use_ssl else imaplib.IMAP4(host, port, timeout=30)
            mail.login(username, password)
            status_code, _ = mail.select("INBOX")
            if status_code != "OK":
                logger.warning(f"Failed to select INBOX for {username}")
                return
            inbox_selected = True

            check_window_minutes = 30
            since_date = (datetime.now(timezone.utc) - timedelta(minutes=check_window_minutes)).strftime("%d-%b-%Y")
            status_code, message_numbers = mail.search(None, f"(UNSEEN SINCE {since_date})")
            if status_code != "OK" or not message_numbers or not message_numbers[0]:
                return

            for num in message_numbers[0].split():
                try:
                    status_code, msg_data = mail.fetch(num, "(RFC822)")
                    if status_code != "OK" or not msg_data:
                        continue

                    raw_bytes = None
                    if isinstance(msg_data[0], tuple) and len(msg_data[0]) > 1:
                        raw_bytes = msg_data[0][1]
                    else:
                        for part in msg_data:
                            if isinstance(part, tuple) and len(part) > 1:
                                raw_bytes = part[1]
                                break
                    if not raw_bytes:
                        continue

                    msg = email.message_from_bytes(raw_bytes)
                    subject = self._decode_mime_header(msg.get("subject"))
                    sender_name, sender_email = parseaddr(msg.get("from", ""))
                    sender_name = self._decode_mime_header(sender_name)
                    body = self._extract_email_body(msg)
                    raw_attachments = self._extract_email_attachments(msg)

                    received_at = None
                    raw_date = msg.get("Date")
                    if raw_date:
                        try:
                            dt = parsedate_to_datetime(raw_date)
                            received_at = dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
                        except Exception:
                            received_at = datetime.now(timezone.utc)

                    with SessionLocal() as db:
                        await self.ingest_parsed_email(
                            db,
                            source_account_id=source_account_id,
                            support_email=support_email or username,
                            sender_email=sender_email,
                            sender_name=sender_name,
                            subject=subject,
                            body=body,
                            message_id=msg.get("Message-ID"),
                            in_reply_to=msg.get("In-Reply-To"),
                            references=msg.get("References"),
                            received_at=received_at,
                            raw_attachments=raw_attachments,
                            background_tasks=background_tasks,
                        )
                    mail.store(num, "+FLAGS", "\\Seen")
                except Exception as exc:
                    logger.error(f"Error ingesting email {num} from {username}: {exc}", exc_info=True)
        finally:
            if source_account_id:
                try:
                    with SessionLocal() as db:
                        acc = db.query(SupportEmailAccount).filter(SupportEmailAccount.id == source_account_id).first()
                        if acc:
                            acc.last_checked_at = datetime.now(timezone.utc)
                            db.commit()
                except Exception:
                    pass
            if mail:
                if inbox_selected:
                    try:
                        mail.close()
                    except Exception:
                        pass
                try:
                    if getattr(mail, "state", None) in ("AUTH", "SELECTED"):
                        mail.logout()
                    else:
                        mail.shutdown()
                except Exception:
                    try:
                        mail.shutdown()
                    except Exception:
                        pass

    async def notify_ticket_participants(self, db, ticket_id, message, sender_email):
        participants = db.query(User).join(Thread).filter(Thread.ticket_id == ticket_id).all()
        sender = db.query(User).filter(User.email == sender_email).first()
        if sender:
            participants = [p for p in participants if p.id != sender.id]

        for participant in participants:
            background_tasks = BackgroundTasks()
            await self.send_thread_notification(
                background_tasks=background_tasks,
                ticket_id=ticket_id,
                title="Ticket Reply",
                sender_name=sender.name if sender else sender_email,
                message=message,
                recipient_name=participant.name,
                recipient_email=participant.email,
                is_agent_recipient=True,
            )

    async def send_delayed_ticket_notification(
        self,
        email: str,
        ticket_id: int,
        ticket_title: str,
        role: str,
        created_at: datetime,
        tat_hours: float,
        periods_delayed: int
    ):
        """Send notification when a ticket has exceeded its TAT"""
        try:
            subject = f"[DELAYED] Ticket #{ticket_id} - {ticket_title}"
            created_at_str = created_at.strftime("%Y-%m-%d %H:%M:%S")
            body = email_templates.get_tat_exceeded_template(
                ticket_id=ticket_id,
                title=ticket_title,
                created_at=created_at_str,
                tat_hours=tat_hours,
                recipient_email=email
            )
            await self.send_email(
                subject=subject,
                recipients=[email],
                body=body
            )
        except Exception as e:
            logger.error(f"Failed to send email notification for ticket {ticket_id}: {str(e)}")
            raise


email_service = EmailService()
