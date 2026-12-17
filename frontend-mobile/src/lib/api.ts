// src/lib/api.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

const RAW_API_BASE = (
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:5000/api"
).replace(/\/+$/, "");

export const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

export const API_URL = API_BASE.replace(/\/api$/i, "");

export const ENDPOINTS = {
  login: `${API_URL}/api/auth/login`,
  register: `${API_URL}/api/auth/register`,
  me: `${API_URL}/api/auth/me`,

  events: `${API_URL}/api/events/`,
  eventCategories: `${API_URL}/api/admin/event-categories/`,
  artists: `${API_URL}/api/artists/`,
  ticketCategories: `${API_URL}/api/ticket-categories/`,

  orders: `${API_URL}/api/orders`,
  orderVoucher: (orderId: number | string) =>
    `${API_URL}/api/orders/${orderId}/voucher`,
  myOrders: `${API_URL}/api/orders/my`,
  orderItems: `${API_URL}/api/order-items/`,
  payments: `${API_URL}/api/payments`,
  tickets: `${API_URL}/api/tickets/`,

  notifications: `${API_URL}/api/notifications`,
  notificationUnreadCount: `${API_URL}/api/notifications/unread-count`,
  notificationRead: (id: number | string) =>
    `${API_URL}/api/notifications/${id}/read`,
  notificationReadAll: `${API_URL}/api/notifications/read-all`,
  notificationDelete: (id: number | string) =>
    `${API_URL}/api/notifications/${id}`,
};

// ================= SESSION =================

const TOKEN_KEY = "access_token";
const USER_KEY = "smencore_user";

export async function saveSession({
  access_token,
  user,
}: {
  access_token: string;
  user: any;
}) {
  try {
    await AsyncStorage.setItem(TOKEN_KEY, access_token);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (e) {
    console.warn("saveSession error", e);
  }
}

export async function getToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function clearSession() {
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
    await AsyncStorage.removeItem(USER_KEY);
  } catch {
    // diam
  }
}

export async function getUserRole(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw);
    return user?.role || null;
  } catch {
    return null;
  }
}

export async function getStoredUser(): Promise<any | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// ================= HTTP =================

async function handleResponse(res: Response) {
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    // kosong
  }

  if (!res.ok) {
    const err: any = new Error(
      data?.message || "Terjadi kesalahan, coba lagi"
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function registerUser({
  full_name,
  email,
  phone,
  password,
}: {
  full_name: string;
  email: string;
  phone: string;
  password: string;
}) {
  const res = await fetch(ENDPOINTS.register, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ full_name, email, phone, password }),
  });
  return handleResponse(res);
}

export async function loginUser({
  email,
  password,
}: {
  email: string;
  password: string;
}) {
  const res = await fetch(ENDPOINTS.login, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse(res);
}

export async function getMe(token: string) {
  const res = await fetch(ENDPOINTS.me, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  return handleResponse(res);
}