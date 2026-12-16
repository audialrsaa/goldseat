// components/notifications/NotificationsPageContent.jsx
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

const THEMES = {
  admin: {
    title: "font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.04em] text-[#3A252D]",
    subtitle: "mt-1.5 text-sm text-[#3A252D]/60",
    refreshBtn:
      "border border-[#3A252D]/15 bg-white text-[#3A252D] hover:bg-[#FAE6E7]/60",
    primaryBtn:
      "bg-[#3A252D] text-[#F7EEED] hover:bg-[#50343F]",
    filterBar: "border border-[#3A252D]/10 bg-white shadow-[0_1px_3px_rgba(58,37,45,0.04)]",
    tabActive: "bg-[#3A252D] text-[#F7EEED] border border-[#3A252D]",
    tabInactive:
      "border border-transparent text-[#3A252D]/65 hover:bg-[#FAE6E7]/60 hover:text-[#3A252D]",
    select:
      "border border-[#3A252D]/15 bg-white text-[#3A252D] focus:border-[#C65C7F]",
    errorBox: "border border-rose-200 bg-rose-50 text-rose-800",
    errorBtn: "border border-rose-200 bg-white text-rose-700 hover:bg-rose-100",
    skelCard: "border border-[#3A252D]/10 bg-white",
    skelIcon: "bg-[#FAE6E7]",
    skelLine: "bg-[#FAE6E7]",
    skelLineSoft: "bg-[#FAE6E7]/70",
    skelLineFaint: "bg-[#FAE6E7]/50",
    emptyBox: "border border-dashed border-[#3A252D]/15 bg-white",
    emptyIcon: "border border-[#F191AC]/40 bg-[#FAE6E7] text-[#C65C7F]",
    emptyTitle: "text-[#3A252D]",
    emptyDesc: "text-[#3A252D]/60",
    itemRead:
      "border-[#3A252D]/10 bg-white hover:border-[#3A252D]/20 hover:bg-[#FDF7F7]",
    itemUnread:
      "border-[#F191AC]/60 bg-[#FAE6E7]/45 hover:border-[#C65C7F]/60 hover:bg-[#FAE6E7]/70",
    titleRead: "font-medium text-[#3A252D]/80",
    titleUnread: "font-semibold text-[#3A252D]",
    statusRead: "bg-[#F7EEED] text-[#3A252D]/60",
    statusUnread: "bg-[#3A252D] text-[#F7EEED]",
    message: "text-[#3A252D]/75",
    meta: "text-[#3A252D]/55",
    metaMono: "text-[#9B4963]",
    markBtn:
      "border border-[#F191AC]/50 bg-white text-[#9B4963] hover:bg-[#FAE6E7]",
    deleteBtn:
      "border border-[#3A252D]/12 bg-white text-[#3A252D]/55 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700",
    pagerBox: "border border-[#3A252D]/10 bg-white text-[#3A252D]/65",
    pagerBtn:
      "border border-[#3A252D]/12 bg-white text-[#3A252D] hover:bg-[#FAE6E7]/60",
  },
  light: {
    title: "text-xl font-bold text-[#1F1A1C]",
    subtitle: "mt-0.5 text-sm text-[#8C8388]",
    refreshBtn:
      "border border-[#EFEAEB] bg-white text-[#1F1A1C] hover:border-[#F4BBC9] hover:bg-[#FDF7F9]",
    primaryBtn: "bg-[#C2607A] text-white hover:bg-[#A94F68]",
    filterBar: "border border-[#EFEAEB] bg-white",
    tabActive: "bg-[#FDF0F4] text-[#C2607A] border border-[#F4BBC9]/60",
    tabInactive:
      "border border-transparent text-[#8C8388] hover:bg-[#F3F4F6] hover:text-[#1F1A1C]",
    select:
      "border border-[#EFEAEB] bg-white text-[#1F1A1C] focus:border-[#F191AC]",
    errorBox: "border border-rose-200 bg-rose-50 text-rose-600",
    errorBtn: "border border-rose-200 hover:bg-rose-100",
    skelCard: "border border-[#EFEAEB] bg-white",
    skelIcon: "bg-[#F3F4F6]",
    skelLine: "bg-[#F3F4F6]",
    skelLineSoft: "bg-[#F3F4F6]",
    skelLineFaint: "bg-[#F3F4F6]",
    emptyBox: "border border-dashed border-[#EFEAEB] bg-white",
    emptyIcon: "bg-[#FDF0F4] text-[#C2607A]",
    emptyTitle: "text-[#1F1A1C]",
    emptyDesc: "text-[#8C8388]",
    itemRead: "border-[#EFEAEB] bg-white hover:border-[#F4BBC9]",
    itemUnread: "border-[#F4BBC9] bg-[#FDF7F9] hover:border-[#F191AC]",
    titleRead: "font-medium text-[#6B6468]",
    titleUnread: "font-semibold text-[#1F1A1C]",
    statusRead: "bg-[#F3F4F6] text-[#8C8388]",
    statusUnread: "bg-[#FDF0F4] text-[#C2607A]",
    message: "text-[#6B6468]",
    meta: "text-[#A1A1AA]",
    metaMono: "text-[#8C8388]",
    markBtn:
      "border border-[#F4BBC9] bg-white text-[#C2607A] hover:bg-[#FDF0F4]",
    deleteBtn:
      "border border-[#EFEAEB] text-[#8C8388] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-500",
    pagerBox: "border border-[#EFEAEB] bg-white text-[#8C8388]",
    pagerBtn:
      "border border-[#EFEAEB] text-[#1F1A1C] hover:bg-[#F3F4F6]",
  },
};

