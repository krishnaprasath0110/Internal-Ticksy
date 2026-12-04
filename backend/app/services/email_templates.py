"""Email templates for various notifications."""
import html
from app.core.security import create_email_login_token
from app.core.config import settings
from urllib.parse import urljoin

# Base HTML template with Bootstrap CSS
BASE_HTML_TEMPLATE = """
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        /* Bootstrap-like styles */
        .container {{
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            line-height: 1.5;
            color: #333;
        }}
        .card {{
            border: 1px solid #dee2e6;
            border-radius: 8px;
            margin-bottom: 20px;
            background-color: #fff;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }}
        .card-header {{
            background-color: #f8f9fa;
            padding: 15px 20px;
            border-bottom: 1px solid #dee2e6;
            border-radius: 8px 8px 0 0;
        }}
        .card-body {{
            padding: 20px;
        }}
        .ticket-number {{
            color: #6c757d;
            font-size: 14px;
            margin-bottom: 5px;
        }}
        .ticket-title {{
            color: #212529;
            font-size: 18px;
            font-weight: 600;
            margin: 0;
        }}
        .message-box {{
            background-color: #f8f9fa;
            border-left: 4px solid #007bff;
            padding: 15px;
            margin-top: 15px;
            border-radius: 4px;
        }}
        .sender-name {{
            color: #007bff;
            font-weight: 600;
            margin-bottom: 10px;
        }}
        .footer {{
            margin-top: 20px;
            padding-top: 20px;
            border-top: 1px solid #dee2e6;
            color: #6c757d;
            font-size: 14px;
        }}
        .btn {{
            display: inline-block;
            font-weight: 400;
            text-align: center;
            white-space: nowrap;
            vertical-align: middle;
            user-select: none;
            border: 1px solid transparent;
            padding: 0.75rem 1.5rem;
            font-size: 1rem;
            line-height: 1.5;
            border-radius: 0.25rem;
            text-decoration: none;
            margin-top: 15px;
            margin-bottom: 15px;
        }}
        .btn-primary {{
            color: #fff;
            background-color: #007bff;
            border-color: #007bff;
        }}
        .btn-primary:hover {{
            background-color: #0069d9;
            border-color: #0062cc;
        }}
        .text-center {{
            text-align: center;
        }}
    </style>
</head>
<body>
    <div class="container">
        {content}
    </div>
</body>
</html>
"""

def generate_view_ticket_button(email: str, ticket_id: int) -> str:
    """
    Generate HTML for a 'View Ticket' button with auto-login link
    
    Args:
        email: User's email address
        ticket_id: Ticket ID to view
        
    Returns:
        HTML string with button
    """
    # Create auto-login token
    token = create_email_login_token(email=email, ticket_id=ticket_id)
    
    # Generate the auto-login URL
    # Remove any trailing slashes from API_URL and ensure we don't have double slashes
    base_url = settings.API_URL.rstrip('/')
    auto_login_url = f"{base_url}/auth/email-login?token={token}"
    
    # Return button HTML
    return f"""
    <div class="text-center">
        <a href="{auto_login_url}" class="btn btn-primary" style="color: #fff;">View Ticket</a>
    </div>
    """

