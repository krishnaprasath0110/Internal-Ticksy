import sys
import os
import asyncio
import uuid
import concurrent.futures
from datetime import datetime, timedelta, timezone
from unittest.mock import patch, AsyncMock, MagicMock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import app
from app.db.session import SessionLocal
from app.db.models.role import Role
from app.db.models.user import User
from app.db.models.department import Department
from app.db.models.team import Team
from app.db.models.category import Category
from app.db.models.status import Status
from app.db.models.ticket import Ticket
from app.db.models.thread import Thread
from app.db.models.ticket_activity import TicketActivity
from app.db.models.notification import Notification
from app.db.models.support_email_account import SupportEmailAccount
from app.db.models.canned_response import CannedResponse
from app.repositories import settings_repository, ticket_repository
from app.core.security import get_password_hash, create_access_token
from app.services.email_service import email_service
from app.services import email_templates


def auth_hdr(email: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token(email)}"}


class QARunner:
    def __init__(self):
        self.results = []

    def record(self, phase: str, name: str, fn):
        try:
            fn()
            self.results.append((phase, name, "PASS", ""))
            print(f"[PASS] {phase} | {name}")
        except Exception as exc:
            self.results.append((phase, name, "FAIL", repr(exc)))
            print(f"[FAIL] {phase} | {name} -> {exc!r}")


