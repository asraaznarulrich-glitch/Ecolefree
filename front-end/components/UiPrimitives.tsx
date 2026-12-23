import React, { useEffect } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';

/**
 * Marque typographique sobre École Free avec monogramme géométrique émeraude.
 */
export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="7" fill={light ? '#FFFFFF' : '#0D5C46'} />
        <path
          d="M7.5 9.5H20.5M7.5 14H17M7.5 18.5H19"
          stroke={light ? '#0D5C46' : '#FFFFFF'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-display text-lg font-bold tracking-tight ${
          light ? 'text-white' : 'text-[#0F1F1B]'
        }`}
      >
        École Free
      </span>
    </span>
  );
}

/**
 * Panneau adaptatif : tiroir inférieur (bottom sheet) sur mobile, dialogue centré sur bureau.
 */
export function SheetModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F1F1B]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E5] shadow-xl overflow-hidden`}
      >
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#CBD5D0]" />
        </div>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2E8E5]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#0F1F1B] truncate">{title}</h2>
            {subtitle ? <p className="text-sm text-[#4B615A] mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg text-[#4B615A] hover:text-[#0F1F1B] hover:bg-[#F6F8F7] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
}

export function NoticeBanner({
  tone = 'error',
  message,
  onDismiss,
}: {
  tone?: 'error' | 'success' | 'warning';
  message: string;
  onDismiss?: () => void;
}) {
  const styles =
    tone === 'success'
      ? 'bg-[#ECFDF3] border-[#BBF7D0] text-[#14532D]'
      : tone === 'warning'
        ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
        : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]';

  const Icon = tone === 'success' ? CheckCircle2 : AlertCircle;

  return (
    <div className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`} role="alert">
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="w-4 h-4 mt-0.5 shrink-0" />
        <p className="leading-snug">{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fermer le message"
          className="text-current opacity-70 hover:opacity-100 shrink-0 min-h-[24px] min-w-[24px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#E2E8E5] bg-white px-6 py-12 text-center">
      <h3 className="font-display text-base font-semibold text-[#0F1F1B]">{title}</h3>
      <p className="text-sm text-[#4B615A] max-w-md mx-auto mt-1.5 leading-relaxed">{description}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function LoadingRows({ count = 4 }: { count?: number }) {
  return (
    <div className="rounded-2xl border border-[#E2E8E5] bg-white divide-y divide-[#E2E8E5]">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
          <div className="space-y-2 flex-1">
            <div className="h-4 w-44 rounded bg-[#E8EEEC]" />
            <div className="h-3 w-28 rounded bg-[#F0F4F2]" />
          </div>
          <div className="h-5 w-24 rounded bg-[#E8EEEC]" />
        </div>
      ))}
    </div>
  );
}

export const inputClass =
  'w-full min-h-[46px] rounded-xl border border-[#CFD9D4] bg-white px-3.5 py-2.5 text-[15px] text-[#0F1F1B] placeholder:text-[#7A8E87] focus:border-[#0D5C46] focus:outline-none focus:ring-2 focus:ring-[#0D5C46]/15 transition-colors';

export const labelClass = 'block text-sm font-medium text-[#1F342E] mb-1.5';

export const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#0D5C46] hover:bg-[#094434] active:scale-[0.99] px-5 py-2.5 text-[15px] font-semibold text-white transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0';

export const secondaryBtnClass =
  'inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl border border-[#CFD9D4] bg-white hover:bg-[#F6F8F7] active:scale-[0.99] px-4 py-2.5 text-[15px] font-medium text-[#0F1F1B] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0';
