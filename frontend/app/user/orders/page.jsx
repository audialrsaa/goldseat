// app/user/orders/page.jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, RefreshCw, ShoppingBag } from "lucide-react";

import { getToken } from "../../../lib/api";
import { API_BASE } from "../../../lib/event-utils";

const STATUS_META = {
  paid: {
    label: "Dibayar",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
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
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
  const searchParams = useSearchParams();
  const highlightedOrderId = searchParams.get("orderId");

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-[#1F1A1C]">
            Riwayat Pesanan
          </h2>
          <p className="mt-0.5 text-sm text-[#8C8388]">
            {loading
              ? "Memuat pesanan..."
              : orders.length > 0
                ? `${orders.length} pesanan tercatat`
                : "Status pembayaran semua transaksimu ada di sini."}
          </p>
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
          <p className="mt-1 text-xs text-[#8C8388]">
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

            return (
              <div
                key={order.id}
                id={`order-${order.id}`}
                className={`scroll-mt-24 rounded-2xl border bg-white p-4 transition ${
                  isHighlighted
                    ? "border-[#F191AC] ring-2 ring-[#F191AC]/30"
                    : "border-[#EFEAEB]"
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0F4] text-[#C2607A]">
                      <ShoppingBag size={18} />
                    </span>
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
                      <p className="mt-1 text-xs text-[#8C8388]">
                        {itemCount} item • {formatDateTime(order.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="block text-[11px] text-[#8C8388]">
                      Total
                    </span>
                    <span className="text-base font-bold text-[#1F1A1C]">
                      {formatCurrency(order.total)}
                    </span>
                  </div>
                </div>

                {order.late_settlement && (
                  <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    Pembayaran terdeteksi setelah pesanan berakhir. Hubungi
                    dukungan untuk rekonsiliasi.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function UserOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-[#8C8388]">Memuat pesanan...</div>
      }
    >
      <UserOrdersContent />
    </Suspense>
  );
}