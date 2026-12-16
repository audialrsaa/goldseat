"use client";

import { useEffect, useState } from "react";
import { CalendarCheck2, RotateCcw, Ticket, Wallet } from "lucide-react";

import {
  AdminAlert,
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("smencore_token");
}

async function apiGet(path) {
  const token = getToken();
  const endpoint = path.startsWith("/api/")
    ? path
    : `/api${path.startsWith("/") ? path : `/${path}`}`;

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.status === "error") {
    throw new Error(body?.message || `Gagal memuat ${path}`);
  }
  return body?.data ?? null;
}

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatNumber(value) {
  return (Number(value) || 0).toLocaleString("id-ID");
}

function formatInputDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDefaultDateRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  return {
    startDate: formatInputDate(start),
    endDate: formatInputDate(end),
  };
}

function formatChartDate(value) {
  if (typeof value !== "string") return "-";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return "-";
  return new Date(year, month - 1, day).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

function SalesTrendChart({ data, loading }) {
  const max = Math.max(1, ...data.map((item) => Number(item.tickets_sold) || 0));
  const chartWidth = 760;
  const chartHeight = 250;
  const left = 44;
  const right = 12;
  const top = 16;
  const bottom = 42;
  const plotWidth = chartWidth - left - right;
  const plotHeight = chartHeight - top - bottom;
  const step = data.length ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(42, step * 0.56);
  const labelInterval = Math.max(1, Math.ceil(data.length / 12));
  const hasSales = data.some((item) => Number(item.tickets_sold) > 0);

  return (
    <div className={`${adminClasses.card} p-6`}>
      <div className="mb-5 flex items-center justify-between border-b border-[#3A252D]/8 pb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#3A252D]">
            Tren Penjualan Tiket
          </h3>
          <p className="mt-0.5 text-xs text-[#3A252D]/55">
            Jumlah tiket terjual harian pada rentang terpilih
          </p>
        </div>

        <span className="font-mono text-[11px] uppercase tracking-wider text-[#3A252D]/50">
          Tiket / hari
        </span>
      </div>

      {loading ? (
        <div className="flex h-64 items-end gap-3" aria-label="Memuat grafik">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 animate-pulse rounded-t-md bg-[#FAE6E7]"
              style={{ height: `${40 + (i % 3) * 20}%` }}
            />
          ))}
        </div>
      ) : !hasSales ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-[#3A252D]/15 bg-[#FDF7F7] text-sm text-[#3A252D]/55">
          Belum ada penjualan pada rentang tanggal ini.
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="h-auto w-full"
            role="img"
            aria-label="Grafik jumlah tiket terjual per hari"
          >
            {[0, 0.5, 1].map((fraction) => {
              const y = top + plotHeight * fraction;
              const label = Math.round(max * (1 - fraction));
              return (
                <g key={fraction}>
                  <line
                    x1={left}
                    y1={y}
                    x2={chartWidth - right}
                    y2={y}
                    stroke="rgba(58,37,45,0.08)"
                  />
                  <text
                    x={left - 8}
                    y={y + 4}
                    fill="rgba(58,37,45,0.5)"
                    fontSize="10"
                    textAnchor="end"
                  >
                    {formatNumber(label)}
                  </text>
                </g>
              );
            })}
            {data.map((item, index) => {
              const value = Number(item.tickets_sold) || 0;
              const height = (value / max) * plotHeight;
              const x = left + step * index + (step - barWidth) / 2;
              const y = top + plotHeight - height;
              const isPeak = value === max && max > 0;
              return (
                <g key={item.date || index}>
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={height}
                    rx="6"
                    fill={isPeak ? "#F191AC" : "#3A252D"}
                  >
                    <title>
                      {formatChartDate(item.date)}: {formatNumber(value)} tiket
                    </title>
                  </rect>
                  {(index % labelInterval === 0 || index === data.length - 1) && (
                    <text
                      x={x + barWidth / 2}
                      y={chartHeight - 14}
                      fill="rgba(58,37,45,0.6)"
                      fontSize="10"
                      textAnchor="middle"
                    >
                      {formatChartDate(item.date)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

function CategoryComparisonChart({ data, loading }) {
  const max = Math.max(
    1,
    ...data.map((item) => Number(item.tickets_sold) || 0)
  );
  const hasSales = data.some((item) => Number(item.tickets_sold) > 0);

  return (
    <div className={`${adminClasses.card} p-6`}>
      <div className="mb-5 border-b border-[#3A252D]/8 pb-4">
        <h3 className="font-display text-base font-semibold text-[#3A252D]">
          Penjualan per Kategori Tiket
        </h3>
        <p className="mt-0.5 text-xs text-[#3A252D]/55">
          Berdasarkan rentang tanggal yang dipilih
        </p>
      </div>

      {loading ? (
        <div className="space-y-5" aria-label="Memuat kategori tiket">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index}>
              <div className="mb-2 h-3 w-1/3 animate-pulse rounded bg-[#FAE6E7]" />
              <div className="h-2 animate-pulse rounded bg-[#FAE6E7]" />
            </div>
          ))}
        </div>
      ) : data.length === 0 || !hasSales ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-[#3A252D]/15 bg-[#FDF7F7] px-4 text-center text-sm text-[#3A252D]/55">
          Belum ada data kategori untuk rentang tanggal ini.
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((item) => {
            const sold = Number(item.tickets_sold) || 0;
            const width = (sold / max) * 100;
            return (
              <div key={item.category_id}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                  <span className="truncate font-semibold text-[#3A252D]">
                    {item.name || "Tanpa nama"}
                  </span>
                  <span className="shrink-0 font-mono text-[#3A252D]/65">
                    {formatNumber(sold)} tiket
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#FAE6E7]">
                  <div
                    className="h-full rounded-full bg-[#C65C7F] transition-all"
                    style={{ width: `${width}%` }}
                    title={`${item.name}: ${formatNumber(sold)} tiket`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const defaultRange = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaultRange.startDate);
  const [endDate, setEndDate] = useState(defaultRange.endDate);
  const [eventId, setEventId] = useState("");
  const [dashboard, setDashboard] = useState(null);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setDashboard(null);

      try {
        const query = new URLSearchParams({
          start_date: startDate,
          end_date: endDate,
        });
        if (eventId) query.set("event_id", eventId);
        const data = await apiGet(`/event-manager/dashboard?${query}`);
        if (cancelled) return;

        setDashboard({
          summary:
            data?.summary && typeof data.summary === "object"
              ? data.summary
              : {},
          salesTrend: Array.isArray(data?.sales_trend)
            ? data.sales_trend.filter((item) => item && typeof item === "object")
            : [],
          categorySales: Array.isArray(data?.category_sales)
            ? data.category_sales.filter((item) => item && typeof item === "object")
            : [],
        });
        setEvents(
          Array.isArray(data?.events)
            ? data.events.filter(
                (event) => event && typeof event === "object" && event.id != null
              )
            : []
        );
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Gagal memuat data dashboard.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, eventId, refreshKey]);

  const summary = dashboard?.summary || {};
  const salesTrend = dashboard?.salesTrend || [];
  const categorySales = dashboard?.categorySales || [];

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Event Performance"
        title="Dashboard"
        description="Performa event, penjualan kategori tiket, dan pendapatan yang kamu kelola."
      />

      {/* FILTERS */}
      <section className={`${adminClasses.card} p-4 sm:p-5`}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className={adminClasses.label}>Event</label>
            <select
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
              className={`${adminClasses.select} w-full`}
            >
              <option value="">Semua event</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={adminClasses.label}>Dari Tanggal</label>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(event) => setStartDate(event.target.value)}
              className={adminClasses.input}
            />
          </div>

          <div>
            <label className={adminClasses.label}>Sampai Tanggal</label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              max={formatInputDate(new Date())}
              onChange={(event) => setEndDate(event.target.value)}
              className={adminClasses.input}
            />
          </div>
        </div>
      </section>

      {error && (
        <AdminAlert
          type="error"
          action={
            <button
              type="button"
              onClick={() => setRefreshKey((value) => value + 1)}
              className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          }
        >
          Gagal memuat data dashboard: {error}
        </AdminAlert>
      )}

      {/* STAT CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard
          label="Pendapatan Bersih"
          value={formatRupiah(summary.net_revenue)}
          icon={Wallet}
          tone="dark"
          loading={loading}
        />
        <AdminStatCard
          label="Event Aktif"
          value={formatNumber(summary.active_events)}
          icon={CalendarCheck2}
          tone="success"
          loading={loading}
        />
        <AdminStatCard
          label="Tiket Terjual"
          value={formatNumber(summary.tickets_sold)}
          icon={Ticket}
          tone="rose"
          loading={loading}
        />
        <AdminStatCard
          label="Refund Menunggu"
          value={formatNumber(summary.pending_refunds)}
          icon={RotateCcw}
          tone="warning"
          loading={loading}
        />
      </section>

      {/* CHARTS */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <SalesTrendChart data={salesTrend} loading={loading} />
        <CategoryComparisonChart data={categorySales} loading={loading} />
      </section>
    </main>
  );
}
