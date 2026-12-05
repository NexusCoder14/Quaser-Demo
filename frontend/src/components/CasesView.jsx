import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card } from './ui';

export default function CasesView({
  borrowers, search, role, settings, onSelect, onCsvUpload, csvResult, onSaveLimits
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [missedLimit, setMissedLimit] = useState(settings.default_missed_emis_limit);
  const [dpdLimit, setDpdLimit] = useState(settings.default_dpd_limit);

  const filtered = borrowers.filter((b) => {
    const q = search.toLowerCase();
    const matchesSearch = !q || b.name.toLowerCase().includes(q) || b.account_number.toLowerCase().includes(q) || b.city.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-4">
      {/* Manager Controls */}
      {(role === 'L1 Manager' || role === 'L2 Manager') && (
        <Card className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-[#0F172A] font-medium">
            <Upload className="w-4 h-4 text-[#4F46E5]" />
            <span>Upload CSV</span>
            <input type="file" accept=".csv" onChange={onCsvUpload} className="hidden" />
          </label>
          {role === 'L1 Manager' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#64748B]">Default Rules:</span>
              <span>Missed EMIs ≥</span>
              <input type="number" value={missedLimit} onChange={(e) => setMissedLimit(e.target.value)} className="w-14 px-2 py-1 rounded-[6px] border border-[#E5E7EB]" />
              <span>DPD ≥</span>
              <input type="number" value={dpdLimit} onChange={(e) => setDpdLimit(e.target.value)} className="w-16 px-2 py-1 rounded-[6px] border border-[#E5E7EB]" />
              <Button size="sm" onClick={() => onSaveLimits(missedLimit, dpdLimit)}>Save</Button>
            </div>
          )}
        </Card>
      )}

      {csvResult && (
        <Card className="p-3 text-xs bg-[#4F46E5]/5 border-[#4F46E5]/20 text-[#0F172A]">
          CSV Upload: {csvResult.created} created. Duplicates rejected: {csvResult.duplicates.length ? csvResult.duplicates.join(', ') : 'None'}.
        </Card>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {['all', 'active', 'paused', 'dispute_paused', 'paid'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              statusFilter === st
                ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                : 'bg-white text-[#64748B] border-[#E5E7EB] hover:text-[#0F172A]'
            }`}
          >
            {st === 'all' ? 'All Cases' : st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Table */}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-[#64748B] border-b border-[#E5E7EB] bg-[#F7F8FA]">
            <tr>
              <th className="p-3.5 font-medium">Borrower</th>
              <th className="p-3.5 font-medium">Location</th>
              <th className="p-3.5 font-medium">Overdue</th>
              <th className="p-3.5 font-medium">DPD</th>
              <th className="p-3.5 font-medium">Risk</th>
              <th className="p-3.5 font-medium">Status</th>
              <th className="p-3.5 font-medium">Agent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {filtered.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-[#64748B]">No matching cases found.</td></tr>
            ) : filtered.map((b) => (
              <tr key={b.id} onClick={() => onSelect(b.id)} className="hover:bg-[#F7F8FA] cursor-pointer transition-colors">
                <td className="p-3.5">
                  <p className="font-semibold text-[#0F172A]">{b.name}</p>
                  <p className="text-xs font-mono text-[#64748B]">{b.account_number}</p>
                </td>
                <td className="p-3.5 text-xs text-[#64748B]">{b.city} · {b.pin_code}</td>
                <td className="p-3.5 font-semibold text-[#0F172A]">{formatINR(b.overdue_amount)}</td>
                <td className="p-3.5 text-[#64748B]">{b.days_past_due}d</td>
                <td className="p-3.5">
                  <Badge variant={b.risk_score >= 70 ? 'danger' : b.risk_score >= 40 ? 'warning' : 'success'}>
                    {b.risk_score} · {b.risk_band}
                  </Badge>
                </td>
                <td className="p-3.5">
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={b.status === 'paid' ? 'success' : b.status === 'active' ? 'indigo' : 'warning'}>
                      {b.status.replace('_', ' ')}
                    </Badge>
                    {b.escalation_level !== 'none' && <Badge variant="danger">{b.escalation_level}</Badge>}
                  </div>
                </td>
                <td className="p-3.5 text-xs text-[#64748B]">{b.assigned_agent_name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
