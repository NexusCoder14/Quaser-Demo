import React from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card } from './ui';

export default function ManagerQueueView({ borrowers, onSelect }) {
  const queue = borrowers.filter(
    (b) => b.escalation_level !== 'none' || b.status === 'paused' || b.status === 'dispute_paused'
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#0F172A]">Manager Review Queue</h2>
        <p className="text-xs text-[#64748B]">Escalations, disputes, and hardship pauses requiring review</p>
      </div>

      {queue.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[#64748B]">
          No pending escalations or hardship reviews.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {queue.map((b) => (
            <Card key={b.id} className="p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#64748B]">{b.account_number}</span>
                  {b.escalation_level !== 'none' ? (
                    <Badge variant="danger"><AlertTriangle className="w-3 h-3" /> {b.escalation_level}</Badge>
                  ) : (
                    <Badge variant="warning"><Clock className="w-3 h-3" /> {b.status.replace('_', ' ')}</Badge>
                  )}
                </div>
                <h3 className="font-semibold text-[#0F172A]">{b.name}</h3>
                <p className="text-xs text-[#64748B]">{b.pause_reason || `Broken promises: ${b.broken_promises}`}</p>
                <p className="text-sm font-bold text-[#0F172A]">{formatINR(b.overdue_amount)}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => onSelect(b.id)}>
                Review Case
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
