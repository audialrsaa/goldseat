// components/notifications/NotificationBell.jsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  Check,
  CheckCheck,
  CreditCard,
  Info,
  Loader2,
  RefreshCw,
  Ticket,
} from "lucide-react";

import { useAuth } from "../../lib/auth-context";
import {
  NOTIFICATION_TYPE_META,
  fetchNotifications,
  fetchUnreadNotificationCount,
  formatNotificationTime,
  getNotificationsPagePath,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  resolveNotificationHref,
} from "../../lib/notification-api";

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
    triggerBase:
      "relative flex h-9 w-9 items-center justify-center rounded-xl border transition",
    triggerClosed:
      "border-[#3A252D]/12 bg-white text-[#3A252D]/75 hover:border-[#C65C7F]/40 hover:bg-[#FAE6E7]/60 hover:text-[#3A252D]",
    triggerOpen: "border-[#C65C7F] bg-[#FAE6E7] text-[#9B4963]",
    badge:
      "absolute -right-1.5 -top-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#3A252D] px-1 py-0.5 text-[10px] font-bold leading-none text-[#F7EEED] ring-2 ring-[#F7EEED]",
    panel:
      "border border-[#3A252D]/12 bg-white text-[#3A252D] shadow-2xl shadow-[#3A252D]/15",
    head: "border-b border-[#3A252D]/10 bg-[#FDF7F7]",
    title: "text-[#3A252D]",
    newChip: "bg-[#FAE6E7] text-[#9B4963] border border-[#F191AC]/40",
    refresh:
      "text-[#3A252D]/60 hover:bg-[#FAE6E7]/70 hover:text-[#3A252D]",
    markAll:
      "border border-[#3A252D]/12 bg-white text-[#3A252D] hover:border-[#C65C7F]/40 hover:bg-[#FAE6E7]/50 hover:text-[#9B4963]",
    divide: "divide-[#3A252D]/8",
    skelItem: "border-[#3A252D]/10 bg-[#FDF7F7]",
    skelBlock: "bg-[#FAE6E7]",
    skelBlockSoft: "bg-[#FAE6E7]/70",
    errorIcon: "text-rose-600",
    errorText: "text-rose-700",
    retry:
      "border-[#3A252D]/15 text-[#3A252D] hover:bg-[#FAE6E7]/50",
    emptyCircle: "border-[#3A252D]/10 bg-[#FAE6E7]/60 text-[#C65C7F]",
    emptyTitle: "text-[#3A252D]",
    emptyDesc: "text-[#3A252D]/60",
    itemRead: "bg-transparent hover:bg-[#F7EEED]/70",
    itemUnread: "bg-[#FAE6E7]/45 hover:bg-[#FAE6E7]/75",
    titleRead: "font-medium text-[#3A252D]/75",
    titleUnread: "font-semibold text-[#3A252D]",
    time: "text-[#3A252D]/50",
    message: "text-[#3A252D]/70",
    markRead: "text-[#9B4963] hover:bg-[#FAE6E7]",
    footer: "border-t border-[#3A252D]/10 bg-[#FDF7F7]",
    footerLink: "text-[#9B4963] hover:text-[#3A252D]",
  },
  light: {
    triggerBase:
      "relative flex h-9 w-9 items-center justify-center rounded-full transition",
    triggerClosed:
      "text-[#8C8388] hover:bg-[#F3F4F6] hover:text-[#1F1A1C]",
    triggerOpen: "bg-[#FDF0F4] text-[#C2607A]",
    badge:
      "absolute -right-0.5 -top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#C2607A] px-1 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white",
    panel:
      "border border-[#EFEAEB] bg-white text-[#1F1A1C] shadow-xl shadow-black/10",
    head: "border-b border-[#EFEAEB]",
    title: "text-[#1F1A1C]",
    newChip: "bg-[#FDF0F4] text-[#C2607A]",
    refresh: "text-[#8C8388] hover:bg-[#F3F4F6] hover:text-[#1F1A1C]",
    markAll:
      "border border-[#EFEAEB] text-[#6B6468] hover:border-[#F4BBC9] hover:text-[#C2607A]",
    divide: "divide-[#EFEAEB]",
    skelItem: "border-[#EFEAEB] bg-[#FAFAFA]",
    skelBlock: "bg-[#EFEAEB]",
    skelBlockSoft: "bg-[#EFEAEB]/70",
    errorIcon: "text-rose-500",
    errorText: "text-rose-500",
    retry: "border-[#EFEAEB] text-[#1F1A1C] hover:bg-[#F3F4F6]",
    emptyCircle: "border-[#EFEAEB] bg-[#FAFAFA] text-[#A1A1AA]",
    emptyTitle: "text-[#1F1A1C]",
    emptyDesc: "text-[#8C8388]",
    itemRead: "bg-transparent hover:bg-[#FAFAFA]",
    itemUnread: "bg-[#FDF7F9] hover:bg-[#FDF0F4]",
    titleRead: "font-medium text-[#6B6468]",
    titleUnread: "font-semibold text-[#1F1A1C]",
    time: "text-[#A1A1AA]",
    message: "text-[#8C8388]",
    markRead: "text-[#C2607A] hover:bg-[#FDF0F4]",
    footer: "border-t border-[#EFEAEB] bg-[#FAFAFA]",
    footerLink: "text-[#C2607A] hover:underline",
  },
};

