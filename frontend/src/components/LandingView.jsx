import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles, Clock, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button, Card } from './ui';

export default function LandingView({ onOpenApp }) {
  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      <header className="border-b border-[#E5E7EB] bg-white px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[8px] bg-[#4F46E5] flex items-center justify-center text-white font-bold text-sm">
              RQ
            </div>
            <span className="text-lg font-bold tracking-tight">RecoverIQ</span>
          </div>
          <Button size="sm" onClick={onOpenApp}>
            Open app <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 space-y-16">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="text-center max-w-3xl mx-auto space-y-6"
        >
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0F172A]">
            Know why they haven't paid. Act fairly.
          </h1>
          <p className="text-lg text-[#64748B]">
            Explainable risk scoring, multilingual reason detection, and compliant contact guardrails for Indian lenders.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button size="lg" onClick={onOpenApp}>
              Open app <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </motion.div>

        {/* Product Preview */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          <Card className="p-6 sm:p-8 bg-white">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
              <div className="md:col-span-2 space-y-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
                  Live Case Intelligence
                </span>
                <h3 className="text-xl font-bold">Aarav Sharma · LN-1001 · Mumbai</h3>
                <p className="text-sm text-[#64748B]">
                  Detected <span className="font-semibold text-[#0F172A]">Hardship</span> from Hindi voice note ("नौकरी चली गई"). Contact paused automatically pending manager review.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#059669]/10 text-[#059669] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Audit Chain Verified
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#4F46E5]/10 text-[#4F46E5]">
                    8 AM – 7 PM IST Guard Active
                  </span>
                </div>
              </div>
              <div className="p-5 rounded-[12px] bg-[#F7F8FA] border border-[#E5E7EB] text-center space-y-1">
                <p className="text-xs text-[#64748B]">Overdue Balance</p>
                <p className="text-3xl font-bold text-[#0F172A]">₹45,000</p>
                <p className="text-xs text-[#D97706] font-medium">65 Days Past Due</p>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* 3 Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#4F46E5]/10 text-[#4F46E5] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold">Multilingual Reason Engine</h3>
            <p className="text-sm text-[#64748B]">
              Detects salary timing mismatches, job-loss hardship, and payment disputes across English, Hindi, and Marathi notes.
            </p>
          </Card>

          <Card className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#059669]/10 text-[#059669] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold">RBI-Aligned Contact Guard</h3>
            <p className="text-sm text-[#64748B]">
              Enforces 8 AM–7 PM IST windows, 3-attempt daily caps across channels, and automatic pauses during hardship or disputes.
            </p>
          </Card>

          <Card className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#D97706]/10 text-[#D97706] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold">Tamper-Evident Audit Log</h3>
            <p className="text-sm text-[#64748B]">
              Every call, pause, escalation, and HMAC-verified payment is SHA-256 hash-chained for instant compliance verification.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
