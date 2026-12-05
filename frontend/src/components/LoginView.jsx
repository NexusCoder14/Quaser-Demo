import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { User, Shield, MapPin, ArrowLeft, LogIn, UserPlus } from 'lucide-react';
import { apiFetch } from '../api';
import { Button, Card } from './ui';

const QUICK_ACCOUNTS = [
  { label: 'Borrower (Aarav)', username: 'aarav.sharma' },
  { label: 'Field Agent (Rohan)', username: 'rohan.agent' },
  { label: 'L1 Manager', username: 'l1.manager' },
  { label: 'L2 Manager', username: 'l2.manager' },
  { label: 'Executive', username: 'executive' },
];

export default function LoginView({ onSuccess, onBack }) {
  const [mode, setMode] = useState('login'); // login | signup
  const [group, setGroup] = useState('Bank Official');
  const [role, setRole] = useState('L1 Manager');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('l1.manager');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const doLogin = async (u, p) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { username: u, password: p },
      });
      localStorage.setItem('recoveriq_token', res.access_token);
      onSuccess(res.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'login') {
      await doLogin(username, password);
    } else {
      setError('');
      setLoading(true);
      try {
        const res = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: { username, password, display_name: displayName || username, role },
        });
        localStorage.setItem('recoveriq_token', res.access_token);
        onSuccess(res.user);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col justify-center items-center p-4">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-[#4F46E5] text-white font-bold text-xs flex items-center justify-center">RQ</div>
            <span className="text-lg font-bold text-[#0F172A]">RecoverIQ</span>
          </div>
        </div>

        <Card className="p-6 space-y-5">
          {/* Login / Sign Up Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-[#F7F8FA] border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`py-2 rounded-[8px] text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'login' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setUsername(''); setPassword(''); setError(''); }}
              className={`py-2 rounded-[8px] text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'signup' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Sign up
            </button>
          </div>

          {/* 3 Role Choices */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'Borrower', icon: User, defaultRole: 'Borrower', defaultUser: 'aarav.sharma' },
              { id: 'Bank Official', icon: Shield, defaultRole: 'L1 Manager', defaultUser: 'l1.manager' },
              { id: 'Field Agent', icon: MapPin, defaultRole: 'Field Agent', defaultUser: 'rohan.agent' },
            ].map((item) => {
              const Icon = item.icon;
              const active = group === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setGroup(item.id);
                    setRole(item.defaultRole);
                    if (mode === 'login') setUsername(item.defaultUser);
                  }}
                  className={`p-3 rounded-[10px] border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    active ? 'border-[#4F46E5] bg-[#4F46E5]/5 text-[#4F46E5]' : 'border-[#E5E7EB] text-[#64748B] hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-center leading-tight">{item.id}</span>
                </button>
              );
            })}
          </div>

          {error && <div className="p-3 rounded-[8px] bg-[#DC2626]/10 text-[#DC2626] text-xs font-medium">{error}</div>}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#64748B] mb-1">Full Name</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Ananya Deshmukh"
                    className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E5E7EB] bg-white"
                    required
                  />
                </div>
                {group === 'Bank Official' && (
                  <div>
                    <label className="block text-xs font-medium text-[#64748B] mb-1">Official Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E5E7EB] bg-white"
                    >
                      <option value="L1 Manager">L1 Manager</option>
                      <option value="L2 Manager">L2 Manager</option>
                      <option value="Executive">Executive</option>
                    </select>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E5E7EB] bg-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E5E7EB] bg-white"
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
            </Button>
          </form>

          {/* Demo View Options */}
          <div className="pt-3 border-t border-[#E5E7EB] space-y-2">
            <p className="text-[11px] font-medium text-[#64748B]">Demo View Options (one-click login, password: demo123)</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ACCOUNTS.map((qa) => (
                <button
                  key={qa.username}
                  type="button"
                  onClick={() => doLogin(qa.username, 'demo123')}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F7F8FA] border border-[#E5E7EB] text-[#0F172A] hover:border-[#4F46E5] cursor-pointer"
                >
                  {qa.label}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
