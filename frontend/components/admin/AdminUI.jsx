"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

// ============================================================
// DESIGN SYSTEM TOKENS & CLASS PRESETS
// ============================================================

export const adminClasses = {
  page: "mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6",
  card: "rounded-2xl border border-[#3A252D]/10 bg-white shadow-[0_1px_3px_rgba(58,37,45,0.04)]",
  tintedCard: "rounded-2xl border border-[#3A252D]/10 bg-[#FAE6E7]/60",
  input:
    "w-full h-10 rounded-xl border border-[#3A252D]/15 bg-white px-3.5 text-sm text-[#3A252D] placeholder:text-[#3A252D]/40 outline-none transition focus:border-[#C65C7F] focus:ring-4 focus:ring-[#F191AC]/15 disabled:cursor-not-allowed disabled:bg-[#F7EEED] disabled:opacity-60",
  textarea:
    "w-full rounded-xl border border-[#3A252D]/15 bg-white px-3.5 py-2.5 text-sm text-[#3A252D] placeholder:text-[#3A252D]/40 outline-none transition focus:border-[#C65C7F] focus:ring-4 focus:ring-[#F191AC]/15 disabled:cursor-not-allowed disabled:bg-[#F7EEED] disabled:opacity-60",
  select:
    "h-10 rounded-xl border border-[#3A252D]/15 bg-white px-3 text-sm text-[#3A252D] outline-none transition focus:border-[#C65C7F] focus:ring-4 focus:ring-[#F191AC]/15 disabled:cursor-not-allowed disabled:bg-[#F7EEED] disabled:opacity-60",
  label: "mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-[#3A252D]/70",
  btnPrimary:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-[#3A252D] px-4 py-2.5 text-sm font-semibold text-[#F7EEED] transition hover:bg-[#50343F] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50",
  btnAccent:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-[#F191AC] px-4 py-2.5 text-sm font-semibold text-[#3A252D] transition hover:bg-[#F6A6BB] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50",
  btnSecondary:
    "inline-flex items-center justify-center gap-2 rounded-xl border border-[#3A252D]/15 bg-white px-4 py-2.5 text-sm font-semibold text-[#3A252D] transition hover:bg-[#FAE6E7]/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50",
  btnDestructive:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50",
  btnDestructiveSoft:
    "inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50",
  btnIcon:
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3A252D]/12 bg-white text-[#3A252D]/70 transition hover:border-[#C65C7F]/40 hover:bg-[#FAE6E7]/60 hover:text-[#3A252D] disabled:opacity-40",
  btnIconDanger:
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 transition hover:bg-rose-100 hover:text-rose-700 disabled:opacity-40",
  tableHeaderRow:
    "border-b border-[#3A252D]/10 bg-[#FAE6E7]/50 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3A252D]/65",
  tableRow:
    "border-b border-[#3A252D]/8 last:border-b-0 transition-colors hover:bg-[#FAE6E7]/25",
};

// ============================================================
// STATUS BADGE STYLES
// ============================================================

export const ADMIN_STATUS_TONES = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  danger: "border-rose-200 bg-rose-50 text-rose-800",
  rose: "border-[#F191AC]/45 bg-[#FAE6E7] text-[#9B4963]",
  neutral: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
};

export const ADMIN_STATUS_DOTS = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  rose: "bg-[#C65C7F]",
  neutral: "bg-[#3A252D]/40",
};

export function AdminBadge({ tone = "neutral", dot = false, children, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        ADMIN_STATUS_TONES[tone] || ADMIN_STATUS_TONES.neutral
      } ${className}`}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            ADMIN_STATUS_DOTS[tone] || ADMIN_STATUS_DOTS.neutral
          }`}
        />
      )}
      {children}
    </span>
  );
}

// ============================================================
// PAGE HEADER
// ============================================================

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}) {
  return (
    <div className="flex flex-col justify-between gap-4 border-b border-[#3A252D]/10 pb-5 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {eyebrow && (
          <p className="font-accent mb-1 text-sm italic text-[#C65C7F]">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl font-semibold tracking-[-0.04em] text-[#3A252D] sm:text-[28px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm text-[#3A252D]/60">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

// ============================================================
// STAT CARD
// ============================================================

export function AdminStatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "rose",
  loading = false,
}) {
  const iconToneClass = {
    rose: "bg-[#FAE6E7] text-[#C65C7F] border-[#F191AC]/30",
    dark: "bg-[#3A252D] text-[#F7EEED] border-[#3A252D]",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warning: "bg-amber-50 text-amber-700 border-amber-200",
    danger: "bg-rose-50 text-rose-700 border-rose-200",
  };

  return (
    <div className={`${adminClasses.card} p-5 transition hover:border-[#3A252D]/20`}>
      <div className="flex items-start justify-between gap-3">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#3A252D]/55">
          {label}
        </span>
        {Icon && (
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              iconToneClass[tone] || iconToneClass.rose
            }`}
          >
            <Icon size={17} />
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-3 h-8 w-28 animate-pulse rounded-lg bg-[#FAE6E7]" />
      ) : (
        <div className="font-display mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#3A252D] tabular-nums sm:text-[26px]">
          {value}
        </div>
      )}

      {sub && <div className="mt-2 text-xs text-[#3A252D]/60">{sub}</div>}
    </div>
  );
}

// ============================================================
// ALERT BANNER
// ============================================================

export function AdminAlert({ type = "error", title, children, action }) {
  const styles = {
    error: "border-rose-200 bg-rose-50 text-rose-800",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-[#F191AC]/40 bg-[#FAE6E7]/70 text-[#3A252D]",
  };

  const Icons = {
    error: AlertCircle,
    warning: AlertCircle,
    success: CheckCircle2,
    info: Info,
  };

  const Icon = Icons[type] || Info;

  return (
    <div
      role={type === "error" || type === "warning" ? "alert" : "status"}
      className={`flex flex-col justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm sm:flex-row sm:items-center ${
        styles[type] || styles.info
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Icon size={18} className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          {title && <p className="font-semibold">{title}</p>}
          <div className="break-words text-sm">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// ============================================================
// TOGGLE SWITCH
// ============================================================

export function AdminToggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#C65C7F] focus:ring-offset-2 focus:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-[#3A252D]" : "bg-[#3A252D]/20"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
          checked
            ? "translate-x-6 bg-[#F191AC]"
            : "translate-x-1 bg-white shadow-sm"
        }`}
      />
    </button>
  );
}

// ============================================================
// MODAL SHELL
// ============================================================

export function AdminModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-lg",
  disabled = false,
  children,
  footer,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A252D]/50 p-3 backdrop-blur-[2px] sm:p-5"
      onMouseDown={(event) => {
        if (!disabled && event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl border border-[#3A252D]/12 bg-white text-[#3A252D] shadow-2xl shadow-[#3A252D]/20`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[#3A252D] sm:text-lg">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-[#3A252D]/60">{subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#3A252D]/12 bg-white text-[#3A252D]/60 transition hover:bg-[#FAE6E7] hover:text-[#3A252D] disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
