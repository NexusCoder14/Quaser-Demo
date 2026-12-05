import json
import os
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from models import (
    Agent, AuditLog, Borrower, ContactLog, OutboxMessage, Payment, Promise, SystemSettings, User
)
from services import append_audit_log, allocate_agent

DEMO_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "demo_data")


def reset_and_seed(db: Session):
    db.query(User).delete()
    db.query(AuditLog).delete()
    db.query(Payment).delete()
    db.query(Promise).delete()
    db.query(OutboxMessage).delete()
    db.query(ContactLog).delete()
    db.query(Borrower).delete()
    db.query(Agent).delete()
    db.query(SystemSettings).delete()
    db.commit()

    now_ist = datetime.now(timezone(timedelta(hours=5, minutes=30)))
    settings = SystemSettings(
        default_missed_emis_limit=3,
        default_dpd_limit=90,
        simulated_ist_hour=11,
        simulated_date=now_ist.strftime("%Y-%m-%d"),
    )
    db.add(settings)
    db.commit()

    with open(os.path.join(DEMO_DIR, "agents.json"), "r", encoding="utf-8") as f:
        agents_data = json.load(f)

    agents_by_name = {}
    for a in agents_data:
        agent = Agent(
            name=a["name"],
            city=a["city"],
            pin_codes=a["pin_codes"],
            lat=a["lat"],
            lng=a["lng"],
            route_json=json.dumps(a.get("route", [])),
            active=True,
        )
        db.add(agent)
        db.flush()
        agents_by_name[a["name"]] = agent
    db.commit()

    with open(os.path.join(DEMO_DIR, "borrowers.json"), "r", encoding="utf-8") as f:
        borrowers_data = json.load(f)

    borrowers_by_acc = {}
    for idx, row in enumerate(borrowers_data):
        agent = allocate_agent(db, row["pin_code"])
        b = Borrower(
            account_number=row["account_number"],
            name=row["name"],
            phone=row["phone"],
            city=row["city"],
            state=row["state"],
            pin_code=row["pin_code"],
            lat=row["lat"],
            lng=row["lng"],
            overdue_amount=float(row["overdue_amount"]),
            emi_amount=float(row["emi_amount"]),
            days_past_due=int(row["days_past_due"]),
            missed_emis=int(row["missed_emis"]),
            broken_promises=int(row["broken_promises"]),
            failed_auto_debits=int(row["failed_auto_debits"]),
            assigned_agent_id=agent.id if agent else None,
            sentiment=row.get("sentiment", "neutral"),
            created_at=datetime.now(timezone.utc) - timedelta(days=min(180, (idx * 3) + 10)),
        )
        db.add(b)
        db.flush()
        append_audit_log(
            db,
            b.id,
            "System",
            "CASE_CREATED",
            f"Loaded {b.account_number} (Overdue Rs {b.overdue_amount:.0f}, DPD {b.days_past_due})",
        )
        borrowers_by_acc[b.account_number] = b

    # Seed pending promises on LN-1002 & LN-1005 for Next-Day escalation demo
    today_str = settings.simulated_date
    if "LN-1002" in borrowers_by_acc:
        db.add(Promise(borrower_id=borrowers_by_acc["LN-1002"].id, amount=15000.0, due_date=today_str, status="pending"))
    if "LN-1005" in borrowers_by_acc:
        db.add(Promise(borrower_id=borrowers_by_acc["LN-1005"].id, amount=11000.0, due_date=today_str, status="pending"))

    # Seed a few historical confirmed payments so Dashboard has real non-zero metrics
    for acc in ["LN-1004", "LN-1010", "LN-1012"]:
        if acc in borrowers_by_acc:
            b = borrowers_by_acc[acc]
            paid_amt = b.emi_amount
            b.confirmed_paid_amount = paid_amt
            db.add(Payment(
                borrower_id=b.id,
                transaction_id=f"TXN-HIST-{acc}",
                amount=paid_amt,
                status="success",
                receipt_number=f"RCPT-{acc[-4:]}",
            ))

    # Seed Users from /demo_data/users.json
    with open(os.path.join(DEMO_DIR, "users.json"), "r", encoding="utf-8") as f:
        users_data = json.load(f)

    for u in users_data:
        agent_id = agents_by_name[u["agent_name"]].id if u.get("agent_name") in agents_by_name else None
        borrower_id = borrowers_by_acc[u["borrower_account"]].id if u.get("borrower_account") in borrowers_by_acc else None
        db.add(User(
            username=u["username"],
            password_hash=u["password_hash"],
            role=u["role"],
            display_name=u["display_name"],
            agent_id=agent_id,
            borrower_id=borrower_id,
        ))

    db.commit()
