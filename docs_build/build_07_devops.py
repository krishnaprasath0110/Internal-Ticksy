import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "07_DEVOPS")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. LOCAL_SETUP.odt
doc1 = OdtDocument("Local Development Setup Guide")
doc1.add_title_page(
    title="Ticksy Local Development Environment Setup Manual",
    subtitle="Zero-to-Hero Bootstrapping Guide for Engineering Workstations",
    doc_info={"Document ID": "OPS-DOC-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Hardware & Software Prerequisites",
    "PostgreSQL Database Initialization",
    "FastAPI Backend Environment Setup",
    "React 18 SPA Frontend Setup",
    "Verification Smoke Testing"
])
doc1.add_heading("1. PostgreSQL Database Setup", 1)
doc1.add_code_block("""# Connect to local PostgreSQL
psql -U postgres

# Create database
CREATE DATABASE fut_helpdesk;
CREATE USER ticksy_dev WITH ENCRYPTED PASSWORD 'dev_secret';
GRANT ALL PRIVILEGES ON DATABASE fut_helpdesk TO ticksy_dev;
\\q
""", "PostgreSQL Database Creation")

doc1.add_heading("2. Launching Services Concurrently", 1)
doc1.add_paragraph("In terminal 1 (Backend):")
doc1.add_code_block("cd backend && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000")
doc1.add_paragraph("In terminal 2 (Frontend):")
doc1.add_code_block("cd frontend && npm start")
doc1.save(os.path.join(OUT_DIR, "LOCAL_SETUP.odt"))

# 2. ENVIRONMENT_CONFIGURATION.odt
doc2 = OdtDocument("Environment Configuration Reference")
doc2.add_title_page(
    title="Ticksy Environment Configuration Specification",
    subtitle="Complete Variable Reference for Local, Staging, and Production Environments",
    doc_info={"Document ID": "OPS-DOC-02", "Revision": "v1.0.0"}
)
doc2.add_heading("1. Backend Environment Variables (`backend/.env`)", 1)
doc2.add_table(["Variable Name", "Required?", "Default / Example Value", "Description & Usage"], [
    ["DATABASE_URL", "YES", "postgresql://user:pass@host:5432/fut_helpdesk", "PostgreSQL database connection string"],
    ["SECRET_KEY", "YES", "super-secret-random-key", "HMAC-SHA256 secret key for signing JWT tokens"],
    ["ALGORITHM", "YES", "HS256", "JWT cryptographic signature algorithm"],
    ["ACCESS_TOKEN_EXPIRE_MINUTES", "YES", "1440", "JWT token validity lifetime (1440m = 24 hours)"],
    ["BACKEND_CORS_ORIGINS", "YES", "[\"http://localhost:3000\",\"https://ticksy.futurense.com\"]", "JSON array of allowed browser origins"],
    ["API_URL", "YES", "http://localhost:8000/api", "Public API URL used by internal services and email links"],
    ["FRONTEND_URL", "YES", "http://localhost:3000", "Base frontend web URL for redirection and emails"],
    ["AWS_ACCESS_KEY_ID", "YES", "AKIA...", "AWS IAM access key with S3 put_object permissions"],
    ["AWS_SECRET_ACCESS_KEY", "YES", "secret...", "AWS IAM secret key"],
    ["AWS_REGION", "YES", "ap-south-1", "AWS region hosting S3 bucket (Mumbai)"],
    ["AWS_S3_BUCKET", "YES", "fut-helpdesk", "Target S3 bucket name for attachments"],
    ["SMTP_HOST", "NO", "smtp.sendgrid.net", "Outbound SMTP server hostname"],
    ["SMTP_PORT", "NO", "587", "SMTP port (STARTTLS)"],
    ["SMTP_USER", "NO", "apikey", "SendGrid username"],
    ["SENDGRID_API_KEY", "YES", "SG....", "SendGrid API key for transactional emails"],
    ["EMAILS_FROM_EMAIL", "NO", "tech@futurense.com", "Verified SendGrid sender address"],
    ["IMAP_HOST", "NO", "imap.gmail.com", "Inbound email IMAP host"],
    ["IMAP_PORT", "NO", "993", "IMAP SSL port"],
    ["GEMINI_API_KEY", "YES", "AIza...", "Google Generative AI key for embeddings and RAG"],
    ["MOODLE_SECRET_KEY", "YES", "moodle_shared_secret", "Secret key validating Moodle SSO JWT tokens"],
    ["MOODLE_ISSUER", "NO", "moodle", "Expected Moodle JWT issuer claim"]
])
doc2.save(os.path.join(OUT_DIR, "ENVIRONMENT_CONFIGURATION.odt"))

