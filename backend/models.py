from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Agent(Base):
    __tablename__ = "agents"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    city = Column(String, nullable=False)
    pin_codes = Column(String, nullable=False)  # Comma-separated pin codes
    lat = Column(Float, default=19.0760, nullable=False)
    lng = Column(Float, default=72.8777, nullable=False)
    route_json = Column(Text, default="[]", nullable=False)
    active = Column(Boolean, default=True)

    borrowers = relationship("Borrower", back_populates="assigned_agent")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)  # Borrower, Field Agent, L2 Manager, L1 Manager, Executive
    display_name = Column(String, nullable=False)
    agent_id = Column(Integer, ForeignKey("agents.id"), nullable=True)
    borrower_id = Column(Integer, ForeignKey("borrowers.id"), nullable=True)


class Borrower(Base):
    __tablename__ = "borrowers"

    id = Column(Integer, primary_key=True, index=True)
    account_number = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    city = Column(String, nullable=False)
    state = Column(String, default="Maharashtra", nullable=False)
    pin_code = Column(String, nullable=False)
    lat = Column(Float, default=19.0760, nullable=False)
    lng = Column(Float, default=72.8777, nullable=False)

    overdue_amount = Column(Float, nullable=False)
    emi_amount = Column(Float, nullable=False)
    days_past_due = Column(Integer, nullable=False)
    missed_emis = Column(Integer, nullable=False)
    broken_promises = Column(Integer, default=0, nullable=False)
    failed_auto_debits = Column(Integer, default=0, nullable=False)

    assigned_agent_id = Column(Integer, ForeignKey("agents.id"), nullable=True)
    status = Column(String, default="active", nullable=False)  # active, paid, paused, dispute_paused
    pause_until = Column(DateTime, nullable=True)
    pause_reason = Column(String, nullable=True)
    pause_approved = Column(Boolean, default=False, nullable=False)
    escalation_level = Column(String, default="none", nullable=False)  # none, L2, L1
    sentiment = Column(String, default="neutral", nullable=False)  # positive, neutral, negative
    confirmed_paid_amount = Column(Float, default=0.0, nullable=False)
    proposed_due_date = Column(String, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    assigned_agent = relationship("Agent", back_populates="borrowers")


class ContactLog(Base):
    __tablename__ = "contact_logs"

    id = Column(Integer, primary_key=True, index=True)
    borrower_id = Column(Integer, ForeignKey("borrowers.id"), nullable=False, index=True)
    agent_name = Column(String, nullable=False)
    channel = Column(String, nullable=False)  # call, visit, sms, whatsapp, email
    outcome = Column(String, nullable=False)  # connected, no_answer, blocked, gps_checkin, sent
    blocked_reason = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_label = Column(String, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class OutboxMessage(Base):
    __tablename__ = "outbox_messages"

    id = Column(Integer, primary_key=True, index=True)
    borrower_id = Column(Integer, ForeignKey("borrowers.id"), nullable=False, index=True)
    channel = Column(String, nullable=False)  # sms, whatsapp, email
    recipient = Column(String, nullable=False)
    body = Column(Text, nullable=False)
    payment_link = Column(String, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Promise(Base):
    __tablename__ = "promises"

    id = Column(Integer, primary_key=True, index=True)
    borrower_id = Column(Integer, ForeignKey("borrowers.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    due_date = Column(String, nullable=False)  # YYYY-MM-DD
    status = Column(String, default="pending", nullable=False)  # pending, kept, partly_kept, broken
    paid_amount = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    borrower_id = Column(Integer, ForeignKey("borrowers.id"), nullable=False, index=True)
    transaction_id = Column(String, unique=True, index=True, nullable=False)
    amount = Column(Float, nullable=False)
    status = Column(String, nullable=False)  # success, failed
    receipt_number = Column(String, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    borrower_id = Column(Integer, ForeignKey("borrowers.id"), nullable=False, index=True)
    actor = Column(String, nullable=False)
    action = Column(String, nullable=False)
    details = Column(Text, nullable=False)
    prev_hash = Column(String, nullable=False)
    entry_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class SystemSettings(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    default_missed_emis_limit = Column(Integer, default=3, nullable=False)
    default_dpd_limit = Column(Integer, default=90, nullable=False)
    simulated_ist_hour = Column(Integer, nullable=True)
    simulated_date = Column(String, nullable=True)
