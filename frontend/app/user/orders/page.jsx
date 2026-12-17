// app/user/orders/page.jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  RefreshCw,
  ShoppingBag,
  Ticket,
  X,
} from "lucide-react";

import { getToken } from "../../../lib/api";
import { API_BASE, formatEventDate } from "../../../lib/event-utils";

const STATUS_META = {
  paid: {
    label: "Dibayar",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  partially_refunded: {
    label: "Refund sebagian",
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  refunded: {
    label: "Direfund",
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  pending: {
    label: "Menunggu pembayaran",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  cancelled: {
    label: "Dibatalkan",
    className: "border-rose-200 bg-rose-50 text-rose-600",
  },
  expired: {
    label: "Kedaluwarsa",
    className: "border-[#EFEAEB] bg-[#F3F4F6] text-[#8C8388]",
  },
};

const REFUND_STATUS_META = {
  requested: {
    label: "Diminta",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  processed: {
    label: "Diproses",
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  rejected: {
    label: "Ditolak",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

const PAYMENT_STATUS_META = {
  success: { label: "Berhasil", className: "text-emerald-700" },
  pending: { label: "Menunggu", className: "text-amber-700" },
  failed: { label: "Gagal", className: "text-rose-700" },
  expired: { label: "Kedaluwarsa", className: "text-[#8C8388]" },
};

const TICKET_STATUS_LABELS = {
  issued: "Aktif",
  transferred: "Dipindahtangankan",
  used: "Sudah Check-in",
  cancelled: "Dibatalkan",
};

function getStatusMeta(status) {
  return (
    STATUS_META[status] || {
      label: status || "-",
      className: "border-[#EFEAEB] bg-[#F3F4F6] text-[#8C8388]",
    }
  );
}

function formatCurrency(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatDateTime(value) {
  if (!value) return "-";
  const dateValue =
    typeof value === "string" &&
    !value.endsWith("Z") &&
    !/[+-]\d{2}:\d{2}$/.test(value)
      ? `${value}Z`
      : value;
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

function OrderSkeleton() {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-[#EFEAEB] bg-white p-4">
      <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-[#F3F4F6]" />
      <div className="flex-1 space-y-2.5">
        <div className="h-3.5 w-40 animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-3 w-56 animate-pulse rounded bg-[#F3F4F6]" />
      </div>
      <div className="h-4 w-24 animate-pulse rounded bg-[#F3F4F6]" />
    </div>
  );
}

function UserOrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedOrderId = searchParams.get("orderId");

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundError, setRefundError] = useState("");
  const [refundSuccess, setRefundSuccess] = useState("");
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  const handleBack = () => {
    const historyIndex = window.history.state?.idx;
    if (Number.isInteger(historyIndex) && historyIndex > 0) router.back();
    else router.replace("/user/events");
  };

  const loadOrders = async () => {
    setLoading(true);
    setError("");
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/orders/my`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Gagal memuat pesanan.");
      }
      setOrders(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      setError(err?.message || "Gagal memuat pesanan.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  function openRefundForm(order, payment) {
    if (!payment?.can_request) return;
    setRefundTarget({ order, payment });
    setRefundReason("");
    setRefundAmount(String(payment.max_request_amount));
    setRefundError("");
    setConfirmationOpen(false);
  }

  function closeRefundForm() {
    if (refundSubmitting) return;
    setRefundTarget(null);
    setConfirmationOpen(false);
    setRefundError("");
  }

  function validateRefundForm() {
    const amount = Number(refundAmount);
    if (!refundReason.trim()) {
      setRefundError("Alasan refund wajib diisi.");
      return false;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setRefundError("Nominal harus berupa rupiah bulat lebih dari 0.");
      return false;
    }
    if (amount > Number(refundTarget?.payment?.max_request_amount || 0)) {
      setRefundError(
        `Nominal melebihi batas pengajuan saat ini (${formatCurrency(
          refundTarget?.payment?.max_request_amount
        )}).`
      );
      return false;
    }
    return true;
  }

  function handleRefundFormSubmit(event) {
    event.preventDefault();
    setRefundError("");
    if (validateRefundForm()) setConfirmationOpen(true);
  }

  async function submitRefundRequest() {
    if (!refundTarget || !validateRefundForm()) return;

    setRefundSubmitting(true);
    setRefundError("");
    try {
      const token = getToken();
      const response = await fetch(
        `${API_BASE.replace(/\/$/, "")}/refunds/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            order_id: refundTarget.order.id,
            payment_id: refundTarget.payment.id,
            reason: refundReason.trim(),
            amount: Number(refundAmount),
            refund_method: "bank_transfer",
          }),
        }
      );
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.status !== "success" || !result?.data?.id) {
        throw new Error(
          result?.message || `Pengajuan refund gagal (${response.status}).`
        );
      }

      setRefundSuccess(
        `Pengajuan refund untuk ${refundTarget.order.order_number} berhasil dikirim. Status: Diminta.`
      );
      setRefundTarget(null);
      setConfirmationOpen(false);
      await loadOrders();
    } catch (err) {
      setRefundError(err?.message || "Pengajuan refund gagal. Silakan coba lagi.");
      setConfirmationOpen(false);
    } finally {
      setRefundSubmitting(false);
    }
  }

  // Scroll ke pesanan yang di-highlight (datang dari notifikasi via ?orderId=)
  useEffect(() => {
    if (loading || !highlightedOrderId) return;
    const el = document.getElementById(`order-${highlightedOrderId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [loading, highlightedOrderId]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      {/* Heading + Refresh */}
      <section className="mb-6 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Kembali"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EFEAEB] bg-white text-[#111111]"
          >
            <ArrowLeft size={17} />
          </button>
          <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-[#1F1A1C]">
            Riwayat Pesanan
          </h2>
          <p className="mt-0.5 text-sm text-[#111111]">
            {loading
              ? "Memuat pesanan..."
              : orders.length > 0
                ? `${orders.length} pesanan tercatat`
                : "Status pembayaran semua transaksimu ada di sini."}
          </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          disabled={loading}
          aria-label="Muat ulang"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-xs text-[#1F1A1C] transition hover:border-[#F4BBC9] hover:bg-[#FDF7F9] disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span className="hidden sm:inline">Muat ulang</span>
        </button>
      </section>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {refundSuccess && (
        <div
          role="status"
          className="mb-5 flex items-start gap-3 border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span>{refundSuccess}</span>
          <button
            type="button"
            className="ml-auto text-emerald-800 underline"
            onClick={() => setRefundSuccess("")}
          >
            Tutup
          </button>
        </div>
      )}

      {loading && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <OrderSkeleton key={i} />
          ))}
        </div>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF0F4] text-[#C2607A]">
            <ShoppingBag size={22} />
          </span>
          <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
            Belum ada pesanan
          </p>
          <p className="mt-1 text-xs text-[#111111]">
            Pesanan akan muncul di sini setelah kamu membeli tiket.
          </p>
          <Link
            href="/user/events"
            className="mt-4 inline-flex rounded-xl bg-[#C2607A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A94F68]"
          >
            Cari event
          </Link>
        </div>
      )}

      {!loading && orders.length > 0 && (
        <div className="space-y-3">
          {orders.map((order) => {
            const isHighlighted =
              highlightedOrderId &&
              String(order.id) === String(highlightedOrderId);
            const status = getStatusMeta(order.status);
            const itemCount = Array.isArray(order.items)
              ? order.items.length
              : 0;
            const eventItems = Array.isArray(order.event_items)
              ? order.event_items
              : [];
            const ticketCounts = order.ticket_status_counts || {};
            const visibleRefunds = Array.isArray(order.refunds)
              ? order.refunds.filter((refund) =>
                  Object.prototype.hasOwnProperty.call(
                    REFUND_STATUS_META,
                    refund.status
                  )
                )
              : [];
            const hasHiddenActiveRefund = (
              order.refund_payments || []
            ).some(
              (payment) =>
                payment.has_active_refund &&
                !visibleRefunds.some(
                  (refund) => refund.payment_id === payment.id
                )
            );

            return (
              <div
                key={order.id}
                id={`order-${order.id}`}
                className={`scroll-mt-24 border bg-white p-5 transition ${
                  isHighlighted
                    ? "border-[#F191AC] ring-2 ring-[#F191AC]/30"
                    : "border-[#EFEAEB]"
                }`}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#1F1A1C]">
                          {order.order_number}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#111111]">
                        Transaksi {formatDateTime(order.created_at)} · {itemCount} kategori tiket
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="block text-[10px] font-medium uppercase tracking-wide text-[#111111]">
                      Total pembayaran
                    </span>
                    <span className="text-base font-bold text-[#1F1A1C]">
                      {formatCurrency(order.total)}
                    </span>
                  </div>
                </div>

                <div className="mt-5 grid gap-5 border-t border-[#EFEAEB] pt-4 md:grid-cols-2">
                  <section>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#111111]">
                      <CalendarDays size={14} />
                      Event & tiket
                    </h3>
                    {eventItems.length ? (
                      <ul className="space-y-2">
                        {eventItems.map((item, index) => (
                          <li
                            key={`${item.event_title}-${item.ticket_category_name}-${index}`}
                            className="text-sm text-[#1F1A1C]"
                          >
                            <span className="font-medium">{item.event_title}</span>
                            <span className="block text-xs text-[#111111]">
                              {item.ticket_category_name} · {item.quantity} tiket
                              {item.event_date
                                ? ` · ${formatEventDate(item.event_date)}`
                                : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-[#111111]">
                        {itemCount} item tiket
                      </p>
                    )}
                    <p className="mt-3 flex items-center gap-2 text-xs text-[#111111]">
                      <Ticket size={14} />
                      {Object.entries(ticketCounts).length
                        ? Object.entries(ticketCounts)
                            .map(
                              ([ticketStatus, count]) =>
                                `${count} ${TICKET_STATUS_LABELS[ticketStatus] || ticketStatus}`
                            )
                            .join(" · ")
                        : "Tiket belum diterbitkan"}
                    </p>
                  </section>

                  <section>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#111111]">
                      <CreditCard size={14} />
                      Pembayaran
                    </h3>
                    {order.refund_payments?.length ? (
                      <ul className="space-y-3">
                        {order.refund_payments.map((payment) => {
                          const paymentStatus =
                            PAYMENT_STATUS_META[payment.status] || {
                              label: payment.status || "-",
                              className: "text-[#8C8388]",
                            };
                          const activeRefund = visibleRefunds.find(
                            (refund) =>
                              refund.payment_id === payment.id &&
                              refund.status === "requested"
                          );

                          return (
                            <li
                              key={payment.id}
                              className="border-l-2 border-[#EFEAEB] pl-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <span className="font-medium text-[#1F1A1C]">
                                  {payment.provider || "Payment"} ·{" "}
                                  {payment.payment_method || "Metode tidak tersedia"}
                                </span>
                                <span className={paymentStatus.className}>
                                  {paymentStatus.label}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#111111]">
                                {formatCurrency(payment.amount)}
                                {payment.paid_at
                                  ? ` · Dibayar ${formatDateTime(payment.paid_at)}`
                                  : ""}
                              </p>
                              {activeRefund ? (
                                <p className="mt-2 text-xs text-amber-800">
                                  Refund {formatCurrency(activeRefund.amount)} ·{" "}
                                  {REFUND_STATUS_META.requested.label}
                                </p>
                              ) : payment.can_request ? (
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs text-[#111111]">
                                    Maks. {formatCurrency(payment.max_request_amount)} dapat diajukan
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openRefundForm(order, payment)}
                                    className="text-xs font-semibold text-[#A94F68] underline decoration-[#E7A8B8] underline-offset-4 hover:text-[#7E3D51]"
                                  >
                                    Ajukan Refund
                                  </button>
                                </div>
                              ) : payment.has_active_refund ? (
                                <p className="mt-2 text-xs text-amber-800">
                                  Pengajuan refund sedang ditinjau.
                                </p>
                              ) : payment.has_legacy_refund_conflict ? (
                                <p className="mt-2 text-xs text-amber-800">
                                  Refund sebelumnya perlu rekonsiliasi terlebih dahulu.
                                </p>
                              ) : (
                                <p className="mt-2 text-xs text-[#111111]">
                                  Pembayaran ini belum memenuhi syarat refund.
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-[#111111]">
                        Informasi pembayaran belum tersedia.
                      </p>
                    )}
                  </section>
                </div>

                {(visibleRefunds.length > 0 || hasHiddenActiveRefund) && (
                  <section className="mt-5 border-t border-[#EFEAEB] pt-4">
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#111111]">
                      <FileText size={14} />
                      Pengajuan refund
                    </h3>
                    {visibleRefunds.length > 0 ? (
                      <ul className="space-y-2">
                        {visibleRefunds.map((refund) => {
                          const refundStatus = REFUND_STATUS_META[refund.status];
                          return (
                            <li
                              key={refund.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-sm"
                            >
                              <span className="text-[#1F1A1C]">
                                {formatCurrency(refund.amount)} ·{" "}
                                {formatDateTime(refund.created_at)}
                              </span>
                              <span
                                className={`border px-2 py-0.5 text-xs font-medium ${refundStatus.className}`}
                              >
                                {refundStatus.label}
                              </span>
                              {refund.is_simulated === true && (
                                <span className="border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                                  SIMULASI
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-[#111111]">
                        Pengajuan refund sedang ditinjau.
                      </p>
                    )}
                  </section>
                )}

                {order.late_settlement && (
                  <p className="mt-4 border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Pembayaran terdeteksi setelah pesanan berakhir. Hubungi
                    dukungan untuk rekonsiliasi.
                  </p>
                )}

                <Link
                  href={`/user/orders/${order.id}`}
                  className="mt-4 inline-flex text-sm font-semibold text-[#111111] underline decoration-[#F191AC] underline-offset-4 hover:text-[#C2607A]"
                >
                  Lihat detail pesanan
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {refundTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#171317]/55 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="refund-dialog-title"
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between border-b border-[#EFEAEB] px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A94F68]">
                  Layanan pelanggan
                </p>
                <h2
                  id="refund-dialog-title"
                  className="mt-1 text-lg font-semibold text-[#1F1A1C]"
                >
                  Ajukan Refund
                </h2>
              </div>
              <button
                type="button"
                onClick={closeRefundForm}
                disabled={refundSubmitting}
                aria-label="Tutup form refund"
                className="p-1 text-[#8C8388] hover:text-[#1F1A1C] disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </header>

            {confirmationOpen ? (
              <div className="space-y-5 px-5 py-5 sm:px-6">
                <div className="border-l-4 border-[#C2607A] bg-[#FDF7F9] p-4">
                  <p className="text-sm font-semibold text-[#1F1A1C]">
                    Periksa sebelum mengirim
                  </p>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#111111]">Pesanan</dt>
                      <dd className="font-medium text-[#1F1A1C]">
                        {refundTarget.order.order_number}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#111111]">Pembayaran asal</dt>
                      <dd className="font-medium text-[#1F1A1C]">
                        {formatCurrency(refundTarget.payment.amount)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#111111]">Nominal diajukan</dt>
                      <dd className="font-semibold text-[#1F1A1C]">
                        {formatCurrency(refundAmount)}
                      </dd>
                    </div>
                    <div className="border-t border-[#EFEAEB] pt-2">
                      <dt className="text-[#111111]">Alasan</dt>
                      <dd className="mt-1 whitespace-pre-wrap text-[#1F1A1C]">
                        {refundReason.trim()}
                      </dd>
                    </div>
                  </dl>
                </div>
                <p className="text-xs leading-relaxed text-[#111111]">
                  Permintaan akan ditinjau oleh tim SMEncore. Pengajuan ini
                  belum berarti refund telah disetujui atau diproses.
                </p>
                {refundError && (
                  <p role="alert" className="text-sm text-rose-700">
                    {refundError}
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmationOpen(false)}
                    disabled={refundSubmitting}
                    className="border border-[#EFEAEB] px-4 py-2.5 text-sm font-medium text-[#111111] hover:bg-[#F8F6F6] disabled:opacity-50"
                  >
                    Kembali edit
                  </button>
                  <button
                    type="button"
                    onClick={submitRefundRequest}
                    disabled={refundSubmitting}
                    className="bg-[#A94F68] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#8E4058] disabled:opacity-50"
                  >
                    {refundSubmitting ? "Mengirim..." : "Konfirmasi & kirim"}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleRefundFormSubmit}
                className="space-y-5 px-5 py-5 sm:px-6"
              >
                <div className="border border-[#EFEAEB] p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-[#111111]">
                        Ringkasan pesanan
                      </p>
                      <p className="mt-1 font-mono text-sm font-semibold text-[#1F1A1C]">
                        {refundTarget.order.order_number}
                      </p>
                      <p className="mt-1 text-xs text-[#111111]">
                        {refundTarget.order.event_items
                          ?.map((item) => item.event_title)
                          .filter(Boolean)
                          .join(", ") || "Pesanan tiket"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] uppercase tracking-wide text-[#111111]">
                        Pembayaran
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#1F1A1C]">
                        {formatCurrency(refundTarget.payment.amount)}
                      </p>
                      <p className="text-xs text-[#111111]">
                        {refundTarget.payment.provider} ·{" "}
                        {refundTarget.payment.payment_method || "Metode asal"}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 border-t border-[#EFEAEB] pt-3 text-xs text-[#111111]">
                    <Clock3 size={13} />
                    Dibayar{" "}
                    {formatDateTime(refundTarget.payment.paid_at)}
                    {refundTarget.payment.late_settlement_at
                      ? " · Settlement terlambat"
                      : ""}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="refund-amount"
                    className="mb-1.5 block text-sm font-medium text-[#1F1A1C]"
                  >
                    Nominal refund (Rp)
                  </label>
                  <input
                    id="refund-amount"
                    readOnly
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max={refundTarget.payment.max_request_amount}
                    step="1"
                    required
                    value={refundAmount}
                    onChange={(event) => setRefundAmount(event.target.value)}
                    className="w-full border border-[#D8D2D4] px-3.5 py-3 text-sm outline-none focus:border-[#C2607A] focus:ring-2 focus:ring-[#F191AC]/20"
                  />
                  <p className="mt-1.5 text-xs text-[#111111]">
                    Sisa yang dapat diajukan:{" "}
                    {formatCurrency(refundTarget.payment.max_request_amount)}.
                    Nominal harus rupiah bulat; pengajuan penuh dapat ditolak
                    bila tiket sudah digunakan.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="refund-reason"
                    className="mb-1.5 block text-sm font-medium text-[#1F1A1C]"
                  >
                    Alasan refund
                  </label>
                  <textarea
                    id="refund-reason"
                    required
                    rows={4}
                    value={refundReason}
                    onChange={(event) => setRefundReason(event.target.value)}
                    placeholder="Jelaskan alasan pengajuan refund"
                    className="w-full resize-y border border-[#D8D2D4] px-3.5 py-3 text-sm outline-none focus:border-[#C2607A] focus:ring-2 focus:ring-[#F191AC]/20"
                  />
                </div>

                <div className="border-l-2 border-[#C2607A] bg-[#FDF7F9] px-3.5 py-3 text-xs leading-relaxed text-[#111111]">
                  Refund dikembalikan ke metode pembayaran asal melalui
                  Midtrans. Pengajuan akan diperiksa dan belum langsung
                  memproses pengembalian dana.
                </div>

                {refundError && (
                  <p role="alert" className="text-sm text-rose-700">
                    {refundError}
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeRefundForm}
                    className="border border-[#EFEAEB] px-4 py-2.5 text-sm font-medium text-[#111111] hover:bg-[#F8F6F6]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="bg-[#A94F68] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#8E4058]"
                  >
                    Tinjau pengajuan
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default function UserOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-[#111111]">Memuat pesanan...</div>
      }
    >
      <UserOrdersContent />
    </Suspense>
  );
}