// Tema light dipakai untuk portal user; admin/role lain memakai tema admin GoldSeat.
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

export default function NotificationBell({ notificationsHref, variant }) {
  const { user } = useAuth();
  const router = useRouter();
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const resolvedVariant = variant || (user?.role === "user" ? "light" : "admin");
  const isLight = resolvedVariant === "light";
  const t = THEMES[isLight ? "light" : "admin"];

  const targetPageHref =
    notificationsHref || getNotificationsPagePath(user?.role);

  const loadUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const count = await fetchUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      // Keep polling silent when unread count fails transiently
    }
  }, [user]);

  const loadDropdownNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchNotifications({ page: 1, perPage: 8 });
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      if (typeof data.unread_count === "number") {
        setUnreadCount(data.unread_count);
      }
    } catch (err) {
      setError(err?.message || "Gagal memuat notifikasi.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;

    const initialTimer = setTimeout(() => {
      loadUnreadCount();
    }, 0);

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadUnreadCount();
      }
    }, 30000);

    const handleFocus = () => {
      loadUnreadCount();
    };

    window.addEventListener("focus", handleFocus);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [user, loadUnreadCount]);

  useEffect(() => {
    if (!open) return undefined;

    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      loadDropdownNotifications();
    }
  };

  const handleMarkAsRead = async (notification, event) => {
    if (event) {
      event.stopPropagation();
    }
    if (!notification || notification.is_read || busyId === notification.id) {
      return;
    }

    setBusyId(notification.id);
    try {
      const result = await markNotificationAsRead(notification.id);
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item
        )
      );
      if (typeof result?.unread_count === "number") {
        setUnreadCount(result.unread_count);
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
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, is_read: true }))
      );
      setUnreadCount(0);
    } catch (err) {
      setError(err?.message || "Gagal menandai semua notifikasi.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (notification) => {
    if (!notification.is_read) {
      try {
        const result = await markNotificationAsRead(notification.id);
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notification.id ? { ...item, is_read: true } : item
          )
        );
        if (typeof result?.unread_count === "number") {
          setUnreadCount(result.unread_count);
        } else {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      } catch {
        // Proceed with navigation even if mark-read fails transiently
      }
    }

    setOpen(false);
    router.push(resolveNotificationHref(notification, user?.role));
  };

  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Buka notifikasi"
        aria-expanded={open}
        aria-haspopup="true"
        className={`${t.triggerBase} ${open ? t.triggerOpen : t.triggerClosed}`}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span data-testid="notification-unread-badge" className={t.badge}>
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Daftar Notifikasi"
          className={`absolute right-0 z-50 mt-2.5 w-[calc(100vw-2rem)] max-w-[390px] overflow-hidden rounded-2xl ${t.panel}`}
        >
          <div
            className={`flex items-center justify-between gap-2 px-4 py-3 ${t.head}`}
          >
            <div className="flex items-center gap-2">
              <span className={`text-sm font-semibold ${t.title}`}>
                Notifikasi
              </span>
              {unreadCount > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.newChip}`}
                >
                  {unreadCount} baru
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={loadDropdownNotifications}
                disabled={loading}
                aria-label="Muat ulang notifikasi"
                className={`rounded-lg p-1.5 transition disabled:opacity-50 ${t.refresh}`}
              >
                <RefreshCw
                  size={14}
                  className={loading ? "animate-spin" : ""}
                />
              </button>
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={markingAll || unreadCount === 0}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${t.markAll}`}
              >
                {markingAll ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <CheckCheck size={12} />
                )}
                <span>Tandai semua</span>
              </button>
            </div>
          </div>

          <div className={`max-h-[380px] overflow-y-auto divide-y ${t.divide}`}>
            {loading && (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className={`flex gap-3 rounded-xl border p-3 ${t.skelItem}`}
                  >
                    <div
                      className={`h-8 w-8 shrink-0 animate-pulse rounded-lg ${t.skelBlock}`}
                    />
                    <div className="flex-1 space-y-2">
                      <div
                        className={`h-3 w-2/3 animate-pulse rounded ${t.skelBlock}`}
                      />
                      <div
                        className={`h-2.5 w-full animate-pulse rounded ${t.skelBlockSoft}`}
                      />
                      <div
                        className={`h-2 w-1/3 animate-pulse rounded ${t.skelBlockSoft}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="flex flex-col items-center justify-center gap-2 px-5 py-8 text-center">
                <AlertCircle size={24} className={t.errorIcon} />
                <p className={`text-xs ${t.errorText}`}>{error}</p>
                <button
                  type="button"
                  onClick={loadDropdownNotifications}
                  className={`mt-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${t.retry}`}
                >
                  Coba lagi
                </button>
              </div>
            )}

            {!loading && !error && notifications.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-full border ${t.emptyCircle}`}
                >
                  <Bell size={18} />
                </div>
                <p className={`text-sm font-medium ${t.emptyTitle}`}>
                  Belum ada notifikasi
                </p>
                <p className={`text-xs ${t.emptyDesc}`}>
                  Pembaruan konser, pembayaran, dan tiket Anda akan muncul di sini.
                </p>
              </div>
            )}

            {!loading &&
              !error &&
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
                    onClick={() => handleItemClick(item)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleItemClick(item);
                      }
                    }}
                    className={`group flex cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition ${
                      item.is_read ? t.itemRead : t.itemUnread
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconClass}`}
                    >
                      <Icon size={15} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {!item.is_read && (
                            <span
                              aria-label="Belum dibaca"
                              className="h-2 w-2 shrink-0 rounded-full bg-[#F191AC]"
                            />
                          )}
                          <p
                            className={`truncate text-xs ${
                              item.is_read ? t.titleRead : t.titleUnread
                            }`}
                          >
                            {item.title}
                          </p>
                        </div>
                        <span className={`shrink-0 text-[10px] ${t.time}`}>
                          {formatNotificationTime(item.created_at)}
                        </span>
                      </div>

                      <p
                        className={`mt-1 line-clamp-2 text-xs leading-relaxed ${t.message}`}
                      >
                        {item.message}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${chipClass}`}
                        >
                          {meta.label}
                        </span>

                        {!item.is_read && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(item, e)}
                            disabled={busyId === item.id}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition disabled:opacity-50 ${t.markRead}`}
                          >
                            {busyId === item.id ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <Check size={11} />
                            )}
                            <span>Tandai dibaca</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className={`px-4 py-2.5 text-center ${t.footer}`}>
            <Link
              href={targetPageHref}
              onClick={() => setOpen(false)}
              className={`inline-block text-xs font-semibold transition ${t.footerLink}`}
            >
              Lihat semua notifikasi →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}