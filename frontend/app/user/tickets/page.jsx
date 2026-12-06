"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, RefreshCw, Ticket } from "lucide-react";

import { getToken } from "../../../lib/api";

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

const TICKET_STATUS_STYLE = {
  issued: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  used: "bg-zinc-800 text-zinc-400 border-zinc-700",
  transferred: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  cancelled: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

function UserTicketsContent() {
  const searchParams = useSearchParams();
  const highlightedTicketId = searchParams.get("ticketId");

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTickets = async () => {
    setLoading(true);
    setError("");
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/tickets`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Gagal memuat daftar tiket.");
      }
      setTickets(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      setError(err?.message || "Gagal memuat daftar tiket.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTickets();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Tiket Saya
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Daftar tiket konser aktif dan riwayat check-in Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={loadTickets}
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

      {!loading && !error && tickets.length === 0 && (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-zinc-800 bg-zinc-950/50 p-12 text-center text-sm text-zinc-500">
          <Ticket size={28} className="mb-3 text-zinc-600" />
          Anda belum memiliki tiket.
        </div>
      )}

      {!loading && tickets.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {tickets.map((ticket) => {
            const isHighlighted =
              highlightedTicketId &&
              String(ticket.id) === String(highlightedTicketId);
            const pillClass =
              TICKET_STATUS_STYLE[ticket.status] ||
              "bg-zinc-800 text-zinc-300 border-zinc-700";

            return (
              <div
                key={ticket.id}
                className={`rounded-2xl border p-4 transition ${
                  isHighlighted
                    ? "border-[#F191AC] bg-[#F191AC]/[0.08] ring-2 ring-[#F191AC]/25"
                    : "border-zinc-800 bg-zinc-950/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-white">
                    {ticket.ticket_number}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${pillClass}`}
                  >
                    {ticket.status}
                  </span>
                </div>

                <div className="mt-2 space-y-1 text-xs text-zinc-400">
                  <p>Pemilik: {ticket.owner_name || "-"}</p>
                  <p className="font-mono text-[11px] text-zinc-500 truncate">
                    QR Token: {ticket.qr_code}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function UserTicketsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-zinc-500">Memuat tiket...</div>
      }
    >
      <UserTicketsContent />
    </Suspense>
  );
}
