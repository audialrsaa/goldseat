"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";

import { getToken } from "@/lib/api";
import {
  AdminAlert,
  AdminModal,
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api";
const REFUNDS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/refunds`;
const ORDERS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/orders`;
const PAYMENTS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/payments`;
const RECONCILIATION_ENDPOINT = `${PAYMENTS_ENDPOINT}/reconciliation-events`;

async function apiFetch(url, options = {}) {
  const token = getToken();

  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new Error(payload?.message || `Terjadi kesalahan server (${res.status})`);
  }

  return payload;
}

function extractArray(response, label) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  throw new Error(`Format data ${label} dari server tidak sesuai.`);
}

async function fetchAllPayments() {
  const perPage = 100;
  const firstResponse = await apiFetch(
    `${PAYMENTS_ENDPOINT}?page=1&per_page=${perPage}`,
    { method: "GET" }
  );
  const firstPayments = firstResponse?.data?.payments;
  const totalPages = Number(firstResponse?.data?.pagination?.total_pages);

  if (!Array.isArray(firstPayments) || !Number.isInteger(totalPages) || totalPages < 0) {
    throw new Error("Format daftar pembayaran dari server tidak sesuai.");
  }

  const payments = [...firstPayments];
  for (let page = 2; page <= totalPages; page += 1) {
    const response = await apiFetch(
      `${PAYMENTS_ENDPOINT}?page=${page}&per_page=${perPage}`,
      { method: "GET" }
    );
    const pagePayments = response?.data?.payments;
    const responsePage = Number(response?.data?.pagination?.page);

    if (!Array.isArray(pagePayments) || responsePage !== page) {
      throw new Error(`Data pembayaran halaman ${page} tidak dapat diverifikasi.`);
    }

    payments.push(...pagePayments);
  }

  return payments;
}

const STATUS_META = {
  requested: {
    label: "Diajukan",
    dot: "bg-amber-500",
    pill: "border border-amber-200 bg-amber-50 text-amber-800",
  },
  rejected: {
    label: "Ditolak",
    dot: "bg-rose-500",
    pill: "border border-rose-200 bg-rose-50 text-rose-800",
  },
  processed: {
    label: "Diproses",
    dot: "bg-emerald-500",
    pill: "border border-emerald-200 bg-emerald-50 text-emerald-800",
  },
};

const STATUS_OPTIONS = ["requested", "processed", "rejected"];

const REFUND_METHOD_LABEL = {
  original_payment: "Dana ke rekening asal (via Midtrans)",
  bank_transfer: "Transfer Bank",
  wallet_credit: "Saldo / Wallet Credit",
};

function statusMeta(status) {
  return (
    STATUS_META[status] || {
      label: status || "-",
      dot: "bg-[#3A252D]/40",
      pill: "border border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
    }
  );
}

function formatRupiah(value) {
  const num = Number(value) || 0;
  return `Rp${num.toLocaleString("id-ID")}`;
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })}, ${date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
}

function formatTimeAgo(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  return formatDate(value);
}

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Ags", "Sep", "Okt", "Nov", "Des",
];

function RefundTrendChart({ refunds }) {
  const monthly = useMemo(() => {
    const now = new Date();
    const buckets = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: MONTHS_SHORT[d.getMonth()],
        diajukan: 0,
        diproses: 0,
      });
    }
    const byKey = Object.fromEntries(buckets.map((b) => [b.key, b]));

    refunds.forEach((r) => {
      if (!r.created_at) return;
      const d = new Date(r.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (byKey[key]) {
        byKey[key].diajukan += 1;
        if (r.status === "processed") byKey[key].diproses += 1;
      }
    });

    return buckets;
  }, [refunds]);

  const max = Math.max(1, ...monthly.map((m) => Math.max(m.diajukan, m.diproses)));

  return (
    <div className={`${adminClasses.card} p-5`}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#3A252D]/8 pb-3.5">
        <h3 className="font-display text-sm font-semibold text-[#3A252D]">
          Tren Pengajuan Refund
        </h3>
        <div className="flex items-center gap-4 text-xs font-medium text-[#3A252D]/65">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#F191AC]" /> Diajukan
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#3A252D]" /> Diproses
          </span>
        </div>
      </div>

      <div className="flex h-44 items-end justify-between gap-3 pt-2">
        {monthly.map((m) => (
          <div key={m.key} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-32 w-full items-end justify-center gap-1.5">
              <div
                className="w-1/2 max-w-[18px] rounded-t-md bg-[#F191AC]"
                style={{
                  height: `${(m.diajukan / max) * 100}%`,
                  minHeight: m.diajukan ? 5 : 0,
                }}
                title={`${m.diajukan} diajukan`}
              />
              <div
                className="w-1/2 max-w-[18px] rounded-t-md bg-[#3A252D]"
                style={{
                  height: `${(m.diproses / max) * 100}%`,
                  minHeight: m.diproses ? 5 : 0,
                }}
                title={`${m.diproses} diproses`}
              />
            </div>
            <span className="font-mono text-[11px] text-[#3A252D]/60">{m.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusDistributionChart({ refunds }) {
  const counts = useMemo(() => {
    const base = { requested: 0, processed: 0, rejected: 0 };
    refunds.forEach((r) => {
      if (base[r.status] !== undefined) base[r.status] += 1;
    });
    return base;
  }, [refunds]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const COLORS = {
    requested: "#D97706",
    processed: "#3A252D",
    rejected: "#E11D48",
  };

  let cumulative = 0;
  const segments = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => {
      const pct = total ? (count / total) * 100 : 0;
      const start = cumulative;
      cumulative += pct;
      return { status, count, pct, start, end: cumulative, color: COLORS[status] };
    });

  const gradient =
    total === 0
      ? "#FAE6E7"
      : `conic-gradient(${segments
          .map((s) => `${s.color} ${s.start}% ${s.end}%`)
          .join(", ")})`;

  return (
    <div className={`${adminClasses.card} p-5`}>
      <div className="mb-5 border-b border-[#3A252D]/8 pb-3.5">
        <h3 className="font-display text-sm font-semibold text-[#3A252D]">
          Distribusi Status Refund
        </h3>
      </div>

      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <div
          className="relative h-32 w-32 shrink-0 rounded-full"
          style={{ background: gradient }}
        >
          <div className="absolute inset-3.5 flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
            <span className="font-display text-xl font-bold text-[#3A252D] tabular-nums">
              {total}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#3A252D]/50">
              Total
            </span>
          </div>
        </div>

        <div className="w-full flex-1 space-y-3">
          {STATUS_OPTIONS.map((status) => (
            <div key={status} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-medium text-[#3A252D]/75">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COLORS[status] }}
                />
                {STATUS_META[status].label}
              </span>
              <span className="font-mono font-semibold text-[#3A252D] tabular-nums">
                {counts[status]}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RecentRefundsList({ refunds, onSelect }) {
  const recent = useMemo(() => {
    return [...refunds]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 4);
  }, [refunds]);

  return (
    <div className={`${adminClasses.card} p-5`}>
      <div className="mb-3 flex items-center justify-between border-b border-[#3A252D]/8 pb-3">
        <h3 className="font-display text-sm font-semibold text-[#3A252D]">
          Pengajuan Refund Terbaru
        </h3>
      </div>

      {recent.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#3A252D]/55">
          Belum ada pengajuan refund.
        </p>
      ) : (
        <div className="divide-y divide-[#3A252D]/8">
          {recent.map((r) => (
            <div
              key={r.id}
              className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#9B4963]">
                    {r.order_number || `#ORD-${r.order_id}`}
                  </span>
                  <span className="text-[11px] text-[#3A252D]/50">
                    {formatTimeAgo(r.created_at)}
                  </span>
                </div>
                <p className="mt-0.5 max-w-md truncate text-sm text-[#3A252D]/80">
                  {r.reason || "-"}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <span className="font-mono text-sm font-semibold text-[#3A252D] tabular-nums">
                  {formatRupiah(r.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelect(r)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#3A252D]/15 bg-[#FDF7F7] px-2.5 py-1 text-xs font-semibold text-[#3A252D] transition hover:bg-[#FAE6E7] hover:text-[#9B4963]"
                >
                  Detail <ArrowUpRight size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ReconciliationEventsPanel({ events, loading, error }) {
  return (
    <section className={`${adminClasses.card} overflow-hidden`}>
      <div className="border-b border-[#3A252D]/10 px-5 py-4">
        <h3 className="font-display text-sm font-semibold text-[#3A252D]">
          Rekonsiliasi Pembayaran
        </h3>
        <p className="mt-0.5 text-xs text-[#3A252D]/55">
          Event pembayaran dari endpoint rekonsiliasi; bukan riwayat perubahan status refund.
        </p>
      </div>

      {loading ? (
        <p className="px-5 py-10 text-center text-sm text-[#3A252D]/55">
          Memuat event rekonsiliasi...
        </p>
      ) : error ? (
        <div className="px-5 py-4 text-sm text-rose-700" role="alert">
          Gagal memuat rekonsiliasi: {error}
        </div>
      ) : events.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-[#3A252D]/55">
          Belum ada event rekonsiliasi pembayaran.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                {["Waktu", "Order", "Payment", "Alasan", "Status Transaksi", "Nominal"].map(
                  (label) => (
                    <th key={label} className="px-5 py-3">
                      {label}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className={adminClasses.tableRow}>
                  <td className="px-5 py-3 font-mono text-xs text-[#3A252D]/65">
                    {formatDateTime(event.created_at)}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-[#9B4963]">
                    {event.order_number ||
                      (event.order_id ? `#ORD-${event.order_id}` : "-")}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-[#3A252D]/80">
                    {event.payment_id ? `#PAY-${event.payment_id}` : "-"}
                  </td>
                  <td className="px-5 py-3 text-sm text-[#3A252D]/80">
                    {event.reason || "-"}
                  </td>
                  <td className="px-5 py-3 text-sm text-[#3A252D]/80">
                    {event.transaction_status || "-"}
                  </td>
                  <td className="px-5 py-3 font-mono text-sm font-semibold text-[#3A252D] tabular-nums">
                    {event.gross_amount == null ? "-" : formatRupiah(event.gross_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SkeletonRow() {
  return (
    <tr className={adminClasses.tableRow}>
      {Array.from({ length: 8 }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <div className="h-4 w-20 animate-pulse rounded bg-[#FAE6E7]/70" />
        </td>
      ))}
    </tr>
  );
}

function RefundDetailModal({
  open,
  refund,
  onClose,
  onApprove,
  onReject,
  processing,
  detailLoading,
  actionNotice,
}) {
  if (!open || !refund) return null;

  const meta = statusMeta(refund.status);
  const isPending = refund.status === "requested";
  const canAutoApprove = refund.refund_method === "original_payment";
  const payment = refund.payment_info;

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      disabled={processing}
      maxWidth="max-w-lg"
      title="Detail Pengajuan Refund"
      subtitle={refund.order_number || `#ORD-${refund.order_id}`}
      footer={
        isPending ? (
          <>
            <button
              type="button"
              onClick={onReject}
              disabled={processing}
              className={adminClasses.btnDestructiveSoft}
            >
              {processing && <Loader2 className="h-4 w-4 animate-spin" />}
              Tolak
            </button>
            <button
              type="button"
              onClick={onApprove}
              disabled={processing || !canAutoApprove}
              title={
                !canAutoApprove
                  ? "Hanya bisa disetujui otomatis untuk metode original_payment"
                  : undefined
              }
              className={adminClasses.btnPrimary}
            >
              {processing && <Loader2 className="h-4 w-4 animate-spin" />}
              Setujui Refund
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className={adminClasses.btnSecondary}
          >
            Tutup
          </button>
        )
      }
    >
      <div className="space-y-4">
        {actionNotice && (
          <AdminAlert type={actionNotice.type === "warning" ? "warning" : "error"}>
            {actionNotice.message}
          </AdminAlert>
        )}

        <div className="divide-y divide-[#3A252D]/8 rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] px-4 py-1 text-sm">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-xs font-medium text-[#3A252D]/60">Order</span>
            <span className="font-mono font-semibold text-[#9B4963]">
              {refund.order_number || `#ORD-${refund.order_id}`}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-xs font-medium text-[#3A252D]/60">Payment</span>
            <span className="font-mono text-xs font-semibold text-[#3A252D]">
              {refund.payment_id ? `#PAY-${refund.payment_id}` : "Perlu rekonsiliasi"}
            </span>
          </div>

          {payment && (
            <>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">
                  Provider / Status
                </span>
                <span className="text-right font-medium text-[#3A252D]">
                  {[payment.provider, payment.status].filter(Boolean).join(" / ") || "-"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">
                  Metode / Nominal
                </span>
                <span className="text-right font-medium text-[#3A252D]">
                  {[payment.payment_method, formatRupiah(payment.amount)]
                    .filter(Boolean)
                    .join(" / ")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">
                  ID Transaksi
                </span>
                <span className="break-all text-right font-mono text-xs text-[#3A252D]">
                  {payment.transaction_id || "-"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">Dibayar</span>
                <span className="font-mono text-xs text-[#3A252D]">
                  {formatDateTime(payment.paid_at)}
                </span>
              </div>
            </>
          )}

          {refund.order_info && (
            <>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">Pengguna</span>
                <span className="font-medium text-[#3A252D]">
                  {refund.order_info.user_name || "-"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">Event</span>
                <span className="text-right font-medium text-[#3A252D]">
                  {refund.order_info.event_title || "-"}
                </span>
              </div>
            </>
          )}

          <div className="flex items-center justify-between py-2.5">
            <span className="text-xs font-medium text-[#3A252D]/60">Jumlah Refund</span>
            <span className="font-display text-base font-semibold text-[#C65C7F]">
              {formatRupiah(refund.amount)}
            </span>
          </div>

          <div className="flex items-center justify-between py-2.5">
            <span className="text-xs font-medium text-[#3A252D]/60">Diajukan</span>
            <span className="font-mono text-xs text-[#3A252D]">
              {formatDateTime(refund.created_at)}
            </span>
          </div>

          <div className="flex items-center justify-between py-2.5">
            <span className="text-xs font-medium text-[#3A252D]/60">Status</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
              {meta.label}
            </span>
          </div>

          {refund.processed_at && (
            <>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-xs font-medium text-[#3A252D]/60">Diproses</span>
                <span className="font-mono text-xs text-[#3A252D]">
                  {formatDateTime(refund.processed_at)}
                </span>
              </div>
              {refund.processed_by && (
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs font-medium text-[#3A252D]/60">
                    Diproses oleh (ID)
                  </span>
                  <span className="font-mono text-xs text-[#3A252D]">
                    {refund.processed_by}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {refund.is_simulated === true && (
          <AdminAlert type="warning">
            SIMULASI — tidak ada permintaan atau pengembalian dana melalui Midtrans.
          </AdminAlert>
        )}

        {detailLoading && (
          <p className="text-xs text-[#3A252D]/55" role="status">
            Memuat detail refund terbaru...
          </p>
        )}

        <div>
          <label className={adminClasses.label}>Alasan dari Pengguna</label>
          <div className="whitespace-pre-wrap rounded-xl border border-[#3A252D]/12 bg-[#FDF7F7] px-3.5 py-2.5 text-sm text-[#3A252D]">
            {refund.reason || "-"}
          </div>
        </div>

        <div>
          <label className={adminClasses.label}>Metode Pengembalian Dana</label>
          <div className="rounded-xl border border-[#3A252D]/12 bg-[#FDF7F7] px-3.5 py-2.5 text-sm font-medium text-[#3A252D]">
            {REFUND_METHOD_LABEL[refund.refund_method] || refund.refund_method}
          </div>
          {isPending && !canAutoApprove && (
            <p className="mt-1.5 text-xs text-amber-700">
              Persetujuan otomatis via Midtrans hanya berlaku untuk metode &quot;Dana ke rekening asal&quot;. Metode ini perlu diproses manual di luar sistem.
            </p>
          )}
        </div>
      </div>
    </AdminModal>
  );
}

function StatusFilterDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const current = value ? STATUS_META[value]?.label : "Semua Status";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 min-w-[170px] items-center justify-between gap-3 rounded-xl border border-[#3A252D]/15 bg-white px-3.5 text-sm font-medium text-[#3A252D] transition hover:border-[#C65C7F]/50"
      >
        <span>{current}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[#3A252D]/50" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1.5 w-full overflow-hidden rounded-xl border border-[#3A252D]/12 bg-white py-1 shadow-xl shadow-[#3A252D]/10">
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className={`w-full px-3.5 py-2 text-left text-sm transition ${
                value === ""
                  ? "bg-[#FAE6E7] font-semibold text-[#9B4963]"
                  : "text-[#3A252D] hover:bg-[#F7EEED]"
              }`}
            >
              Semua Status
            </button>
            {STATUS_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left text-sm transition ${
                  value === s
                    ? "bg-[#FAE6E7] font-semibold text-[#9B4963]"
                    : "text-[#3A252D] hover:bg-[#F7EEED]"
                }`}
              >
                {STATUS_META[s].label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function RefundManagementPage() {
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [relatedDataError, setRelatedDataError] = useState("");
  const [actionNotice, setActionNotice] = useState(null);
  const [reconciliationEvents, setReconciliationEvents] = useState([]);
  const [reconciliationLoading, setReconciliationLoading] = useState(true);
  const [reconciliationError, setReconciliationError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [selectedRefund, setSelectedRefund] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const approvalInFlightRef = useRef(false);

  const fetchRefunds = useCallback(async () => {
    try {
      const refundsResponse = await apiFetch(`${REFUNDS_ENDPOINT}/`, { method: "GET" });
      const data = extractArray(refundsResponse, "refund");
      setLoadError("");
      setRelatedDataError("");
      setReconciliationLoading(true);
      setReconciliationError("");

      const [ordersResult, paymentsResult, reconciliationResult] =
        await Promise.allSettled([
          apiFetch(`${ORDERS_ENDPOINT}`, { method: "GET" }).then((response) =>
            extractArray(response, "order")
          ),
          fetchAllPayments(),
          apiFetch(RECONCILIATION_ENDPOINT, { method: "GET" }).then((response) =>
            extractArray(response, "rekonsiliasi")
          ),
        ]);

      const errors = [];
      const orders = ordersResult.status === "fulfilled" ? ordersResult.value : [];
      const payments =
        paymentsResult.status === "fulfilled" ? paymentsResult.value : [];
      const events =
        reconciliationResult.status === "fulfilled" ? reconciliationResult.value : [];

      if (ordersResult.status === "rejected") {
        errors.push(`Order: ${ordersResult.reason?.message || "gagal dimuat"}`);
      }
      if (paymentsResult.status === "rejected") {
        errors.push(`Payment: ${paymentsResult.reason?.message || "gagal dimuat"}`);
      }
      if (reconciliationResult.status === "rejected") {
        setReconciliationError(
          reconciliationResult.reason?.message || "Gagal memuat event rekonsiliasi."
        );
      }

      const ordersById = new Map(orders.map((order) => [String(order.id), order]));
      const paymentsById = new Map(
        payments.map((payment) => [String(payment.id), payment])
      );

      setRefunds(
        data.map((refund) => {
          const order = ordersById.get(String(refund.order_id));
          const payment = refund.payment_id
            ? paymentsById.get(String(refund.payment_id))
            : null;

          return {
            ...refund,
            order_number: order?.order_number || null,
            order_info: {
              user_name: payment?.user?.full_name || null,
              event_title: null,
            },
            payment_info: payment || null,
            payment_data_available: paymentsResult.status === "fulfilled",
          };
        })
      );
      setReconciliationEvents(
        events.map((event) => ({
          ...event,
          order_number: ordersById.get(String(event.order_id))?.order_number || null,
        }))
      );
      setRelatedDataError(errors.join(" "));
    } catch (err) {
      setLoadError(err.message || "Gagal memuat daftar refund.");
    } finally {
      setLoading(false);
      setReconciliationLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(fetchRefunds);
  }, [fetchRefunds]);

  const refreshRefunds = () => {
    setLoading(true);
    setLoadError("");
    setRelatedDataError("");
    setReconciliationLoading(true);
    setReconciliationError("");
    fetchRefunds();
  };

  const filteredRefunds = useMemo(
    () =>
      refunds.filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const searchableText = [
            r.id,
            r.order_id,
            r.order_number,
            r.payment_id,
            r.payment_info?.transaction_id,
            r.payment_info?.provider,
            r.payment_info?.payment_method,
            r.order_info?.user_name,
            r.reason,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!searchableText.includes(q)) return false;
        }
        return true;
      }),
    [refunds, search, statusFilter]
  );

  const openDetail = async (refund) => {
    setSelectedRefund(refund);
    setDetailOpen(true);
    setDetailLoading(true);
    setActionNotice(null);
    try {
      const response = await apiFetch(`${REFUNDS_ENDPOINT}/${refund.id}`, {
        method: "GET",
      });
      const detail = response?.data;
      if (!detail || String(detail.id) !== String(refund.id)) {
        throw new Error("Respons detail refund tidak sesuai.");
      }
      setSelectedRefund((current) =>
        current && String(current.id) === String(refund.id)
          ? {
              ...detail,
              order_number: refund.order_number,
              order_info: refund.order_info,
              payment_info: refund.payment_info,
            }
          : current
      );
    } catch (err) {
      setActionNotice({
        type: "error",
        message: `Gagal memuat detail terbaru: ${err.message}`,
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    if (processing) return;
    setDetailOpen(false);
    setSelectedRefund(null);
    setDetailLoading(false);
  };

  const handleApprove = async () => {
    if (!selectedRefund || approvalInFlightRef.current) return;
    approvalInFlightRef.current = true;
    setProcessing(true);
    setActionNotice(null);
    try {
      const res = await apiFetch(`${REFUNDS_ENDPOINT}/${selectedRefund.id}/approve`, {
        method: "POST",
      });
      if (res?.status === "pending") {
        setActionNotice({
          type: "warning",
          message:
            "Midtrans mungkin telah menerima refund, tetapi status lokal belum tersimpan. Periksa status refund sebelum mencoba kembali.",
        });
        return;
      }
      const updated = res?.data?.refund;
      if (!updated || String(updated.id) !== String(selectedRefund.id)) {
        throw new Error("Respons persetujuan refund tidak sesuai.");
      }
      setDetailOpen(false);
      setSelectedRefund(null);
      setActionNotice({
        type: "success",
        message: "Refund berhasil disetujui. Data refund telah diperbarui.",
      });
      refreshRefunds();
    } catch {
      setActionNotice({
        type: "error",
        message:
          "Persetujuan refund gagal atau statusnya belum dapat dipastikan. Periksa status refund sebelum mencoba kembali.",
      });
    } finally {
      approvalInFlightRef.current = false;
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedRefund) return;
    setProcessing(true);
    setActionNotice(null);
    try {
      const res = await apiFetch(`${REFUNDS_ENDPOINT}/${selectedRefund.id}/reject`, {
        method: "POST",
      });
      const updated = res?.data;
      if (!updated || String(updated.id) !== String(selectedRefund.id)) {
        throw new Error("Respons penolakan refund tidak sesuai.");
      }
      setRefunds((prev) =>
        prev.map((r) => (r.id === selectedRefund.id ? { ...r, ...updated } : r))
      );
      setDetailOpen(false);
      setSelectedRefund(null);
      setActionNotice({
        type: "success",
        message: res.message || "Pengajuan refund berhasil ditolak.",
      });
    } catch (err) {
      setActionNotice({ type: "error", message: err.message });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Refunds & Reconciliation"
        title="Manajemen Refund"
        description="Tinjau pengajuan pengembalian dana lintas event dan proses persetujuan Midtrans."
        actions={
          <button
            type="button"
            onClick={refreshRefunds}
            disabled={loading}
            className={adminClasses.btnSecondary}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>{loading ? "Memuat..." : "Muat ulang"}</span>
          </button>
        }
      />

      {actionNotice && !detailOpen && (
        <AdminAlert
          type={
            actionNotice.type === "success"
              ? "success"
              : actionNotice.type === "warning"
                ? "warning"
                : "error"
          }
        >
          {actionNotice.message}
        </AdminAlert>
      )}

      {loadError && (
        <AdminAlert
          type="error"
          action={
            <button
              type="button"
              onClick={refreshRefunds}
              className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          }
        >
          Gagal memuat daftar refund: {loadError}
        </AdminAlert>
      )}

      {relatedDataError && !loadError && (
        <AdminAlert type="warning">
          Data refund dimuat, tetapi sebagian informasi order/payment tidak tersedia.{" "}
          {relatedDataError}
        </AdminAlert>
      )}

      {!loading && !loadError && (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <AdminStatCard
              label="Total Pengajuan"
              value={refunds.length}
              icon={RotateCcw}
              tone="dark"
            />
            <AdminStatCard
              label="Nominal Diproses"
              value={formatRupiah(
                refunds
                  .filter((r) => r.status === "processed")
                  .reduce((sum, r) => sum + Number(r.amount || 0), 0)
              )}
              tone="success"
            />
            <AdminStatCard
              label="Menunggu Persetujuan"
              value={refunds.filter((r) => r.status === "requested").length}
              tone="warning"
            />
            <AdminStatCard
              label="Ditolak"
              value={refunds.filter((r) => r.status === "rejected").length}
              tone="danger"
            />
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <RefundTrendChart refunds={refunds} />
            <StatusDistributionChart refunds={refunds} />
          </section>

          <RecentRefundsList refunds={refunds} onSelect={openDetail} />
        </>
      )}

      {!loadError && (
        <ReconciliationEventsPanel
          events={reconciliationEvents}
          loading={reconciliationLoading}
          error={reconciliationError}
        />
      )}

      {/* FILTER BAR */}
      <section className={`${adminClasses.card} p-4`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari order, payment, transaksi, atau alasan..."
              className={`${adminClasses.input} pl-10`}
            />
          </div>

          <StatusFilterDropdown value={statusFilter} onChange={setStatusFilter} />
        </div>
      </section>

      {/* REFUND TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">Order</th>
                <th className="px-5 py-3.5">Pengguna</th>
                <th className="px-5 py-3.5">Event</th>
                <th className="px-5 py-3.5">Pembayaran</th>
                <th className="px-5 py-3.5 text-right">Jumlah</th>
                <th className="px-5 py-3.5">Diajukan</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <>
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </>
              )}

              {!loading && !loadError && filteredRefunds.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#3A252D]/55">
                    {search || statusFilter
                      ? "Tidak ada pengajuan refund yang cocok."
                      : "Belum ada pengajuan refund."}
                  </td>
                </tr>
              )}

              {!loading && loadError && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#3A252D]/55">
                    Daftar refund tidak dapat ditampilkan sampai pemuatan berhasil.
                  </td>
                </tr>
              )}

              {!loading &&
                !loadError &&
                filteredRefunds.map((refund) => {
                  const meta = statusMeta(refund.status);
                  const payment = refund.payment_info;
                  return (
                    <tr key={refund.id} className={adminClasses.tableRow}>
                      <td className="px-5 py-4 font-mono text-xs font-semibold text-[#9B4963]">
                        {refund.order_number || `#ORD-${refund.order_id}`}
                      </td>
                      <td className="px-5 py-4 font-medium text-[#3A252D]">
                        {refund.order_info?.user_name || "-"}
                      </td>
                      <td className="px-5 py-4 text-[#3A252D]/80">
                        {refund.order_info?.event_title || "-"}
                      </td>
                      <td className="px-5 py-4">
                        {payment ? (
                          <>
                            <span className="block font-medium text-[#3A252D]">
                              {payment.provider || "-"} / {payment.status || "-"}
                            </span>
                            <span className="block font-mono text-[11px] text-[#3A252D]/55">
                              {payment.payment_method || "-"}
                              {payment.transaction_id ? ` · ${payment.transaction_id}` : ""}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-amber-700">
                            {!refund.payment_data_available
                              ? "Informasi payment tidak tersedia"
                              : refund.payment_id
                                ? `#PAY-${refund.payment_id} tidak ditemukan`
                                : "Perlu rekonsiliasi"}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right font-mono font-semibold text-[#3A252D] tabular-nums">
                        {formatRupiah(refund.amount)}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/65">
                        {formatDate(refund.created_at)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => openDetail(refund)}
                          className="rounded-xl border border-[#3A252D]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#3A252D] transition hover:border-[#C65C7F]/50 hover:bg-[#FAE6E7]/60 hover:text-[#9B4963]"
                        >
                          Lihat
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      <RefundDetailModal
        open={detailOpen}
        refund={selectedRefund}
        onClose={closeDetail}
        onApprove={handleApprove}
        onReject={handleReject}
        processing={processing}
        detailLoading={detailLoading}
        actionNotice={actionNotice}
      />
    </main>
  );
}
