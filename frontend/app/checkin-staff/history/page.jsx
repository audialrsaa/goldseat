
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  History,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  TicketCheck,
  CalendarDays,
  AlertCircle,
} from "lucide-react";

import {
  fetchAllEvents,
  fetchCheckinHistory,
} from "../../../lib/checkin-api";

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

    console.log("Semua event dari backend:", result);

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
  }, []);

  function handleFilterChange(value) {
    setEventFilter(value);
    setPage(1);
    loadHistory(1, value);
  }

  const totalPages = Number(pagination.pages || 0);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Link
              href="/checkin-staff/dashboard"
              className="mb-3 inline-block text-sm text-violet-400 hover:text-violet-300"
            >
              ← Kembali ke Dashboard
            </Link>

            <h1 className="flex items-center gap-3 text-3xl font-bold">
              <History className="text-violet-400" />
              Riwayat Check-in
            </h1>

            <p className="mt-2 text-sm text-zinc-400">
              Daftar tiket yang sudah kamu periksa.
            </p>
          </div>

          <button
            onClick={() => loadHistory(1, eventFilter)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-zinc-900 px-4 py-3 text-sm hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <section className="mb-6 rounded-2xl border border-white/10 bg-zinc-900 p-5">
          <label
            htmlFor="event-filter"
            className="mb-2 block text-sm font-medium text-zinc-300"
          >
            Filter berdasarkan event
          </label>

          <select
            id="event-filter"
            value={eventFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-zinc-950 px-4 py-3 text-sm outline-none focus:border-violet-500 sm:max-w-md"
          >
            <option value="">Semua event</option>

            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title || event.name || `Event ${event.id}`}
              </option>
            ))}
          </select>
        </section>

        {error && (
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
          <div className="flex flex-col justify-between gap-2 border-b border-white/10 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">Data Check-in</h2>
              <p className="mt-1 text-xs text-zinc-500">
                Total {pagination.total || 0} data
              </p>
            </div>

            <span className="text-xs text-zinc-500">
              Halaman {page} dari {Math.max(totalPages, 1)}
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-zinc-400">
              Memuat riwayat check-in...
            </div>
          ) : history.length === 0 ? (
            <div className="p-12 text-center">
              <History
                size={35}
                className="mx-auto mb-3 text-zinc-600"
              />

              <p className="font-medium text-zinc-300">
                Belum ada riwayat check-in
              </p>

              <p className="mt-1 text-sm text-zinc-500">
                Data check-in akan muncul setelah tiket berhasil diperiksa.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-950/70 text-xs uppercase text-zinc-500">
                    <tr>
                      <th className="px-5 py-4">No.</th>
                      <th className="px-5 py-4">Pemilik Tiket</th>
                      <th className="px-5 py-4">Nomor Tiket</th>
                      <th className="px-5 py-4">Event</th>
                      <th className="px-5 py-4">Gate</th>
                      <th className="px-5 py-4">Waktu Check-in</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/5">
                    {history.map((item, index) => (
                      <tr
                        key={item.checkin_id || index}
                        className="hover:bg-white/[0.02]"
                      >
                        <td className="px-5 py-4 text-zinc-500">
                          {(page - 1) * perPage + index + 1}
                        </td>

                        <td className="px-5 py-4 font-medium text-white">
                          {item.owner_name || "-"}
                        </td>

                        <td className="px-5 py-4 text-zinc-300">
                          {item.ticket_number || "-"}
                        </td>

                        <td className="px-5 py-4 text-zinc-300">
                          {item.event_name || "-"}
                        </td>

                        <td className="px-5 py-4 text-zinc-300">
                          {item.gate || "-"}
                        </td>

                        <td className="px-5 py-4 text-zinc-400">
                          {formatDateTime(item.checked_in_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-white/5 md:hidden">
                {history.map((item, index) => (
                  <article
                    key={item.checkin_id || index}
                    className="p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-emerald-500/10 p-3 text-emerald-400">
                          <TicketCheck size={20} />
                        </div>

                        <div>
                          <p className="font-medium">
                            {item.owner_name || "-"}
                          </p>

                          <p className="mt-1 text-xs text-zinc-500">
                            {item.ticket_number || "-"}
                          </p>
                        </div>
                      </div>

                      <span className="text-xs text-zinc-500">
                        #{(page - 1) * perPage + index + 1}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-sm">
                      <p className="flex items-center gap-2 text-zinc-400">
                        <CalendarDays size={15} />
                        {item.event_name || "-"}
                      </p>

                      <p className="text-zinc-500">
                        Gate: {item.gate || "-"}
                      </p>

                      <p className="text-xs text-zinc-500">
                        {formatDateTime(item.checked_in_at)}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          <div className="flex items-center justify-between border-t border-white/10 p-4">
            <p className="text-xs text-zinc-500">
              Menampilkan {history.length} dari {pagination.total || 0} data
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={() => loadHistory(page - 1, eventFilter)}
                disabled={loading || page <= 1}
                className="rounded-lg border border-white/10 p-2 text-zinc-300 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft size={18} />
              </button>

              <span className="min-w-8 text-center text-sm text-zinc-300">
                {page}
              </span>

              <button
                onClick={() => loadHistory(page + 1, eventFilter)}
                disabled={
                  loading ||
                  totalPages === 0 ||
                  page >= totalPages
                }
                className="rounded-lg border border-white/10 p-2 text-zinc-300 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
