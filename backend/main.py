import csv
import io
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import Base, engine, get_db, SessionLocal
from models import (
    Agent, AuditLog, Borrower, ContactLog, OutboxMessage, Payment, Promise, SystemSettings, User
)
from seed import reset_and_seed
from services import (
    allocate_agent,
    analyze_borrower_note,
    append_audit_log,
    check_contact_guard,
    compute_risk_score,
    create_jwt,
    decode_jwt,
    get_current_date_str,
    hash_password,
    is_defaulted,
    sign_webhook_payload,
    verify_audit_chain,
    verify_password,
    verify_webhook_signature,
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="RecoverIQ API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    db = SessionLocal()
    try:
        if db.query(Borrower).count() == 0:
            reset_and_seed(db)
    finally:
        db.close()


def get_settings(db: Session) -> SystemSettings:
    s = db.query(SystemSettings).first()
    if not s:
        s = SystemSettings()
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


def require_not_executive(role: str):
    if role in ("Executive", "Borrower"):
        raise HTTPException(status_code=403, detail="Access denied for this role.")


def require_manager(role: str):
    if role not in ("L2 Manager", "L1 Manager"):
        raise HTTPException(status_code=403, detail="Manager role (L2 or L1) required.")


def serialize_borrower(b: Borrower, settings: SystemSettings) -> dict:
    risk = compute_risk_score(b)
    return {
        "id": b.id,
        "account_number": b.account_number,
        "name": b.name,
        "phone": b.phone,
        "city": b.city,
        "state": b.state,
        "pin_code": b.pin_code,
        "lat": b.lat,
        "lng": b.lng,
        "overdue_amount": b.overdue_amount,
        "emi_amount": b.emi_amount,
        "days_past_due": b.days_past_due,
        "missed_emis": b.missed_emis,
        "broken_promises": b.broken_promises,
        "failed_auto_debits": b.failed_auto_debits,
        "assigned_agent_id": b.assigned_agent_id,
        "assigned_agent_name": b.assigned_agent.name if b.assigned_agent else None,
        "status": b.status,
        "pause_until": b.pause_until.isoformat() if b.pause_until else None,
        "pause_reason": b.pause_reason,
        "pause_approved": b.pause_approved,
        "escalation_level": b.escalation_level,
        "sentiment": b.sentiment,
        "confirmed_paid_amount": b.confirmed_paid_amount,
        "proposed_due_date": b.proposed_due_date,
        "risk_score": risk["score"],
        "risk_band": risk["band"],
        "risk_reasons": risk["reasons"],
        "is_defaulted": is_defaulted(b, settings),
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "RecoverIQ"}


class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    agent_name = None
    if user.agent_id:
        ag = db.query(Agent).filter(Agent.id == user.agent_id).first()
        agent_name = ag.name if ag else None
    token = create_jwt({
        "sub": user.username,
        "role": user.role,
        "display_name": user.display_name,
        "agent_id": user.agent_id,
        "agent_name": agent_name,
        "borrower_id": user.borrower_id,
    })
    return {
        "access_token": token,
        "user": {
            "username": user.username,
            "role": user.role,
            "display_name": user.display_name,
            "agent_id": user.agent_id,
            "agent_name": agent_name,
            "borrower_id": user.borrower_id,
        },
    }


class RegisterRequest(BaseModel):
    username: str
    password: str
    display_name: str
    role: str = "Borrower"  # Borrower, Field Agent, L1 Manager, L2 Manager, Executive


@app.post("/api/auth/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=400, detail="Username already exists.")
    if payload.role not in ("Borrower", "Field Agent", "L1 Manager", "L2 Manager", "Executive"):
        raise HTTPException(status_code=400, detail="Invalid role.")

    agent_id = None
    agent_name = None
    borrower_id = None
    if payload.role == "Field Agent":
        ag = db.query(Agent).first()
        if ag:
            agent_id = ag.id
            agent_name = ag.name
    elif payload.role == "Borrower":
        b = db.query(Borrower).first()
        if b:
            borrower_id = b.id

    user = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
        role=payload.role,
        display_name=payload.display_name or payload.username,
        agent_id=agent_id,
        borrower_id=borrower_id,
    )
    db.add(user)
    db.commit()
    token = create_jwt({
        "sub": user.username,
        "role": user.role,
        "display_name": user.display_name,
        "agent_id": agent_id,
        "agent_name": agent_name,
        "borrower_id": borrower_id,
    })
    return {
        "access_token": token,
        "user": {
            "username": user.username,
            "role": user.role,
            "display_name": user.display_name,
            "agent_id": agent_id,
            "agent_name": agent_name,
            "borrower_id": borrower_id,
        },
    }


@app.get("/api/auth/me")
def auth_me(authorization: str = Header("")):
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token.")
    claims = decode_jwt(authorization[7:])
    if not claims:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    return claims


def _require_borrower(authorization: str) -> dict:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    claims = decode_jwt(authorization[7:])
    if not claims or claims.get("role") != "Borrower" or not claims.get("borrower_id"):
        raise HTTPException(status_code=403, detail="Borrower access only.")
    return claims


@app.get("/api/borrower/me")
def get_my_borrower_portal(authorization: str = Header(""), db: Session = Depends(get_db)):
    claims = _require_borrower(authorization)
    b = db.query(Borrower).filter(Borrower.id == claims["borrower_id"]).first()
    if not b:
        raise HTTPException(status_code=404, detail="Loan account not found.")
    payments = db.query(Payment).filter(Payment.borrower_id == b.id).order_by(Payment.id.desc()).all()
    promises = db.query(Promise).filter(Promise.borrower_id == b.id).order_by(Promise.id.desc()).all()
    return {
        "id": b.id,
        "account_number": b.account_number,
        "name": b.name,
        "city": b.city,
        "overdue_amount": b.overdue_amount,
        "emi_amount": b.emi_amount,
        "days_past_due": b.days_past_due,
        "missed_emis": b.missed_emis,
        "status": b.status,
        "pause_reason": b.pause_reason,
        "proposed_due_date": b.proposed_due_date,
        "payments": [
            {
                "id": p.id,
                "transaction_id": p.transaction_id,
                "amount": p.amount,
                "status": p.status,
                "receipt_number": p.receipt_number,
                "created_at": p.created_at.isoformat(),
            }
            for p in payments
        ],
        "promises": [
            {
                "id": p.id,
                "amount": p.amount,
                "due_date": p.due_date,
                "status": p.status,
            }
            for p in promises
        ],
    }


class BorrowerReasonInput(BaseModel):
    reason_type: str
    note: str = ""


@app.post("/api/borrower/me/reason")
def submit_borrower_reason(payload: BorrowerReasonInput, authorization: str = Header(""), db: Session = Depends(get_db)):
    claims = _require_borrower(authorization)
    b = db.query(Borrower).filter(Borrower.id == claims["borrower_id"]).first()
    if not b:
        raise HTTPException(status_code=404, detail="Loan account not found.")
    text = f"{payload.reason_type} {payload.note}".strip()
    analysis = analyze_borrower_note(text, b.broken_promises)
    append_audit_log(
        db,
        b.id,
        b.name,
        "BORROWER_REASON_SUBMITTED",
        f"Borrower submitted: {payload.reason_type}. Note: {payload.note}. Engine suggested: {analysis['category']}",
    )
    db.commit()
    return {"message": "Submitted for staff review.", "detected": analysis["category"]}


@app.post("/api/borrower/me/promise")
def submit_borrower_promise(payload: dict, authorization: str = Header(""), db: Session = Depends(get_db)):
    claims = _require_borrower(authorization)
    b = db.query(Borrower).filter(Borrower.id == claims["borrower_id"]).first()
    if not b:
        raise HTTPException(status_code=404, detail="Loan account not found.")
    amt = float(payload.get("amount", b.emi_amount))
    due_date = str(payload.get("due_date", ""))
    if not due_date:
        raise HTTPException(status_code=400, detail="Due date is required.")
    db.add(Promise(borrower_id=b.id, amount=amt, due_date=due_date, status="pending"))
    append_audit_log(db, b.id, b.name, "BORROWER_PROMISE", f"Promised Rs {amt:.0f} on {due_date}")
    db.commit()
    return {"message": "Promise recorded."}


@app.post("/api/borrower/me/dispute")
def submit_borrower_dispute(payload: dict, authorization: str = Header(""), db: Session = Depends(get_db)):
    claims = _require_borrower(authorization)
    b = db.query(Borrower).filter(Borrower.id == claims["borrower_id"]).first()
    if not b:
        raise HTTPException(status_code=404, detail="Loan account not found.")
    utr = str(payload.get("utr", "")).strip()
    b.status = "dispute_paused"
    b.pause_reason = f"Borrower dispute (UTR: {utr or 'Pending'}) - 3-day pause"
    b.pause_until = datetime.now(timezone.utc) + timedelta(days=3)
    append_audit_log(db, b.id, b.name, "BORROWER_DISPUTE", f"Dispute raised. UTR: {utr}")
    db.commit()
    return {"message": "Dispute raised and reminders paused for 3 days."}


@app.post("/api/reset-demo")
def reset_demo(db: Session = Depends(get_db)):
    reset_and_seed(db)
    return {"message": "Demo data reset to 20 synthetic borrowers."}


@app.get("/api/settings")
def read_settings(db: Session = Depends(get_db)):
    s = get_settings(db)
    return {
        "default_missed_emis_limit": s.default_missed_emis_limit,
        "default_dpd_limit": s.default_dpd_limit,
        "simulated_ist_hour": s.simulated_ist_hour,
        "simulated_date": s.simulated_date,
    }


class SettingsUpdate(BaseModel):
    default_missed_emis_limit: Optional[int] = None
    default_dpd_limit: Optional[int] = None
    simulated_ist_hour: Optional[int] = None


@app.put("/api/settings")
def update_settings(
    payload: SettingsUpdate,
    x_role: str = Header("Agent"),
    db: Session = Depends(get_db),
):
    s = get_settings(db)
    if payload.default_missed_emis_limit is not None or payload.default_dpd_limit is not None:
        if x_role != "L1 Manager":
            raise HTTPException(status_code=403, detail="Only L1 Manager can change default flag limits.")
        if payload.default_missed_emis_limit is not None:
            s.default_missed_emis_limit = max(1, payload.default_missed_emis_limit)
        if payload.default_dpd_limit is not None:
            s.default_dpd_limit = max(1, payload.default_dpd_limit)

    if payload.simulated_ist_hour is not None:
        if not (0 <= payload.simulated_ist_hour <= 23):
            raise HTTPException(status_code=400, detail="Hour must be 0-23.")
        s.simulated_ist_hour = payload.simulated_ist_hour

    db.commit()
    db.refresh(s)
    return {
        "default_missed_emis_limit": s.default_missed_emis_limit,
        "default_dpd_limit": s.default_dpd_limit,
        "simulated_ist_hour": s.simulated_ist_hour,
        "simulated_date": s.simulated_date,
    }


@app.get("/api/agents")
def list_agents(db: Session = Depends(get_db)):
    agents = db.query(Agent).all()
    return [
        {
            "id": a.id,
            "name": a.name,
            "city": a.city,
            "pin_codes": a.pin_codes,
            "lat": a.lat,
            "lng": a.lng,
            "route": json.loads(a.route_json or "[]"),
            "workload": db.query(Borrower).filter(Borrower.assigned_agent_id == a.id, Borrower.status != "paid").count(),
        }
        for a in agents
    ]


@app.get("/api/borrowers")
def list_borrowers(
    x_role: str = Header("Agent"),
    x_agent_name: str = Header("Rohan Kulkarni"),
    db: Session = Depends(get_db),
):
    require_not_executive(x_role)
    settings = get_settings(db)
    query = db.query(Borrower)
    if x_role in ("Agent", "Field Agent"):
        agent = db.query(Agent).filter(Agent.name == x_agent_name).first()
        if not agent:
            return []
        query = query.filter(Borrower.assigned_agent_id == agent.id)

    borrowers = query.all()
    serialized = [serialize_borrower(b, settings) for b in borrowers]
    serialized.sort(key=lambda x: x["risk_score"], reverse=True)
    return serialized


@app.get("/api/borrowers/{borrower_id}")
def get_borrower(
    borrower_id: int,
    x_role: str = Header("Agent"),
    x_agent_name: str = Header("Rohan Kulkarni"),
    db: Session = Depends(get_db),
):
    require_not_executive(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")
    if x_role in ("Agent", "Field Agent") and (not b.assigned_agent or b.assigned_agent.name != x_agent_name):
        raise HTTPException(status_code=403, detail="Agents can only view their own assigned cases.")

    settings = get_settings(db)
    data = serialize_borrower(b, settings)
    data["contact_logs"] = [
        {
            "id": c.id,
            "agent_name": c.agent_name,
            "channel": c.channel,
            "outcome": c.outcome,
            "blocked_reason": c.blocked_reason,
            "notes": c.notes,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "location_label": c.location_label,
            "created_at": c.created_at.isoformat(),
        }
        for c in db.query(ContactLog).filter(ContactLog.borrower_id == b.id).order_by(ContactLog.id.desc()).all()
    ]
    data["outbox"] = [
        {
            "id": m.id,
            "channel": m.channel,
            "recipient": m.recipient,
            "body": m.body,
            "payment_link": m.payment_link,
            "created_at": m.created_at.isoformat(),
        }
        for m in db.query(OutboxMessage).filter(OutboxMessage.borrower_id == b.id).order_by(OutboxMessage.id.desc()).all()
    ]
    data["promises"] = [
        {
            "id": p.id,
            "amount": p.amount,
            "due_date": p.due_date,
            "status": p.status,
            "paid_amount": p.paid_amount,
            "created_at": p.created_at.isoformat(),
        }
        for p in db.query(Promise).filter(Promise.borrower_id == b.id).order_by(Promise.id.desc()).all()
    ]
    data["payments"] = [
        {
            "id": p.id,
            "transaction_id": p.transaction_id,
            "amount": p.amount,
            "status": p.status,
            "receipt_number": p.receipt_number,
            "created_at": p.created_at.isoformat(),
        }
        for p in db.query(Payment).filter(Payment.borrower_id == b.id).order_by(Payment.id.desc()).all()
    ]
    data["audit_logs"] = [
        {
            "id": a.id,
            "actor": a.actor,
            "action": a.action,
            "details": a.details,
            "prev_hash": a.prev_hash,
            "entry_hash": a.entry_hash,
            "created_at": a.created_at.isoformat(),
        }
        for a in db.query(AuditLog).filter(AuditLog.borrower_id == b.id).order_by(AuditLog.id.asc()).all()
    ]
    return data


@app.post("/api/borrowers/upload-csv")
async def upload_csv(
    file: UploadFile = File(...),
    x_role: str = Header("Agent"),
    db: Session = Depends(get_db),
):
    require_manager(x_role)
    content = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))

    created = 0
    duplicates = []
    errors = []
    seen_in_file = set()

    for idx, row in enumerate(reader, start=2):
        acc = (row.get("account_number") or "").strip()
        if not acc:
            errors.append(f"Row {idx}: missing account_number")
            continue
        if acc in seen_in_file or db.query(Borrower).filter(Borrower.account_number == acc).first():
            duplicates.append(acc)
            continue
        seen_in_file.add(acc)

        try:
            pin = (row.get("pin_code") or "400001").strip()
            agent = allocate_agent(db, pin)
            b = Borrower(
                account_number=acc,
                name=(row.get("name") or "Unknown").strip(),
                phone=(row.get("phone") or "+91-9800000000").strip(),
                city=(row.get("city") or "Mumbai").strip(),
                state=(row.get("state") or "Maharashtra").strip(),
                pin_code=pin,
                overdue_amount=float(row.get("overdue_amount") or 0),
                emi_amount=float(row.get("emi_amount") or 1000),
                days_past_due=int(row.get("days_past_due") or 0),
                missed_emis=int(row.get("missed_emis") or 0),
                broken_promises=int(row.get("broken_promises") or 0),
                failed_auto_debits=int(row.get("failed_auto_debits") or 0),
                assigned_agent_id=agent.id if agent else None,
            )
            db.add(b)
            db.flush()
            append_audit_log(db, b.id, x_role, "CSV_UPLOADED", f"Uploaded account {acc}")
            created += 1
        except Exception as exc:
            errors.append(f"Row {idx} ({acc}): {str(exc)}")

    db.commit()
    return {"created": created, "duplicates": duplicates, "errors": errors}


