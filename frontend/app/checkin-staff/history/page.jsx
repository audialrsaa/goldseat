"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  TicketCheck,
} from "lucide-react";

import {
  fetchAllEvents,
  fetchCheckinHistory,
} from "../../../lib/checkin-api";
import {
  AdminAlert,
  AdminBadge,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

function formatDateTime(value) {
  if (!value) return "-";

  let dateValue = value;
  if (
    typeof dateValue === "string" &&
    !dateValue.endsWith("Z") &&
    !/[+-]\d{2}:\d{2}$/.test(dateValue)
  ) {
    dateValue += "Z";
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default function CheckinHistoryPage() {
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventFilter, setEventFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 10,
    total: 0,
    pages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const perPage = 10;

  async function loadEvents() {
    try {
      const result = await fetchAllEvents();
      setEvents(result);
    } catch (err) {
      console.error("Gagal mengambil daftar event:", err);
      setError(err.message || "Gagal mengambil daftar event.");
    }
  }

  async function loadHistory(nextPage = page, selectedEvent = eventFilter) {
    try {
      setLoading(true);
      setError("");

      const result = await fetchCheckinHistory({
        page: nextPage,
        perPage,
        eventId: selectedEvent,
      });

      setHistory(result.data);
      setPagination(result.pagination);
      setPage(nextPage);
    } catch (err) {
      setError(err.message || "Gagal memuat riwayat check-in.");
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
    loadHistory(1, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFilterChange(value) {
    setEventFilter(value);
    setPage(1);
    loadHistory(1, value);
  }

  const totalPages = Number(pagination.pages || 0);

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Verification Log"
        title="Riwayat Check-in"
        description="Daftar tiket pengunjung yang sudah diperiksa di pintu masuk."
        actions={
          <>
            <Link
              href="/checkin-staff/dashboard"
              className={adminClasses.btnSecondary}
            >
              <ArrowLeft size={15} />
              <span>Dashboard</span>
            </Link>
            <button
              type="button"
              onClick={() => loadHistory(1, eventFilter)}
              disabled={loading}
              className={adminClasses.btnPrimary}
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
          </>
        }
      />

      {/* FILTER */}
      <section className={`${adminClasses.card} p-5`}>
        <label htmlFor="event-filter" className={adminClasses.label}>
          Filter Berdasarkan Event
        </label>
        <select
          id="event-filter"
          value={eventFilter}
          onChange={(e) => handleFilterChange(e.target.value)}
          className={`${adminClasses.select} w-full sm:max-w-md`}
        >
          <option value="">Semua event</option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.title || event.name || `Event ${event.id}`}
            </option>
          ))}
        </select>
      </section>

      {error && <AdminAlert type="error">{error}</AdminAlert>}

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="flex flex-col justify-between gap-2 border-b border-[#3A252D]/10 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Data Check-in
            </h2>
            <p className="mt-0.5 text-xs text-[#3A252D]/55">
              Total {pagination.total || 0} data tercatat
            </p>
          </div>
          <span className="font-mono text-xs text-[#3A252D]/55">
            Halaman {page} dari {Math.max(totalPages, 1)}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-[#3A252D]/55">
            Memuat riwayat check-in...
          </div>
        ) : history.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
              <History size={22} />
            </div>
            <p className="font-semibold text-[#3A252D]">
              Belum ada riwayat check-in
            </p>
            <p className="mt-1 text-sm text-[#3A252D]/55">
              Data check-in akan muncul setelah tiket berhasil diperiksa.
            </p>
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className={adminClasses.tableHeaderRow}>
                    <th className="px-5 py-3.5">No.</th>
                    <th className="px-5 py-3.5">Pemilik Tiket</th>
                    <th className="px-5 py-3.5">Nomor Tiket</th>
                    <th className="px-5 py-3.5">Event</th>
                    <th className="px-5 py-3.5">Gate</th>
                    <th className="px-5 py-3.5">Waktu Check-in</th>
                  </tr>
                </thead>

                <tbody>
                  {history.map((item, index) => (
                    <tr
                      key={item.checkin_id || index}
                      className={adminClasses.tableRow}
                    >
                      <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/55">
                        {(page - 1) * perPage + index + 1}
                      </td>
                      <td className="px-5 py-4 font-semibold text-[#3A252D]">
                        {item.owner_name || "-"}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs font-semibold text-[#9B4963]">
                        {item.ticket_number || "-"}
                      </td>
                      <td className="px-5 py-4 text-[#3A252D]/80">
                        {item.event_name || "-"}
                      </td>
                      <td className="px-5 py-4">
                        <AdminBadge tone="success" dot>
                          {item.gate || "-"}
                        </AdminBadge>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/65">
                        {formatDateTime(item.checked_in_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARDS */}
            <div className="divide-y divide-[#3A252D]/8 md:hidden">
              {history.map((item, index) => (
                <article key={item.checkin_id || index} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                        <TicketCheck size={18} />
                      </div>
                      <div>
                        <p className="font-semibold text-[#3A252D]">
                          {item.owner_name || "-"}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-[#9B4963]">
                          {item.ticket_number || "-"}
                        </p>
                      </div>
                    </div>

                    <span className="font-mono text-xs text-[#3A252D]/50">
                      #{(page - 1) * perPage + index + 1}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-[#3A252D]/70">
                    <p className="flex items-center gap-2">
                      <CalendarDays size={14} className="text-[#C65C7F]" />
                      {item.event_name || "-"}
                    </p>
                    <p>Gate: {item.gate || "-"}</p>
                    <p className="font-mono text-[#3A252D]/55">
                      {formatDateTime(item.checked_in_at)}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {/* PAGINATION */}
        <div className="flex items-center justify-between border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5">
          <p className="text-xs text-[#3A252D]/60">
            Menampilkan {history.length} dari {pagination.total || 0} data
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadHistory(page - 1, eventFilter)}
              disabled={loading || page <= 1}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3A252D]/15 bg-white text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={16} />
            </button>

            <span className="rounded-lg border border-[#3A252D]/12 bg-white px-3 py-1 font-mono text-xs font-semibold text-[#3A252D]">
              {page}
            </span>

            <button
              type="button"
              onClick={() => loadHistory(page + 1, eventFilter)}
              disabled={loading || totalPages === 0 || page >= totalPages}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3A252D]/15 bg-white text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Halaman berikutnya"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
