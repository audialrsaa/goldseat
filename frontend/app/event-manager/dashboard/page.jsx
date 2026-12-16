
"use client";

import { useEffect, useState } from "react";

// =========================================================
// CONFIG
// =========================================================

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");

// =========================================================
// HELPERS
// =========================================================

// Ambil token JWT dari localStorage.
function getToken() {
  if (typeof window === "undefined") return null;

  return localStorage.getItem("smencore_token");
}

// Request GET ke backend Flask.
async function apiGet(path) {
  const token = getToken();

  // Pastikan prefix /api tidak ditambahkan dua kali.
  const endpoint = path.startsWith("/api/")
    ? path
    : `/api${path.startsWith("/") ? path : `/${path}`}`;

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: "GET",
    headers: {
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {}),
    },
    cache: "no-store",
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok || body?.status === "error") {
    throw new Error(
      body?.message || `Gagal memuat ${path}`
    );
  }

  return body?.data ?? null;
}

// Format rupiah.
function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

// Format angka.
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

// =========================================================
// STAT CARD
// =========================================================

function StatCard({
  label,
  value,
  trend,
  trendUp,
  loading,
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121016] p-5">
      <p className="text-[11px] tracking-wide text-white/40">
        {label}
      </p>

      {loading ? (
        <div className="mt-3 h-8 w-24 animate-pulse rounded bg-white/10" />
      ) : (
        <p className="mt-2 text-3xl font-semibold text-white">
          {value}
        </p>
      )}

      {trend != null && !loading && (
        <p
          className={`mt-2 text-xs font-medium ${
            trendUp
              ? "text-emerald-400"
              : "text-rose-400"
          }`}
        >
          {trendUp ? "▲" : "▼"} {trend}
        </p>
      )}
    </div>
  );
}

// =========================================================
// SALES TREND CHART
// =========================================================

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
    <div className="rounded-2xl border border-white/10 bg-[#121016] p-6">
      <div className="mb-6 flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">
          Tren Penjualan Tiket
        </h3>

        <span className="text-xs text-white/40">Tiket per hari</span>
      </div>

      {loading ? (
        <div className="flex h-64 items-end gap-3" aria-label="Memuat grafik">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 animate-pulse rounded-t-md bg-white/10"
              style={{
                height: `${40 + (i % 3) * 20}%`,
              }}
            />
          ))}
        </div>
      ) : !hasSales ? (
        <div className="flex h-64 items-center justify-center text-sm text-white/40">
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
                    stroke="rgba(255,255,255,0.08)"
                  />
                  <text
                    x={left - 8}
                    y={y + 4}
                    fill="rgba(255,255,255,0.45)"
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
              return (
                <g key={item.date || index}>
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={height}
                    rx="4"
                    fill="#d5a548"
                  >
                    <title>
                      {formatChartDate(item.date)}: {formatNumber(value)} tiket
                    </title>
                  </rect>
                  {(index % labelInterval === 0 || index === data.length - 1) && (
                    <text
                      x={x + barWidth / 2}
                      y={chartHeight - 14}
                      fill="rgba(255,255,255,0.55)"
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
    <div className="rounded-2xl border border-white/10 bg-[#121016] p-6">
      <div className="mb-6">
        <h3 className="text-sm font-medium text-white">
          Penjualan per Kategori Tiket
        </h3>
        <p className="mt-1 text-xs text-white/40">
          Berdasarkan rentang tanggal yang dipilih
        </p>
      </div>

      {loading ? (
        <div className="space-y-5" aria-label="Memuat kategori tiket">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index}>
              <div className="mb-2 h-3 w-1/3 animate-pulse rounded bg-white/10" />
              <div className="h-2 animate-pulse rounded bg-white/10" />
            </div>
          ))}
        </div>
      ) : data.length === 0 || !hasSales ? (
        <div className="flex min-h-48 items-center justify-center text-center text-sm text-white/40">
          Belum ada data kategori untuk rentang tanggal ini.
        </div>
      ) : (
        <div className="space-y-5">
          {data.map((item) => {
            const sold = Number(item.tickets_sold) || 0;
            const width = (sold / max) * 100;
            return (
              <div key={item.category_id}>
                <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                  <span className="truncate text-white/70">{item.name || "Tanpa nama"}</span>
                  <span className="shrink-0 text-white/50">
                    {formatNumber(sold)} tiket
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#d5a548] transition-all"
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

// =========================================================
// DASHBOARD PAGE
// =========================================================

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
            ? data.sales_trend.filter(
                (item) => item && typeof item === "object"
              )
            : [],
          categorySales: Array.isArray(data?.category_sales)
            ? data.category_sales.filter(
                (item) => item && typeof item === "object"
              )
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

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <div className="bg-[#0b0a0f] text-white">

      <main className="min-w-0 flex-1 overflow-y-auto px-8 py-8">

        {/* PAGE HEADER */}
        <div className="mb-8">
          <p className="text-xs text-white/40">Event Manager / Dashboard</p>
          <h1 className="mt-1 text-2xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-white/50">
            Performa event yang kamu kelola
          </p>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-[#121016] p-4 sm:grid-cols-3">
          <label className="block text-xs text-white/50">
            Event
            <select
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0b0a0f] px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            >
              <option value="">Semua event</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-white/50">
            Dari tanggal
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0b0a0f] px-3 py-2.5 text-sm text-white [color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </label>
          <label className="block text-xs text-white/50">
            Sampai tanggal
            <input
              type="date"
              value={endDate}
              min={startDate}
              max={formatInputDate(new Date())}
              onChange={(event) => setEndDate(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0b0a0f] px-3 py-2.5 text-sm text-white [color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </label>
        </div>

        {/* ERROR MESSAGE */}
        {error && (
          <div
            className="mb-6 flex flex-col gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 sm:flex-row sm:items-center sm:justify-between"
            role="alert"
          >
            <span>Gagal memuat data dashboard: {error}</span>
            <button
              type="button"
              onClick={() => setRefreshKey((value) => value + 1)}
              className="shrink-0 font-medium underline underline-offset-2"
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* STAT CARDS */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="PENDAPATAN BERSIH"
            value={formatRupiah(summary.net_revenue)}
            loading={loading}
          />

          <StatCard
            label="EVENT AKTIF"
            value={formatNumber(summary.active_events)}
            loading={loading}
          />

          <StatCard
            label="TIKET TERJUAL"
            value={formatNumber(summary.tickets_sold)}
            loading={loading}
          />

          <StatCard
            label="REFUND MENUNGGU"
            value={formatNumber(summary.pending_refunds)}
            loading={loading}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
          <SalesTrendChart data={salesTrend} loading={loading} />
          <CategoryComparisonChart data={categorySales} loading={loading} />
        </div>

      </main>
    </div>
  );
}