class ReassignRequest(BaseModel):
    agent_id: int


@app.post("/api/borrowers/{borrower_id}/reassign")
def reassign_borrower(
    borrower_id: int,
    payload: ReassignRequest,
    x_role: str = Header("Agent"),
    db: Session = Depends(get_db),
):
    require_manager(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    agent = db.query(Agent).filter(Agent.id == payload.agent_id).first()
    if not b or not agent:
        raise HTTPException(status_code=404, detail="Borrower or agent not found.")
    b.assigned_agent_id = agent.id
    append_audit_log(db, b.id, x_role, "REASSIGNED", f"Manually reassigned to {agent.name}")
    db.commit()
    return {"message": f"Reassigned to {agent.name}"}


class NoteRequest(BaseModel):
    note: str


@app.post("/api/borrowers/{borrower_id}/analyze-note")
def analyze_note(
    borrower_id: int,
    payload: NoteRequest,
    x_role: str = Header("Agent"),
    db: Session = Depends(get_db),
):
    require_not_executive(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")
    result = analyze_borrower_note(payload.note, b.broken_promises)
    return result


class ConfirmReasonRequest(BaseModel):
    category: str
    note: str
    proposed_due_date: Optional[str] = None


@app.post("/api/borrowers/{borrower_id}/confirm-reason")
def confirm_reason(
    borrower_id: int,
    payload: ConfirmReasonRequest,
    x_role: str = Header("Agent"),
    x_agent_name: str = Header("Rohan Kulkarni"),
    db: Session = Depends(get_db),
):
    require_not_executive(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")

    actor = x_agent_name if x_role == "Agent" else x_role
    if payload.category == "Hardship":
        b.status = "paused"
        b.pause_reason = "Hardship (pending manager review)"
        b.pause_until = datetime.now(timezone.utc) + timedelta(days=14)
        b.pause_approved = False
    elif payload.category == "Dispute":
        b.status = "dispute_paused"
        b.pause_reason = "Dispute - awaiting UTR/transaction ref (3-day pause)"
        b.pause_until = datetime.now(timezone.utc) + timedelta(days=3)
        b.pause_approved = False
    elif payload.category == "Timing mismatch":
        b.proposed_due_date = payload.proposed_due_date or (datetime.now(timezone.utc) + timedelta(days=7)).strftime("%Y-%m-%d")
    elif payload.category == "Follow-up risk":
        b.escalation_level = "L2" if b.escalation_level == "none" else "L1"

    append_audit_log(
        db,
        b.id,
        actor,
        "REASON_CONFIRMED",
        f"Category: {payload.category}. Note: {payload.note}",
    )
    db.commit()
    return {"message": f"Confirmed {payload.category}", "status": b.status, "escalation_level": b.escalation_level}


class ApprovePauseRequest(BaseModel):
    approved: bool
    expiry_days: int = 14


@app.post("/api/borrowers/{borrower_id}/approve-pause")
def approve_pause(
    borrower_id: int,
    payload: ApprovePauseRequest,
    x_role: str = Header("Agent"),
    db: Session = Depends(get_db),
):
    require_manager(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")
    if payload.approved:
        b.pause_approved = True
        b.pause_until = datetime.now(timezone.utc) + timedelta(days=payload.expiry_days)
        b.pause_reason = f"Approved by {x_role} (expires in {payload.expiry_days}d)"
        append_audit_log(db, b.id, x_role, "PAUSE_APPROVED", b.pause_reason)
    else:
        b.status = "active"
        b.pause_approved = False
        b.pause_until = None
        b.pause_reason = None
        append_audit_log(db, b.id, x_role, "PAUSE_REJECTED", f"Rejected/resumed by {x_role}")
    db.commit()
    return {"status": b.status, "pause_approved": b.pause_approved}


class ContactRequest(BaseModel):
    channel: str  # call, visit, sms, whatsapp, email
    outcome: str = "connected"
    notes: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_label: Optional[str] = None


@app.post("/api/borrowers/{borrower_id}/contact")
def log_contact(
    borrower_id: int,
    payload: ContactRequest,
    x_role: str = Header("Agent"),
    x_agent_name: str = Header("Rohan Kulkarni"),
    db: Session = Depends(get_db),
):
    require_not_executive(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")

    settings = get_settings(db)
    actor = x_agent_name if x_role == "Agent" else x_role
    allowed, reason = check_contact_guard(db, b, settings)
    if not allowed:
        blocked_log = ContactLog(
            borrower_id=b.id,
            agent_name=actor,
            channel=payload.channel,
            outcome="blocked",
            blocked_reason=reason,
            notes=payload.notes,
        )
        db.add(blocked_log)
        append_audit_log(db, b.id, actor, "CONTACT_BLOCKED", f"{payload.channel} blocked: {reason}")
        db.commit()
        raise HTTPException(status_code=403, detail=reason)

    log = ContactLog(
        borrower_id=b.id,
        agent_name=actor,
        channel=payload.channel,
        outcome=payload.outcome,
        notes=payload.notes,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label,
    )
    db.add(log)

    if payload.channel in ("sms", "whatsapp", "email"):
        payment_link = f"/pay/{b.id}"
        msg = OutboxMessage(
            borrower_id=b.id,
            channel=payload.channel,
            recipient=b.phone,
            body=f"Dear {b.name}, your overdue balance on {b.account_number} is Rs {b.overdue_amount:.0f}. Pay securely: {payment_link}",
            payment_link=payment_link,
        )
        db.add(msg)

    append_audit_log(db, b.id, actor, f"CONTACT_{payload.channel.upper()}", f"Outcome: {payload.outcome}")
    db.commit()
    return {"message": f"{payload.channel} logged successfully."}


class PromiseRequest(BaseModel):
    amount: float
    due_date: str


@app.post("/api/borrowers/{borrower_id}/promises")
def create_promise(
    borrower_id: int,
    payload: PromiseRequest,
    x_role: str = Header("Agent"),
    x_agent_name: str = Header("Rohan Kulkarni"),
    db: Session = Depends(get_db),
):
    require_not_executive(x_role)
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")
    p = Promise(borrower_id=b.id, amount=payload.amount, due_date=payload.due_date, status="pending")
    db.add(p)
    actor = x_agent_name if x_role == "Agent" else x_role
    append_audit_log(db, b.id, actor, "PROMISE_CREATED", f"Rs {payload.amount:.0f} due {payload.due_date}")
    db.commit()
    return {"message": "Promise recorded."}


@app.post("/api/simulate-next-day")
def simulate_next_day(db: Session = Depends(get_db)):
    settings = get_settings(db)
    cur_str = get_current_date_str(settings)
    cur_dt = datetime.strptime(cur_str, "%Y-%m-%d")
    next_dt = cur_dt + timedelta(days=1)
    settings.simulated_date = next_dt.strftime("%Y-%m-%d")

    pending = db.query(Promise).filter(Promise.status == "pending", Promise.due_date <= cur_str).all()
    evaluated = 0
    for p in pending:
        b = db.query(Borrower).filter(Borrower.id == p.borrower_id).first()
        if not b:
            continue
        if b.confirmed_paid_amount >= p.amount:
            p.status = "kept"
            p.paid_amount = p.amount
        elif b.confirmed_paid_amount > 0:
            p.status = "partly_kept"
            p.paid_amount = b.confirmed_paid_amount
        else:
            p.status = "broken"
            b.broken_promises += 1
            if b.escalation_level == "none":
                b.escalation_level = "L2"
            elif b.escalation_level == "L2":
                b.escalation_level = "L1"
            append_audit_log(
                db,
                b.id,
                "System",
                "PROMISE_BROKEN_ESCALATED",
                f"Promise of Rs {p.amount:.0f} broken; escalated to {b.escalation_level}",
            )
        evaluated += 1

    db.commit()
    return {"simulated_date": settings.simulated_date, "promises_evaluated": evaluated}


@app.get("/api/gateway/{borrower_id}")
def get_gateway_info(borrower_id: int, db: Session = Depends(get_db)):
    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")
    return {
        "borrower_id": b.id,
        "account_number": b.account_number,
        "name": b.name,
        "overdue_amount": b.overdue_amount,
        "status": b.status,
    }


@app.post("/api/gateway/{borrower_id}/sign")
def sign_gateway_webhook(borrower_id: int, payload: dict):
    """Helper for the mock gateway UI to generate a valid HMAC signature."""
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    return {"signature": sign_webhook_payload(raw), "raw_payload": raw.decode("utf-8")}


@app.post("/api/webhooks/payment")
async def payment_webhook(
    request: Request,
    x_recoveriq_signature: str = Header("", alias="X-RecoverIQ-Signature"),
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    if not verify_webhook_signature(raw_body, x_recoveriq_signature):
        raise HTTPException(status_code=401, detail="Invalid webhook HMAC signature.")

    data = json.loads(raw_body.decode("utf-8"))
    tx_id = data.get("transaction_id")
    borrower_id = data.get("borrower_id")
    amount = float(data.get("amount", 0))
    status = data.get("status", "failed")

    if not tx_id or not borrower_id:
        raise HTTPException(status_code=400, detail="Missing transaction_id or borrower_id.")

    existing = db.query(Payment).filter(Payment.transaction_id == tx_id).first()
    if existing:
        return {
            "duplicate": True,
            "message": "Duplicate transaction_id ignored (idempotent).",
            "receipt_number": existing.receipt_number,
            "status": existing.status,
        }

    b = db.query(Borrower).filter(Borrower.id == borrower_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Borrower not found.")

    receipt_no = f"RCPT-{tx_id[-6:].upper()}" if status == "success" else None
    payment = Payment(
        borrower_id=b.id,
        transaction_id=tx_id,
        amount=amount,
        status=status,
        receipt_number=receipt_no,
    )
    db.add(payment)

    if status == "success":
        b.overdue_amount = max(0.0, b.overdue_amount - amount)
        b.confirmed_paid_amount += amount
        if b.overdue_amount == 0:
            b.status = "paid"
        append_audit_log(
            db,
            b.id,
            "PaymentGateway",
            "PAYMENT_CONFIRMED",
            f"Tx {tx_id}: Rs {amount:.0f} paid. Remaining overdue: Rs {b.overdue_amount:.0f}. Receipt: {receipt_no}",
        )
    else:
        append_audit_log(db, b.id, "PaymentGateway", "PAYMENT_FAILED", f"Tx {tx_id} failed for Rs {amount:.0f}")

    db.commit()
    return {
        "duplicate": False,
        "status": status,
        "receipt_number": receipt_no,
        "remaining_overdue": b.overdue_amount,
        "borrower_status": b.status,
    }


@app.get("/api/borrowers/{borrower_id}/audit/verify")
def verify_borrower_audit(borrower_id: int, db: Session = Depends(get_db)):
    logs = db.query(AuditLog).filter(AuditLog.borrower_id == borrower_id).order_by(AuditLog.id.asc()).all()
    return verify_audit_chain(logs)


@app.get("/api/dashboard")
def get_dashboard(db: Session = Depends(get_db)):
    borrowers = db.query(Borrower).all()
    agents = db.query(Agent).all()
    promises = db.query(Promise).all()
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    total_overdue = sum(b.overdue_amount for b in borrowers)
    total_recovered = sum(b.confirmed_paid_amount for b in borrowers)
    total_exposure = total_overdue + total_recovered
    collection_rate = round((total_recovered / total_exposure * 100), 1) if total_exposure > 0 else 0.0

    # Ageing buckets
    buckets = {"0-30": 0, "31-60": 0, "61-90": 0, "90+": 0}
    for b in borrowers:
        if b.days_past_due <= 30:
            buckets["0-30"] += 1
        elif b.days_past_due <= 60:
            buckets["31-60"] += 1
        elif b.days_past_due <= 90:
            buckets["61-90"] += 1
        else:
            buckets["90+"] += 1

    # Today's visits
    todays_visits = (
        db.query(ContactLog)
        .filter(ContactLog.channel == "visit", ContactLog.created_at >= today_start)
        .count()
    )

    # Assumed costs for cost per Rs 100 recovered
    call_count = db.query(ContactLog).filter(ContactLog.channel == "call", ContactLog.outcome != "blocked").count()
    visit_count = db.query(ContactLog).filter(ContactLog.channel == "visit", ContactLog.outcome != "blocked").count()
    msg_count = db.query(OutboxMessage).count()
    assumed_cost = call_count * 15 + visit_count * 250 + msg_count * 2
    cost_per_100 = round((assumed_cost / total_recovered) * 100, 2) if total_recovered > 0 else 0.0

    # Promise-kept rate
    eval_promises = [p for p in promises if p.status != "pending"]
    kept_promises = [p for p in eval_promises if p.status == "kept"]
    promise_kept_rate = round((len(kept_promises) / len(eval_promises) * 100), 1) if eval_promises else 0.0

    # Sentiment by city & state
    sentiment_city = {}
    sentiment_state = {}
    for b in borrowers:
        sentiment_city.setdefault(b.city, {"positive": 0, "neutral": 0, "negative": 0})[b.sentiment] += 1
        sentiment_state.setdefault(b.state, {"positive": 0, "neutral": 0, "negative": 0})[b.sentiment] += 1

    # Agent performance & leaderboard (counting ONLY confirmed payments)
    agent_perf = []
    for a in agents:
        assigned = [b for b in borrowers if b.assigned_agent_id == a.id]
        confirmed_collected = sum(b.confirmed_paid_amount for b in assigned)
        agent_perf.append({
            "agent_id": a.id,
            "name": a.name,
            "city": a.city,
            "assigned_cases": len(assigned),
            "confirmed_collected": confirmed_collected,
        })
    leaderboard = sorted(agent_perf, key=lambda x: x["confirmed_collected"], reverse=True)

    return {
        "total_borrowers": len(borrowers),
        "total_overdue": total_overdue,
        "total_recovered": total_recovered,
        "collection_rate": collection_rate,
        "ageing_buckets": buckets,
        "todays_visits": todays_visits,
        "assumed_cost": assumed_cost,
        "cost_per_100_recovered": cost_per_100,
        "promise_kept_rate": promise_kept_rate,
        "sentiment_by_city": sentiment_city,
        "sentiment_by_state": sentiment_state,
        "agent_performance": agent_perf,
        "leaderboard": leaderboard,
    }


# Serve built React frontend
DIST_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "dist")
if os.path.isdir(DIST_DIR):
    assets_dir = os.path.join(DIST_DIR, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        index_path = os.path.join(DIST_DIR, "index.html")
        if os.path.isfile(index_path):
            return FileResponse(index_path)
        return JSONResponse({"detail": "Frontend not built"}, status_code=404)
