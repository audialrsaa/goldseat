"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Eye,
  Filter,
  Package,
  Receipt,
  RefreshCw,
  Search,
  Ticket,
  UserRound,
  X,
  XCircle,
} from "lucide-react";

import { getToken } from "@/lib/api";
import {
  AdminAlert,
  AdminModal,
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api"
).replace(/\/+$/, "");

const ORDERS_ENDPOINT = /\/api$/i.test(API_BASE)
  ? `${API_BASE}/orders`
  : `${API_BASE}/api/orders`;

const PAGE_SIZE = 8;

async function apiRequest(url, options = {}) {
  const token = getToken();

  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    cache: "no-store",
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.msg ||
        result.message ||
        `Request gagal (${response.status}). Periksa autentikasi dan endpoint API.`
    );
  }

  return result;
}

function formatCurrency(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function humanize(value) {
  if (!value) return "-";
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getOrderStatus(order) {
  return String(order?.status || "pending").toLowerCase();
}

function getPaymentStatus(order) {
  const status =
    order?.payment_status ||
    order?.payment?.status ||
    order?.payment?.payment_status;

  if (status) return String(status).toLowerCase();

  const orderStatus = getOrderStatus(order);
  if (
    ["paid", "expired", "cancelled", "refunded", "partially_refunded"].includes(
      orderStatus
    )
  ) {
    return orderStatus;
  }
  return "pending";
}

function getCustomer(order) {
  return (
    order?.customer?.name ||
    order?.customer_name ||
    order?.user?.name ||
    order?.user?.full_name ||
    order?.user?.email ||
    (order?.user_id ? `User #${order.user_id}` : "-")
  );
}

function getEventName(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const names = [
    order?.event?.name,
    order?.event?.title,
    order?.event_name,
    order?.event_title,
    ...items.map(
      (item) =>
        item?.event_name ||
        item?.event?.name ||
        item?.ticket_category?.event?.name ||
        item?.ticket_category?.event?.title
    ),
  ].filter(Boolean);

  return [...new Set(names)].join(", ") || "-";
}

function getOrderItems(order) {
  if (Array.isArray(order?.items)) return order.items;
  if (Array.isArray(order?.order_items)) return order.order_items;
  return [];
}

function StatusBadge({ status }) {
  const normalized = String(status || "pending").toLowerCase();

  const styles = {
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    paid: "border-emerald-200 bg-emerald-50 text-emerald-800",
    expired: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
    cancelled: "border-rose-200 bg-rose-50 text-rose-800",
    refunded: "border-[#F191AC]/50 bg-[#FAE6E7] text-[#9B4963]",
    partially_refunded: "border-[#F191AC]/50 bg-[#FAE6E7] text-[#9B4963]",
    failed: "border-rose-200 bg-rose-50 text-rose-800",
    unpaid: "border-amber-200 bg-amber-50 text-amber-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  };

  const icons = {
    pending: Clock3,
    paid: CheckCircle2,
    expired: AlertCircle,
    cancelled: XCircle,
    refunded: RefreshCw,
    partially_refunded: RefreshCw,
    failed: XCircle,
    unpaid: Clock3,
    success: CheckCircle2,
  };

  const Icon = icons[normalized] || AlertCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        styles[normalized] || "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70"
      }`}
    >
      <Icon size={12} />
      {humanize(normalized)}
    </span>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[#3A252D]/8 py-2.5 last:border-0">
      <span className="text-xs font-medium text-[#3A252D]/60">{label}</span>
      <span className="max-w-[65%] break-words text-right text-sm font-semibold text-[#3A252D]">
        {value ?? "-"}
      </span>
    </div>
  );
}

function OrderDetailModal({ order, onClose }) {
  if (!order) return null;

  const items = getOrderItems(order);
  const payment = order.payment || {};

  const subtotal =
    Number(order.subtotal) ||
    items.reduce(
      (sum, item) =>
        sum +
        (Number(item.price ?? item.unit_price) || 0) *
          (Number(item.qty ?? item.quantity) || 0),
      0
    );

  const discount = Number(order.discount_amount) || 0;
  const total = Number(order.total ?? order.total_amount) || 0;

  return (
    <AdminModal
      open={Boolean(order)}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={`Order #${order.order_number || order.id}`}
      subtitle="Detail transaksi, metode pembayaran, dan rincian tiket."
      footer={
        <button type="button" onClick={onClose} className={adminClasses.btnSecondary}>
          Tutup
        </button>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] px-4 py-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#3A252D]/55">
              Order Status
            </p>
            <div className="mt-1.5">
              <StatusBadge status={getOrderStatus(order)} />
            </div>
          </div>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#3A252D]/55">
              Payment Status
            </p>
            <div className="mt-1.5">
              <StatusBadge status={getPaymentStatus(order)} />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#3A252D]">
              <UserRound size={15} className="text-[#C65C7F]" />
              Customer & Event
            </div>
            <DetailRow label="Customer" value={getCustomer(order)} />
            <DetailRow label="Customer ID" value={order.user_id ?? "-"} />
            <DetailRow label="Event" value={getEventName(order)} />
            <DetailRow label="Channel" value={humanize(order.channel || "-")} />
          </section>

          <section className="rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#3A252D]">
              <CreditCard size={15} className="text-[#C65C7F]" />
              Payment
            </div>
            <DetailRow
              label="Method"
              value={
                payment.payment_method ||
                payment.method ||
                order.payment_method ||
                "-"
              }
            />
            <DetailRow
              label="Status"
              value={humanize(getPaymentStatus(order))}
            />
            <DetailRow
              label="Reference"
              value={
                payment.reference ||
                payment.transaction_id ||
                payment.order_id ||
                "-"
              }
            />
            <DetailRow
              label="Paid At"
              value={formatDate(payment.paid_at || order.paid_at)}
            />
          </section>
        </div>

        <section className="overflow-hidden rounded-xl border border-[#3A252D]/10 bg-white">
          <div className="flex items-center gap-2 border-b border-[#3A252D]/10 bg-[#FAE6E7]/45 px-4 py-3">
            <Ticket size={15} className="text-[#C65C7F]" />
            <h3 className="text-sm font-semibold text-[#3A252D]">Ticket Details</h3>
          </div>

          {items.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-[#3A252D]/10 bg-[#FDF7F7] text-[11px] uppercase tracking-wider text-[#3A252D]/55">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ticket</th>
                    <th className="px-4 py-3 text-center font-semibold">Qty</th>
                    <th className="px-4 py-3 text-right font-semibold">Price</th>
                    <th className="px-4 py-3 text-right font-semibold">Subtotal</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item, index) => {
                    const price = Number(item.price ?? item.unit_price) || 0;
                    const qty = Number(item.qty ?? item.quantity) || 0;

                    return (
                      <tr key={item.id ?? index} className={adminClasses.tableRow}>
                        <td className="px-4 py-3 font-medium text-[#3A252D]">
                          {item.ticket_category?.name ||
                            item.ticket_name ||
                            item.category_name ||
                            item.name ||
                            `Ticket Category #${item.ticket_category_id ?? "-"}`}
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-[#3A252D]/80">
                          {qty}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#3A252D]/80">
                          {formatCurrency(price)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-[#3A252D]">
                          {formatCurrency(price * qty)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-4 py-8 text-center text-sm text-[#3A252D]/55">
              Belum ada item tiket pada order ini.
            </div>
          )}

          <div className="border-t border-[#3A252D]/10 bg-[#FDF7F7] px-4 py-3.5 sm:px-5">
            <DetailRow label="Subtotal" value={formatCurrency(subtotal)} />
            <DetailRow label="Discount" value={`-${formatCurrency(discount)}`} />

            <div className="flex items-center justify-between gap-4 pt-3">
              <span className="text-sm font-semibold text-[#3A252D]">Total</span>
              <span className="font-display text-xl font-semibold text-[#C65C7F] tabular-nums">
                {formatCurrency(total)}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#3A252D]">
            <CalendarDays size={15} className="text-[#C65C7F]" />
            Timeline
          </div>
          <DetailRow label="Created At" value={formatDate(order.created_at)} />
          <DetailRow label="Expired At" value={formatDate(order.expired_at)} />
          <DetailRow
            label="Paid At"
            value={formatDate(payment.paid_at || order.paid_at)}
          />
          {order.notes && <DetailRow label="Notes" value={order.notes} />}
        </section>
      </div>
    </AdminModal>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const result = await apiRequest(ORDERS_ENDPOINT);
      const data = Array.isArray(result)
        ? result
        : Array.isArray(result.data)
          ? result.data
          : Array.isArray(result.orders)
            ? result.orders
            : [];
      setOrders(data);
    } catch (err) {
      setError(err.message || "Gagal mengambil data order.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const stats = useMemo(() => {
    return {
      total: orders.length,
      pending: orders.filter((order) => getOrderStatus(order) === "pending").length,
      paid: orders.filter((order) => getOrderStatus(order) === "paid").length,
      cancelled: orders.filter((order) =>
        ["cancelled", "expired", "refunded", "partially_refunded"].includes(
          getOrderStatus(order)
        )
      ).length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    const now = new Date();

    return orders.filter((order) => {
      const status = getOrderStatus(order);
      if (statusFilter !== "all" && status !== statusFilter) return false;

      if (dateFilter !== "all") {
        const created = order.created_at ? new Date(order.created_at) : null;
        if (!created || Number.isNaN(created.getTime())) return false;

        if (dateFilter === "today") {
          if (created.toDateString() !== now.toDateString()) return false;
        } else if (dateFilter === "7days") {
          const start = new Date(now);
          start.setDate(now.getDate() - 7);
          if (created < start || created > now) return false;
        } else if (dateFilter === "30days") {
          const start = new Date(now);
          start.setDate(now.getDate() - 30);
          if (created < start || created > now) return false;
        }
      }

      const searchable = [
        order.id,
        order.order_number,
        getCustomer(order),
        getEventName(order),
        order.user_id,
        order.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return !query || searchable.includes(query);
    });
  }, [orders, search, statusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleOrders = filteredOrders.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, dateFilter]);

  async function openOrder(order) {
    setSelectedOrder(order);
    if (!order.id) return;

    try {
      const result = await apiRequest(`${ORDERS_ENDPOINT}/${order.id}`);
      const detail = result.data || result.order || result;
      if (detail && typeof detail === "object") {
        setSelectedOrder((current) =>
          current?.id === order.id ? { ...current, ...detail } : current
        );
      }
    } catch {
      // Modal tetap menampilkan data yang sudah ada.
    }
  }

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Transactions"
        title="Monitoring Orders"
        description="Pantau seluruh transaksi pemesanan tiket dan status pembayarannya secara real-time."
        actions={
          <button
            type="button"
            onClick={() => fetchOrders(true)}
            disabled={refreshing || loading}
            className={adminClasses.btnPrimary}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            <span>{refreshing ? "Memuat..." : "Refresh Data"}</span>
          </button>
        }
      />

      {/* STAT CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          icon={Receipt}
          label="Total Orders"
          value={stats.total}
          tone="dark"
          loading={loading}
        />
        <AdminStatCard
          icon={Clock3}
          label="Pending"
          value={stats.pending}
          tone="warning"
          loading={loading}
        />
        <AdminStatCard
          icon={CheckCircle2}
          label="Paid"
          value={stats.paid}
          tone="success"
          loading={loading}
        />
        <AdminStatCard
          icon={XCircle}
          label="Cancelled / Expired / Refunded"
          value={stats.cancelled}
          tone="danger"
          loading={loading}
        />
      </section>

      {/* FILTER */}
      <section className={`${adminClasses.card} p-4 sm:p-5`}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#3A252D]/60">
              <Filter size={14} className="text-[#C65C7F]" />
              <span>Filter & Pencarian</span>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-72">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari order, customer, event..."
                  className={`${adminClasses.input} pl-10 pr-9`}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#3A252D]/45 hover:text-[#3A252D]"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <select
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
                className={adminClasses.select}
              >
                <option value="all">Semua tanggal</option>
                <option value="today">Hari ini</option>
                <option value="7days">7 hari terakhir</option>
                <option value="30days">30 hari terakhir</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: "Semua", value: "all" },
              { label: "Pending", value: "pending" },
              { label: "Paid", value: "paid" },
              { label: "Expired", value: "expired" },
              { label: "Cancelled", value: "cancelled" },
              { label: "Refunded", value: "refunded" },
              { label: "Partially Refunded", value: "partially_refunded" },
            ].map((item) => (
              <button
                type="button"
                key={item.value}
                onClick={() => setStatusFilter(item.value)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  statusFilter === item.value
                    ? "border-[#3A252D] bg-[#3A252D] text-[#F7EEED]"
                    : "border-[#3A252D]/12 bg-[#FDF7F7] text-[#3A252D]/70 hover:border-[#C65C7F]/40 hover:bg-[#FAE6E7]/60 hover:text-[#3A252D]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <AdminAlert
          type="error"
          title="Gagal memuat data order"
          action={
            <button
              type="button"
              onClick={() => fetchOrders()}
              className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Coba lagi
            </button>
          }
        >
          {error}
        </AdminAlert>
      )}

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="flex flex-col gap-2 border-b border-[#3A252D]/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#3A252D]">
              Daftar Order
            </h2>
            <p className="mt-0.5 text-xs text-[#3A252D]/55">
              Klik detail untuk melihat rincian tiket dan pembayaran.
            </p>
          </div>
          <span className="font-mono text-xs font-medium text-[#3A252D]/60">
            {filteredOrders.length} order ditemukan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">Order ID</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Event</th>
                <th className="px-5 py-3.5 text-right">Total</th>
                <th className="px-5 py-3.5">Payment Status</th>
                <th className="px-5 py-3.5">Order Status</th>
                <th className="px-5 py-3.5">Created At</th>
                <th className="px-5 py-3.5 text-center">Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index} className={adminClasses.tableRow}>
                    <td colSpan={8} className="px-5 py-4">
                      <div className="h-5 animate-pulse rounded-lg bg-[#FAE6E7]/70" />
                    </td>
                  </tr>
                ))
              ) : visibleOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
                      <Package size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#3A252D]">
                      Tidak ada order ditemukan
                    </p>
                    <p className="mt-1 text-xs text-[#3A252D]/55">
                      Coba ubah kata pencarian atau filter status.
                    </p>
                  </td>
                </tr>
              ) : (
                visibleOrders.map((order) => {
                  const customer = getCustomer(order);
                  const items = getOrderItems(order);

                  return (
                    <tr key={order.id} className={adminClasses.tableRow}>
                      <td className="px-5 py-4">
                        <div className="font-mono text-xs font-semibold text-[#9B4963]">
                          #{order.order_number || order.id}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#3A252D]/45">
                          ID: {order.id}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FAE6E7] text-xs font-bold text-[#9B4963]">
                            {String(customer).charAt(0).toUpperCase()}
                          </div>
                          <div className="max-w-[165px]">
                            <p className="truncate text-sm font-semibold text-[#3A252D]">
                              {customer}
                            </p>
                            {order.customer?.email && (
                              <p className="mt-0.5 truncate text-[11px] text-[#3A252D]/55">
                                {order.customer.email}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="max-w-[190px] truncate text-sm font-medium text-[#3A252D]">
                          {getEventName(order)}
                        </div>
                        {items.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-[#3A252D]/55">
                            {items.length} jenis tiket
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <span className="whitespace-nowrap font-mono text-sm font-semibold text-[#3A252D] tabular-nums">
                          {formatCurrency(order.total ?? order.total_amount)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={getPaymentStatus(order)} />
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={getOrderStatus(order)} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="whitespace-nowrap font-mono text-xs text-[#3A252D]/65">
                          {formatDate(order.created_at)}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => openOrder(order)}
                          title="Lihat detail order"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3A252D]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#3A252D] transition hover:border-[#C65C7F]/50 hover:bg-[#FAE6E7]/60 hover:text-[#9B4963]"
                        >
                          <Eye size={13} />
                          <span>Detail</span>
                          <ArrowUpRight size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        {!loading && filteredOrders.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#3A252D]/60">
              Menampilkan{" "}
              <span className="font-semibold text-[#3A252D]">
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filteredOrders.length)}
              </span>{" "}
              dari <span className="font-semibold text-[#3A252D]">{filteredOrders.length}</span> order
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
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
                disabled={currentPage >= totalPages}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#3A252D]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      <OrderDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />
    </main>
  );
}
