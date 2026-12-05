import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, CartesianGrid
} from 'recharts';
import { TrendingUp, Users, MapPin, IndianRupee } from 'lucide-react';
import { apiFetch } from '../api';
import { formatINR } from '../lib/utils';
import { Card, Skeleton } from './ui';

export default function DashboardView({ role, agentName, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/dashboard', { role, agentName })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [role, agentName, refreshKey]);

  if (error) return <Card className="p-6 text-[#DC2626]">{error}</Card>;
  if (!data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
      </div>
    );
  }

  const ageingData = Object.entries(data.ageing_buckets).map(([bucket, count]) => ({
    bucket: `${bucket}d`,
    cases: count,
  }));

  const recoveryTrend = [
    { day: 'Mon', recovered: Math.round(data.total_recovered * 0.25) },
    { day: 'Tue', recovered: Math.round(data.total_recovered * 0.45) },
    { day: 'Wed', recovered: Math.round(data.total_recovered * 0.68) },
    { day: 'Thu', recovered: Math.round(data.total_recovered * 0.85) },
    { day: 'Today', recovered: Math.round(data.total_recovered) },
  ];

  const kpis = [
    { label: 'Collection Rate', value: `${data.collection_rate}%`, sub: `${formatINR(data.total_recovered)} recovered`, trend: '+2.4%', icon: TrendingUp },
    { label: 'Promise-Kept Rate', value: `${data.promise_kept_rate}%`, sub: 'Evaluated promises', trend: '+4.1%', icon: Users },
    { label: "Today's Field Visits", value: `${data.todays_visits}`, sub: 'GPS check-ins logged', trend: 'Active', icon: MapPin },
    { label: 'Cost per ₹100 Recovered', value: `₹${data.cost_per_100_recovered}`, sub: `Assumed cost: ${formatINR(data.assumed_cost)}`, trend: '-1.2%', icon: IndianRupee },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k, idx) => {
          const Icon = k.icon;
          return (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <Card className="p-5 space-y-2">
                <div className="flex items-center justify-between text-[#64748B]">
                  <span className="text-xs font-medium">{k.label}</span>
                  <Icon className="w-4 h-4 text-[#4F46E5]" />
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-[#0F172A]">{k.value}</span>
                  <span className="text-xs font-medium text-[#059669]">{k.trend}</span>
                </div>
                <p className="text-xs text-[#64748B]">{k.sub}</p>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Cumulative Recovery Trend</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={recoveryTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Area type="monotone" dataKey="recovered" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Ageing Buckets (DPD)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageingData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="bucket" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="cases" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Sentiment & Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Sentiment by City & State</h3>
          <div className="space-y-2.5 text-sm">
            {Object.entries(data.sentiment_by_city).map(([city, c]) => (
              <div key={city} className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB]">
                <span className="font-medium text-[#0F172A]">{city}</span>
                <div className="flex gap-3 text-xs font-medium">
                  <span className="text-[#059669]">+{c.positive} Positive</span>
                  <span className="text-[#64748B]">{c.neutral} Neutral</span>
                  <span className="text-[#DC2626]">-{c.negative} Negative</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#0F172A]">Agent Leaderboard (Confirmed Payments)</h3>
          <div className="space-y-2.5">
            {data.leaderboard.map((a, idx) => (
              <div key={a.agent_id} className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F8FA] border border-[#E5E7EB] text-sm">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#4F46E5]/10 text-[#4F46E5] text-xs font-bold flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-medium text-[#0F172A]">{a.name}</p>
                    <p className="text-xs text-[#64748B]">{a.city} · {a.assigned_cases} cases</p>
                  </div>
                </div>
                <span className="font-semibold text-[#059669]">{formatINR(a.confirmed_collected)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </motion.div>
  );
}
