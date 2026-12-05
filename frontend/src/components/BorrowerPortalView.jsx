import React, { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, Calendar, AlertCircle } from 'lucide-react';
import { apiFetch } from '../api';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card, Skeleton } from './ui';

export default function BorrowerPortalView({ onOpenGateway, onToast }) {
  const [data, setData] = useState(null);
  const [reasonType, setReasonType] = useState('Salary date changed');
  const [reasonNote, setReasonNote] = useState('');
  const [promiseDate, setPromiseDate] = useState(new Date().toISOString().slice(0, 10));
  const [utr, setUtr] = useState('');

  const load = () => {
    apiFetch('/api/borrower/me')
      .then(setData)
      .catch((e) => onToast?.(e.message, 'error'));
  };

  useEffect(() => {
    load();
  }, []);

  const submitReason = async () => {
    try {
      const res = await apiFetch('/api/borrower/me/reason', {
        method: 'POST',
        body: { reason_type: reasonType, note: reasonNote },
      });
      onToast?.(res.message, 'success');
      setReasonNote('');
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const submitPromise = async () => {
    try {
      await apiFetch('/api/borrower/me/promise', {
        method: 'POST',
        body: { amount: data.emi_amount, due_date: promiseDate },
      });
      onToast?.('Payment promise recorded.', 'success');
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  const submitDispute = async () => {
    try {
      const res = await apiFetch('/api/borrower/me/dispute', {
        method: 'POST',
        body: { utr },
      });
      onToast?.(res.message, 'success');
      setUtr('');
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  };

  if (!data) return <Skeleton className="h-64 w-full max-w-xl mx-auto" />;

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-12">
      {/* Loan Summary */}
      <Card className="p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-[#64748B]">Loan Account · {data.account_number}</p>
            <h2 className="text-xl font-bold text-[#0F172A]">{data.name}</h2>
          </div>
          <Badge variant={data.status === 'paid' ? 'success' : 'warning'}>{data.status.replace('_', ' ')}</Badge>
        </div>

        <div className="p-4 rounded-[10px] bg-[#F7F8FA] border border-[#E5E7EB] flex items-center justify-between">
          <div>
            <p className="text-xs text-[#64748B]">Overdue Balance</p>
            <p className="text-2xl font-bold text-[#0F172A]">{formatINR(data.overdue_amount)}</p>
            <p className="text-xs text-[#64748B]">EMI: {formatINR(data.emi_amount)} · {data.days_past_due} days past due</p>
          </div>
          <Button variant="success" onClick={() => onOpenGateway(data.id)} disabled={data.overdue_amount <= 0}>
            <CreditCard className="w-4 h-4" /> Pay Now
          </Button>
        </div>

        {data.pause_reason && (
          <div className="p-3 rounded-[8px] bg-[#D97706]/10 border border-[#D97706]/20 text-xs text-[#D97706] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{data.pause_reason}</span>
          </div>
        )}
      </Card>

      {/* Tell us why you can't pay */}
      <Card className="p-6 space-y-3">
        <h3 className="text-base font-semibold text-[#0F172A]">Tell us why you can't pay</h3>
        <div className="grid grid-cols-2 gap-2">
          {['Salary date changed', 'Job loss or medical issue', 'Already paid', 'Other'].map((r) => (
            <button
              key={r}
              onClick={() => setReasonType(r)}
              className={`p-2.5 rounded-[8px] border text-xs font-medium text-left cursor-pointer ${
                reasonType === r ? 'border-[#4F46E5] bg-[#4F46E5]/5 text-[#4F46E5]' : 'border-[#E5E7EB] text-[#64748B]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <textarea
          value={reasonNote}
          onChange={(e) => setReasonNote(e.target.value)}
          rows={2}
          placeholder="Add any details (optional)..."
          className="w-full p-2.5 text-sm rounded-[8px] border border-[#E5E7EB]"
        />
        <Button size="sm" onClick={submitReason}>Submit for Review</Button>
      </Card>

      {/* Promise & Dispute */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#4F46E5]" /> Promise a Payment Date
          </h3>
          <input
            type="date"
            value={promiseDate}
            onChange={(e) => setPromiseDate(e.target.value)}
            className="w-full px-3 py-1.5 text-sm rounded-[8px] border border-[#E5E7EB]"
          />
          <Button size="sm" variant="secondary" className="w-full" onClick={submitPromise}>
            Promise {formatINR(data.emi_amount)}
          </Button>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">Raise a Payment Dispute</h3>
          <input
            value={utr}
            onChange={(e) => setUtr(e.target.value)}
            placeholder="Enter UTR / Transaction Ref"
            className="w-full px-3 py-1.5 text-sm rounded-[8px] border border-[#E5E7EB]"
          />
          <Button size="sm" variant="secondary" className="w-full" onClick={submitDispute}>
            Raise Dispute (3-day pause)
          </Button>
        </Card>
      </div>

      {/* Receipts */}
      <Card className="p-6 space-y-3">
        <h3 className="text-base font-semibold text-[#0F172A]">Payment Receipts</h3>
        {data.payments.length === 0 ? (
          <p className="text-xs text-[#64748B]">No payments recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {data.payments.map((p) => (
              <div key={p.id} className="p-3 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                  <div>
                    <p className="font-semibold text-[#0F172A]">{formatINR(p.amount)}</p>
                    <p className="text-[#64748B] font-mono">{p.receipt_number || p.transaction_id}</p>
                  </div>
                </div>
                <Badge variant={p.status === 'success' ? 'success' : 'danger'}>{p.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