def get_ticket_creation_candidate_template(ticket_id: int, title: str, description: str, creator_name: str, creator_email: str) -> str:
    safe_title = html.escape(title or "")
    safe_creator = html.escape(creator_name or "")
    safe_desc = html.escape(description or "").replace("\n", "<br>")
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_creator},</p>
                <p>Your support request has been successfully received.</p>
                
                <div class="message-box">
                    <div class="sender-name">Your Request</div>
                    <div class="message-content">{safe_desc}</div>
                </div>
                
                <div class="footer">
                    <p>Our support team will review and respond to you in this email thread shortly. You can reply directly to this email if you have additional details.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_ticket_creation_agent_template(ticket_id: int, title: str, description: str, creator_name: str, agent_name: str, agent_email: str) -> str:
    safe_title = html.escape(title or "")
    safe_creator = html.escape(creator_name or "")
    safe_agent = html.escape(agent_name or "Agent")
    safe_desc = html.escape(description or "").replace("\n", "<br>")
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_agent},</p>
                <p>A new support ticket has been assigned to you.</p>
                
                <div class="message-box">
                    <div class="sender-name">{safe_creator}</div>
                    <div class="message-content">{safe_desc}</div>
                </div>
                
                <div class="footer">
                    {generate_view_ticket_button(agent_email, ticket_id)}
                    <p>Please review and take necessary action.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_thread_reply_candidate_template(ticket_id: int, title: str, sender_name: str, recipient_name: str, recipient_email: str, message: str) -> str:
    safe_title = html.escape(title or "")
    safe_sender = html.escape(sender_name or "")
    safe_recipient = html.escape(recipient_name or "")
    safe_message = html.escape(message or "").replace("\n", "<br>")
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_recipient},</p>
                <p>Our team has responded to your support request.</p>
                
                <div class="message-box">
                    <div class="sender-name">{safe_sender}</div>
                    <div class="message-content">{safe_message}</div>
                </div>
                
                <div class="footer">
                    <p>If you have any further questions or require any clarification, please reply directly to this email.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_thread_reply_agent_template(ticket_id: int, title: str, sender_name: str, recipient_name: str, recipient_email: str, message: str) -> str:
    safe_title = html.escape(title or "")
    safe_sender = html.escape(sender_name or "")
    safe_recipient = html.escape(recipient_name or "Agent")
    safe_message = html.escape(message or "").replace("\n", "<br>")
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_recipient},</p>
                
                <div class="message-box">
                    <div class="sender-name">{safe_sender}</div>
                    <div class="message-content">{safe_message}</div>
                </div>
                
                <div class="footer">
                    {generate_view_ticket_button(recipient_email, ticket_id)}
                    <p>Please review and take necessary action.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_reassign_template(ticket_id: int, title: str, recipient_email: str) -> str:
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{html.escape(title or '')}</h2>
            </div>
            <div class="card-body">
                <p>Dear Agent,</p>
                <p>Ticket #{ticket_id} - "{html.escape(title or '')}", has been assigned to you.</p>
                
                <div class="footer">
                    {generate_view_ticket_button(recipient_email, ticket_id)}
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)


