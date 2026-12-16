"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  RefreshCw,
  ScanLine,
  TicketCheck,
} from "lucide-react";

import {
  fetchCheckinDashboard,
  fetchOngoingEvents,
} from "../../../lib/checkin-api";
import { saveSelectedCheckinEvent } from "../../../lib/checkin-session";
import {
  AdminAlert,
  AdminPageHeader,
  AdminStatCard,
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
          localStorage.removeItem("goldseat_selected_checkin_event");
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
    const event = events.find((item) => String(item.id) === String(eventId));
    saveSelectedCheckinEvent(event || null);
  }

  const recentCheckins = dashboard?.recent_checkins || [];
  const totalOngoingCheckins = (dashboard?.ongoing_events || []).reduce(
    (total, event) => total + Number(event.checkins || 0),
    0
  );

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="GoldSeat Gate Operations"
        title="Check-in Dashboard"
        description="Pantau aktivitas check-in pengunjung dan mulai pemindaian tiket secara langsung."
        actions={
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className={adminClasses.btnSecondary}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <AdminAlert type="error">{error}</AdminAlert>}

      {loading && !dashboard ? (
        <div
          className={`${adminClasses.card} py-14 text-center text-sm text-[#3A252D]/60`}
        >
          Memuat dashboard...
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AdminStatCard
              label="Check-in Hari Ini"
              value={dashboard?.checkins_today ?? 0}
              icon={TicketCheck}
              sub="Total tiket yang sudah diperiksa hari ini."
              tone="dark"
            />

            <AdminStatCard
              label="Check-in Event Berlangsung"
              value={totalOngoingCheckins}
              icon={Activity}
              sub="Check-in pada event yang sedang berlangsung."
              tone="rose"
            />

            <AdminStatCard
              label="Event Berlangsung"
              value={events.length}
              icon={CalendarDays}
              sub="Event yang saat ini tersedia untuk check-in."
              tone="success"
            />
          </section>

          {/* MULAI CHECK-IN */}
          <section className={`${adminClasses.card} p-5 sm:p-6`}>
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAE6E7] text-[#C65C7F]">
                <ScanLine size={20} />
              </div>

              <div>
                <h2 className="font-display text-base font-semibold text-[#3A252D]">
                  Mulai Check-in
                </h2>
                <p className="text-sm text-[#3A252D]/60">
                  Pilih event berlangsung sebelum membuka scanner.
                </p>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#3A252D]/20 bg-[#FDF7F7] p-8 text-center">
                <CalendarDays
                  size={30}
                  className="mx-auto mb-3 text-[#C65C7F]/60"
                />
                <p className="font-semibold text-[#3A252D]">
                  Tidak ada event berlangsung
                </p>
                <p className="mt-1 text-sm text-[#3A252D]/55">
                  Event akan muncul di sini ketika sudah memasuki waktu berlangsung.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row">
                <select
                  value={selectedEvent}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  className={`${adminClasses.select} h-12 flex-1`}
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
                  className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold transition ${
                    selectedEvent
                      ? "bg-[#3A252D] text-[#F7EEED] hover:bg-[#50343F]"
                      : "cursor-not-allowed border border-[#3A252D]/10 bg-[#F7EEED] text-[#3A252D]/40"
                  }`}
                >
                  <ScanLine size={17} />
                  <span>Buka Scanner</span>
                </Link>
              </div>
            )}
          </section>

          {/* CHECK-IN TERBARU */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#3A252D]">
                  Check-in Terbaru
                </h2>
                <p className="mt-0.5 text-sm text-[#3A252D]/60">
                  Aktivitas check-in terakhir di gerbang masuk.
                </p>
              </div>

              <Link
                href="/checkin-staff/history"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C65C7F] transition hover:text-[#3A252D]"
              >
                <span>Lihat semua</span>
                <ArrowRight size={15} />
              </Link>
            </div>

            <div className={`${adminClasses.card} overflow-hidden`}>
              {recentCheckins.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#3A252D]/55">
                  Belum ada aktivitas check-in.
                </div>
              ) : (
                <div className="divide-y divide-[#3A252D]/8">
                  {recentCheckins.map((item, index) => (
                    <div
                      key={item.checkin_id || index}
                      className="flex flex-col gap-3 p-4 transition hover:bg-[#FAE6E7]/25 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                          <TicketCheck size={18} />
                        </div>

                        <div>
                          <p className="font-semibold text-[#3A252D]">
                            {item.owner_name || "Nama tidak tersedia"}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-[#3A252D]/55">
                            {item.ticket_number || "-"}
                          </p>
                        </div>
                      </div>

                      <div className="sm:text-right">
                        <p className="text-sm font-medium text-[#3A252D]">
                          {item.event_name || "-"}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#3A252D]/55">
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
    </main>
  );
}
