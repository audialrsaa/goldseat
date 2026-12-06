"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Info,
  Loader2,
  RefreshCw,
  Ticket,
  Trash2,
} from "lucide-react";

import { useAuth } from "../../lib/auth-context";
import {
  NOTIFICATION_TYPE_META,
  deleteNotification,
  fetchNotifications,
  formatNotificationTime,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  resolveNotificationHref,
} from "../../lib/notification-api";

const FILTER_TABS = [
  { id: "all", label: "Semua", isRead: null },
  { id: "unread", label: "Belum Dibaca", isRead: false },
  { id: "read", label: "Sudah Dibaca", isRead: true },
];

const TYPE_ICONS = {
  new_event: CalendarPlus,
  payment_success: CreditCard,
  ticket_issued: Ticket,
  event_reminder: CalendarClock,
  event_cancelled: CalendarX2,
  event_updated: Info,
};

export default function NotificationsPageContent() {
  const { user } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState("all");
  const [selectedType, setSelectedType] = useState("");
  const [page, setPage] = useState(1);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 12,
    total: 0,
    total_pages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadList = useCallback(async () => {
    if (!user) return;
    const currentTab = FILTER_TABS.find((t) => t.id === activeTab);

    setLoading(true);
    setError("");
    try {
      const data = await fetchNotifications({
        page,
        perPage: 12,
        isRead: currentTab ? currentTab.isRead : null,
        type: selectedType,
      });

      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unread_count || 0));
      setPagination(
        data.pagination || {
          page,
          per_page: 12,
          total: 0,
          total_pages: 0,
        }
      );
    } catch (err) {
      setError(err?.message || "Gagal memuat daftar notifikasi.");
    } finally {
      setLoading(false);
    }
  }, [user, activeTab, selectedType, page]);

  useEffect(() => {
    if (!user) return undefined;
    const timer = setTimeout(() => {
      loadList();
    }, 0);
    return () => clearTimeout(timer);
  }, [user, loadList]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setPage(1);
  };

  const handleTypeChange = (event) => {
    setSelectedType(event.target.value);
    setPage(1);
  };

  const handleMarkAsRead = async (notification, event) => {
    if (event) event.stopPropagation();
    if (!notification || notification.is_read || busyId === notification.id) {
      return;
    }

    setBusyId(notification.id);
    setError("");
    try {
      const res = await markNotificationAsRead(notification.id);
      setNotifications((prev) => {
        if (activeTab === "unread") {
          return prev.filter((item) => item.id !== notification.id);
        }
        return prev.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item
        );
      });
      if (typeof res?.unread_count === "number") {
        setUnreadCount(res.unread_count);
      } else {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      setError(err?.message || "Gagal menandai notifikasi.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (markingAll || unreadCount === 0) return;

    setMarkingAll(true);
    setError("");
    try {
      await markAllNotificationsAsRead();
      setUnreadCount(0);
      if (activeTab === "unread") {
        setNotifications([]);
      } else {
        setNotifications((prev) =>
          prev.map((item) => ({ ...item, is_read: true }))
        );
      }
    } catch (err) {
      setError(err?.message || "Gagal menandai semua notifikasi.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (notification, event) => {
    if (event) event.stopPropagation();
    if (!notification || busyId === notification.id) return;

    setBusyId(notification.id);
    setError("");
    try {
      const res = await deleteNotification(notification.id);
      setNotifications((prev) =>
        prev.filter((item) => item.id !== notification.id)
      );
      if (typeof res?.unread_count === "number") {
        setUnreadCount(res.unread_count);
      }
      setPagination((prev) => ({
        ...prev,
        total: Math.max(0, (prev.total || 0) - 1),
      }));
    } catch (err) {
      setError(err?.message || "Gagal menghapus notifikasi.");
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenNotification = async (notification) => {
    if (!notification.is_read) {
      try {
        await markNotificationAsRead(notification.id);
      } catch {
        // Navigate regardless of transient read update failure
      }
    }
    router.push(resolveNotificationHref(notification, user?.role));
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Pusat Notifikasi
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Pantau update konser, status pembayaran, tiket terbit, dan pengingat acara.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadList}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Muat ulang</span>
          </button>

          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={markingAll || unreadCount === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F191AC] px-4 py-2 text-xs font-semibold text-[#24151B] transition hover:bg-[#F6A6BB] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {markingAll ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <CheckCheck size={14} />
            )}
            <span>
              Tandai semua dibaca{unreadCount > 0 ? ` (${unreadCount})` : ""}
            </span>
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-[#F191AC]/20 text-[#F6A6BB] border border-[#F191AC]/35"
                    : "border border-transparent text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                {tab.label}
                {tab.id === "unread" && unreadCount > 0
                  ? ` (${unreadCount})`
                  : ""}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter tipe notifikasi"
          value={selectedType}
          onChange={handleTypeChange}
          className="rounded-xl border border-zinc-800 bg-[#0a0a0e] px-3 py-1.5 text-xs text-zinc-200 outline-none focus:border-[#F191AC]/50"
        >
          <option value="">Semua Tipe</option>
          {Object.entries(NOTIFICATION_TYPE_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle size={17} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadList}
            className="shrink-0 rounded-lg border border-rose-500/30 px-3 py-1 text-xs font-medium hover:bg-rose-500/20"
          >
            Coba lagi
          </button>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {loading &&
          [0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="flex gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4"
            >
              <div className="h-10 w-10 shrink-0 rounded-xl bg-zinc-800 animate-pulse" />
              <div className="flex-1 space-y-2.5">
                <div className="h-4 w-1/3 rounded bg-zinc-800 animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-zinc-800/70 animate-pulse" />
                <div className="h-3 w-1/4 rounded bg-zinc-800/50 animate-pulse" />
              </div>
            </div>
          ))}

        {!loading && !error && notifications.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950/50 px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-500">
              <Bell size={24} />
            </div>
            <h2 className="mt-4 text-base font-semibold text-zinc-200">
              Tidak ada notifikasi
            </h2>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-500">
              {activeTab === "unread"
                ? "Semua notifikasi Anda sudah dibaca."
                : "Belum ada aktivitas konser, pembayaran, atau tiket yang tercatat."}
            </p>
          </div>
        )}

        {!loading &&
          notifications.map((item) => {
            const meta =
              NOTIFICATION_TYPE_META[item.type] ||
              NOTIFICATION_TYPE_META.event_updated;
            const Icon = TYPE_ICONS[item.type] || Bell;

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenNotification(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleOpenNotification(item);
                  }
                }}
                className={`group flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border p-4 transition sm:flex-row sm:items-start ${
                  item.is_read
                    ? "border-zinc-800 bg-zinc-950/50 hover:border-zinc-700 hover:bg-zinc-900/50"
                    : "border-[#F191AC]/35 bg-[#F191AC]/[0.06] hover:border-[#F191AC]/55 hover:bg-[#F191AC]/[0.1]"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.badgeClass}`}
                  >
                    <Icon size={18} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.is_read && (
                        <span className="h-2 w-2 rounded-full bg-[#F191AC]" />
                      )}
                      <h3
                        className={`text-sm ${
                          item.is_read
                            ? "font-medium text-zinc-200"
                            : "font-semibold text-white"
                        }`}
                      >
                        {item.title}
                      </h3>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          item.is_read
                            ? "bg-zinc-800 text-zinc-400"
                            : "bg-[#F191AC]/20 text-[#F6A6BB]"
                        }`}
                      >
                        {item.is_read ? "Sudah dibaca" : "Belum dibaca"}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                      {item.message}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                      <span>{formatNotificationTime(item.created_at)}</span>
                      {item.data?.order_number && (
                        <span className="font-mono text-[11px] text-zinc-400">
                          Order: {item.data.order_number}
                        </span>
                      )}
                      {item.data?.event_date && (
                        <span>Tanggal: {item.data.event_date}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                  {!item.is_read && (
                    <button
                      type="button"
                      onClick={(e) => handleMarkAsRead(item, e)}
                      disabled={busyId === item.id}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F191AC]/35 bg-[#F191AC]/10 px-3 py-1.5 text-xs font-medium text-[#F6A6BB] transition hover:bg-[#F191AC]/20 disabled:opacity-50"
                    >
                      {busyId === item.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Check size={13} />
                      )}
                      <span>Tandai dibaca</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => handleDelete(item, e)}
                    disabled={busyId === item.id}
                    aria-label="Hapus notifikasi"
                    className="inline-flex items-center justify-center rounded-xl border border-zinc-800 p-2 text-zinc-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
      </div>

      {!loading && pagination.total_pages > 1 && (
        <div className="mt-6 flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/60 px-4 py-3 text-xs text-zinc-400">
          <span>
            Halaman {pagination.page} dari {pagination.total_pages} (Total{" "}
            {pagination.total} notifikasi)
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-3 py-1.5 text-zinc-300 transition hover:bg-zinc-900 disabled:opacity-40"
            >
              <ChevronLeft size={14} />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= pagination.total_pages}
              onClick={() =>
                setPage((p) => Math.min(pagination.total_pages, p + 1))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-3 py-1.5 text-zinc-300 transition hover:bg-zinc-900 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
