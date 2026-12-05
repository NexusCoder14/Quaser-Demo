import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Phone, MessageSquare, MapPin, CreditCard, ShieldCheck,
  AlertTriangle, CheckCircle2, Sparkles, Clock, Lock, UserCheck
} from 'lucide-react';
import { apiFetch } from '../api';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card, Skeleton } from './ui';

const SAMPLE_HINDI = 'मेरी नौकरी चली गई है, अभी पैसे नहीं दे सकता।';
const SAMPLE_MARATHI = 'माझा पगार तारीख बदलली आहे, पुढच्या आठवड्यात भरेन.';

function RiskGauge({ score, band }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 70 ? '#DC2626' : score >= 40 ? '#D97706' : '#059669';

  return (
    <div className="relative flex items-center justify-center w-28 h-28 shrink-0">
      <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={radius} stroke="#E5E7EB" strokeWidth="8" fill="none" />
        <motion.circle
          cx="50"
          cy="50"
          r={radius}
          stroke={color}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-[#0F172A]">{score}</span>
        <span className="text-[11px] font-medium text-[#64748B]">{band}</span>
      </div>
    </div>
  );
}

export default function BorrowerDetailView({ borrowerId, role, agentName, agents, onBack, onOpenGateway, onUpdated, onToast }) {
  const [b, setB] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blockedModal, setBlockedModal] = useState(null);
  const [note, setNote] = useState('');
  const [suggestion, setSuggestion] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [changingCategory, setChangingCategory] = useState(false);
  const [promiseAmt, setPromiseAmt] = useState('');
  const [promiseDate, setPromiseDate] = useState('');
  const [auditVerify, setAuditVerify] = useState(null);
  const [reassignId, setReassignId] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    apiFetch(`/api/borrowers/${borrowerId}`, { role, agentName })
      .then((data) => {
        setB(data);
        setReassignId(String(data.assigned_agent_id || ''));
        setPromiseAmt(String(data.emi_amount || ''));
        setPromiseDate(new Date().toISOString().slice(0, 10));
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [borrowerId, role, agentName]);

  const handleContact = async (channel, outcome = 'connected', extra = {}) => {
    try {
      const res = await apiFetch(`/api/borrowers/${borrowerId}/contact`, {
        role,
        agentName,
        method: 'POST',
        body: { channel, outcome, ...extra },
      });
      onToast?.(res.message, 'success');
      load();
      onUpdated?.();
    } catch (e) {
      setBlockedModal({ channel, reason: e.message });
      load();
    }
  };

  const handleGpsCheckin = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => handleContact('visit', 'gps_checkin', {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          location_label: 'Browser GPS',
          notes: 'Field visit GPS check-in',
        }),
        () => handleContact('visit', 'gps_checkin', {
          latitude: 19.076,
          longitude: 72.8777,
          location_label: 'Sample location (Mumbai)',
          notes: 'Field visit GPS check-in',
        })
      );
    } else {
      handleContact('visit', 'gps_checkin', {
        latitude: 19.076,
        longitude: 72.8777,
        location_label: 'Sample location (Mumbai)',
        notes: 'Field visit GPS check-in',
      });
    }
  };

  const handleAnalyzeNote = async () => {
    try {
      const res = await apiFetch(`/api/borrowers/${borrowerId}/analyze-note`, {
        role,
        agentName,
        method: 'POST',
        body: { note },
      });
      setSuggestion(res);
      setSelectedCategory(res.category);
      setChangingCategory(false);
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const handleConfirmReason = async () => {
    try {
      const res = await apiFetch(`/api/borrowers/${borrowerId}/confirm-reason`, {
        role,
        agentName,
        method: 'POST',
        body: { category: selectedCategory, note },
      });
      onToast?.(res.message, 'success');
      setSuggestion(null);
      load();
      onUpdated?.();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const handleApprovePause = async (approved) => {
    try {
      await apiFetch(`/api/borrowers/${borrowerId}/approve-pause`, {
        role,
        agentName,
        method: 'POST',
        body: { approved, expiry_days: 14 },
      });
      onToast?.(approved ? 'Hardship pause approved.' : 'Pause rejected and case resumed.', 'success');
      load();
      onUpdated?.();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const handleReassign = async () => {
    if (!reassignId) return;
    try {
      const res = await apiFetch(`/api/borrowers/${borrowerId}/reassign`, {
        role,
        agentName,
        method: 'POST',
        body: { agent_id: Number(reassignId) },
      });
      onToast?.(res.message, 'success');
      load();
      onUpdated?.();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const handleCreatePromise = async () => {
    try {
      await apiFetch(`/api/borrowers/${borrowerId}/promises`, {
        role,
        agentName,
        method: 'POST',
        body: { amount: Number(promiseAmt), due_date: promiseDate },
      });
      onToast?.('Promise to pay recorded.', 'success');
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const handleVerifyAudit = async () => {
    try {
      const res = await apiFetch(`/api/borrowers/${borrowerId}/audit/verify`, { role, agentName });
      setAuditVerify(res);
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  if (loading && !b) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-52 w-full" />
          <Skeleton className="h-52 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={onBack}><ArrowLeft className="w-4 h-4" /> Back to Cases</Button>
        <Card className="p-6 border-[#DC2626]/30 text-[#DC2626]">{error}</Card>
      </div>
    );
  }

  if (!b) return null;
  const isManager = role === 'L1 Manager' || role === 'L2 Manager';

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="w-4 h-4" /> Back to Cases
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={b.status === 'paid' ? 'success' : b.status === 'active' ? 'indigo' : 'warning'}>
            {b.status.replace('_', ' ')}
          </Badge>
          {b.is_defaulted && <Badge variant="danger">Defaulted</Badge>}
          {b.escalation_level !== 'none' && <Badge variant="warning">Escalated: {b.escalation_level}</Badge>}
        </div>
      </div>

      {/* Borrower Header Card */}
      <Card className="p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-[#0F172A]">{b.name}</h2>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-[#64748B] border border-[#E5E7EB]">
                {b.account_number}
              </span>
            </div>
            <p className="text-sm text-[#64748B]">
              {b.city}, {b.state} · PIN {b.pin_code} · {b.phone}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-sm">
              <div>
                <span className="text-[#64748B]">Overdue: </span>
                <span className="font-semibold text-[#0F172A]">{formatINR(b.overdue_amount)}</span>
              </div>
              <div>
                <span className="text-[#64748B]">EMI: </span>
                <span className="font-medium">{formatINR(b.emi_amount)}</span>
              </div>
              <div>
                <span className="text-[#64748B]">DPD: </span>
                <span className="font-medium">{b.days_past_due} days</span>
              </div>
              <div>
                <span className="text-[#64748B]">Agent: </span>
                <span className="font-medium">{b.assigned_agent_name || 'Unassigned'}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => handleContact('call', 'connected', { notes: 'Outbound recovery call' })}>
              <Phone className="w-4 h-4" /> Call
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleContact('sms', 'sent')}>
              <MessageSquare className="w-4 h-4" /> Message
            </Button>
            <Button size="sm" variant="secondary" onClick={handleGpsCheckin}>
              <MapPin className="w-4 h-4" /> Visit
            </Button>
            <Button size="sm" variant="success" onClick={() => onOpenGateway(b.id)}>
              <CreditCard className="w-4 h-4" /> Payment Link
            </Button>
          </div>
        </div>

        {/* Manager Controls */}
        {(b.pause_reason || isManager) && (
          <div className="mt-5 pt-4 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-4">
            {b.pause_reason ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Badge variant={b.pause_approved ? 'success' : 'warning'}>
                  {b.pause_approved ? 'Pause Approved' : 'Pending Manager Review'}
                </Badge>
                <span className="text-[#64748B]">{b.pause_reason}</span>
                {isManager && !b.pause_approved && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="success" onClick={() => handleApprovePause(true)}>Approve Pause</Button>
                    <Button size="sm" variant="danger" onClick={() => handleApprovePause(false)}>Reject</Button>
                  </div>
                )}
              </div>
            ) : <div />}

            {isManager && (
              <div className="flex items-center gap-2">
                <select
                  value={reassignId}
                  onChange={(e) => setReassignId(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-[8px] border border-[#E5E7EB] bg-white text-[#0F172A]"
                >
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.city})</option>)}
                </select>
                <Button size="sm" variant="secondary" onClick={handleReassign}>
                  <UserCheck className="w-3.5 h-3.5" /> Reassign
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Risk Score + Reason Engine */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Score Gauge */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">Risk Assessment</h3>
              <p className="text-xs text-[#64748B]">Transparent factor breakdown (no location or sentiment bias)</p>
            </div>
            <Badge variant={b.risk_score >= 70 ? 'danger' : b.risk_score >= 40 ? 'warning' : 'success'}>
              {b.risk_band}
            </Badge>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <RiskGauge score={b.risk_score} band={b.risk_band} />
            <div className="flex-1 w-full space-y-2.5">
              {b.risk_reasons.map((r) => (
                <div key={r.factor} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#0F172A]">{r.factor} <span className="text-[#64748B]">({r.detail})</span></span>
                    <span className="font-semibold text-[#4F46E5]">{r.points}/{r.max}</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-[#4F46E5] rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${(r.points / r.max) * 100}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Note Box & Reason Engine */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">Reason Engine</h3>
              <p className="text-xs text-[#64748B]">Multilingual keyword detection (English, Hindi, Marathi)</p>
            </div>
            <Sparkles className="w-4 h-4 text-[#4F46E5]" />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setNote(SAMPLE_HINDI)}>
              Sample Hindi Voice Note
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setNote(SAMPLE_MARATHI)}>
              Sample Marathi Voice Note
            </Button>
          </div>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Enter borrower note or select a sample voice transcript..."
            className="w-full p-3 text-sm rounded-[8px] border border-[#E5E7EB] bg-[#F7F8FA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
          />

          <Button size="sm" onClick={handleAnalyzeNote} disabled={!note.trim()}>
            Analyze Note
          </Button>

          <AnimatePresence>
            {suggestion && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-4 rounded-[8px] bg-[#4F46E5]/5 border border-[#4F46E5]/20 space-y-2.5 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#4F46E5]">Detected: {suggestion.category}</span>
                  <Badge variant="indigo">Suggested</Badge>
                </div>
                <p className="text-xs text-[#0F172A]">{suggestion.suggested_action}</p>
                {suggestion.matched_words.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-xs text-[#64748B]">Matched:</span>
                    {suggestion.matched_words.map((w) => (
                      <span key={w} className="px-2 py-0.5 text-xs rounded bg-amber-100 text-amber-900 font-medium">
                        {w}
                      </span>
                    ))}
                  </div>
                )}

                {changingCategory && (
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full p-2 text-xs rounded-[8px] border border-[#E5E7EB] bg-white"
                  >
                    <option value="Timing mismatch">Timing mismatch</option>
                    <option value="Hardship">Hardship</option>
                    <option value="Dispute">Dispute</option>
                    <option value="Follow-up risk">Follow-up risk</option>
                    <option value="Unclear">Unclear</option>
                  </select>
                )}

                <div className="flex gap-2 pt-1">
                  <Button size="sm" onClick={handleConfirmReason}>Confirm</Button>
                  <Button size="sm" variant="secondary" onClick={() => setChangingCategory(!changingCategory)}>
                    Change
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      </div>

      {/* Promises & Outbox */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Promises to Pay</h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="number"
              value={promiseAmt}
              onChange={(e) => setPromiseAmt(e.target.value)}
              className="w-32 px-3 py-1.5 text-sm rounded-[8px] border border-[#E5E7EB]"
              placeholder="Amount"
            />
            <input
              type="date"
              value={promiseDate}
              onChange={(e) => setPromiseDate(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-[8px] border border-[#E5E7EB]"
            />
            <Button size="sm" onClick={handleCreatePromise}>Record Promise</Button>
          </div>
          <div className="space-y-2">
            {b.promises.length === 0 ? (
              <p className="text-xs text-[#64748B]">No promises recorded yet.</p>
            ) : b.promises.map((p) => (
              <div key={p.id} className="flex items-center justify-between p-2.5 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] text-sm">
                <span>{formatINR(p.amount)} · Due {p.due_date}</span>
                <Badge variant={p.status === 'kept' ? 'success' : p.status === 'broken' ? 'danger' : 'warning'}>
                  {p.status}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Payment Links & Outbox</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {b.outbox.length === 0 ? (
              <p className="text-xs text-[#64748B]">No messages sent yet. Click Message to send a payment link.</p>
            ) : b.outbox.map((m) => (
              <div key={m.id} className="p-3 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] flex items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="font-semibold uppercase text-[#4F46E5]">{m.channel}</span>
                  <p className="text-[#0F172A]">{m.body}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => onOpenGateway(b.id)}>Open Link</Button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Vertical Audit Timeline */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">Audit Timeline</h3>
            <p className="text-xs text-[#64748B]">Append-only, SHA-256 hash-chained activity log</p>
          </div>
          <Button size="sm" variant="secondary" onClick={handleVerifyAudit}>
            <ShieldCheck className="w-4 h-4 text-[#4F46E5]" /> Verify log
          </Button>
        </div>

        <AnimatePresence>
          {auditVerify && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`p-3 rounded-[8px] border flex items-center gap-2 text-sm ${
                auditVerify.valid
                  ? 'bg-[#059669]/10 border-[#059669]/30 text-[#059669]'
                  : 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">
                {auditVerify.valid
                  ? `Integrity verified: all ${auditVerify.checked} hash-chained entries are intact.`
                  : `Tamper detected: ${auditVerify.error}`}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-[#E5E7EB]">
          {b.audit_logs.map((a) => (
            <div key={a.id} className="relative">
              <span className="absolute -left-6 top-1 w-5 h-5 rounded-full bg-white border-2 border-[#4F46E5] flex items-center justify-center">
                <Clock className="w-2.5 h-2.5 text-[#4F46E5]" />
              </span>
              <div className="p-3 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] text-xs space-y-1">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">{a.action} <span className="font-normal text-[#64748B]">by {a.actor}</span></span>
                  <span className="text-[#64748B]">{new Date(a.created_at).toLocaleString()}</span>
                </div>
                <p className="text-[#0F172A]">{a.details}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Blocked Contact Modal */}
      <AnimatePresence>
        {blockedModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[12px] border border-[#E5E7EB] max-w-md w-full p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center gap-3 text-[#DC2626]">
                <div className="p-2 rounded-full bg-[#DC2626]/10">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-[#0F172A]">Contact Blocked by Guard</h3>
              </div>
              <p className="text-sm text-[#64748B]">
                Your <span className="font-medium text-[#0F172A]">{blockedModal.channel}</span> attempt was blocked and logged:
              </p>
              <div className="p-3 rounded-[8px] bg-[#DC2626]/5 border border-[#DC2626]/20 text-sm text-[#DC2626] font-medium">
                {blockedModal.reason}
              </div>
              <div className="flex justify-end">
                <Button onClick={() => setBlockedModal(null)}>Understood</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
