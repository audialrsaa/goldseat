"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Search } from "lucide-react";

import {
  AdminAlert,
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_URL =
  (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000")
    .replace(/\/+$/, "")
    .replace(/\/api$/, "") + "/api";
const PAGE_SIZE = 8;

const STATUS_STYLES = {
  aktif: "border-emerald-200 bg-emerald-50 text-emerald-800",
  "sold out": "border-rose-200 bg-rose-50 text-rose-800",
  nonaktif: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/65",
  "belum mulai": "border-amber-200 bg-amber-50 text-amber-800",
  berakhir: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/65",
};

const rupiah = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

const formatDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d)) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function getStatus(cat) {
  const now = new Date();
  const start = cat.sale_start_at ? new Date(cat.sale_start_at) : null;
  const end = cat.sale_end_at ? new Date(cat.sale_end_at) : null;

  if (!cat.active) return "nonaktif";
  if (Number(cat.sold) >= Number(cat.stock) && Number(cat.stock) > 0)
    return "sold out";
  if (start && now < start) return "belum mulai";
  if (end && now > end) return "berakhir";
  return "aktif";
}

export default function TicketCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catRes, evRes] = await Promise.all([
        fetch(`${API_URL}/ticket-categories/`),
        fetch(`${API_URL}/events/`),
      ]);

      const catJson = await catRes.json();
      if (!catRes.ok) throw new Error(catJson.message || "Gagal memuat data");
      setCategories(catJson.data || []);

      if (evRes.ok) {
        const evJson = await evRes.json();
        setEvents(evJson.data || []);
      }
    } catch (err) {
      setError(err.message || "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const eventName = useCallback(
    (id) => {
      const ev = events.find((e) => String(e.id) === String(id));
      return ev?.title || ev?.name || `Event #${id}`;
    },
    [events]
  );

  const rows = useMemo(
    () =>
      categories.map((c) => ({
        ...c,
        status: getStatus(c),
        eventLabel: eventName(c.event_id),
      })),
    [categories, eventName]
  );

  const stats = useMemo(() => {
    const totalStock = rows.reduce((a, c) => a + Number(c.stock || 0), 0);
    const totalSold = rows.reduce((a, c) => a + Number(c.sold || 0), 0);
    const revenue = rows.reduce(
      (a, c) => a + Number(c.sold || 0) * Number(c.price || 0),
      0
    );
    return {
      total: rows.length,
      active: rows.filter((c) => c.status === "aktif").length,
      totalStock,
      totalSold,
      revenue,
      soldPct: totalStock ? Math.round((totalSold / totalStock) * 100) : 0,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((c) => {
      if (eventFilter !== "all" && String(c.event_id) !== eventFilter) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (q && !`${c.name} ${c.eventLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, search, eventFilter, statusFilter]);

  useEffect(() => setPage(1), [search, eventFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const lowStock = useMemo(
    () =>
      rows
        .filter(
          (c) =>
            c.active &&
            Number(c.stock) > 0 &&
            Number(c.sold) < Number(c.stock) &&
            Number(c.sold) / Number(c.stock) >= 0.8
        )
        .sort((a, b) => b.sold / b.stock - a.sold / a.stock)
        .slice(0, 6),
    [rows]
  );

  const exportCsv = () => {
    const header = [
      "ID",
      "Event",
      "Kategori",
      "Harga",
      "Stok",
      "Terjual",
      "Status",
      "Mulai Jual",
      "Akhir Jual",
    ];
    const lines = filtered.map((c) =>
      [
        c.id,
        c.eventLabel,
        c.name,
        c.price,
        c.stock,
        c.sold,
        c.status,
        c.sale_start_at || "",
        c.sale_end_at || "",
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ticket-categories.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Ticketing Inventory"
        title="Ticket Categories"
        description="Monitoring stok, penjualan, dan status seluruh kategori tiket di SMEncore."
        actions={
          <>
            <button
              type="button"
              onClick={fetchData}
              disabled={loading}
              className={adminClasses.btnSecondary}
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={!filtered.length}
              className={adminClasses.btnPrimary}
            >
              <Download size={15} />
              <span>Export CSV</span>
            </button>
          </>
        }
      />

      {error && (
        <AdminAlert
          type="error"
          action={
            <button
              type="button"
              onClick={fetchData}
              className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          }
        >
          {error}
        </AdminAlert>
      )}

      {/* STAT CARDS */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Total Kategori"
          value={loading ? "…" : stats.total}
          sub={
            <span className="font-semibold text-emerald-700">
              {stats.active} kategori aktif
            </span>
          }
          tone="dark"
        />
        <AdminStatCard
          label="Total Stok"
          value={loading ? "…" : stats.totalStock.toLocaleString("id-ID")}
          sub="kapasitas seluruh kategori"
        />
        <AdminStatCard
          label="Tiket Terjual"
          value={loading ? "…" : stats.totalSold.toLocaleString("id-ID")}
          sub={
            <span className="font-semibold text-emerald-700">
              {stats.soldPct}% dari total stok
            </span>
          }
          tone="success"
        />
        <AdminStatCard
          label="Estimasi Revenue"
          value={loading ? "…" : rupiah(stats.revenue)}
          sub="terjual × harga tiket"
          tone="rose"
        />
      </section>

      {/* TABLE + SIDE PANEL */}
      <section className="grid gap-5 xl:grid-cols-3">
        <div className={`${adminClasses.card} overflow-hidden xl:col-span-2`}>
          <div className="flex flex-col gap-3 border-b border-[#3A252D]/10 p-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Daftar Kategori Tiket
            </h2>

            <div className="flex flex-wrap gap-2">
              <div className="relative w-full sm:w-52">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kategori/event..."
                  className={`${adminClasses.input} pl-9`}
                />
              </div>

              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                className={adminClasses.select}
              >
                <option value="all">Semua Event</option>
                {events.map((ev) => (
                  <option key={ev.id} value={String(ev.id)}>
                    {ev.title || ev.name || `Event #${ev.id}`}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={adminClasses.select}
              >
                <option value="all">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
                <option value="sold out">Sold Out</option>
                <option value="belum mulai">Belum Mulai</option>
                <option value="berakhir">Berakhir</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className={adminClasses.tableHeaderRow}>
                  <th className="px-5 py-3.5">Kategori</th>
                  <th className="px-5 py-3.5">Harga</th>
                  <th className="px-5 py-3.5">Penjualan</th>
                  <th className="px-5 py-3.5">Periode Jual</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>

              <tbody>
                {loading &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className={adminClasses.tableRow}>
                      <td colSpan={5} className="px-5 py-4">
                        <div className="h-4 animate-pulse rounded bg-[#FAE6E7]/70" />
                      </td>
                    </tr>
                  ))}

                {!loading && paged.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-sm text-[#3A252D]/55">
                      Belum ada kategori tiket
                    </td>
                  </tr>
                )}

                {!loading &&
                  paged.map((c) => {
                    const pct = c.stock
                      ? Math.min(100, Math.round((c.sold / c.stock) * 100))
                      : 0;
                    return (
                      <tr key={c.id} className={adminClasses.tableRow}>
                        <td className="px-5 py-4">
                          <div className="font-semibold text-[#3A252D]">{c.name}</div>
                          <div className="mt-0.5 text-xs text-[#3A252D]/55">
                            {c.eventLabel}
                          </div>
                        </td>

                        <td className="px-5 py-4 font-mono text-sm font-medium text-[#3A252D] tabular-nums">
                          {rupiah(c.price)}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-between font-mono text-[11px] text-[#3A252D]/70">
                            <span>
                              {c.sold}/{c.stock}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 w-36 overflow-hidden rounded-full bg-[#FAE6E7]">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 100
                                  ? "bg-rose-500"
                                  : pct >= 80
                                    ? "bg-amber-500"
                                    : "bg-[#3A252D]"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/65">
                          {formatDate(c.sale_start_at)}
                          <span className="mx-1 text-[#3A252D]/35">→</span>
                          {formatDate(c.sale_end_at)}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                              STATUS_STYLES[c.status]
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>

          {!loading && filtered.length > 0 && (
            <div className="flex items-center justify-between border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5 text-xs text-[#3A252D]/60">
              <span>
                {filtered.length} kategori · halaman {page}/{totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-lg border border-[#3A252D]/15 bg-white px-3 py-1.5 font-semibold text-[#3A252D] hover:bg-[#FAE6E7] disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="rounded-lg border border-[#3A252D]/15 bg-white px-3 py-1.5 font-semibold text-[#3A252D] hover:bg-[#FAE6E7] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* STOK HAMPIR HABIS */}
        <aside className={`${adminClasses.card} p-5`}>
          <div className="border-b border-[#3A252D]/8 pb-3.5">
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Stok Hampir Habis
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#3A252D]/55">
              ≥ 80% terjual
            </p>
          </div>

          {lowStock.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-[#3A252D]/55">
              Belum ada kategori kritis
            </div>
          ) : (
            <ul className="mt-4 flex flex-col gap-4">
              {lowStock.map((c) => {
                const pct = Math.round((c.sold / c.stock) * 100);
                return (
                  <li key={c.id} className="rounded-xl border border-[#3A252D]/8 bg-[#FDF7F7] p-3.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#3A252D]">{c.name}</span>
                      <span className="font-mono text-xs font-semibold text-amber-700">
                        sisa {c.stock - c.sold}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#3A252D]/55">
                      {c.eventLabel}
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#FAE6E7]">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </section>
    </main>
  );
}
