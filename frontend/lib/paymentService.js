// frontend/lib/paymentService.js
import { API_BASE, getToken } from "./api";

export async function createPayment(orderId) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/payments/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ order_id: orderId }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Gagal membuat pembayaran");
  }

  const data = json?.data || json || {};

  return {
    redirectUrl:
      data.redirect_url ||
      data.payment_url ||
      data.snap_url ||
      data.snap_redirect_url ||
      "",
    freeOrder: Boolean(data.free_order || data.freeOrder || data.is_free),
  };
}