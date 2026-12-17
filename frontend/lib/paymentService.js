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
  const payment = data.payment || {};
  const response = payment.raw_response || {};

  return {
    redirectUrl:
      data.redirect_url ||
      data.payment_url ||
      data.snap_url ||
      data.snap_redirect_url ||
      payment.redirect_url ||
      payment.payment_url ||
      response.redirect_url ||
      response.payment_url ||
      response.snap_redirect_url ||
      response.snap_url ||
      "",
    freeOrder: Boolean(data.free_order || data.freeOrder || data.is_free),
    pending: res.status === 202 || json?.status === "pending",
    message: json?.message || "",
  };
}

export async function getPaymentStatus(orderId) {
  const token = getToken();
  const res = await fetch(
    `${API_BASE}/payments/status?order_id=${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    },
  );
  const json = await res.json().catch(() => ({}));
  const data = json?.data || {};

  if (res.status === 503 && json?.status === "pending") {
    return {
      orderStatus: data.order_status || null,
      paymentStatus: data.payment_status || null,
      transactionStatus: null,
      pending: true,
      message: json.message || "Status pembayaran belum dapat dipastikan.",
    };
  }
  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message || "Gagal memeriksa status pembayaran");
  }

  return {
    orderStatus: data.order?.status || null,
    paymentStatus: data.payment?.status || null,
    transactionStatus: data.midtrans?.transaction_status || null,
    pending: false,
    message: "",
  };
}