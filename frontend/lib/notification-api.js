import { getToken } from "./api";
import { ROLE_ROUTE_PREFIXES } from "./auth-config";

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_BASE_URL = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

const NOTIFICATIONS_ENDPOINT = `${API_BASE_URL}/notifications`;

async function notificationRequest(path = "", options = {}) {
  const token = options.token || getToken();
  if (!token) {
    const error = new Error("Sesi login tidak ditemukan. Silakan login ulang.");
    error.status = 401;
    throw error;
  }

  const res = await fetch(`${NOTIFICATIONS_ENDPOINT}${path}`, {
    method: options.method || "GET",
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(
      payload.message || payload.msg || `Gagal memproses notifikasi (${res.status})`
    );
    error.status = res.status;
    error.data = payload;
    throw error;
  }

  return payload;
}

export async function fetchNotifications({
  page = 1,
  perPage = 15,
  isRead = null,
  type = "",
  token,
} = {}) {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("per_page", String(perPage));

  if (isRead === true || isRead === false) {
    params.set("is_read", String(isRead));
  }

  if (type) {
    params.set("type", type);
  }

  const res = await notificationRequest(`?${params.toString()}`, { token });
  return res.data || {
    notifications: [],
    unread_count: 0,
    pagination: { page: 1, per_page: perPage, total: 0, total_pages: 0 },
  };
}

export async function fetchUnreadNotificationCount(token) {
  const res = await notificationRequest("/unread-count", { token });
  return Number(res?.data?.unread_count || 0);
}

export async function markNotificationAsRead(notificationId, token) {
  const res = await notificationRequest(`/${notificationId}/read`, {
    method: "PATCH",
    token,
  });
  return res.data;
}

export async function markAllNotificationsAsRead(token) {
  const res = await notificationRequest("/read-all", {
    method: "PATCH",
    token,
  });
  return res.data;
}

export async function deleteNotification(notificationId, token) {
  const res = await notificationRequest(`/${notificationId}`, {
    method: "DELETE",
    token,
  });
  return res.data;
}

export function formatNotificationTime(isoString) {
  if (!isoString) return "-";

  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return "-";

  const diffMs = Math.max(0, Date.now() - target.getTime());
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "Baru saja";
  if (diffMinutes < 60) return `${diffMinutes} mnt lalu`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} hari lalu`;

  return target.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export const NOTIFICATION_TYPE_META = {
  new_event: {
    label: "Konser Baru",
    badgeClass: "bg-[#F191AC]/15 text-[#F6A6BB] border-[#F191AC]/30",
    dotClass: "bg-[#F191AC]",
  },
  payment_success: {
    label: "Pembayaran",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  ticket_issued: {
    label: "Tiket Terbit",
    badgeClass: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    dotClass: "bg-violet-400",
  },
  event_reminder: {
    label: "Pengingat",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  event_cancelled: {
    label: "Dibatalkan",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    dotClass: "bg-rose-400",
  },
  event_updated: {
    label: "Info Event",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    dotClass: "bg-sky-400",
  },
};

export function getNotificationsPagePath(role) {
  const prefix = ROLE_ROUTE_PREFIXES[role] || "/user";
  return `${prefix}/notifications`;
}

export function resolveNotificationHref(notification, role = "user") {
  const data = notification?.data || {};
  const type = notification?.type || "";

  if (role === "super_admin") {
    if (type === "payment_success") return "/superadmin/payments";
    if (type === "ticket_issued" || data.order_id) return "/superadmin/orders";
    if (data.event_id || type.startsWith("event") || type === "new_event") {
      return "/superadmin/dashboard";
    }
    return "/superadmin/notifications";
  }

  if (role === "event_manager") {
    if (type === "ticket_issued" || data.ticket_id) return "/event-manager/tickets";
    if (data.event_id || type.startsWith("event") || type === "new_event") {
      return "/event-manager/events";
    }
    return "/event-manager/notifications";
  }

  if (role === "cashier") {
    return "/cashier/notifications";
  }

  if (role === "checkin_staff") {
    return "/checkin-staff/notifications";
  }

  if (typeof data.link === "string" && data.link.startsWith("/user/")) {
    return data.link;
  }

  if (type === "payment_success") {
    return data.order_id
      ? `/user/orders?orderId=${encodeURIComponent(data.order_id)}`
      : "/user/orders";
  }

  if (type === "ticket_issued") {
    if (data.ticket_id) {
      return `/user/tickets?ticketId=${encodeURIComponent(data.ticket_id)}`;
    }
    if (data.order_id) {
      return `/user/tickets?orderId=${encodeURIComponent(data.order_id)}`;
    }
    return "/user/tickets";
  }

  if (
    type === "event_reminder" ||
    type === "event_updated" ||
    type === "event_cancelled"
  ) {
    return data.event_id
      ? `/user/tickets?eventId=${encodeURIComponent(data.event_id)}`
      : "/user/tickets";
  }

  if (type === "new_event" || data.event_id) {
    return data.event_id
      ? `/user/events?eventId=${encodeURIComponent(data.event_id)}`
      : "/user/events";
  }

  if (data.order_id) {
    return `/user/orders?orderId=${encodeURIComponent(data.order_id)}`;
  }

  return "/user/notifications";
}
