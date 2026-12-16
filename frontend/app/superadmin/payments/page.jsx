"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
  XCircle,
} from "lucide-react";

import {
  AdminAlert,
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const ITEMS_PER_PAGE = 10;

const STATUS_OPTIONS = [
  { value: "all", label: "Semua Status" },
  { value: "pending", label: "Pending" },
  { value: "success", label: "Berhasil" },
  { value: "failed", label: "Gagal" },
  { value: "expired", label: "Kedaluwarsa" },
];

function formatRupiah(value) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function normalizeStatus(status) {
  const value = String(status ?? "").trim().toLowerCase();

  if (
    ["paid", "settlement", "capture", "success", "successful", "completed"].includes(
      value
    )
  ) {
    return "success";
  }

  if (
    ["cancel", "cancelled", "canceled", "deny", "failure", "failed", "rejected"].includes(
      value
    )
  ) {
    return "failed";
  }

  if (["expire", "expired"].includes(value)) return "expired";

  if (["pending", "waiting", "unpaid", "awaiting_payment"].includes(value)) {
    return "pending";
  }

  return value || "pending";
}

function getStatusInfo(status) {
  const normalized = normalizeStatus(status);

  const statuses = {
    success: {
      label: "Berhasil",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
      icon: CheckCircle2,
    },
    pending: {
      label: "Pending",
      className: "border-amber-200 bg-amber-50 text-amber-800",
      icon: Clock3,
    },
    failed: {
      label: "Gagal",
      className: "border-rose-200 bg-rose-50 text-rose-800",
      icon: XCircle,
    },
    expired: {
      label: "Kedaluwarsa",
      className: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
      icon: AlertCircle,
    },
  };

  return (
    statuses[normalized] || {
      label: normalized,
      className: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
      icon: AlertCircle,
    }
  );
}

function getPaymentId(payment) {
  return payment?.id ?? payment?.payment_id ?? "-";
}

function getOrderNumber(payment) {
  return payment?.order_number ?? payment?.order?.order_number ?? payment?.order_id ?? "-";
}

function getAmount(payment) {
  return payment?.amount ?? payment?.order?.total ?? payment?.total ?? 0;
}

function getPaymentMethod(payment) {
  return payment?.payment_method ?? payment?.method ?? payment?.provider ?? "-";
}

function getPaymentDate(payment) {
  return (
    payment?.paid_at ??
    payment?.created_at ??
    payment?.createdAt ??
    payment?.updated_at ??
    null
  );
}

function getCustomerName(payment) {
  return (
    payment?.user?.name ??
    payment?.user?.full_name ??
    payment?.user?.nama ??
    payment?.customer_name ??
    payment?.customer?.name ??
    payment?.order?.user?.name ??
    payment?.order?.user?.full_name ??
    "-"
  );
}

function getPaymentStatus(payment) {
  return normalizeStatus(
    payment?.status ?? payment?.transaction_status ?? payment?.payment_status
  );
}

function extractPayments(payload) {
  if (Array.isArray(payload)) return payload;

  const candidates = [
    payload?.data?.payments,
    payload?.data?.items,
    payload?.data?.results,
    payload?.payments,
    payload?.items,
    payload?.results,
    payload?.data,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }

  return [];
}

function StatusBadge({ status }) {
  const info = getStatusInfo(status);
  const Icon = info.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${info.className}`}
    >
      <Icon size={12} />
      {info.label}
    </span>
  );
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const fetchPayments = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("smencore_token") : null;

      const headers = { Accept: "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(`${API_BASE_URL}/payments`, {
        method: "GET",
        headers,
        cache: "no-store",
      });

      const contentType = response.headers.get("content-type") || "";
      let payload = null;

      if (contentType.includes("application/json")) {
        payload = await response.json();
      } else {
        const text = await response.text();
        if (!response.ok) {
          throw new Error(text || `Gagal mengambil pembayaran (${response.status}).`);
        }
        throw new Error("Respons API bukan JSON. Periksa endpoint Flask.");
      }

      if (!response.ok) {
        throw new Error(
          payload?.message ||
            payload?.error ||
            `Gagal mengambil pembayaran (${response.status}).`
        );
      }

      if (payload?.status === "error" || payload?.success === false) {
        throw new Error(
          payload?.message || payload?.error || "Gagal mengambil data pembayaran."
        );
      }

      setPayments(extractPayments(payload));
      setPage(1);
    } catch (err) {
      setError(err?.message || "Tidak dapat terhubung ke server Flask.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const filteredPayments = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return payments.filter((payment) => {
      const status = getPaymentStatus(payment);
      const matchesStatus = statusFilter === "all" || status === statusFilter;

      const searchableText = [
        getPaymentId(payment),
        getOrderNumber(payment),
        getCustomerName(payment),
        getPaymentMethod(payment),
        status,
        payment?.transaction_id ?? "",
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = !keyword || searchableText.includes(keyword);
      return matchesStatus && matchesSearch;
    });
  }, [payments, search, statusFilter]);

  const stats = useMemo(() => {
    const successful = payments.filter((p) => getPaymentStatus(p) === "success");
    const pending = payments.filter((p) => getPaymentStatus(p) === "pending");
    const failed = payments.filter((p) =>
      ["failed", "expired"].includes(getPaymentStatus(p))
    );
    const revenue = successful.reduce(
      (sum, payment) => sum + (Number(getAmount(payment)) || 0),
      0
    );

    return {
      total: payments.length,
      successful: successful.length,
      pending: pending.length,
      failed: failed.length,
      revenue,
    };
  }, [payments]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / ITEMS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paginatedPayments = filteredPayments.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Payment Gateway"
        title="Manajemen Pembayaran"
        description="Pantau transaksi pembayaran Midtrans, status settlement, dan arus kas masuk."
        actions={
          <button
            type="button"
            onClick={() => fetchPayments(true)}
            disabled={refreshing || loading}
            className={adminClasses.btnPrimary}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            <span>{refreshing ? "Memuat..." : "Refresh Data"}</span>
          </button>
        }
      />

      {error && (
        <AdminAlert
          type="error"
          title="Gagal memuat pembayaran"
          action={
            <button
              type="button"
              onClick={() => fetchPayments(true)}
              disabled={refreshing}
              className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          }
        >
          {error}
        </AdminAlert>
      )}

      {/* STATS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <AdminStatCard
          label="Total Transaksi"
          value={stats.total.toLocaleString("id-ID")}
          sub="Seluruh pembayaran"
          icon={Receipt}
          tone="dark"
          loading={loading}
        />
        <AdminStatCard
          label="Berhasil"
          value={stats.successful.toLocaleString("id-ID")}
          sub="Settlement / paid"
          icon={CheckCircle2}
          tone="success"
          loading={loading}
        />
        <AdminStatCard
          label="Pending"
          value={stats.pending.toLocaleString("id-ID")}
          sub="Menunggu bayar"
          icon={Clock3}
          tone="warning"
          loading={loading}
        />
        <AdminStatCard
          label="Gagal / Expired"
          value={stats.failed.toLocaleString("id-ID")}
          sub="Dibatalkan / kedaluwarsa"
          icon={XCircle}
          tone="danger"
          loading={loading}
        />
        <AdminStatCard
          label="Nominal Berhasil"
          value={formatRupiah(stats.revenue)}
          sub="Akumulasi berhasil"
          icon={Wallet}
          tone="rose"
          loading={loading}
        />
      </section>

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="flex flex-col gap-4 border-b border-[#3A252D]/10 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Data Pembayaran
            </h2>
            <p className="mt-0.5 text-xs text-[#3A252D]/55">
              Daftar transaksi yang tercatat di sistem ({filteredPayments.length} transaksi).
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row lg:w-auto">
            <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Cari ID, order, pelanggan..."
                className={`${adminClasses.input} pl-10`}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className={adminClasses.select}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">ID Pembayaran</th>
                <th className="px-5 py-3.5">Order</th>
                <th className="px-5 py-3.5">Pelanggan</th>
                <th className="px-5 py-3.5">Metode</th>
                <th className="px-5 py-3.5">Tanggal</th>
                <th className="px-5 py-3.5 text-right">Nominal</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center">
                    <RefreshCw
                      size={22}
                      className="mx-auto animate-spin text-[#C65C7F]"
                    />
                    <p className="mt-3 text-sm text-[#3A252D]/60">
                      Memuat data pembayaran...
                    </p>
                  </td>
                </tr>
              ) : paginatedPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
                      <CreditCard size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#3A252D]">
                      Tidak ada data pembayaran
                    </p>
                    <p className="mt-1 text-xs text-[#3A252D]/55">
                      {error
                        ? "Periksa koneksi API, lalu coba muat ulang."
                        : payments.length === 0
                          ? "Belum ada transaksi yang dikembalikan oleh API."
                          : "Coba ubah kata kunci pencarian atau filter status."}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedPayments.map((payment, index) => {
                  const paymentId = getPaymentId(payment);
                  const status = getPaymentStatus(payment);

                  return (
                    <tr
                      key={
                        payment?.id ??
                        payment?.payment_id ??
                        payment?.transaction_id ??
                        `${getOrderNumber(payment)}-${index}`
                      }
                      className={adminClasses.tableRow}
                    >
                      <td className="px-5 py-4">
                        <div className="font-mono text-xs font-semibold text-[#3A252D]">
                          #{paymentId}
                        </div>
                        {payment?.transaction_id && (
                          <div className="mt-0.5 max-w-[180px] truncate font-mono text-[11px] text-[#3A252D]/50">
                            {payment.transaction_id}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-mono text-xs font-semibold text-[#9B4963]">
                          {getOrderNumber(payment)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm font-medium text-[#3A252D]">
                        {getCustomerName(payment)}
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-2 text-sm text-[#3A252D]/80">
                          <CreditCard size={14} className="shrink-0 text-[#C65C7F]" />
                          <span className="capitalize">
                            {String(getPaymentMethod(payment)).replaceAll("_", " ")}
                          </span>
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-2 whitespace-nowrap font-mono text-xs text-[#3A252D]/65">
                          <CalendarDays size={13} className="shrink-0 text-[#3A252D]/40" />
                          {formatDate(getPaymentDate(payment))}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right font-mono text-sm font-semibold text-[#3A252D] tabular-nums">
                        {formatRupiah(getAmount(payment))}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={status} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="flex flex-col gap-3 border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#3A252D]/60">
            Menampilkan{" "}
            <span className="font-semibold text-[#3A252D]">
              {filteredPayments.length === 0
                ? 0
                : (currentPage - 1) * ITEMS_PER_PAGE + 1}
              –
              {Math.min(currentPage * ITEMS_PER_PAGE, filteredPayments.length)}
            </span>{" "}
            dari{" "}
            <span className="font-semibold text-[#3A252D]">
              {filteredPayments.length}
            </span>{" "}
            transaksi
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((previous) => Math.max(1, previous - 1))}
              disabled={currentPage <= 1 || loading}
              className="inline-flex items-center gap-1 rounded-lg border border-[#3A252D]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={14} />
              Sebelumnya
            </button>

            <span className="rounded-lg border border-[#F191AC]/50 bg-[#FAE6E7] px-3 py-1.5 font-mono text-xs font-semibold text-[#9B4963]">
              {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              onClick={() =>
                setPage((previous) => Math.min(totalPages, previous + 1))
              }
              disabled={currentPage >= totalPages || loading}
              className="inline-flex items-center gap-1 rounded-lg border border-[#3A252D]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
