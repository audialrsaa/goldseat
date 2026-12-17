import AsyncStorage from "@react-native-async-storage/async-storage";
import { ENDPOINTS } from "./api";
import { fetchCategory, fetchEvent, type EventData } from "./ticketCategoryService";

export type OrderItem = {
  id: number;
  order_id: number;
  ticket_category_id: number;
  qty: number;
  price: number;
  subtotal: number;
};

export type Order = {
  id: number;
  order_number: string;
  status: "pending" | "paid" | "expired" | "cancelled" | string;
  subtotal: number;
  total: number;
  discount_amount: number;
  voucher_code: string | null;
  late_settlement?: {
    detected_at: string;
    reason: string | null;
  } | null;
  vouchers?: {
    voucher_code: string;
    discount_type: string;
    discount_value: number;
    event_id: number | null;
    discount_amount: number;
  }[];
  expired_at: string | null;
  items: OrderItem[];
  payments?: {
    id: number;
    provider: string;
    status: string;
    amount: number;
    payment_method: string | null;
    paid_at: string | null;
    redirect_url?: string | null;
  }[];
};

export type OrderVoucherSummary = {
  order_id: number;
  subtotal: number;
  discount_amount: number;
  voucher_code: string | null;
  vouchers?: Order["vouchers"];
  total: number;
};

export type OrderSummary = {
  order: Order;
  event: EventData | null;
  lines: { item: OrderItem; categoryName: string }[];
};

const SESSION_EXPIRED = "SESSION_EXPIRED";

function sessionExpiredError() {
  const err: any = new Error("Sesi habis, silakan login lagi");
  err.code = SESSION_EXPIRED;
  return err;
}

export function isSessionExpired(e: unknown): boolean {
  return (e as any)?.code === SESSION_EXPIRED;
}

async function authHeaders() {
  const token = await AsyncStorage.getItem("access_token");
  if (!token) throw sessionExpiredError();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function request(url: string, init: RequestInit) {
  const res = await fetch(url, init);

  // Token ditolak backend (kedaluwarsa / secret berubah): hapus dan minta login ulang
  if (res.status === 401) {
    await AsyncStorage.removeItem("access_token");
    throw sessionExpiredError();
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message ?? `Request gagal (${res.status})`);
  }
  return json.data;
}

// Backend menyimpan expired_at tanpa timezone (UTC), tambahkan "Z" agar benar di JS
export function parseExpiredAt(expiredAt: string | null): number | null {
  if (!expiredAt) return null;
  const hasTz = /Z|[+-]\d{2}:\d{2}$/.test(expiredAt);
  return new Date(hasTz ? expiredAt : `${expiredAt}Z`).getTime();
}

export async function getOrder(orderId: number): Promise<Order> {
  return request(`${ENDPOINTS.orders}/${orderId}`, {
    method: "GET",
    headers: await authHeaders(),
  });
}

export async function cancelOrder(orderId: number): Promise<Order> {
  return request(`${ENDPOINTS.orders}/${orderId}/cancel`, {
    method: "PATCH",
    headers: await authHeaders(),
  });
}

export async function applyOrderVoucher(
  orderId: number,
  code: string
): Promise<OrderVoucherSummary> {
  return request(ENDPOINTS.orderVoucher(orderId), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ code }),
  });
}

export async function removeOrderVoucher(
  orderId: number,
  code?: string,
): Promise<OrderVoucherSummary> {
  return request(ENDPOINTS.orderVoucher(orderId), {
    method: "DELETE",
    headers: await authHeaders(),
    ...(code ? { body: JSON.stringify({ code }) } : {}),
  });
}

/**
 * Buat order + item. Total dihitung server dari harga ticket_category.
 * Kalau item gagal (stok habis, tiket nonaktif), order dibatalkan.
 */
export async function createOrderWithItem(params: {
  ticketCategoryId: number;
  qty: number;
}): Promise<Order> {
  const headers = await authHeaders();
  const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const order = await request(ENDPOINTS.orders, {
    method: "POST",
    headers,
    body: JSON.stringify({
      total: 0,
      channel: "online",
      idempotency_key: idempotencyKey,
    }),
  });

  try {
    await request(ENDPOINTS.orderItems, {
      method: "POST",
      headers,
      body: JSON.stringify({
        order_id: order.id,
        ticket_category_id: params.ticketCategoryId,
        qty: params.qty,
      }),
    });
  } catch (err) {
    await cancelOrder(order.id).catch(() => {});
    throw err;
  }

  return getOrder(order.id);
}

export async function updateOrderItem(
  orderId: number,
  itemId: number,
  params: { ticketCategoryId: number; qty: number }
): Promise<Order> {
  await request(`${ENDPOINTS.orderItems.replace(/\/$/, "")}/${itemId}`, {
    method: "PUT",
    headers: await authHeaders(),
    body: JSON.stringify({
      ticket_category_id: params.ticketCategoryId,
      qty: params.qty,
    }),
  });
  return getOrder(orderId);
}

/** Order + data event + nama kategori tiap item, untuk layar checkout/confirmed/not-confirmed. */
export async function getOrderSummary(orderId: number): Promise<OrderSummary> {
  const order = await getOrder(orderId);

  const categories = await Promise.all(
    order.items.map((i) => fetchCategory(i.ticket_category_id).catch(() => null))
  );

  const firstCategory = categories.find((c) => c !== null) ?? null;
  const event = firstCategory
    ? await fetchEvent(firstCategory.event_id).catch(() => null)
    : null;

  return {
    order,
    event,
    lines: order.items.map((item, idx) => ({
      item,
      categoryName: categories[idx]?.name ?? "Tiket",
    })),
  };
}