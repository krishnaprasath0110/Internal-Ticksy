"""
Production Cutover Clean-Slate Reset Script for Ticksy.

SAFE BY DEFAULT:
- Running without `--execute --confirm-wipe` performs a read-only DRY RUN.
- Preserves core RBAC `roles`, ticket `statuses`, `system_settings`, and the designated Admin account.
- Wipes test tickets, threads, activities, notifications, categories, teams, departments,
  processed email tracking, and all non-admin user accounts.

Usage (from D:\\Tixxy\\Internal-Ticksy\\backend):
  Dry-run (safe preview):
    python scripts/prepare_production_clean_slate.py

  Execute cutover wipe (ONLY on production deployment day):
    python scripts/prepare_production_clean_slate.py --execute --confirm-wipe --admin-email admin@company.com
"""

import argparse
import os
import sys
from typing import Dict, Optional

from sqlalchemy import func, inspect, text
from sqlalchemy.orm import Session

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.dirname(SCRIPT_DIR)
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.db.models.role import Role  # noqa: E402
from app.db.models.user import User  # noqa: E402


# Tables cleared in foreign-key-safe order.
# Core seed/config tables (`roles`, `statuses`, `system_settings`) are ALWAYS preserved.
WIPE_TABLE_ORDER = [
    "ticket_embeddings",
    "knowledge_embeddings",
    "knowledge_document_chunks",
    "knowledge_documents",
    "notifications",
    "ticket_activity",
    "ticket_threads",
    "tickets",
    "canned_responses",
    "categories",
    "user_transfer_history",
    "processed_emails",
    "graph_mailbox_checkpoints",
    "used_password_reset_tokens",
    # Note: `users` is filtered selectively to keep the chosen Admin account.
    "teams",
    "departments",
]


def _resolve_preserved_admin(db: Session, admin_email: Optional[str] = None) -> User:
    query = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(func.lower(Role.name) == "admin", User.is_active == True)
    )
    if admin_email:
        admin_user = query.filter(func.lower(User.email) == admin_email.strip().lower()).first()
    else:
        admin_user = query.order_by(User.id.asc()).first()

    if not admin_user:
        target = f" matching '{admin_email}'" if admin_email else ""
        raise RuntimeError(
            f"Aborting clean-slate reset: no active Admin account{target} found to preserve."
        )
    return admin_user


def clean_slate_reset(
    db: Session,
    *,
    admin_email: Optional[str] = None,
    execute: bool = False,
    confirm_wipe: bool = False,
    keep_support_emails: bool = True,
) -> Dict:
    """
    Preview or execute a clean-slate production cutover reset.

    Only executes destructive deletes when BOTH `execute=True` and `confirm_wipe=True`.
    """
    preserved_admin = _resolve_preserved_admin(db, admin_email=admin_email)
    existing_tables = set(inspect(db.bind).get_table_names())

    tables_to_wipe = list(WIPE_TABLE_ORDER)
    if not keep_support_emails:
        tables_to_wipe.append("support_email_accounts")

    counts = {}
    for tbl in tables_to_wipe:
        if tbl in existing_tables:
            counts[tbl] = int(db.execute(text(f"SELECT COUNT(*) FROM {tbl}")).scalar() or 0)

    non_admin_count = int(
        db.query(func.count(User.id)).filter(User.id != preserved_admin.id).scalar() or 0
    )
    counts["users_to_delete"] = non_admin_count

    should_execute = bool(execute and confirm_wipe)
    if not should_execute:
        return {
            "mode": "dry_run",
            "preserved_admin": {
                "id": preserved_admin.id,
                "name": preserved_admin.name,
                "email": preserved_admin.email,
            },
            "row_counts": counts,
        }

    # Execute atomically in FK-safe order
    try:
        for tbl in tables_to_wipe:
            if tbl == "teams" or tbl == "departments":
                continue
            if tbl in existing_tables:
                db.execute(text(f"DELETE FROM {tbl}"))

        # Detach any org refs from the preserved Admin account before wiping teams/departments
        preserved_admin.department_id = None
        preserved_admin.team_id = None
        preserved_admin.is_initial_agent = False
        db.flush()

        # Delete all non-admin users, then teams and departments
        db.query(User).filter(User.id != preserved_admin.id).delete(synchronize_session=False)
        if "teams" in existing_tables:
            db.execute(text("DELETE FROM teams"))
        if "departments" in existing_tables:
            db.execute(text("DELETE FROM departments"))

        # Reset Postgres sequences cleanly when running on PostgreSQL
        if db.bind and db.bind.dialect.name == "postgresql":
            for tbl in tables_to_wipe:
                if tbl in existing_tables:
                    seq_name = db.execute(
                        text("SELECT pg_get_serial_sequence(:tbl, 'id')"),
                        {"tbl": tbl},
                    ).scalar()
                    if seq_name:
                        db.execute(text(f"SELECT setval('{seq_name}', 1, false)"))

        db.commit()
    except Exception:
        db.rollback()
        raise

    return {
        "mode": "executed",
        "preserved_admin": {
            "id": preserved_admin.id,
            "name": preserved_admin.name,
            "email": preserved_admin.email,
        },
        "deleted_counts": counts,
    }


def main():
    parser = argparse.ArgumentParser(
        description="Ticksy Production Cutover Clean-Slate Reset (Dry-run by default)"
    )
    parser.add_argument(
        "--admin-email",
        default=None,
        help="Email of the active Admin user to preserve (default: earliest active admin).",
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="Apply changes instead of dry-run (must also pass --confirm-wipe).",
    )
    parser.add_argument(
        "--confirm-wipe",
        action="store_true",
        help="Explicit safety confirmation required with --execute.",
    )
    parser.add_argument(
        "--wipe-support-emails",
        action="store_true",
        help="Also delete configured support_email_accounts rows (kept by default).",
    )
    args = parser.parse_args()

    from app.db.session import SessionLocal

    with SessionLocal() as db:
        result = clean_slate_reset(
            db,
            admin_email=args.admin_email,
            execute=args.execute,
            confirm_wipe=args.confirm_wipe,
            keep_support_emails=not args.wipe_support_emails,
        )

    print(f"Mode: {result['mode']}")
    print(f"Preserved Admin: {result['preserved_admin']}")
    if result["mode"] == "dry_run":
        print("Planned table deletions (NO DATA WAS MODIFIED):")
        for k, v in result["row_counts"].items():
            print(f"  - {k}: {v}")
        print("\nTo execute on deployment day, pass BOTH --execute and --confirm-wipe.")
    else:
        print("Clean-slate wipe completed successfully. Deleted counts:")
        for k, v in result["deleted_counts"].items():
            print(f"  - {k}: {v}")


if __name__ == "__main__":
    main()
