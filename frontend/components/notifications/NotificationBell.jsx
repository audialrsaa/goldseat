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

export default function NotificationBell({ notificationsHref }) {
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
        className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition ${
          open
            ? "border-[#F191AC]/60 bg-[#F191AC]/10 text-[#F6A6BB]"
            : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
        }`}
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -right-1.5 -top-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#F191AC] px-1 py-0.5 text-[10px] font-bold leading-none text-[#24151B] shadow-md"
          >
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Daftar Notifikasi"
          className="absolute right-0 z-50 mt-2.5 w-[calc(100vw-2rem)] max-w-[390px] overflow-hidden rounded-2xl border border-zinc-800 bg-[#101016] text-zinc-100 shadow-2xl shadow-black/60"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">
                Notifikasi
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#F191AC]/20 px-2 py-0.5 text-[11px] font-semibold text-[#F6A6BB]">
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
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 disabled:opacity-50"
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
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-[#F191AC]/40 hover:text-[#F6A6BB] disabled:cursor-not-allowed disabled:opacity-40"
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

          <div className="max-h-[380px] overflow-y-auto divide-y divide-zinc-800/80">
            {loading && (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="flex gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950/50 p-3"
                  >
                    <div className="h-8 w-8 shrink-0 rounded-lg bg-zinc-800 animate-pulse" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-2/3 rounded bg-zinc-800 animate-pulse" />
                      <div className="h-2.5 w-full rounded bg-zinc-800/70 animate-pulse" />
                      <div className="h-2 w-1/3 rounded bg-zinc-800/50 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="flex flex-col items-center justify-center gap-2 px-5 py-8 text-center">
                <AlertCircle size={24} className="text-rose-400" />
                <p className="text-xs text-rose-300">{error}</p>
                <button
                  type="button"
                  onClick={loadDropdownNotifications}
                  className="mt-1 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-900"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {!loading && !error && notifications.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-500">
                  <Bell size={18} />
                </div>
                <p className="text-sm font-medium text-zinc-300">
                  Belum ada notifikasi
                </p>
                <p className="text-xs text-zinc-500">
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
                      item.is_read
                        ? "bg-transparent hover:bg-zinc-900/50"
                        : "bg-[#F191AC]/[0.06] hover:bg-[#F191AC]/[0.11]"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.badgeClass}`}
                    >
                      <Icon size={15} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!item.is_read && (
                            <span
                              aria-label="Belum dibaca"
                              className="h-2 w-2 shrink-0 rounded-full bg-[#F191AC]"
                            />
                          )}
                          <p
                            className={`truncate text-xs ${
                              item.is_read
                                ? "font-medium text-zinc-300"
                                : "font-semibold text-white"
                            }`}
                          >
                            {item.title}
                          </p>
                        </div>
                        <span className="shrink-0 text-[10px] text-zinc-500">
                          {formatNotificationTime(item.created_at)}
                        </span>
                      </div>

                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                        {item.message}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>

                        {!item.is_read && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(item, e)}
                            disabled={busyId === item.id}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#F6A6BB] transition hover:bg-[#F191AC]/15 disabled:opacity-50"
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

          <div className="border-t border-zinc-800 bg-zinc-950/70 px-4 py-2.5 text-center">
            <Link
              href={targetPageHref}
              onClick={() => setOpen(false)}
              className="inline-block text-xs font-semibold text-[#F6A6BB] transition hover:text-[#F191AC]"
            >
              Lihat semua notifikasi →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