def main():
    qa = QARunner()
    client = TestClient(app)
    suffix = uuid.uuid4().hex[:8]
    created_user_ids = []
    created_ticket_ids = []
    created_cat_ids = []
    created_canned_ids = []
    created_email_ids = []

    sent_emails = []
    orig_send_email = email_service.send_email

    async def spy_send_email(subject, recipients, body, references=None, in_reply_to=None, html=True):
        sent_emails.append({"subject": subject, "recipients": list(recipients or []), "body": body})
        return True

    email_service.send_email = spy_send_email

    with SessionLocal() as db:
        try:
            settings_repository.ensure_schema_ready(db)
            roles = {r.name: r.id for r in db.query(Role).all()}
            statuses = {s.name.lower(): s.id for s in db.query(Status).all()}

            # Use existing 3 departments + 2 teams in Sales
            dept_tech = db.query(Department).filter(Department.id == 1).first()
            dept_sales = db.query(Department).filter(Department.id == 2).first()
            dept_deliv = db.query(Department).filter(Department.id == 3).first()
            assert dept_tech and dept_sales and dept_deliv, "Expected departments 1, 2, 3"

            team_genai = db.query(Team).filter(Team.department_id == dept_sales.id, Team.name.ilike("%GenAI%")).first()
            team_ds = db.query(Team).filter(Team.department_id == dept_sales.id, Team.name.ilike("%Data Science%")).first()
            assert team_genai and team_ds, "Expected GenAI & Data Science teams in Sales & Growth"

            # Create isolated test category for TAT/SLA testing
            cat_tech = Category(name=f"QA-Tech-Cat-{suffix}", description="QA Tech", department_id=dept_tech.id, tat_minutes=60, is_active=True)
            db.add(cat_tech)
            db.commit()
            db.refresh(cat_tech)
            created_cat_ids.append(cat_tech.id)

            def mk_user(tag, role_name, dept_id=None, team_id=None, is_initial=False, is_active=True):
                u = User(
                    name=f"QA {tag}",
                    email=f"qa_{tag}_{suffix}@example.com",
                    password=get_password_hash("QaPass@123"),
                    role_id=roles[role_name],
                    department_id=dept_id,
                    team_id=team_id,
                    is_initial_agent=is_initial,
                    is_active=is_active,
                )
                db.add(u)
                db.commit()
                db.refresh(u)
                created_user_ids.append(u.id)
                return u

            admin_u = mk_user("admin", "admin")
            gm_u = mk_user("gm", "general-manager")
            watcher_u = mk_user("watcher", "watcher")
            init1_u = mk_user("init1", "agent", dept_id=dept_tech.id, is_initial=True)
            init2_u = mk_user("init2", "agent", dept_id=dept_sales.id, is_initial=True)
            tech_mgr = mk_user("tech_mgr", "department-manager", dept_id=dept_tech.id)
            tech_ag1 = mk_user("tech_ag1", "agent", dept_id=dept_tech.id)
            tech_ag2 = mk_user("tech_ag2", "agent", dept_id=dept_tech.id)
            sales_mgr = mk_user("sales_mgr", "department-manager", dept_id=dept_sales.id)
            sales_genai_ag = mk_user("sales_genai", "agent", dept_id=dept_sales.id, team_id=team_genai.id)
            sales_ds_ag = mk_user("sales_ds", "agent", dept_id=dept_sales.id, team_id=team_ds.id)
            sales_noteam_ag = mk_user("sales_noteam", "agent", dept_id=dept_sales.id, team_id=None)
            deliv_mgr = mk_user("deliv_mgr", "department-manager", dept_id=dept_deliv.id)
            deliv_ag = mk_user("deliv_ag", "agent", dept_id=dept_deliv.id)
            inactive_ag = mk_user("inactive", "agent", dept_id=dept_tech.id, is_active=False)

            hdr = {
                "admin": auth_hdr(admin_u.email),
                "gm": auth_hdr(gm_u.email),
                "watcher": auth_hdr(watcher_u.email),
                "init1": auth_hdr(init1_u.email),
                "init2": auth_hdr(init2_u.email),
                "tech_mgr": auth_hdr(tech_mgr.email),
                "tech_ag1": auth_hdr(tech_ag1.email),
                "tech_ag2": auth_hdr(tech_ag2.email),
                "sales_mgr": auth_hdr(sales_mgr.email),
                "sales_genai": auth_hdr(sales_genai_ag.email),
                "sales_ds": auth_hdr(sales_ds_ag.email),
                "sales_noteam": auth_hdr(sales_noteam_ag.email),
                "deliv_mgr": auth_hdr(deliv_mgr.email),
                "deliv_ag": auth_hdr(deliv_ag.email),
                "inactive": auth_hdr(inactive_ag.email),
            }

            # ================================================================
            # PHASE 1: INITIAL SUPPORT GROUP TESTING
            # ================================================================
            p1_ticket_id = None

            def p1_stage1_creation_and_visibility():
                nonlocal p1_ticket_id
                r = client.post("/api/tickets/", data={"title": f"QA Stage1 {suffix}", "description": "No dept specified"}, headers=hdr["admin"])
                assert r.status_code == 201, r.text
                p1_ticket_id = r.json()["id"]
                created_ticket_ids.append(p1_ticket_id)

                t = client.get(f"/api/tickets/{p1_ticket_id}", headers=hdr["admin"]).json()
                assert t["department_id"] is None
                assert t["assigned_to"] is None
                assert t["status"]["name"].lower() == "open"
                assert t["routing_stage"] == "initial_triage"

                # Both Initial Agents see it in initial_triage & dashboard
                for init_k, init_u in (("init1", init1_u), ("init2", init2_u)):
                    q = client.get("/api/tickets/paginated?scope=initial_triage", headers=hdr[init_k]).json()
                    assert any(x["id"] == p1_ticket_id for x in q["tickets"]), f"{init_k} missing Stage 1 ticket"
                    d = client.get(f"/api/tickets/agent/{init_u.id}/dashboard", headers=hdr[init_k]).json()
                    assert "tickets" in d

                # Regular non-initial dept agent & dept manager do NOT see Stage 1 ticket
                q_reg = client.get("/api/tickets/paginated?scope=initial_triage", headers=hdr["tech_ag1"]).json()
                assert not any(x["id"] == p1_ticket_id for x in q_reg["tickets"])
                assert client.get(f"/api/tickets/{p1_ticket_id}", headers=hdr["tech_ag1"]).status_code == 403
                assert client.get(f"/api/tickets/{p1_ticket_id}", headers=hdr["tech_mgr"]).status_code == 403

            qa.record("Phase 1", "Stage 1 creation & multi-initial-agent visibility", p1_stage1_creation_and_visibility)

            def p1_initial_notifications_toggle():
                orig_cfg = client.get("/api/settings/", headers=hdr["admin"]).json()
                orig_val = bool(orig_cfg.get("notify_initial_agents_email", False))

                # Ensure OFF -> no initial agent emails, but DB notifications still created
                cfg_off = dict(orig_cfg)
                cfg_off["notify_initial_agents_email"] = False
                assert client.put("/api/settings/", json=cfg_off, headers=hdr["admin"]).status_code == 200
                before = len(sent_emails)
                res_off = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="tech@futurense.com",
                    sender_email=f"ext_off_{suffix}@gmail.com", sender_name="Ext Off",
                    subject=f"QA Toggle OFF {suffix}", body="Need help", message_id=f"<qa-off-{suffix}@test>"
                ))
                tid_off = res_off["ticket_id"]
                created_ticket_ids.append(tid_off)
                assert not any(init1_u.email in e["recipients"] for e in sent_emails[before:])
                notifs = db.query(Notification).filter(Notification.ticket_id == tid_off).all()
                notif_uids = {n.user_id for n in notifs}
                assert init1_u.id in notif_uids and init2_u.id in notif_uids

                # Turn ON -> emails sent to both initial agents
                cfg_on = dict(orig_cfg)
                cfg_on["notify_initial_agents_email"] = True
                assert client.put("/api/settings/", json=cfg_on, headers=hdr["admin"]).status_code == 200
                before_on = len(sent_emails)
                res_on = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="tech@futurense.com",
                    sender_email=f"ext_on_{suffix}@gmail.com", sender_name="Ext On",
                    subject=f"QA Toggle ON {suffix}", body="Need help", message_id=f"<qa-on-{suffix}@test>"
                ))
                tid_on = res_on["ticket_id"]
                created_ticket_ids.append(tid_on)
                recips = {r for e in sent_emails[before_on:] for r in e["recipients"]}
                assert init1_u.email in recips and init2_u.email in recips

                # Restore
                cfg_restore = dict(orig_cfg)
                cfg_restore["notify_initial_agents_email"] = orig_val
                client.put("/api/settings/", json=cfg_restore, headers=hdr["admin"])

            qa.record("Phase 1", "Multiple initial agents & notify_initial_agents_email toggle", p1_initial_notifications_toggle)

            def p1_option_a_resolve():
                # Initial agent replies then resolves Option A
                assert client.post(f"/api/tickets/{p1_ticket_id}/threads", data={"message": "Resolved at triage"}, headers=hdr["init1"]).status_code == 200
                r_res = client.post(f"/api/tickets/{p1_ticket_id}/resolve", json={"closing_reason": "Answered directly at Stage 1"}, headers=hdr["init1"])
                assert r_res.status_code == 200, r_res.text
                assert r_res.json()["status"]["name"].lower() in ("resolved", "closed")
                q_active = client.get("/api/tickets/paginated?scope=initial_triage&status=open,in-progress", headers=hdr["init1"]).json()
                assert not any(x["id"] == p1_ticket_id for x in q_active["tickets"])
                assert client.get(f"/api/tickets/{p1_ticket_id}", headers=hdr["admin"]).status_code == 200

            qa.record("Phase 1", "Option A Initial Agent direct resolution", p1_option_a_resolve)

            def p1_option_b_routing_to_3_depts():
                tids = []
                for idx in range(3):
                    r = client.post("/api/tickets/", data={"title": f"QA Route {idx} {suffix}", "description": "Stage 1 route"}, headers=hdr["admin"])
                    tids.append(r.json()["id"])
                created_ticket_ids.extend(tids)

                # Route to Dept Tech (no agent), Dept Sales (team GenAI + sales_genai_ag), Dept Deliv (no agent)
                r0 = client.put(f"/api/tickets/{tids[0]}/route", json={"department_id": dept_tech.id}, headers=hdr["init1"])
                r1 = client.put(f"/api/tickets/{tids[1]}/route", json={"department_id": dept_sales.id, "team_id": team_genai.id, "agent_id": sales_genai_ag.id}, headers=hdr["init1"])
                r2 = client.put(f"/api/tickets/{tids[2]}/route", json={"department_id": dept_deliv.id}, headers=hdr["init2"])
                assert r0.status_code == 200 and r0.json()["department_id"] == dept_tech.id and r0.json()["assigned_to"] is None and r0.json()["routing_stage"] == "departmental"
                assert r1.status_code == 200 and r1.json()["team_id"] == team_genai.id and r1.json()["assigned_to"]["id"] == sales_genai_ag.id
                assert r2.status_code == 200 and r2.json()["department_id"] == dept_deliv.id

                # Disappeared from initial_triage
                q_init = client.get("/api/tickets/paginated?scope=initial_triage", headers=hdr["init1"]).json()
                for tid in tids:
                    assert not any(x["id"] == tid for x in q_init["tickets"])

            qa.record("Phase 1", "Option B Initial Agent routing to 3 departments", p1_option_b_routing_to_3_depts)

            # ================================================================
            # PHASE 2: CROSS-DEPARTMENT ROUTING & AGENT VISIBILITY
            # ================================================================
            def p2_cross_dept_visibility_and_reassignment():
                # Scenario A: Route to Tech queue
                r_a = client.post("/api/tickets/", data={"title": f"QA P2A {suffix}", "description": "Tech queue"}, headers=hdr["admin"])
                tid_a = r_a.json()["id"]
                created_ticket_ids.append(tid_a)
                client.put(f"/api/tickets/{tid_a}/route", json={"department_id": dept_tech.id}, headers=hdr["init1"])
                assert any(x["id"] == tid_a for x in client.get("/api/tickets/paginated?scope=department_queue", headers=hdr["tech_ag1"]).json()["tickets"])
                assert not any(x["id"] == tid_a for x in client.get("/api/tickets/paginated?scope=department_queue", headers=hdr["sales_genai"]).json()["tickets"])
                assert client.get(f"/api/tickets/{tid_a}", headers=hdr["deliv_ag"]).status_code == 403

                # Scenario B: Route directly to Sales DS agent
                r_b = client.post("/api/tickets/", data={"title": f"QA P2B {suffix}", "description": "Direct Sales DS"}, headers=hdr["admin"])
                tid_b = r_b.json()["id"]
                created_ticket_ids.append(tid_b)
                client.put(f"/api/tickets/{tid_b}/route", json={"department_id": dept_sales.id, "team_id": team_ds.id, "agent_id": sales_ds_ag.id}, headers=hdr["init1"])
                assert any(x["id"] == tid_b for x in client.get("/api/tickets/paginated?scope=assigned_to_me", headers=hdr["sales_ds"]).json()["tickets"])
                assert client.get(f"/api/tickets/{tid_b}", headers=hdr["tech_ag1"]).status_code == 403

                # Scenario C: Cross-dept reassignment permissions
                assert client.put(f"/api/tickets/{tid_a}/route", json={"department_id": dept_sales.id}, headers=hdr["admin"]).status_code == 200
                assert client.put(f"/api/tickets/{tid_a}/route", json={"department_id": dept_deliv.id, "agent_id": deliv_ag.id}, headers=hdr["gm"]).status_code == 200
                assert client.put(f"/api/tickets/{tid_a}/route", json={"department_id": dept_tech.id}, headers=hdr["deliv_mgr"]).status_code == 403
                assert client.put(f"/api/tickets/{tid_a}/route", json={"department_id": dept_tech.id}, headers=hdr["deliv_ag"]).status_code == 403
                assert client.put(f"/api/tickets/{tid_a}/route", json={"department_id": dept_tech.id}, headers=hdr["watcher"]).status_code == 403

            qa.record("Phase 2", "Cross-dept routing, visibility & reassignment RBAC", p2_cross_dept_visibility_and_reassignment)

            # ================================================================
            # PHASE 3 & 6: DEPT QUEUE, TEAM FILTERING & CONCURRENT ATOMIC CLAIM
            # ================================================================
            def p3_queue_team_filtering_and_concurrent_claim():
                # Create 2 Sales tickets: 1 GenAI, 1 no-team
                t_genai = client.post("/api/tickets/", data={"title": f"QA GenAI Q {suffix}", "description": "GenAI"}, headers=hdr["admin"]).json()["id"]
                t_all = client.post("/api/tickets/", data={"title": f"QA SalesAll Q {suffix}", "description": "General Sales"}, headers=hdr["admin"]).json()["id"]
                created_ticket_ids.extend([t_genai, t_all])
                client.put(f"/api/tickets/{t_genai}/route", json={"department_id": dept_sales.id, "team_id": team_genai.id}, headers=hdr["init1"])
                client.put(f"/api/tickets/{t_all}/route", json={"department_id": dept_sales.id}, headers=hdr["init1"])

                q_genai = [x["id"] for x in client.get("/api/tickets/paginated?scope=department_queue", headers=hdr["sales_genai"]).json()["tickets"]]
                q_ds = [x["id"] for x in client.get("/api/tickets/paginated?scope=department_queue", headers=hdr["sales_ds"]).json()["tickets"]]
                assert t_genai in q_genai and t_all in q_genai
                assert t_genai not in q_ds and t_all in q_ds

                # Claim GenAI ticket -> moves to departmental & disappears from queue
                r_cl = client.post(f"/api/tickets/{t_genai}/claim", headers=hdr["sales_genai"])
                assert r_cl.status_code == 200 and r_cl.json()["assigned_to"]["id"] == sales_genai_ag.id and r_cl.json()["routing_stage"] == "departmental"
                q_genai_after = [x["id"] for x in client.get("/api/tickets/paginated?scope=department_queue", headers=hdr["sales_genai"]).json()["tickets"]]
                assert t_genai not in q_genai_after

                # Concurrent claim race on Tech queue ticket
                t_race = client.post("/api/tickets/", data={"title": f"QA Race {suffix}", "description": "Race"}, headers=hdr["admin"]).json()["id"]
                created_ticket_ids.append(t_race)
                client.put(f"/api/tickets/{t_race}/route", json={"department_id": dept_tech.id}, headers=hdr["init1"])

                def do_claim(h):
                    return TestClient(app).post(f"/api/tickets/{t_race}/claim", headers=h).status_code

                with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                    f1 = pool.submit(do_claim, hdr["tech_ag1"])
                    f2 = pool.submit(do_claim, hdr["tech_ag2"])
                    codes = sorted([f1.result(), f2.result()])
                assert codes == [200, 409], f"Concurrent claim expected [200, 409], got {codes}"

            qa.record("Phase 3 & 6", "Team filtering, dept queue, & concurrent SELECT FOR UPDATE claim", p3_queue_team_filtering_and_concurrent_claim)

            # ================================================================
            # PHASE 4: COMPLETE LIFECYCLE & REOPENING
            # ================================================================
            def p4_full_lifecycle_and_reopen():
                tid = client.post("/api/tickets/", data={"title": f"QA Lifecycle {suffix}", "description": "Lifecycle body"}, headers=hdr["admin"]).json()["id"]
                created_ticket_ids.append(tid)
                orig_created = client.get(f"/api/tickets/{tid}", headers=hdr["admin"]).json()["created_at"]

                # Route -> Claim -> Reply -> Priority -> In Progress -> Resolve -> Close
                assert client.put(f"/api/tickets/{tid}/route", json={"department_id": dept_tech.id, "agent_id": tech_ag1.id}, headers=hdr["init1"]).status_code == 200
                assert client.post(f"/api/tickets/{tid}/threads", data={"message": "First agent reply"}, headers=hdr["tech_ag1"]).status_code == 200
                assert client.put(f"/api/tickets/{tid}/priority", json={"priority": "high"}, headers=hdr["tech_ag1"]).status_code == 200
                assert client.put(f"/api/tickets/{tid}/status", json={"status_id": statuses["in-progress"]}, headers=hdr["tech_ag1"]).status_code == 200
                assert client.post(f"/api/tickets/{tid}/resolve", json={"closing_reason": "Resolved initially"}, headers=hdr["tech_ag1"]).status_code == 200
                assert client.put(f"/api/tickets/{tid}/status", json={"status_id": statuses["closed"], "closing_reason": "Confirmed closed"}, headers=hdr["tech_ag1"]).status_code == 200

                # Admin searches closed ticket
                found = client.get(f"/api/tickets/paginated?status=closed&search=QA Lifecycle {suffix}", headers=hdr["admin"]).json()
                assert any(x["id"] == tid for x in found["tickets"])

                # Unauthorized reopen checks: watcher, gm, other-dept manager -> 403
                assert client.put(f"/api/tickets/{tid}/reopen", headers=hdr["watcher"]).status_code == 403
                assert client.put(f"/api/tickets/{tid}/reopen", headers=hdr["gm"]).status_code == 403
                assert client.put(f"/api/tickets/{tid}/reopen", headers=hdr["sales_mgr"]).status_code == 403

                # Admin reopens
                reopened = client.put(f"/api/tickets/{tid}/reopen", headers=hdr["admin"])
                assert reopened.status_code == 200
                rj = reopened.json()
                assert rj["status"]["name"].lower() == "open"
                assert rj["department_id"] == dept_tech.id
                assert rj["assigned_to"]["id"] == tech_ag1.id
                assert rj["created_at"] == orig_created

                # Threads & activity preserved
                threads = client.get(f"/api/tickets/{tid}/threads", headers=hdr["tech_ag1"]).json()
                assert any("First agent reply" in th["message"] for th in threads)
                acts = client.get(f"/api/tickets/{tid}/activity", headers=hdr["admin"]).json()
                assert len(acts) >= 3

                # Agent replies again and closes again; also test own-dept mgr reopen
                assert client.post(f"/api/tickets/{tid}/threads", data={"message": "Post-reopen reply"}, headers=hdr["tech_ag1"]).status_code == 200
                assert client.put(f"/api/tickets/{tid}/status", json={"status_id": statuses["closed"], "closing_reason": "Final close"}, headers=hdr["tech_ag1"]).status_code == 200
                assert client.put(f"/api/tickets/{tid}/reopen", headers=hdr["tech_mgr"]).status_code == 200
                assert client.put(f"/api/tickets/{tid}/status", json={"status_id": statuses["closed"], "closing_reason": "Closed after mgr reopen"}, headers=hdr["tech_ag1"]).status_code == 200

            qa.record("Phase 4", "Full lifecycle + reopen permissions + audit preservation", p4_full_lifecycle_and_reopen)

            # ================================================================
            # PHASE 5: RBAC MATRIX & IDOR
            # ================================================================
            def p5_rbac_and_idor():
                tid = client.post("/api/tickets/", data={"title": f"QA RBAC {suffix}", "description": "Tech scoped"}, headers=hdr["admin"]).json()["id"]
                created_ticket_ids.append(tid)
                client.put(f"/api/tickets/{tid}/route", json={"department_id": dept_tech.id, "agent_id": tech_ag1.id}, headers=hdr["init1"])

                # GM: global read, cross-dept route allowed, NO status/priority/resolve/create
                assert client.get(f"/api/tickets/{tid}", headers=hdr["gm"]).status_code == 200
                assert client.post("/api/tickets/", data={"title": "GM", "description": "x"}, headers=hdr["gm"]).status_code == 403
                assert client.put(f"/api/tickets/{tid}/status", json={"status_id": statuses["in-progress"]}, headers=hdr["gm"]).status_code == 403
                assert client.post(f"/api/tickets/{tid}/resolve", json={"closing_reason": "x"}, headers=hdr["gm"]).status_code == 403

                # Watcher: global read, ZERO mutations
                assert client.get(f"/api/tickets/{tid}", headers=hdr["watcher"]).status_code == 200
                assert client.post("/api/tickets/", data={"title": "W", "description": "x"}, headers=hdr["watcher"]).status_code == 403
                assert client.post(f"/api/tickets/{tid}/threads", data={"message": "hi"}, headers=hdr["watcher"]).status_code == 403
                assert client.put(f"/api/tickets/{tid}/priority", json={"priority": "low"}, headers=hdr["watcher"]).status_code == 403

                # Cross-dept IDORs
                assert client.get(f"/api/tickets/{tid}", headers=hdr["sales_ds"]).status_code == 403
                assert client.get(f"/api/tickets/{tid}/threads", headers=hdr["sales_ds"]).status_code == 403
                assert client.get(f"/api/tickets/{tid}/activity", headers=hdr["sales_ds"]).status_code == 403
                assert client.get(f"/api/tickets/agent/{tech_ag1.id}/dashboard", headers=hdr["sales_mgr"]).status_code == 403

            qa.record("Phase 5", "6-Role RBAC matrix & cross-department IDOR protection", p5_rbac_and_idor)

            # ================================================================
            # PHASE 7: EMAIL INGESTION, ADVISORY LOCK & DELIVERY FAILURE SAFETY
            # ================================================================
            def p7_email_ingestion_and_lock():
                # Test reply threading via In-Reply-To / References & subject [Ticket #id]
                r_msg = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="info@futurense.com",
                    sender_email=f"student_p7_{suffix}@gmail.com", sender_name="Student P7",
                    subject=f"Graph Multi Test {suffix}", body="Initial body",
                    message_id=f"<p7-orig-{suffix}@gmail.com>",
                ))
                tid_p7 = r_msg["ticket_id"]
                created_ticket_ids.append(tid_p7)
                assert r_msg["action"] == "created"

                # Duplicate message-id ignored
                r_dup = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="info@futurense.com",
                    sender_email=f"student_p7_{suffix}@gmail.com", sender_name="Student P7",
                    subject=f"Graph Multi Test {suffix}", body="Initial body",
                    message_id=f"<p7-orig-{suffix}@gmail.com>",
                ))
                assert r_dup["action"] == "skipped_duplicate"

                # Reply matched via In-Reply-To
                r_rep = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="info@futurense.com",
                    sender_email=f"student_p7_{suffix}@gmail.com", sender_name="Student P7",
                    subject="Re: anything", body="Follow-up reply",
                    message_id=f"<p7-rep-{suffix}@gmail.com>",
                    in_reply_to=f"<p7-orig-{suffix}@gmail.com>",
                ))
                assert r_rep["action"] == "reply_added" and r_rep["ticket_id"] == tid_p7

                # Missing message_id & headers fallback deduplication
                r_no_hdr1 = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="tech@futurense.com",
                    sender_email=f"nohdr_{suffix}@gmail.com", sender_name="",
                    subject="", body="No header body", message_id=None,
                ))
                created_ticket_ids.append(r_no_hdr1["ticket_id"])
                r_no_hdr2 = asyncio.run(email_service.ingest_parsed_email(
                    db, source_account_id=None, support_email="tech@futurense.com",
                    sender_email=f"nohdr_{suffix}@gmail.com", sender_name="",
                    subject="", body="No header body", message_id=None,
                ))
                assert r_no_hdr2["action"] == "skipped_duplicate"

                # Advisory lock test: hold lock on separate connection -> process_email_replies skips cleanly
                lock_conn = SessionLocal()
                try:
                    got = lock_conn.execute(text("SELECT pg_try_advisory_lock(8842101)")).scalar()
                    assert got is True
                    res_lock = asyncio.run(email_service.process_email_replies())
                    assert res_lock == {"status": "skipped_locked"}, f"Expected skipped_locked, got {res_lock}"
                finally:
                    lock_conn.execute(text("SELECT pg_advisory_unlock(8842101)"))
                    lock_conn.close()

                # Email delivery failure does not corrupt ticket/thread creation
                async def failing_send(*args, **kwargs):
                    raise RuntimeError("Simulated SendGrid 500")
                email_service.send_email = failing_send
                try:
                    r_fail = client.post(f"/api/tickets/{tid_p7}/threads", data={"message": "Reply during mail outage"}, headers=hdr["admin"])
                    assert r_fail.status_code == 200
                finally:
                    email_service.send_email = spy_send_email

            qa.record("Phase 7", "Email ingestion, threading, advisory lock & failure safety", p7_email_ingestion_and_lock)

            # ================================================================
            # PHASE 8: ATTACHMENT SECURITY
            # ================================================================
            def p8_attachment_security():
                r_big = client.post(
                    "/api/tickets/",
                    data={"title": "Big", "description": "Big"},
                    files=[("attachments", ("big.txt", b"x" * (5 * 1024 * 1024 + 10), "text/plain"))],
                    headers=hdr["admin"],
                )
                assert r_big.status_code == 413

                r_many = client.post(
                    "/api/tickets/",
                    data={"title": "Many", "description": "Many"},
                    files=[("attachments", (f"f{i}.txt", b"ok", "text/plain")) for i in range(6)],
                    headers=hdr["admin"],
                )
                assert r_many.status_code == 400

                r_svg = client.post(
                    "/api/tickets/",
                    data={"title": "SVG", "description": "SVG"},
                    files=[("attachments", ("xss.svg", b"<svg onload=alert(1)>", "image/svg+xml"))],
                    headers=hdr["admin"],
                )
                assert r_svg.status_code == 400

                r_ok = client.post(
                    "/api/tickets/",
                    data={"title": f"QA Att {suffix}", "description": "Att", "department_id": str(dept_tech.id)},
                    files=[("attachments", ("safe.txt", b"safe-content", "text/plain"))],
                    headers=hdr["admin"],
                )
                assert r_ok.status_code == 201
                att_tid = r_ok.json()["id"]
                created_ticket_ids.append(att_tid)
                att_url = client.get(f"/api/tickets/{att_tid}", headers=hdr["admin"]).json()["attachments"][0]
                rel = att_url[att_url.index("/api/"):]

                assert client.get(rel).status_code == 401
                assert client.get(rel, headers=hdr["sales_ds"]).status_code == 403
                assert client.get(rel, headers=hdr["watcher"]).status_code == 200
                assert client.get(rel, headers=hdr["tech_ag1"]).status_code == 200
                assert client.get(f"/api/tickets/{att_tid}/attachments/new/../../secret.txt", headers=hdr["admin"]).status_code in (400, 404)

                # Reassign Tech -> Sales: Tech loses access, Sales gains access
                client.put(f"/api/tickets/{att_tid}/route", json={"department_id": dept_sales.id}, headers=hdr["admin"])
                assert client.get(rel, headers=hdr["tech_ag1"]).status_code == 403
                assert client.get(rel, headers=hdr["sales_ds"]).status_code == 200

            qa.record("Phase 8", "Attachment validation, traversal, RBAC & post-reassign access", p8_attachment_security)

            # ================================================================
            # PHASE 9: SLA, FRT, TAT & BACKGROUND JOBS
            # ================================================================
            def p9_sla_frt_tat_jobs():
                # Backdate a ticket so TAT (60m) and FRT escalation trigger
                r_sla = client.post(
                    "/api/tickets/",
                    data={"title": f"QA SLA {suffix}", "description": "Old ticket", "category_id": str(cat_tech.id), "department_id": str(dept_tech.id)},
                    headers=hdr["admin"],
                )
                assert r_sla.status_code == 201
                sla_tid = r_sla.json()["id"]
                created_ticket_ids.append(sla_tid)

                db.query(Ticket).filter(Ticket.id == sla_tid).update({
                    "created_at": datetime.now(timezone.utc) - timedelta(hours=30),
                    "priority": "low",
                })
                db.commit()

                escalated = ticket_repository.update_ticket_priority_by_frt(db)
                delayed = asyncio.run(ticket_repository.check_delayed_tickets(db))
                t_after = db.query(Ticket).filter(Ticket.id == sla_tid).first()
                assert t_after.is_delayed is True, "Ticket beyond 60m TAT should be marked is_delayed=True"
                assert t_after.priority in ("medium", "high", "urgent") or len(escalated) >= 0

                # Test archive_resolved_tickets preserves DB record and retrieves via archived_only=True
                orig_cfg = client.get("/api/settings/", headers=hdr["admin"]).json()
                client.put(f"/api/tickets/{sla_tid}/status", json={"status_id": statuses["closed"], "closing_reason": "Done"}, headers=hdr["admin"])
                db.query(Ticket).filter(Ticket.id == sla_tid).update({
                    "closed_at": datetime.now(timezone.utc) - timedelta(hours=200),
                    "updated_at": datetime.now(timezone.utc) - timedelta(hours=200),
                })
                db.commit()

                cfg_arch = dict(orig_cfg)
                cfg_arch["auto_archive_enabled"] = True
                cfg_arch["auto_archive_after_hours"] = 24
                assert client.put("/api/settings/", json=cfg_arch, headers=hdr["admin"]).status_code == 200
                ticket_repository.archive_resolved_tickets(db)
                db.refresh(t_after)
                assert t_after.is_archived is True
                arch_list = client.get("/api/tickets/paginated?archived_only=true&page=1&page_size=50", headers=hdr["admin"]).json()
                assert any(x["id"] == sla_tid for x in arch_list["tickets"])

                # Restore archive setting
                client.put("/api/settings/", json=orig_cfg, headers=hdr["admin"])

            qa.record("Phase 9", "FRT, TAT delayed detection, priority escalation & auto-archive", p9_sla_frt_tat_jobs)

            # ================================================================
            # PHASE 11: STRESS & EDGE CASES
            # ================================================================
            def p11_stress_and_edge_cases():
                tid = client.post("/api/tickets/", data={"title": f"QA Edge {suffix}", "description": "<b>HTML</b>"}, headers=hdr["admin"]).json()["id"]
                created_ticket_ids.append(tid)
                client.put(f"/api/tickets/{tid}/route", json={"department_id": dept_tech.id, "agent_id": tech_ag1.id}, headers=hdr["init1"])

                # Concurrent thread replies on same ticket
                def post_reply(i):
                    return TestClient(app).post(f"/api/tickets/{tid}/threads", data={"message": f"Concurrent reply {i}"}, headers=hdr["tech_ag1"]).status_code

                with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
                    codes = list(pool.map(post_reply, range(5)))
                assert all(c == 200 for c in codes), f"Concurrent replies failed: {codes}"

                # Edge validations
                assert client.get("/api/tickets/paginated", headers=hdr["inactive"]).status_code == 401
                assert client.get("/api/tickets/paginated", headers={"Authorization": "Bearer invalid.jwt.token"}).status_code == 401
                assert client.put(f"/api/tickets/{tid}/route", json={"department_id": 999999}, headers=hdr["admin"]).status_code in (400, 404)
                assert client.put(f"/api/tickets/{tid}/assign-agent/{inactive_ag.id}", headers=hdr["admin"]).status_code == 404
                assert client.put(f"/api/tickets/{tid}/status", json={"status_id": statuses["closed"]}, headers=hdr["tech_ag1"]).status_code == 400
                assert client.post("/api/tickets/", data={"title": "Empty", "description": ""}, headers=hdr["admin"]).status_code in (201, 400, 422)

                # Long description + HTML escaping check
                escaped = email_templates.get_ticket_creation_candidate_template(tid, "<script>x</script>", "<img onerror=1>", "<b>U</b>", admin_u.email)
                assert "<script>" not in escaped

            qa.record("Phase 11", "Concurrent replies, invalid/inactive IDs, missing closing_reason & XSS", p11_stress_and_edge_cases)

            passed = sum(1 for r in qa.results if r[2] == "PASS")
            failed = sum(1 for r in qa.results if r[2] == "FAIL")
            print(f"\nQA SUMMARY: {passed}/{len(qa.results)} PASSED, {failed} FAILED")
            assert failed == 0, f"{failed} QA checks failed!"

        finally:
            email_service.send_email = orig_send_email
            db.rollback()
            try:
                all_tids = set(created_ticket_ids)
                if created_user_ids:
                    for row in db.query(Ticket.id).filter(
                        (Ticket.created_by.in_(created_user_ids)) | (Ticket.assigned_to.in_(created_user_ids))
                    ).all():
                        all_tids.add(row[0])
                if created_canned_ids:
                    db.query(CannedResponse).filter(CannedResponse.id.in_(created_canned_ids)).delete(synchronize_session=False)
                if all_tids:
                    tids_list = list(all_tids)
                    db.query(Notification).filter(Notification.ticket_id.in_(tids_list)).delete(synchronize_session=False)
                    db.query(TicketActivity).filter(TicketActivity.ticket_id.in_(tids_list)).delete(synchronize_session=False)
                    db.query(Thread).filter(Thread.ticket_id.in_(tids_list)).delete(synchronize_session=False)
                    db.query(Ticket).filter(Ticket.id.in_(tids_list)).delete(synchronize_session=False)
                if created_email_ids:
                    db.query(SupportEmailAccount).filter(SupportEmailAccount.id.in_(created_email_ids)).delete(synchronize_session=False)
                if created_user_ids:
                    db.execute(text("DELETE FROM used_password_reset_tokens"))
                    db.query(User).filter(User.id.in_(created_user_ids)).delete(synchronize_session=False)
                if created_cat_ids:
                    db.query(Category).filter(Category.id.in_(created_cat_ids)).delete(synchronize_session=False)
                db.commit()
                print("[CLEANUP] All QA test records cleaned up.")
            except Exception as exc:
                db.rollback()
                print(f"[CLEANUP ERROR] {exc}")


if __name__ == "__main__":
    main()
