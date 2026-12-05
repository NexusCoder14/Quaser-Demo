import React from 'react';
import { cn } from '../lib/utils';

export function Card({ className, children, ...props }) {
  return (
    <div
      className={cn(
        'rounded-[12px] border border-[#E5E7EB] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Badge({ variant = 'default', className, children }) {
  const variants = {
    default: 'bg-slate-100 text-[#0F172A] border-[#E5E7EB]',
    indigo: 'bg-[#4F46E5]/10 text-[#4F46E5] border-[#4F46E5]/20',
    success: 'bg-[#059669]/10 text-[#059669] border-[#059669]/20',
    warning: 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/20',
    danger: 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/20',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border',
        variants[variant] || variants.default,
        className
      )}
    >
      {children}
    </span>
  );
}

export function Button({ variant = 'primary', size = 'md', className, children, ...props }) {
  const variants = {
    primary: 'bg-[#4F46E5] text-white hover:bg-[#4338CA] shadow-xs',
    secondary: 'bg-white text-[#0F172A] border border-[#E5E7EB] hover:bg-slate-50',
    success: 'bg-[#059669] text-white hover:bg-[#047857]',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
    ghost: 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[8px] font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-[8px] bg-slate-200/70', className)} />;
}