// Portal user: ikon & chip tipe dibuat monokrom pink agar tidak bergantung warna badgeClass.
const LIGHT_ICON_CLASS = "border-[#F4BBC9]/50 bg-[#FDF0F4] text-[#C2607A]";
const LIGHT_CHIP_CLASS = "border-[#EFEAEB] bg-[#FAFAFA] text-[#8C8388]";

const ADMIN_TYPE_BADGES = {
  new_event: "border-[#F191AC]/45 bg-[#FAE6E7] text-[#9B4963]",
  payment_success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  ticket_issued: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]",
  event_reminder: "border-amber-200 bg-amber-50 text-amber-800",
  event_cancelled: "border-rose-200 bg-rose-50 text-rose-800",
  event_updated: "border-sky-200 bg-sky-50 text-sky-800",
};

export default function NotificationsPageContent() {
  const { user } = useAuth();
  const router = useRouter();

  const isLight = user?.role === "user";
  const t = THEMES[isLight ? "light" : "admin"];
  const Heading = isLight ? "h2" : "h1";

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
    const currentTab = FILTER_TABS.find((tab) => tab.id === activeTab);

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
    <main
      className={`mx-auto w-full px-4 py-6 sm:px-6 md:px-8 ${
        isLight ? "max-w-6xl" : "max-w-5xl"
      }`}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <Heading className={t.title}>Pusat Notifikasi</Heading>
          <p className={t.subtitle}>
            Pantau update konser, status pembayaran, tiket terbit, dan pengingat acara.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadList}
            disabled={loading}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition disabled:opacity-50 ${t.refreshBtn}`}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Muat ulang</span>
          </button>

          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={markingAll || unreadCount === 0}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${t.primaryBtn}`}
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

      <div
        className={`mt-6 flex flex-col justify-between gap-3 rounded-2xl p-3 sm:flex-row sm:items-center ${t.filterBar}`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                  active ? t.tabActive : t.tabInactive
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
          className={`rounded-xl px-3 py-2 text-xs outline-none ${t.select}`}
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
          className={`mt-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm ${t.errorBox}`}
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle size={17} className="shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadList}
            className={`shrink-0 rounded-lg px-3 py-1 text-xs font-medium ${t.errorBtn}`}
          >
            Coba lagi
          </button>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {loading &&
          [0, 1, 2, 3].map((idx) => (
            <div key={idx} className={`flex gap-4 rounded-2xl p-4 ${t.skelCard}`}>
              <div
                className={`h-10 w-10 shrink-0 animate-pulse rounded-xl ${t.skelIcon}`}
              />
              <div className="flex-1 space-y-2.5">
                <div className={`h-4 w-1/3 animate-pulse rounded ${t.skelLine}`} />
                <div
                  className={`h-3 w-5/6 animate-pulse rounded ${t.skelLineSoft}`}
                />
                <div
                  className={`h-3 w-1/4 animate-pulse rounded ${t.skelLineFaint}`}
                />
              </div>
            </div>
          ))}

        {!loading && !error && notifications.length === 0 && (
          <div
            className={`flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center ${t.emptyBox}`}
          >
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl ${t.emptyIcon}`}
            >
              <Bell size={24} />
            </div>
            <h2 className={`mt-4 text-base font-semibold ${t.emptyTitle}`}>
              Tidak ada notifikasi
            </h2>
            <p className={`mt-1 max-w-sm text-xs leading-relaxed ${t.emptyDesc}`}>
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
            const adminBadge =
              ADMIN_TYPE_BADGES[item.type] || ADMIN_TYPE_BADGES.event_updated;
            const iconClass = isLight ? LIGHT_ICON_CLASS : adminBadge;
            const chipClass = isLight ? LIGHT_CHIP_CLASS : adminBadge;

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
                  item.is_read ? t.itemRead : t.itemUnread
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconClass}`}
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
                          item.is_read ? t.titleRead : t.titleUnread
                        }`}
                      >
                        {item.title}
                      </h3>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${chipClass}`}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          item.is_read ? t.statusRead : t.statusUnread
                        }`}
                      >
                        {item.is_read ? "Sudah dibaca" : "Belum dibaca"}
                      </span>
                    </div>

                    <p className={`mt-1.5 text-sm leading-relaxed ${t.message}`}>
                      {item.message}
                    </p>

                    <div
                      className={`mt-2.5 flex flex-wrap items-center gap-3 text-xs ${t.meta}`}
                    >
                      <span>{formatNotificationTime(item.created_at)}</span>
                      {item.data?.order_number && (
                        <span className={`font-mono text-[11px] ${t.metaMono}`}>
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
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${t.markBtn}`}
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
                    className={`inline-flex items-center justify-center rounded-xl p-2 transition disabled:opacity-50 ${t.deleteBtn}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
      </div>

      {!loading && pagination.total_pages > 1 && (
        <div
          className={`mt-6 flex items-center justify-between rounded-2xl px-4 py-3 text-xs ${t.pagerBox}`}
        >
          <span>
            Halaman {pagination.page} dari {pagination.total_pages} (Total{" "}
            {pagination.total} notifikasi)
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition disabled:opacity-40 ${t.pagerBtn}`}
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
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition disabled:opacity-40 ${t.pagerBtn}`}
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