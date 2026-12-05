import base64
import hashlib
import hmac
import json
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session
from models import Agent, AuditLog, Borrower, ContactLog, SystemSettings

IST = timezone(timedelta(hours=5, minutes=30))
WEBHOOK_SECRET = os.environ.get("WEBHOOK_SECRET", "recoveriq-demo-secret-key")


def get_ist_now(settings: Optional[SystemSettings] = None) -> datetime:
    now = datetime.now(IST)
    if settings and settings.simulated_ist_hour is not None:
        now = now.replace(hour=settings.simulated_ist_hour, minute=0, second=0, microsecond=0)
    return now


def get_current_date_str(settings: Optional[SystemSettings] = None) -> str:
    if settings and settings.simulated_date:
        return settings.simulated_date
    return datetime.now(IST).strftime("%Y-%m-%d")


def compute_risk_score(borrower: Borrower) -> dict:
    """
    Risk score 0-100 with visible reasons:
    - days past due (max 30)
    - missed EMIs (max 25)
    - overdue amount vs EMI (max 15)
    - broken promises (max 20)
    - failed auto-debits (max 10)
    70+ = Field visit, 40-69 = Call, below 40 = Digital.
    Does NOT use pin code, city, or sentiment.
    """
    dpd_pts = min(30, round((max(0, borrower.days_past_due) / 90.0) * 30))
    missed_pts = min(25, round((max(0, borrower.missed_emis) / 4.0) * 25))
    ratio = borrower.overdue_amount / max(borrower.emi_amount, 1.0)
    ratio_pts = min(15, round((ratio / 4.0) * 15))
    broken_pts = min(20, max(0, borrower.broken_promises) * 7)
    debit_pts = min(10, max(0, borrower.failed_auto_debits) * 3)

    total = min(100, dpd_pts + missed_pts + ratio_pts + broken_pts + debit_pts)

    if total >= 70:
        band = "Field visit"
    elif total >= 40:
        band = "Call"
    else:
        band = "Digital"

    reasons = [
        {"factor": "Days past due", "points": dpd_pts, "max": 30, "detail": f"{borrower.days_past_due} days"},
        {"factor": "Missed EMIs", "points": missed_pts, "max": 25, "detail": f"{borrower.missed_emis} missed"},
        {"factor": "Overdue vs EMI", "points": ratio_pts, "max": 15, "detail": f"{ratio:.1f}x EMI"},
        {"factor": "Broken promises", "points": broken_pts, "max": 20, "detail": f"{borrower.broken_promises} broken"},
        {"factor": "Failed auto-debits", "points": debit_pts, "max": 10, "detail": f"{borrower.failed_auto_debits} failed"},
    ]
    return {"score": total, "band": band, "reasons": reasons}


def is_defaulted(borrower: Borrower, settings: SystemSettings) -> bool:
    return (
        borrower.missed_emis >= settings.default_missed_emis_limit
        or borrower.days_past_due >= settings.default_dpd_limit
    )


def allocate_agent(db: Session, pin_code: str) -> Optional[Agent]:
    agents = db.query(Agent).filter(Agent.active == True).all()
    if not agents:
        return None

    matching = [a for a in agents if pin_code in [p.strip() for p in a.pin_codes.split(",")]]
    candidates = matching if matching else agents

    def workload(agent: Agent) -> int:
        return (
            db.query(Borrower)
            .filter(Borrower.assigned_agent_id == agent.id, Borrower.status != "paid")
            .count()
        )

    return min(candidates, key=workload)


REASON_RULES = [
    {
        "category": "Timing mismatch",
        "suggested_action": "Propose new due date",
        "keywords": [
            "salary", "payday", "date changed", "next week", "salary date",
            "सैलरी", "वेतन", "तारीख", "पगार", "तारीख बदलली",
        ],
    },
    {
        "category": "Hardship",
        "suggested_action": "Pause contact (needs manager review, with expiry date)",
        "keywords": [
            "lost my job", "job loss", "unemployed", "medical", "hospital", "sick", "surgery",
            "नौकरी", "चली गई", "बीमार", "अस्पताल", "नोकरी", "गेली", "आजारी", "हॉस्पिटल",
        ],
    },
    {
        "category": "Dispute",
        "suggested_action": "Ask for transaction reference, pause reminders for 3 days",
        "keywords": [
            "already paid", "payment done", "utr", "transaction", "paid",
            "भर दिया", "चुकाया", "पैसे दिए", "भरले", "केले",
        ],
    },
]