def get_ticket_assignment_agent_template(
    ticket_id: int,
    title: str,
    description: str,
    agent_name: str,
    agent_email: str,
    department_name: str = None,
    team_name: str = None,
    sender_info: str = None,
    assigned_by: str = None,
    note: str = None,
    is_queue_broadcast: bool = False,
) -> str:
    safe_title = html.escape(title or "")
    safe_desc = html.escape((description or "")[:1200]).replace("\n", "<br>")
    safe_agent = html.escape(agent_name or "Agent")
    meta_parts = []
    if department_name:
        dept_label = f"<strong>Department:</strong> {html.escape(department_name)}"
        if team_name:
            dept_label += f" / {html.escape(team_name)}"
        meta_parts.append(dept_label)
    if sender_info:
        meta_parts.append(f"<strong>From:</strong> {html.escape(sender_info)}")
    if assigned_by:
        meta_parts.append(f"<strong>Assigned By:</strong> {html.escape(assigned_by)}")
    meta_html = "<br>".join(meta_parts)

    intro = (
        f"A ticket has been routed to your <strong>{html.escape(department_name or 'Department')}</strong> queue and is ready for pickup."
        if is_queue_broadcast
        else "Ticket #{0} has been assigned to you.".format(ticket_id)
    )
    note_html = (
        f"""<p style="margin-top:12px;"><strong>Note:</strong> {html.escape(note)}</p>"""
        if note and note.strip()
        else ""
    )

    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_agent},</p>
                <p>{intro}</p>
                {f'<p style="font-size:14px; color:#495057;">{meta_html}</p>' if meta_html else ''}
                <div class="message-box">
                    <div class="sender-name">Ticket Details</div>
                    <div class="message-content">{safe_desc or 'No description provided.'}</div>
                </div>
                {note_html}
                <div class="footer">
                    {generate_view_ticket_button(agent_email, ticket_id)}
                    <p>Please review and take necessary action.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_tat_exceeded_template(ticket_id: int, title: str, created_at: str, tat_hours: int, recipient_email: str) -> str:
    safe_title = html.escape(title or "")
    safe_created = html.escape(str(created_at or ""))
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear Agent,</p>
                <p>This is to inform you that the Turn Around Time (TAT) for the following ticket has been exceeded:</p>
                
                <p><strong>Ticket:</strong> #{ticket_id} - {safe_title}<br>
                <strong>Created At:</strong> {safe_created}<br>
                <strong>TAT:</strong> {tat_hours} hours</p>
                
                <div class="footer">
                    {generate_view_ticket_button(recipient_email, ticket_id)}
                    <p>Please prioritize this ticket and take necessary action immediately.</p>
                </div>
                
                <div class="footer">
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_sla_breach_escalation_template(
    ticket_id: int,
    title: str,
    department_name: str,
    assigned_agent_name: str,
    breach_time: str,
    manager_name: str,
    manager_email: str,
) -> str:
    safe_title = html.escape(title or "")
    safe_dept = html.escape(department_name or "Unassigned Department")
    safe_agent = html.escape(assigned_agent_name or "Unassigned")
    safe_breach = html.escape(str(breach_time or ""))
    safe_mgr = html.escape(manager_name or "Department Manager")
    content = f"""
        <div class="card">
            <div class="card-header" style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%);">
                <div class="ticket-number">SLA OVERBREACH ESCALATION • Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_mgr},</p>
                <p>Ticket <strong>#{ticket_id}</strong> has breached its SLA threshold and has been automatically escalated to <strong>High</strong> priority.</p>

                <div class="message-box" style="border-left-color: #dc2626; background: #fef2f2;">
                    <p style="margin: 4px 0;"><strong>Ticket ID:</strong> #{ticket_id}</p>
                    <p style="margin: 4px 0;"><strong>Subject:</strong> {safe_title}</p>
                    <p style="margin: 4px 0;"><strong>Department:</strong> {safe_dept}</p>
                    <p style="margin: 4px 0;"><strong>Assigned Agent:</strong> {safe_agent}</p>
                    <p style="margin: 4px 0;"><strong>Breach Time:</strong> {safe_breach}</p>
                </div>

                <div class="footer">
                    {generate_view_ticket_button(manager_email, ticket_id)}
                    <p>Please review and prioritize resolution immediately.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_ticket_closed_agent_template(
    ticket_id: int,
    title: str,
    closing_reason: str,
    agent_name: str,
    agent_email: str,
    status_label: str = "closed",
) -> str:
    safe_title = html.escape(title or "")
    safe_agent = html.escape(agent_name or "Agent")
    safe_reason = html.escape(closing_reason or "No reason provided").replace("\n", "<br>")
    safe_status = html.escape((status_label or "closed").lower())
    reason_heading = "Resolution Summary" if safe_status == "resolved" else "Closing Reason"
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_agent},</p>
                <p>The ticket #{ticket_id} - "{safe_title}" has been {safe_status}.</p>
                
                <div class="message-box">
                    <div class="sender-name">{reason_heading}</div>
                    <div class="message-content">{safe_reason}</div>
                </div>
                
                <div class="footer">
                    {generate_view_ticket_button(agent_email, ticket_id)}
                    <p>Thank you for your support.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_ticket_closed_requester_template(
    ticket_id: int,
    title: str,
    closing_reason: str,
    requester_name: str,
    requester_email: str,
    status_label: str = "closed",
) -> str:
    safe_title = html.escape(title or "")
    safe_requester = html.escape(requester_name or "there")
    safe_reason = html.escape(closing_reason or "Your inquiry has been addressed.").replace("\n", "<br>")
    safe_status = html.escape((status_label or "closed").lower())
    reason_heading = "Resolution Summary" if safe_status == "resolved" else "Closing Reason"
    content = f"""
        <div class="card">
            <div class="card-header">
                <div class="ticket-number">Ticket #{ticket_id}</div>
                <h2 class="ticket-title">{safe_title}</h2>
            </div>
            <div class="card-body">
                <p>Dear {safe_requester},</p>
                <p>Your ticket #{ticket_id} - "{safe_title}" has been {safe_status}.</p>
                
                <div class="message-box">
                    <div class="sender-name">{reason_heading}</div>
                    <div class="message-content">{safe_reason}</div>
                </div>
                
                <div class="footer">
                    <p>If you need further assistance, please reply directly to this email.</p>
                    <p>Best regards,<br>Team Futurense</p>
                </div>
            </div>
        </div>
    """
    return BASE_HTML_TEMPLATE.format(content=content)

def get_password_reset_template(user_name: str, reset_url: str) -> str:
    safe_name = html.escape(user_name or "")
    safe_url = html.escape(reset_url or "", quote=True)
    return f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2196f3;">Password Reset Request</h2>
        <p>Hello {safe_name},</p>
        <p>We received a request to reset your password. If you didn't make this request, you can safely ignore this email.</p>
        <p>To reset your password, click the button below. This link will expire in 1 hour.</p>
        <div style="text-align: center; margin: 30px 0;">
            <a href="{safe_url}" 
               style="background-color: #2196f3; 
                      color: white; 
                      padding: 12px 24px; 
                      text-decoration: none; 
                      border-radius: 4px;
                      display: inline-block;">
                Reset Password
            </a>
        </div>
        <p style="color: #666; font-size: 0.9em;">
            If the button doesn't work, you can copy and paste this link into your browser:<br>
            <span style="color: #2196f3;">{safe_url}</span>
        </p>
        <p style="color: #666; font-size: 0.9em; margin-top: 30px;">
            This is an automated message, please do not reply to this email.
        </p>
    </div>
    """