# 3. PRODUCTION_DEPLOYMENT.odt
doc3 = OdtDocument("Production Deployment Architecture")
doc3.add_title_page(
    title="Ticksy Production Deployment & CI/CD Runbook",
    subtitle="Deployment Protocols for Firebase Hosting, AWS Compute, and RDS PostgreSQL",
    doc_info={"Document ID": "OPS-DOC-03", "Revision": "v1.0.0"}
)
doc3.add_heading("1. Frontend Production Deployment (Firebase)", 1)
doc3.add_paragraph("The React frontend is hosted on **Firebase Hosting** (Project ID: `helpdesk-edfa3`). Deployment steps:")
doc3.add_code_block("""# 1. Update frontend/src/config.js to point to production API
export const API_URL = 'https://helpdesk-backend.futurense.com/api';

# 2. Build production React bundle
cd frontend
npm run build

# 3. Deploy build artifacts to Firebase
firebase login
firebase use helpdesk-edfa3
firebase deploy --only hosting
""", "Firebase Hosting Deployment")

doc3.add_heading("2. Backend Production Deployment (AWS)", 1)
doc3.add_paragraph("The FastAPI backend runs on AWS compute behind an Application Load Balancer (ALB) terminating HTTPS:")
doc3.add_bullet("1. Production environment variables are injected via AWS Systems Manager Parameter Store or Secrets Manager.")
doc3.add_bullet("2. Uvicorn is spawned using multiple workers behind Gunicorn or supervisor: `uvicorn app.main:app --workers 4 --host 0.0.0.0 --port 8000`.")
doc3.add_bullet("3. AWS Security Groups restrict RDS PostgreSQL port 5432 ingress strictly to backend EC2/ECS security groups.")
doc3.save(os.path.join(OUT_DIR, "PRODUCTION_DEPLOYMENT.odt"))

# 4. TROUBLESHOOTING.odt
doc4 = OdtDocument("DevOps Troubleshooting Manual")
doc4.add_title_page(
    title="Ticksy Production Troubleshooting & Incident Response Manual",
    subtitle="Diagnostic Procedures, Common Failure Modes, and Remediation Protocols",
    doc_info={"Document ID": "OPS-DOC-04", "Revision": "v1.0.0"}
)
doc4.add_heading("1. Common Failure Modes & Diagnostic Runbook", 1)
doc4.add_table(["Symptom", "Root Cause", "Diagnostic Command", "Remediation Action"], [
    ["CORS errors in browser", "Origin missing in BACKEND_CORS_ORIGINS", "Check browser console Network tab", "Add exact frontend domain to BACKEND_CORS_ORIGINS and restart backend"],
    ["401 Unauthorized redirect loop", "Expired JWT or mismatched SECRET_KEY", "Check localStorage token & expiry", "Ensure SECRET_KEY remains static across restarts; log in again"],
    ["Attachment upload failure", "Bad S3 credentials or bucket CORS", "Check backend logs for botocore.ClientError", "Verify AWS_ACCESS_KEY_ID and S3 bucket CORS policy"],
    ["Email tickets not ingested", "IMAP connection failure or unread mail rejected", "Check app/services/email_service.py logs", "Verify sender email has role='employee' and IMAP credentials are valid"],
    ["Priority values not updating", "APScheduler thread pool stalled", "Check hourly logs for 'Updated priority'", "Restart API service to revive scheduler lifespan"]
])
doc4.save(os.path.join(OUT_DIR, "TROUBLESHOOTING.odt"))

print("07_DEVOPS successfully created.")
