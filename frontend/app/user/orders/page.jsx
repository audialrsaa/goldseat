"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, RefreshCw, ShoppingBag } from "lucide-react";

import { getToken } from "../../../lib/api";

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

const STATUS_STYLE = {
  paid: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  cancelled: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  expired: "bg-zinc-800 text-zinc-400 border-zinc-700",
};

function formatCurrency(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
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

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Pesanan Saya
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Riwayat transaksi dan status pembayaran pesanan Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2 text-xs text-zinc-300 transition hover:bg-zinc-900 disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>Muat ulang</span>
        </button>
      </div>

      {error && (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl border border-zinc-800 bg-zinc-950/60 animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-zinc-800 bg-zinc-950/50 p-12 text-center text-sm text-zinc-500">
          <ShoppingBag size={28} className="mb-3 text-zinc-600" />
          Belum ada pesanan tercatat.
        </div>
      )}

      {!loading && orders.length > 0 && (
        <div className="mt-6 space-y-3">
          {orders.map((order) => {
            const isHighlighted =
              highlightedOrderId && String(order.id) === String(highlightedOrderId);
            const pillClass =
              STATUS_STYLE[order.status] ||
              "bg-zinc-800 text-zinc-300 border-zinc-700";

            return (
              <div
                key={order.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                  isHighlighted
                    ? "border-[#F191AC] bg-[#F191AC]/[0.08] ring-2 ring-[#F191AC]/25"
                    : "border-zinc-800 bg-zinc-950/60"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-white">
                      {order.order_number}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${pillClass}`}
                    >
                      {order.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Channel: {order.channel || "online"} · Item:{" "}
                    {Array.isArray(order.items) ? order.items.length : 0}
                  </p>
                  {order.late_settlement && (
                    <p className="mt-2 text-xs text-amber-300">
                      Pembayaran terdeteksi setelah pesanan berakhir. Hubungi dukungan untuk rekonsiliasi.
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-sm font-semibold text-white">
                    {formatCurrency(order.total)}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {order.created_at
                      ? new Date(order.created_at).toLocaleString("id-ID")
                      : "-"}
                  </div>
                </div>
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
        <div className="p-8 text-sm text-zinc-500">Memuat pesanan...</div>
      }
    >
      <UserOrdersContent />
    </Suspense>
  );
}
