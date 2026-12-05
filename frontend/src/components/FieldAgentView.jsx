import React from 'react';
import { MapPin, Phone, Navigation } from 'lucide-react';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card } from './ui';

export default function FieldAgentView({ borrowers, onSelect, onToast }) {
  const fieldCases = borrowers.filter((b) => b.status !== 'paid');

  const handleQuickCheckin = (e, b) => {
    e.stopPropagation();
    onToast?.(`GPS check-in logged for ${b.name} (${b.city} ${b.pin_code})`, 'success');
  };

  return (
    <div className="max-w-md mx-auto space-y-4 pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Field Visits</h2>
          <p className="text-xs text-[#64748B]">{fieldCases.length} active stops in your territory</p>
        </div>
        <Badge variant="indigo">Mobile Mode</Badge>
      </div>

      {/* Map Preview Card */}
      <Card className="p-4 bg-slate-50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#4F46E5]/10 text-[#4F46E5] flex items-center justify-center">
            <Navigation className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">Mumbai & Pune Route</p>
            <p className="text-xs text-[#64748B]">GPS ready · Tap a card to open case</p>
          </div>
        </div>
      </Card>

      {/* Task Cards */}
      <div className="space-y-3">
        {fieldCases.map((b) => (
          <Card key={b.id} onClick={() => onSelect(b.id)} className="p-4 space-y-3 cursor-pointer hover:border-[#4F46E5]/40 transition-colors">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-[#0F172A]">{b.name}</p>
                <p className="text-xs text-[#64748B]">{b.account_number} · {b.city} ({b.pin_code})</p>
              </div>
              <Badge variant={b.risk_score >= 70 ? 'danger' : 'warning'}>{b.risk_score} Risk</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-[#0F172A]">{formatINR(b.overdue_amount)}</span>
              <span className="text-xs text-[#64748B]">{b.days_past_due} DPD</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button size="md" variant="secondary" onClick={(e) => { e.stopPropagation(); onSelect(b.id); }}>
                <Phone className="w-4 h-4" /> Call
              </Button>
              <Button size="md" onClick={(e) => handleQuickCheckin(e, b)}>
                <MapPin className="w-4 h-4" /> Check-in
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
