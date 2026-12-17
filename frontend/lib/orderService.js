// frontend/lib/orderService.js
import { API_BASE, getToken } from "./api";

export async function createOrderWithItem({ ticketCategoryId, qty }) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  // 1) Buat order kosong
  const orderRes = await fetch(`${API_BASE}/orders`, {
    method: "POST",
    headers,
    body: JSON.stringify({ total: 0, channel: "online" }),
  });
  const orderJson = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok) {
    throw new Error(orderJson?.message || "Gagal membuat pesanan");
  }
  const order = orderJson?.data;
  if (!order?.id) throw new Error("Respons order tidak valid");

  // 2) Tambahkan item tiket
  try {
    const itemRes = await fetch(`${API_BASE}/order-items`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        order_id: order.id,
        ticket_category_id: ticketCategoryId,
        qty,
      }),
    });
    const itemJson = await itemRes.json().catch(() => ({}));
    if (!itemRes.ok) {
      throw new Error(itemJson?.message || "Gagal menambahkan tiket");
    }
  } catch (error) {
    await cancelOrder(order.id).catch(() => {});
    throw error;
  }

  return getOrder(order.id);
}

export async function updateOrderItem(orderId, itemId, { ticketCategoryId, qty }) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/order-items/${itemId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      ticket_category_id: ticketCategoryId,
      qty,
    }),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message || "Gagal memperbarui pilihan tiket");
  }
  return getOrder(orderId);
}

export async function getOrder(id) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/orders/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data) {
    throw new Error(json?.message || "Order tidak ditemukan");
  }
  return json.data;
}

async function updateOrderVoucher(id, method, code) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/orders/${id}/voucher`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(code ? { body: JSON.stringify({ code }) } : {}),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status !== "success" || !json?.data) {
    throw new Error(json?.message || "Gagal memperbarui voucher");
  }
  return json.data;
}

export async function applyOrderVoucher(id, code) {
  return updateOrderVoucher(id, "POST", code);
}

export async function removeOrderVoucher(id, code) {
  return updateOrderVoucher(id, "DELETE", code);
}

export async function cancelOrder(id) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/orders/${id}/cancel`, {
    method: "PATCH",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Gagal membatalkan pesanan");
  }
  return json.data;
}

export function parseExpiredAt(value) {
  if (!value) return null;
  if (typeof value === "number") return value;

  let str = String(value).trim();

  // "2026-12-16 04:11:14" -> "2026-12-16T04:11:14"
  if (!str.includes("T") && str.includes(" ")) {
    str = str.replace(" ", "T");
  }

  // Pecahan detik > 3 digit (misal .392335) dipotong ke 3 digit
  str = str.replace(/(\.\d{3})\d+/, "$1");

  // Kalau tidak ada timezone info, tambahkan Z (anggap UTC — sesuai backend Python)
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(str);
  if (!hasTz) {
    str = str + "Z";
  }

  const t = new Date(str).getTime();
  return Number.isNaN(t) ? null : t;
}