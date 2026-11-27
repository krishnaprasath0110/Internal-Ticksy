import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "08_QUALITY_AND_AUDIT")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. SECURITY_AUDIT.odt
doc1 = OdtDocument("Security Audit Report")
doc1.add_title_page(
    title="Ticksy Technical Security & Vulnerability Audit",
    subtitle="Code-Level Security Assessment, Threat Modeling, and Remediation Roadmap",
    doc_info={"Document ID": "SEC-AUDIT-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Executive Security Summary",
    "Authentication & Token Vulnerability Assessment",
    "Authorization & Horizontal Privilege Escalation",
    "Input Validation & Injection Analysis",
    "Classified Security Findings Matrix"
])
doc1.add_heading("1. Classified Security Findings Matrix", 1)
doc1.add_table(["Severity", "Vulnerability Finding", "Affected File / Line", "Impact & Risk", "Recommended Remediation"], [
    ["HIGH", "Email Login Token Long Validity (7 Days)", "core/security.py:44", "If an email link is intercepted, an attacker gains 7-day session access", "Reduce email link validity to 1-2 hours max"],
    ["HIGH", "Plaintext Program Email Password in DB", "db/models/program.py:18", "Database compromise exposes IMAP mailbox credentials", "Encrypt email passwords using AWS KMS or Fernet symmetric encryption"],
    ["MEDIUM", "Wildcard CORS Headers Allowed", "app/main.py:151", "Exposing all headers via allow_headers=['*'] increases attack surface", "Restrict headers strictly to Authorization, Content-Type, Accept"],
    ["MEDIUM", "Direct File Upload without MIME Validation", "services/s3_service.py:30", "Uploads rely on client-supplied Content-Type; potential malware hosting", "Validate file magic bytes via python-magic before S3 upload"],
    ["LOW", "Overly Permissive JWT Expiration (24h)", "core/config.py:13", "Stolen access tokens remain valid for 24 hours without revocation", "Implement short-lived tokens (15m) paired with rotating refresh tokens"]
])
doc1.save(os.path.join(OUT_DIR, "SECURITY_AUDIT.odt"))

# 2. PERFORMANCE_AUDIT.odt
doc2 = OdtDocument("Performance Audit Report")
doc2.add_title_page(
    title="Ticksy Performance & Database Query Efficiency Audit",
    subtitle="Profiling of API Response Times, In-Memory Filtering, and Database Index Bottlenecks",
    doc_info={"Document ID": "PERF-AUDIT-01", "Revision": "v1.0.0"}
)
doc2.add_heading("1. Confirmed Performance Bottlenecks", 1)
doc2.add_table(["Finding", "Impact", "Location in Code", "Remediation"], [
    ["Massive Default Pagination Limit (2000)", "Loads 2000 records into memory; 500KB+ JSON payloads", "api/endpoints/tickets.py:126", "Reduce default limit to 25 or 50 records per page"],
    ["Python-Side Time Difference Filtering", "Fetches all tickets from DB then loops in Python to compute hours", "repositories/ticket_repository.py:669", "Move calculations to PostgreSQL using EXTRACT(EPOCH FROM ...)"],
    ["N+1 Batch Lookup in Ticket Formatting", "Executes 1 separate SQL query per ticket to find batch", "repositories/ticket_repository.py:391", "Batch load user batches with UserBatch.user_id.in_(creator_ids)"],
    ["Missing Database Indexes on Foreign Keys", "Full table scans on status_id, category_id, created_by", "PostgreSQL schema", "Execute DATABASE_INDEXES.sql adding 31 composite & single indexes"]
])
doc2.save(os.path.join(OUT_DIR, "PERFORMANCE_AUDIT.odt"))

# 3. TESTING_STRATEGY.odt
doc3 = OdtDocument("Testing Strategy & Verification Plan")
doc3.add_title_page(
    title="Ticksy Comprehensive Testing Strategy & Quality Assurance Plan",
    subtitle="Unit, Integration, API, Concurrency, and End-to-End Test Specifications",
    doc_info={"Document ID": "TEST-STRAT-01", "Revision": "v1.0.0"}
)
doc3.add_heading("1. Current Test State & Gap Analysis", 1)
doc3.add_paragraph("An audit of the repository reveals that **automated tests are completely absent from the backend codebase**. The frontend contains only the CRA boilerplate `App.test.js`.")
doc3.add_alert("A comprehensive Pytest test suite must be implemented immediately to guarantee regression safety during refactoring.", "critical", "Zero Backend Test Coverage")

doc3.add_heading("2. Target Testing Architecture", 1)
doc3.add_table(["Test Category", "Tool / Framework", "Target Code Layer", "Scope & Coverage Target"], [
    ["Unit Tests", "pytest, pytest-mock", "Core security, password hashing, routing logic", "100% of mathematical & formula logic"],
    ["API Integration Tests", "pytest-asyncio, httpx.AsyncClient", "FastAPI routers under /api", "All 96 endpoints tested with valid & invalid auth"],
    ["Database Integration Tests", "pytest, SQLite / Test PostgreSQL", "SQLAlchemy repositories & queries", "Verify N+1 batch loading, status updates, aggregations"],
    ["Frontend Component Tests", "Jest, React Testing Library", "TicketView, TicketList, PriorityMetrics", "Form submission, error toasts, priority badge rendering"]
])
doc3.save(os.path.join(OUT_DIR, "TESTING_STRATEGY.odt"))

# 4. TECHNICAL_DEBT.odt
doc4 = OdtDocument("Technical Debt Analysis")
doc4.add_title_page(
    title="Ticksy Technical Debt Audit & Refactoring Roadmap",
    subtitle="Assessment of Architectural Debt, Anti-Patterns, and Maintainability Hazards",
    doc_info={"Document ID": "TECH-DEBT-01", "Revision": "v1.0.0"}
)
doc4.add_heading("1. Categorized Technical Debt Catalog", 1)
doc4.add_table(["Category", "Technical Debt Item", "Code Location", "Remediation Complexity"], [
    ["Code Duplication", "Duplicate create_access_token definitions with differing expiration semantics", "core/security.py vs core/auth.py", "Low — consolidate into single security module"],
    ["Anti-Pattern", "In-process APScheduler embedded inside web API process", "backend/app/main.py", "Medium — extract scheduler into Celery / Redis worker"],
    ["Data Typing", "Category.tat_minutes represents hours rather than minutes", "db/models/category.py:13", "Medium — rename column to tat_hours or store in actual minutes"],
    ["Architecture", "Direct synchronous requests to internal API from email service", "services/email_service.py:682", "Low — call repository functions directly instead of HTTP loopback"]
])
doc4.save(os.path.join(OUT_DIR, "TECHNICAL_DEBT.odt"))

print("08_QUALITY_AND_AUDIT successfully created.")
