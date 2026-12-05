import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, ChevronRight, Clock, FastForward, RotateCcw } from 'lucide-react';
import { Button, Card } from './ui';

const STEPS = [
  '1. Open the two similar borrowers (LN-1001 Aarav & LN-1002 Priya, both ₹45,000 / 65 DPD).',
  '2. On LN-1001, click "Sample Hindi Voice Note" → Analyze → Confirm Hardship pause → Manager approves.',
  '3. Click "Simulate next day" below to evaluate LN-1002\'s promise and trigger L2 escalation.',
  '4. Set Simulated Time to 20:00 (8 PM IST) and try to Call LN-1002 → blocked with Contact Guard modal.',
  '5. Set Simulated Time to 11:00 (11 AM IST), click Payment Link → Pay Now → view receipt.',
  '6. Open LN-1002 Audit Timeline and click "Verify log" to confirm SHA-256 chain integrity.',
];

export default function WalkthroughPanel({ settings, onSimulateTime, onSimulateNextDay, onResetDemo, onClose }) {
  const [step, setStep] = useState(0);

  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      className="fixed right-4 bottom-4 z-40 w-80 sm:w-96"
    >
      <Card className="p-4 shadow-xl border-[#4F46E5]/30 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">Guided Demo Walkthrough</span>
          <button onClick={onClose} className="text-[#64748B] hover:text-[#0F172A] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#0F172A] leading-relaxed bg-[#F7F8FA] p-3 rounded-[8px] border border-[#E5E7EB]">
          {STEPS[step]}
        </p>

        {/* Time & Next Day Controls */}
        <div className="space-y-2 pt-1 border-t border-[#E5E7EB]">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#64748B] flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Simulated IST:</span>
            <select
              value={settings.simulated_ist_hour ?? 11}
              onChange={(e) => onSimulateTime(e.target.value)}
              className="px-2 py-1 rounded-[6px] border border-[#E5E7EB] bg-white text-xs"
            >
              <option value={11}>11:00 AM (Allowed)</option>
              <option value={20}>8:00 PM (Blocked)</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" className="flex-1" onClick={onSimulateNextDay}>
              <FastForward className="w-3.5 h-3.5" /> Next Day
            </Button>
            <Button size="sm" variant="secondary" className="flex-1" onClick={onResetDemo}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-[#64748B]">Step {step + 1} of {STEPS.length}</span>
          <div className="flex gap-1.5">
            {step > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setStep(step - 1)}>Prev</Button>
            )}
            {step < STEPS.length - 1 && (
              <Button size="sm" onClick={() => setStep(step + 1)}>
                Next <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
