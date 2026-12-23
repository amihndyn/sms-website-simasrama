import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DFE2E8] mb-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#243B64] tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#616773] mt-1 max-w-2xl leading-relaxed">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function MetricBlock({
  label,
  value,
  meta,
  accent = 'navy',
}: {
  label: string;
  value: string | number;
  meta?: string;
  accent?: 'navy' | 'gold' | 'crimson' | 'neutral';
}) {
  const valueColor =
    accent === 'crimson'
      ? 'text-[#991B1B]'
      : accent === 'gold'
        ? 'text-[#947439]'
        : accent === 'neutral'
          ? 'text-[#30343B]'
          : 'text-[#243B64]';
  return (
    <div className="bg-white border border-[#DFE2E8] rounded-xl p-5 flex flex-col justify-between min-h-[112px]">
      <span className="text-xs font-medium text-[#616773] tracking-wide">{label}</span>
      <div className="mt-3">
        <span className={`font-display text-3xl font-semibold tabular-nums ${valueColor}`}>
          {value}
        </span>
        {meta && <p className="text-xs text-[#616773] mt-1">{meta}</p>}
      </div>
    </div>
  );
}

// Strict zero-green semantic status typography (accessible label + subtle tone, no thick borders or pill soup)
export function StatusLabel({
  label,
  tone = 'navy',
}: {
  label: string;
  tone?: 'navy' | 'gold' | 'ochre' | 'crimson' | 'muted';
}) {
  const cls =
    tone === 'crimson'
      ? 'text-[#991B1B] bg-[#FEE2E2]'
      : tone === 'ochre'
        ? 'text-[#9A5813] bg-[#FEF3C7]'
        : tone === 'gold'
          ? 'text-[#7C5F29] bg-[#F5F0E6]'
          : tone === 'muted'
            ? 'text-[#616773] bg-[#F2F3F5]'
            : 'text-[#243B64] bg-[#E8EDF5]';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-white border border-dashed border-[#CBD2DD] rounded-xl py-12 px-6 text-center">
      <h3 className="font-display text-base font-semibold text-[#243B64]">{title}</h3>
      <p className="text-sm text-[#616773] mt-1.5 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#1B2D4E]/45 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white border border-[#DFE2E8] rounded-xl w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#DFE2E8] bg-[#F5F0E6]/45">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#243B64]">{title}</h2>
            {subtitle && <p className="text-xs text-[#616773] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#616773] hover:text-[#243B64] hover:bg-[#F2F3F5] transition-colors cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Konfirmasi',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#30343B] leading-relaxed mb-6">{message}</p>
      <div className="flex justify-end gap-2.5">
        <button
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-[#DFE2E8] text-[#30343B] hover:bg-[#F2F3F5] transition-colors cursor-pointer"
        >
          Batal
        </button>
        <button
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium rounded-lg text-white transition-colors cursor-pointer ${
            danger ? 'bg-[#991B1B] hover:bg-[#7F1D1D]' : 'bg-[#243B64] hover:bg-[#1B2D4E]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Field({
  label,
  required,
  children,
  hint,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-[#30343B] mb-1.5">
        {label}
        {required && <span className="text-[#991B1B] ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-[#616773] mt-1">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE2E8] rounded-lg text-[#30343B] placeholder:text-[#9CA3AF] focus:border-[#243B64] focus:outline-none transition-colors';

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1B2D4E] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const btnSecondary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-white border border-[#DFE2E8] text-[#243B64] rounded-lg hover:bg-[#F5F0E6] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const btnGold =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#C6A66B] text-[#1B2D4E] rounded-lg hover:bg-[#B89557] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer';