def get_new_user_credentials_template(user_name: str, email: str, password: str, website_url: str, reset_url: str) -> str:
    safe_name = html.escape(user_name or "")
    safe_email = html.escape(email or "")
    safe_password = html.escape(password or "")
    safe_reset_url = html.escape(reset_url or "", quote=True)
    return f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
            <h1 style="color: #2196f3; margin: 0 0 10px 0; font-size: 24px;">Welcome to Ticksy</h1>
            <p style="color: #666; margin: 0;">Your account has been created successfully</p>
        </div>

        <p style="color: #444; font-size: 16px;">Hello {safe_name},</p>
        
        <p style="color: #444; line-height: 1.5;">Your Ticksy account has been created. Here are your login credentials:</p>
        
        <div style="background-color: #f8f9fa; border-left: 4px solid #2196f3; padding: 15px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Website URL:</strong> <a href="https://ticksy.futurense.com" style="color: #2196f3; text-decoration: none;">https://ticksy.futurense.com</a></p>
            <p style="margin: 5px 0;"><strong>Email:</strong> {safe_email}</p>
            <p style="margin: 5px 0;"><strong>Password:</strong> {safe_password}</p>
        </div>
        
        <p style="color: #444; line-height: 1.5;">
            To change your password, please click the button below:
        </p>
        
        <div style="margin: 30px 0; text-align: center;">
            <a href="{safe_reset_url}" 
               style="display: inline-block; background-color: #2196f3; color: white; 
                      text-decoration: none; padding: 12px 24px; border-radius: 4px; 
                      font-weight: bold;">
                Reset Your Password
            </a>
        </div>
        
        <div style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0;">
            <p style="color: #856404; margin: 0;">
                If you're unable to use the button, you can change your password by clicking the "Forgot Password" link on the login page. Simply enter your email, and you will receive a password reset link.
            </p>
        </div>
        
        <p style="color: #666; font-size: 0.9em; margin-top: 30px;">
            If the button doesn't work, you can copy and paste this link into your browser:<br>
            <span style="color: #2196f3;">{safe_reset_url}</span>
        </p>
        
        <p style="color: #666; font-size: 0.9em; margin-top: 30px;">
            This is an automated message, please do not reply to this email.
        </p>
    </div>
    """