def analyze_borrower_note(note_text: str, broken_promises: int) -> dict:
    lower_note = (note_text or "").lower()
    for rule in REASON_RULES:
        matched = [kw for kw in rule["keywords"] if kw.lower() in lower_note]
        if matched:
            return {
                "category": rule["category"],
                "suggested_action": rule["suggested_action"],
                "matched_words": matched,
                "requires_confirmation": True,
            }

    if broken_promises >= 2:
        return {
            "category": "Follow-up risk",
            "suggested_action": "Escalate to manager",
            "matched_words": [f"{broken_promises} broken promises"],
            "requires_confirmation": True,
        }

    return {
        "category": "Unclear",
        "suggested_action": "Agent chooses next action",
        "matched_words": [],
        "requires_confirmation": True,
    }


def check_contact_guard(db: Session, borrower: Borrower, settings: SystemSettings) -> tuple[bool, Optional[str]]:
    if borrower.status == "paid":
        return False, "Account is already marked Paid."

    if borrower.status in ("paused", "dispute_paused"):
        now_utc = datetime.now(timezone.utc)
        pause_until = borrower.pause_until
        if pause_until is not None and pause_until.tzinfo is None:
            pause_until = pause_until.replace(tzinfo=timezone.utc)
        if pause_until is None or pause_until > now_utc:
            return False, f"Contact paused ({borrower.pause_reason or borrower.status})."

    ist_now = get_ist_now(settings)
    if not (8 <= ist_now.hour < 19):
        return False, f"Outside allowed hours (8 AM - 7 PM IST). Current IST hour: {ist_now.hour}:00."

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    attempts_today = (
        db.query(ContactLog)
        .filter(
            ContactLog.borrower_id == borrower.id,
            ContactLog.outcome != "blocked",
            ContactLog.created_at >= today_start,
        )
        .count()
    )
    if attempts_today >= 3:
        return False, "Daily limit reached (max 3 contact attempts per day across all channels)."

    return True, None


def append_audit_log(db: Session, borrower_id: int, actor: str, action: str, details: str) -> AuditLog:
    last_entry = (
        db.query(AuditLog)
        .filter(AuditLog.borrower_id == borrower_id)
        .order_by(AuditLog.id.desc())
        .first()
    )
    prev_hash = last_entry.entry_hash if last_entry else "GENESIS"
    created_at = datetime.now(timezone.utc)
    payload = f"{borrower_id}|{actor}|{action}|{details}|{prev_hash}|{created_at.isoformat()}"
    entry_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()

    entry = AuditLog(
        borrower_id=borrower_id,
        actor=actor,
        action=action,
        details=details,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
        created_at=created_at,
    )
    db.add(entry)
    db.flush()
    return entry


def verify_audit_chain(logs: list[AuditLog]) -> dict:
    expected_prev = "GENESIS"
    for idx, log in enumerate(logs):
        if log.prev_hash != expected_prev:
            return {"valid": False, "checked": idx + 1, "error": f"Broken prev_hash at entry {log.id}"}
        created_at = log.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        payload = f"{log.borrower_id}|{log.actor}|{log.action}|{log.details}|{log.prev_hash}|{created_at.isoformat()}"
        recomputed = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        if recomputed != log.entry_hash:
            return {"valid": False, "checked": idx + 1, "error": f"Hash mismatch at entry {log.id}"}
        expected_prev = log.entry_hash
    return {"valid": True, "checked": len(logs), "error": None}


def sign_webhook_payload(payload_bytes: bytes) -> str:
    return hmac.new(WEBHOOK_SECRET.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()


def verify_webhook_signature(payload_bytes: bytes, signature: str) -> bool:
    expected = sign_webhook_payload(payload_bytes)
    return hmac.compare_digest(expected, signature or "")


JWT_SECRET = os.environ.get("JWT_SECRET", "recoveriq-jwt-secret-2026")


def hash_password(plain_password: str) -> str:
    salt = "recoveriq-salt-2026"
    return hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 10000).hex()


def verify_password(plain_password: str, password_hash: str) -> bool:
    dk = hash_password(plain_password)
    return hmac.compare_digest(dk, password_hash)


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("utf-8")


def _b64url_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)


def create_jwt(payload: dict, expires_seconds: int = 86400) -> str:
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    body_data = dict(payload)
    body_data["exp"] = int(time.time()) + expires_seconds
    body = _b64url(json.dumps(body_data, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{body}".encode("utf-8")
    sig = _b64url(hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{body}.{sig}"


def decode_jwt(token: str) -> Optional[dict]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header, body, sig = parts
        signing_input = f"{header}.{body}".encode("utf-8")
        expected_sig = _b64url(hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected_sig):
            return None
        payload = json.loads(_b64url_decode(body).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None
