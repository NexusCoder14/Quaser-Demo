import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, CreditCard, Loader2, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api';
import { formatINR } from '../lib/utils';
import { Button, Card } from './ui';

export default function GatewayView({ borrowerId, onBack }) {
  const [info, setInfo] = useState(null);
  const [amount, setAmount] = useState('');
  const [processing, setProcessing] = useState(false);
  const [lastPayload, setLastPayload] = useState(null);
  const [lastSig, setLastSig] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/gateway/${borrowerId}`)
      .then((data) => {
        setInfo(data);
        setAmount(String(data.overdue_amount));
      })
      .catch((e) => setError(e.message));
  }, [borrowerId]);

  const sendWebhook = async (status) => {
    setError('');
    setProcessing(true);
    try {
      const txId = `TXN-${Date.now()}`;
      const payload = {
        transaction_id: txId,
        borrower_id: Number(borrowerId),
        amount: Number(amount),
        status,
      };
      const signed = await apiFetch(`/api/gateway/${borrowerId}/sign`, { method: 'POST', body: payload });
      setLastPayload(signed.raw_payload);
      setLastSig(signed.signature);

      const res = await fetch('/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RecoverIQ-Signature': signed.signature },
        body: signed.raw_payload,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Webhook failed');
      setResult(data);
      const updated = await apiFetch(`/api/gateway/${borrowerId}`);
      setInfo(updated);
    } catch (e) {
      setError(e.message);
    } finally {
      setProcessing(false);
    }
  };

  const resendSameWebhook = async () => {
    if (!lastPayload || !lastSig) return;
    setError('');
    setProcessing(true);
    try {
      const res = await fetch('/api/webhooks/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RecoverIQ-Signature': lastSig },
        body: lastPayload,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Webhook failed');
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="max-w-lg mx-auto space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft className="w-4 h-4" /> Back to Case
      </Button>

      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[#4F46E5]/10 text-[#4F46E5] flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">RecoverIQ Checkout</h2>
            <p className="text-xs text-[#64748B]">Simulated payment gateway with HMAC-SHA256 webhook</p>
          </div>
        </div>

        {error && <div className="p-3 rounded-[8px] bg-[#DC2626]/10 text-[#DC2626] text-sm">{error}</div>}

        {info && (
          <div className="space-y-4">
            <div className="p-4 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] space-y-1 text-sm">
              <p className="font-semibold text-[#0F172A]">{info.name} ({info.account_number})</p>
              <p className="text-[#64748B]">Overdue Balance: <span className="font-bold text-[#0F172A]">{formatINR(info.overdue_amount)}</span></p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Amount (₹)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-[8px] border border-[#E5E7EB] text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="success" onClick={() => sendWebhook('success')} disabled={processing}>
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Pay Now (Success)
              </Button>
              <Button variant="danger" onClick={() => sendWebhook('failed')} disabled={processing}>
                Simulate Failure
              </Button>
              {lastPayload && (
                <Button variant="secondary" onClick={resendSameWebhook} disabled={processing}>
                  <RefreshCw className="w-4 h-4" /> Send same webhook again
                </Button>
              )}
            </div>
          </div>
        )}

        {result && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-4 rounded-[8px] bg-[#059669]/10 border border-[#059669]/30 space-y-1 text-sm"
          >
            <div className="flex items-center gap-2 font-semibold text-[#059669]">
              <CheckCircle2 className="w-4 h-4" />
              {result.duplicate ? 'Duplicate Webhook Ignored (Idempotent)' : `Payment ${result.status.toUpperCase()}`}
            </div>
            {result.receipt_number && <p className="text-xs text-[#0F172A]">Receipt: <span className="font-mono font-semibold">{result.receipt_number}</span></p>}
            {result.remaining_overdue !== undefined && <p className="text-xs text-[#64748B]">Remaining Overdue: {formatINR(result.remaining_overdue)}</p>}
          </motion.div>
        )}
      </Card>
    </motion.div>
  );
}
