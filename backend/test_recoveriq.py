import json
import os
import sys
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from main import app
from database import SessionLocal
from models import AuditLog, Borrower
from seed import reset_and_seed
from services import compute_risk_score, sign_webhook_payload

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_demo():
    db = SessionLocal()
    reset_and_seed(db)
    db.close()


def test_risk_scoring_and_no_location_bias():
    b1 = Borrower(
        account_number="T1", name="A", phone="1", city="Mumbai", state="Maharashtra",
        pin_code="400001", overdue_amount=45000, emi_amount=15000, days_past_due=65,
        missed_emis=3, broken_promises=2, failed_auto_debits=2, sentiment="negative"
    )
    b2 = Borrower(
        account_number="T2", name="B", phone="2", city="Pune", state="Maharashtra",
        pin_code="411001", overdue_amount=45000, emi_amount=15000, days_past_due=65,
        missed_emis=3, broken_promises=2, failed_auto_debits=2, sentiment="positive"
    )
    r1 = compute_risk_score(b1)
    r2 = compute_risk_score(b2)
    assert r1["score"] == r2["score"]
    assert 0 <= r1["score"] <= 100
    assert len(r1["reasons"]) == 5


def test_duplicate_csv_upload():
    csv_data = (
        "account_number,name,phone,city,state,pin_code,overdue_amount,emi_amount,days_past_due,missed_emis\n"
        "LN-1001,Dup User,+91-999,Mumbai,Maharashtra,400001,10000,5000,10,1\n"
        "LN-9999,New User,+91-888,Pune,Maharashtra,411001,20000,5000,20,2\n"
    )
    res = client.post(
        "/api/borrowers/upload-csv",
        headers={"X-Role": "L1 Manager"},
        files={"file": ("test.csv", csv_data, "text/csv")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["created"] == 1
    assert "LN-1001" in body["duplicates"]


def test_contact_guard_time_and_daily_limit():
    # Set time to 8 PM (20:00) -> blocked
    client.put("/api/settings", headers={"X-Role": "L1 Manager"}, json={"simulated_ist_hour": 20})
    res = client.post("/api/borrowers/1/contact", headers={"X-Role": "L1 Manager"}, json={"channel": "call"})
    assert res.status_code == 403
    assert "Outside allowed hours" in res.json()["detail"]

    # Set time to 11 AM -> 3 allowed, 4th blocked
    client.put("/api/settings", headers={"X-Role": "L1 Manager"}, json={"simulated_ist_hour": 11})
    for _ in range(3):
        r = client.post("/api/borrowers/1/contact", headers={"X-Role": "L1 Manager"}, json={"channel": "call"})
        assert r.status_code == 200
    r4 = client.post("/api/borrowers/1/contact", headers={"X-Role": "L1 Manager"}, json={"channel": "sms"})
    assert r4.status_code == 403
    assert "Daily limit reached" in r4.json()["detail"]


def test_webhook_hmac_and_duplicate_payment():
    payload = {"transaction_id": "TXN-TEST-1", "borrower_id": 1, "amount": 45000, "status": "success"}
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    sig = sign_webhook_payload(raw)

    # Bad signature
    bad = client.post("/api/webhooks/payment", content=raw, headers={"X-RecoverIQ-Signature": "bad"})
    assert bad.status_code == 401

    # Valid signature
    ok = client.post("/api/webhooks/payment", content=raw, headers={"X-RecoverIQ-Signature": sig})
    assert ok.status_code == 200
    assert ok.json()["duplicate"] is False
    assert ok.json()["borrower_status"] == "paid"

    # Duplicate transaction_id
    dup = client.post("/api/webhooks/payment", content=raw, headers={"X-RecoverIQ-Signature": sig})
    assert dup.status_code == 200
    assert dup.json()["duplicate"] is True


def test_permissions():
    # Executive cannot list borrowers
    res = client.get("/api/borrowers", headers={"X-Role": "Executive"})
    assert res.status_code == 403

    # Executive can view dashboard
    dash = client.get("/api/dashboard", headers={"X-Role": "Executive"})
    assert dash.status_code == 200

    # Agent sees only assigned cases
    agent_res = client.get("/api/borrowers", headers={"X-Role": "Agent", "X-Agent-Name": "Rohan Kulkarni"})
    assert agent_res.status_code == 200
    for b in agent_res.json():
        assert b["assigned_agent_name"] == "Rohan Kulkarni"

    # L2 Manager cannot change default limits
    l2_res = client.put("/api/settings", headers={"X-Role": "L2 Manager"}, json={"default_dpd_limit": 60})
    assert l2_res.status_code == 403


def test_audit_verification():
    res = client.get("/api/borrowers/1/audit/verify")
    assert res.status_code == 200
    assert res.json()["valid"] is True

    # Tamper with an audit entry
    db = SessionLocal()
    log = db.query(AuditLog).filter(AuditLog.borrower_id == 1).first()
    log.details = "TAMPERED"
    db.commit()
    db.close()

    res2 = client.get("/api/borrowers/1/audit/verify")
    assert res2.status_code == 200
    assert res2.json()["valid"] is False
