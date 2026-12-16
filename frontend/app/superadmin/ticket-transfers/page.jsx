"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, RefreshCw, Search } from "lucide-react";

import { getToken } from "../../../lib/api";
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
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-800",
  cancelled: "border-rose-200 bg-rose-50 text-rose-800",
  expired: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/65",
};

function parseDate(value) {
  if (!value) return null;
  const s = String(value);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const d = new Date(hasTz ? s : s.replace(" ", "T") + "Z");
  return isNaN(d) ? null : d;
}

const formatDateTime = (value) => {
  const d = parseDate(value);
  if (!d) return "-";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function timeLeft(value) {
  const d = parseDate(value);
  if (!d) return "-";
  const diff = d.getTime() - Date.now();
  if (diff <= 0) return "lewat batas";
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return h > 0 ? `${h}j ${m}m lagi` : `${m}m lagi`;
}

function effectiveStatus(t) {
  if (t.status === "pending") {
    const exp = parseDate(t.expires_at);
    if (exp && exp.getTime() < Date.now()) return "expired";
  }
  return t.status || "pending";
}

export default function TicketTransfersPage() {
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const initialFetchStarted = useRef(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = getToken();
      if (!token) {
        throw new Error(
          "Token tidak ditemukan. Silakan login sebagai Super Admin terlebih dahulu."
        );
      }

      const res = await fetch(`${API_URL}/ticket-transfers/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 401) {
        throw new Error(
          json.message || json.msg || "Sesi tidak valid. Silakan login ulang."
        );
      }
      if (!res.ok) {
        throw new Error(
          json.message || json.msg || `Gagal memuat data (HTTP ${res.status}).`
        );
      }
      if (!Array.isArray(json.data)) {
        throw new Error("Format data ticket transfer dari server tidak valid.");
      }

      setTransfers(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialFetchStarted.current) return;
    initialFetchStarted.current = true;
    fetchData();
  }, [fetchData]);

  const rows = useMemo(
    () => transfers.map((t) => ({ ...t, viewStatus: effectiveStatus(t) })),
    [transfers]
  );

  const stats = useMemo(() => {
    const count = (s) => rows.filter((t) => t.viewStatus === s).length;
    const done = count("accepted");
    const closed = done + count("cancelled") + count("expired");
    return {
      total: rows.length,
      pending: count("pending"),
      accepted: done,
      failed: count("cancelled") + count("expired"),
      successRate: closed ? Math.round((done / closed) * 100) : 0,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((t) => {
      if (statusFilter !== "all" && t.viewStatus !== statusFilter) return false;
      if (
        q &&
        !`${t.id} ${t.ticket_id} ${t.from_user_id} ${t.to_user_id ?? ""} ${
          t.to_email ?? ""
        }`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, search, statusFilter]);

  useEffect(() => setPage(1), [search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const expiringSoon = useMemo(() => {
    const limit = Date.now() + 6 * 3600000;
    return rows
      .filter((t) => {
        if (t.viewStatus !== "pending") return false;
        const exp = parseDate(t.expires_at);
        return exp && exp.getTime() <= limit;
      })
      .sort((a, b) => parseDate(a.expires_at) - parseDate(b.expires_at))
      .slice(0, 6);
  }, [rows]);

  const exportCsv = () => {
    const header = [
      "ID",
      "Ticket ID",
      "Dari User ID",
      "Email Penerima",
      "Ke User ID",
      "Status",
      "Kedaluwarsa",
      "Dibuat",
    ];
    const lines = filtered.map((t) =>
      [
        t.id,
        t.ticket_id,
        t.from_user_id,
        t.to_email || "",
        t.to_user_id ?? "",
        t.viewStatus,
        t.expires_at || "",
        t.created_at || "",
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
    a.download = "ticket-transfers.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Ownership Transfer"
        title="Ticket Transfers"
        description="Monitoring perpindahan kepemilikan tiket antar pengguna di SMEncore."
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
          label="Total Transfer"
          value={loading ? "…" : stats.total}
          sub="seluruh permintaan transfer"
          tone="dark"
        />
        <AdminStatCard
          label="Menunggu"
          value={loading ? "…" : stats.pending}
          sub={
            <span className="font-semibold text-amber-700">
              belum diterima penerima
            </span>
          }
          tone="warning"
        />
        <AdminStatCard
          label="Berhasil"
          value={loading ? "…" : stats.accepted}
          sub={
            <span className="font-semibold text-emerald-700">
              {stats.successRate}% dari transfer selesai
            </span>
          }
          tone="success"
        />
        <AdminStatCard
          label="Gagal"
          value={loading ? "…" : stats.failed}
          sub={
            <span className="font-semibold text-rose-700">
              dibatalkan atau kedaluwarsa
            </span>
          }
          tone="danger"
        />
      </section>

      {/* TABLE + SIDE PANEL */}
      <section className="grid gap-5 xl:grid-cols-3">
        <div className={`${adminClasses.card} overflow-hidden xl:col-span-2`}>
          <div className="flex flex-col gap-3 border-b border-[#3A252D]/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Riwayat Transfer
            </h2>

            <div className="flex flex-wrap gap-2">
              <div className="relative w-full sm:w-56">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari email, ID transfer..."
                  className={`${adminClasses.input} pl-9`}
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={adminClasses.select}
              >
                <option value="all">Semua Status</option>
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead>
                <tr className={adminClasses.tableHeaderRow}>
                  <th className="px-5 py-3.5">Transfer</th>
                  <th className="px-5 py-3.5">Pengirim</th>
                  <th className="px-5 py-3.5">Penerima</th>
                  <th className="px-5 py-3.5">Kedaluwarsa</th>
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
                      Belum ada transfer tiket
                    </td>
                  </tr>
                )}

                {!loading &&
                  paged.map((t) => (
                    <tr key={t.id} className={adminClasses.tableRow}>
                      <td className="px-5 py-4">
                        <div className="font-mono font-semibold text-[#3A252D]">
                          TRF-{t.id}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#3A252D]/55">
                          Tiket #{t.ticket_id}
                        </div>
                      </td>

                      <td className="px-5 py-4 font-mono text-xs font-medium text-[#3A252D]">
                        User #{t.from_user_id}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium text-[#3A252D]">{t.to_email}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#3A252D]/55">
                          {t.to_user_id ? `User #${t.to_user_id}` : "belum terdaftar"}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-mono text-xs text-[#3A252D]/70">
                          {formatDateTime(t.expires_at)}
                        </div>
                        {t.viewStatus === "pending" && (
                          <div className="mt-0.5 font-mono text-[11px] font-semibold text-amber-700">
                            {timeLeft(t.expires_at)}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                            STATUS_STYLES[t.viewStatus] || STATUS_STYLES.expired
                          }`}
                        >
                          {t.viewStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {!loading && filtered.length > 0 && (
            <div className="flex items-center justify-between border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5 text-xs text-[#3A252D]/60">
              <span>
                {filtered.length} transfer · halaman {page}/{totalPages}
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

        {/* SEGERA KEDALUWARSA */}
        <aside className={`${adminClasses.card} p-5`}>
          <div className="border-b border-[#3A252D]/8 pb-3.5">
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Segera Kedaluwarsa
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#3A252D]/55">
              pending · kurang dari 6 jam
            </p>
          </div>

          {expiringSoon.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-[#3A252D]/55">
              Tidak ada transfer mendesak
            </div>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {expiringSoon.map((t) => (
                <li
                  key={t.id}
                  className="rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] px-4 py-3"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-mono font-semibold text-[#3A252D]">
                      TRF-{t.id}
                    </span>
                    <span className="font-mono text-xs font-semibold text-amber-700">
                      {timeLeft(t.expires_at)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs text-[#3A252D]/60">
                    Tiket #{t.ticket_id} → {t.to_email}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </section>
    </main>
  );
}
