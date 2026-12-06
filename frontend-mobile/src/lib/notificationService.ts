// src/lib/notificationService.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type Href } from "expo-router";
import { ENDPOINTS } from "./api";

export type NotificationType =
  | "new_event"
  | "payment_success"
  | "ticket_issued"
  | "event_reminder"
  | "event_cancelled"
  | "event_updated"
  | string;

export type BackendNotification = {
  id: number;
  user_id: number;
  type: NotificationType;
  title: string;
  message: string;
  data: Record<string, any> | null;
  is_read: boolean;
  created_at: string | null;
  updated_at: string | null;
};

export type NotificationPagination = {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
};

export type NotificationsPageResult = {
  notifications: BackendNotification[];
  unreadCount: number;
  pagination: NotificationPagination;
};

type UnreadListener = (count: number) => void;
const unreadListeners = new Set<UnreadListener>();
let latestUnreadCount = 0;

export function publishUnreadCount(count: number) {
  const safeCount = Math.max(0, Number(count) || 0);
  latestUnreadCount = safeCount;
  unreadListeners.forEach((listener) => listener(safeCount));
}

export function subscribeUnreadCount(listener: UnreadListener): () => void {
  unreadListeners.add(listener);
  listener(latestUnreadCount);
  return () => {
    unreadListeners.delete(listener);
  };
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem("access_token");
  if (!token) {
    throw new Error("Sesi login tidak ditemukan. Silakan login terlebih dahulu.");
  }
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function requestNotificationApi<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = await getAuthHeaders();
  const response = await fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers || {}),
    },
  });

  const json = await response.json().catch(() => null);

  if (response.status === 401) {
    throw new Error("Sesi login berakhir. Silakan login ulang.");
  }

  if (!response.ok || json?.status !== "success") {
    throw new Error(
      json?.message || json?.msg || `Gagal memuat notifikasi (${response.status})`
    );
  }

  return json.data as T;
}

export async function fetchNotificationsPage(params?: {
  page?: number;
  perPage?: number;
  isRead?: boolean | null;
  type?: string;
}): Promise<NotificationsPageResult> {
  const page = params?.page ?? 1;
  const perPage = params?.perPage ?? 20;

  const query = new URLSearchParams();
  query.set("page", String(page));
  query.set("per_page", String(perPage));

  if (params?.isRead === true || params?.isRead === false) {
    query.set("is_read", String(params.isRead));
  }
  if (params?.type) {
    query.set("type", params.type);
  }

  const data = await requestNotificationApi<{
    notifications?: BackendNotification[];
    unread_count?: number;
    pagination?: NotificationPagination;
  }>(`${ENDPOINTS.notifications}?${query.toString()}`, { method: "GET" });

  const notifications = Array.isArray(data?.notifications)
    ? data.notifications
    : [];
  const unreadCount = Number(data?.unread_count ?? 0);
  const pagination = data?.pagination ?? {
    page,
    per_page: perPage,
    total: notifications.length,
    total_pages: notifications.length > 0 ? 1 : 0,
  };

  publishUnreadCount(unreadCount);

  return {
    notifications,
    unreadCount,
    pagination,
  };
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const token = await AsyncStorage.getItem("access_token");
  if (!token) {
    publishUnreadCount(0);
    return 0;
  }

  const data = await requestNotificationApi<{ unread_count?: number }>(
    ENDPOINTS.notificationUnreadCount,
    { method: "GET" }
  );
  const count = Number(data?.unread_count ?? 0);
  publishUnreadCount(count);
  return count;
}

export async function markNotificationAsRead(
  notificationId: number
): Promise<{ notification: BackendNotification; unreadCount: number }> {
  const data = await requestNotificationApi<{
    notification: BackendNotification;
    unread_count?: number;
  }>(ENDPOINTS.notificationRead(notificationId), { method: "PATCH" });

  const unreadCount = Number(data?.unread_count ?? Math.max(0, latestUnreadCount - 1));
  publishUnreadCount(unreadCount);

  return {
    notification: data.notification,
    unreadCount,
  };
}

export async function markAllNotificationsAsRead(): Promise<{
  updatedCount: number;
  unreadCount: number;
}> {
  const data = await requestNotificationApi<{
    updated_count?: number;
    unread_count?: number;
  }>(ENDPOINTS.notificationReadAll, { method: "PATCH" });

  const unreadCount = Number(data?.unread_count ?? 0);
  publishUnreadCount(unreadCount);

  return {
    updatedCount: Number(data?.updated_count ?? 0),
    unreadCount,
  };
}

export async function deleteNotification(
  notificationId: number
): Promise<{ unreadCount: number }> {
  const data = await requestNotificationApi<{ unread_count?: number }>(
    ENDPOINTS.notificationDelete(notificationId),
    { method: "DELETE" }
  );

  const unreadCount = Number(data?.unread_count ?? latestUnreadCount);
  publishUnreadCount(unreadCount);

  return { unreadCount };
}

export async function fetchMyNotifications(): Promise<BackendNotification[]> {
  try {
    const token = await AsyncStorage.getItem("access_token");
    if (!token) return [];
    const result = await fetchNotificationsPage({ page: 1, perPage: 20 });
    return result.notifications;
  } catch (error) {
    console.error("Error fetch notifications:", error);
    return [];
  }
}

export function formatNotificationTime(isoString: string | null): string {
  if (!isoString) return "-";

  const hasTz = /Z|[+-]\d{2}:\d{2}$/.test(isoString);
  const target = new Date(hasTz ? isoString : `${isoString}Z`);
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

export function resolveMobileNotificationHref(
  notification: BackendNotification
): Href | null {
  const data = notification?.data ?? {};
  const type = notification?.type ?? "";

  if (type === "new_event" && data.event_id) {
    return `/concert/${data.event_id}` as Href;
  }

  if (type === "payment_success" && data.order_id) {
    return `/booking/confirmed/${data.order_id}` as Href;
  }

  if (type === "ticket_issued") {
    if (data.ticket_id) {
      return `/ticket-detail/${data.ticket_id}` as Href;
    }
    return "/(tabs)/my-tickets" as Href;
  }

  if (
    type === "event_reminder" ||
    type === "event_updated" ||
    type === "event_cancelled"
  ) {
    if (data.event_id && type === "event_updated") {
      return `/concert/${data.event_id}` as Href;
    }
    return "/(tabs)/my-tickets" as Href;
  }

  return null;
}
