
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarDays,
  Clock,
  History,
  ScanLine,
  TicketCheck,
  RefreshCw,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

import {
  fetchCheckinDashboard,
  fetchOngoingEvents,
} from "../../../lib/checkin-api";

import { saveSelectedCheckinEvent } from "../../../lib/checkin-session";

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : dateFormatter.format(date);
}

function formatTime(value) {
  if (!value) return "-";

  return String(value).slice(0, 5);
}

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

function StatCard({ title, value, icon: Icon, description }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-zinc-400">{title}</p>
          <h2 className="mt-2 text-3xl font-bold text-white">
            {value ?? 0}
          </h2>
        </div>

        <div className="rounded-xl bg-violet-500/10 p-3 text-violet-400">
          <Icon size={23} />
        </div>
      </div>

      <p className="mt-4 text-xs text-zinc-500">{description}</p>
    </div>
  );
}

export default function CheckinDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    try {
      setLoading(true);
      setError("");

      const [dashboardData, ongoingEvents] = await Promise.all([
        fetchCheckinDashboard(),
        fetchOngoingEvents(),
      ]);

      setDashboard(dashboardData);
      setEvents(ongoingEvents);

      const savedEvent = localStorage.getItem(
        "goldseat_selected_checkin_event"
      );

      if (savedEvent) {
        try {
          const parsed = JSON.parse(savedEvent);
          const stillAvailable = ongoingEvents.find(
            (event) => Number(event.id) === Number(parsed.id)
          );

          if (stillAvailable) {
            setSelectedEvent(String(stillAvailable.id));
          }
        } catch {
          localStorage.removeItem(
            "goldseat_selected_checkin_event"
          );
        }
      }
    } catch (err) {
      setError(err.message || "Gagal memuat dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  function handleSelectEvent(eventId) {
    setSelectedEvent(eventId);

    const event = events.find(
      (item) => String(item.id) === String(eventId)
    );

    saveSelectedCheckinEvent(event || null);
  }

  const recentCheckins = dashboard?.recent_checkins || [];

  const totalOngoingCheckins = (
    dashboard?.ongoing_events || []
  ).reduce(
    (total, event) => total + Number(event.checkins || 0),
    0
  );

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-2 text-sm font-medium text-violet-400">
              GOLDSEAT STAFF
            </p>

            <h1 className="text-3xl font-bold">
              Check-in Dashboard
            </h1>

            <p className="mt-2 text-sm text-zinc-400">
              Pantau aktivitas check-in event secara langsung.
            </p>
          </div>

          <button
            onClick={loadDashboard}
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

        {error && (
          <div className="mb-6 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle size={19} />
            {error}
          </div>
        )}

        {loading && !dashboard ? (
          <div className="rounded-2xl border border-white/10 bg-zinc-900 p-10 text-center text-zinc-400">
            Memuat dashboard...
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                title="Check-in Hari Ini"
                value={dashboard?.checkins_today}
                icon={TicketCheck}
                description="Total tiket yang sudah diperiksa hari ini."
              />

              <StatCard
                title="Check-in Event Berlangsung"
                value={totalOngoingCheckins}
                icon={Activity}
                description="Check-in pada event yang sedang berlangsung."
              />

              <StatCard
                title="Event Berlangsung"
                value={events.length}
                icon={CalendarDays}
                description="Event yang saat ini tersedia untuk check-in."
              />
            </div>

            <section className="mt-8 rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-3">
                <div className="rounded-xl bg-violet-500/10 p-3 text-violet-400">
                  <ScanLine size={22} />
                </div>

                <div>
                  <h2 className="font-semibold">Mulai Check-in</h2>
                  <p className="text-sm text-zinc-400">
                    Pilih event sebelum membuka scanner.
                  </p>
                </div>
              </div>

              {events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-6 text-center">
                  <CalendarDays
                    size={30}
                    className="mx-auto mb-3 text-zinc-500"
                  />

                  <p className="font-medium text-zinc-300">
                    Tidak ada event berlangsung
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    Event akan muncul di sini ketika sudah memasuki
                    waktu berlangsung.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-4 sm:flex-row">
                  <select
                    value={selectedEvent}
                    onChange={(e) =>
                      handleSelectEvent(e.target.value)
                    }
                    className="min-h-12 flex-1 rounded-xl border border-white/10 bg-zinc-950 px-4 text-sm text-white outline-none focus:border-violet-500"
                  >
                    <option value="">Pilih event berlangsung</option>

                    {events.map((event) => (
                      <option key={event.id} value={event.id}>
                        {event.title}
                      </option>
                    ))}
                  </select>

                  <Link
                    href="/checkin-staff/scanner"
                    onClick={(e) => {
                      if (!selectedEvent) {
                        e.preventDefault();
                        alert("Pilih event terlebih dahulu.");
                      }
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold ${
                      selectedEvent
                        ? "bg-violet-600 text-white hover:bg-violet-500"
                        : "cursor-not-allowed bg-zinc-700 text-zinc-400"
                    }`}
                  >
                    <ScanLine size={18} />
                    Buka Scanner
                  </Link>
                </div>
              )}
            </section>

            <section className="mt-8">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold">
                    Check-in Terbaru
                  </h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    Aktivitas check-in terakhir.
                  </p>
                </div>

                <Link
                  href="/checkin-staff/history"
                  className="inline-flex items-center gap-2 text-sm text-violet-400 hover:text-violet-300"
                >
                  Lihat semua
                  <ArrowRight size={16} />
                </Link>
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
                {recentCheckins.length === 0 ? (
                  <div className="p-8 text-center text-sm text-zinc-500">
                    Belum ada aktivitas check-in.
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {recentCheckins.map((item, index) => (
                      <div
                        key={item.checkin_id || index}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="rounded-xl bg-emerald-500/10 p-3 text-emerald-400">
                            <TicketCheck size={20} />
                          </div>

                          <div>
                            <p className="font-medium">
                              {item.owner_name || "Nama tidak tersedia"}
                            </p>

                            <p className="mt-1 text-xs text-zinc-500">
                              {item.ticket_number || "-"}
                            </p>
                          </div>
                        </div>

                        <div className="sm:text-right">
                          <p className="text-sm text-zinc-300">
                            {item.event_name || "-"}
                          </p>

                          <p className="mt-1 text-xs text-zinc-500">
                            {formatDateTime(item.checked_in_at)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
