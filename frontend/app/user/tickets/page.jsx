// app/user/tickets/page.jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Clock, RefreshCw, Tag, Ticket } from "lucide-react";

import { getToken } from "../../../lib/api";
import { API_BASE } from "../../../lib/event-utils";

const TICKET_STATUS_META = {
  issued: {
    label: "Aktif",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  used: {
    label: "Sudah Check-in",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  transferred: {
    label: "Dipindahtangankan",
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  cancelled: {
    label: "Dibatalkan",
    className: "border-rose-200 bg-rose-50 text-rose-600",
  },
};

function getStatusMeta(status) {
  return (
    TICKET_STATUS_META[status] || {
      label: status || "-",
      className: "border-[#EFEAEB] bg-[#F3F4F6] text-[#8C8388]",
    }
  );
}

function formatCheckinDateTime(value) {
  if (!value) return null;

  const dateValue =
    typeof value === "string" &&
    !value.endsWith("Z") &&
    !/[+-]\d{2}:\d{2}$/.test(value)
      ? `${value}Z`
      : value;
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function TicketSkeleton() {
  return (
    <div className="flex overflow-hidden rounded-2xl border border-[#EFEAEB] bg-white">
      <div className="w-16 shrink-0 animate-pulse bg-[#F3F4F6]" />
      <div className="flex-1 space-y-3 border-l border-dashed border-[#EFEAEB] p-4">
        <div className="h-3.5 w-40 animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-3 w-32 animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-3 w-48 animate-pulse rounded bg-[#F3F4F6]" />
      </div>
    </div>
  );
}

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

  useEffect(() => {
    if (loading || !highlightedTicketId) return;
    const el = document.getElementById(`ticket-${highlightedTicketId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [loading, highlightedTicketId]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <section className="mb-6 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-[#1F1A1C]">
            Tiket Konser
          </h2>
          <p className="mt-0.5 text-sm text-[#8C8388]">
            {loading
              ? "Memuat tiket..."
              : tickets.length > 0
                ? `${tickets.length} tiket tersimpan`
                : "Tiket yang kamu beli akan muncul di sini."}
          </p>
        </div>

        <button
          type="button"
          onClick={loadTickets}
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <TicketSkeleton key={i} />
          ))}
        </div>
      )}

      {!loading && !error && tickets.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF0F4] text-[#C2607A]">
            <Ticket size={22} />
          </span>
          <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
            Belum ada tiket
          </p>
          <p className="mt-1 text-xs text-[#8C8388]">
            Beli tiket konser favoritmu, nanti muncul di sini.
          </p>
          <Link
            href="/user/events"
            className="mt-4 inline-flex rounded-xl bg-[#C2607A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A94F68]"
          >
            Cari event
          </Link>
        </div>
      )}

      {!loading && tickets.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tickets.map((ticket) => {
            const isHighlighted =
              highlightedTicketId &&
              String(ticket.id) === String(highlightedTicketId);
            const status = getStatusMeta(ticket.status);
            const inactive =
              ticket.status === "used" || ticket.status === "cancelled";
            const eventTitle =
              ticket.event_title ||
              ticket.event?.title ||
              ticket.ticket_category?.event?.title;
            const checkedInAt =
              ticket.status === "used"
                ? formatCheckinDateTime(ticket.checked_in_at)
                : null;

            return (
              <Link
                key={ticket.id}
                href={`/user/tickets/${ticket.id}`}
                id={`ticket-${ticket.id}`}
                className={`flex scroll-mt-24 overflow-hidden rounded-2xl border bg-white transition hover:border-[#F4BBC9] hover:shadow-sm ${
                  isHighlighted
                    ? "border-[#F191AC] ring-2 ring-[#F191AC]/30"
                    : "border-[#EFEAEB]"
                }`}
              >
                <div
                  className={`flex w-16 shrink-0 items-center justify-center ${
                    inactive
                      ? "bg-[#F3F4F6] text-[#A1A1AA]"
                      : "bg-[#FDF0F4] text-[#C2607A]"
                  }`}
                >
                  <Ticket size={22} />
                </div>

                <div className="min-w-0 flex-1 border-l border-dashed border-[#EFEAEB] p-4">
                  {eventTitle && (
                    <p className="truncate text-sm font-semibold text-[#1F1A1C]">
                      {eventTitle}
                    </p>
                  )}

                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1F1A1C]">
                      {ticket.ticket_number}
                    </span>
                    {ticket.ticket_category_name && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF0F4] px-2 py-0.5 text-[10px] font-semibold text-[#C2607A]">
                        <Tag size={10} />
                        {ticket.ticket_category_name}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex justify-end">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <dl className="mt-2 space-y-1 text-xs">
                    <div className="flex gap-2">
                      <dt className="w-14 shrink-0 text-[#8C8388]">Pemilik</dt>
                      <dd className="truncate text-[#1F1A1C]">
                        {ticket.owner_name || "-"}
                      </dd>
                    </div>
                    {checkedInAt && (
                      <div className="flex items-center gap-2 text-[#66756D]">
                        <Clock size={12} />
                        <dt className="sr-only">Waktu check-in</dt>
                        <dd className="truncate">
                          Check-in {checkedInAt}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </Link>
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
        <div className="p-8 text-sm text-[#8C8388]">Memuat tiket...</div>
      }
    >
      <UserTicketsContent />
    </Suspense>
  );
}