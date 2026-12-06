"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CalendarDays, Clock, RefreshCw } from "lucide-react";

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

function UserEventsContent() {
  const searchParams = useSearchParams();
  const highlightedEventId = searchParams.get("eventId");

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadEvents = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/events`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Gagal memuat daftar event.");
      }
      const published = Array.isArray(json.data)
        ? json.data.filter((item) => item.publish_status === "published")
        : [];
      setEvents(published);
    } catch (err) {
      setError(err?.message || "Gagal memuat event.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEvents();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Konser &amp; Event
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Daftar event yang sudah dipublikasikan di GoldSeat.
          </p>
        </div>

        <button
          type="button"
          onClick={loadEvents}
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
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-36 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5 animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && !error && events.length === 0 && (
        <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-12 text-center text-sm text-zinc-500">
          Belum ada konser yang dipublikasikan.
        </div>
      )}

      {!loading && events.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {events.map((event) => {
            const isHighlighted =
              highlightedEventId && String(event.id) === String(highlightedEventId);

            return (
              <div
                key={event.id}
                className={`rounded-2xl border p-5 transition ${
                  isHighlighted
                    ? "border-[#F191AC] bg-[#F191AC]/[0.08] ring-2 ring-[#F191AC]/25"
                    : "border-zinc-800 bg-zinc-950/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold text-white">
                    {event.title}
                  </h2>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                    Published
                  </span>
                </div>

                {event.description && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {event.description}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays size={14} className="text-[#F6A6BB]" />
                    {event.event_date || "-"}
                  </span>
                  {event.start_time && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={14} className="text-[#F6A6BB]" />
                      {event.start_time.slice(0, 5)}
                      {event.end_time ? ` - ${event.end_time.slice(0, 5)}` : ""} WIB
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function UserEventsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-zinc-500">Memuat daftar event...</div>
      }
    >
      <UserEventsContent />
    </Suspense>
  );
}
