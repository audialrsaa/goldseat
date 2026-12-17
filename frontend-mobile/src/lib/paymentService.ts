// src/lib/paymentService.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ENDPOINTS } from "./api";

export type PaymentSession = {
  snapToken: string | null;
  redirectUrl: string | null;
  paymentId: number | null;
  freeOrder: boolean;
  pending: boolean;
  message: string;
};

export type PaymentStatus = {
  orderStatus: string | null;
  paymentStatus: string | null;
  transactionStatus: string | null;
  pending: boolean;
  message: string;
};

export async function getPaymentStatus(
  orderId: number
): Promise<PaymentStatus> {
  const token = await AsyncStorage.getItem("access_token");
  if (!token) throw new Error("Sesi habis, silakan login lagi");

  const res = await fetch(
    `${ENDPOINTS.payments}/status?order_id=${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }
  );
  const json = await res.json().catch(() => null);
  const data = json?.data || {};

  if (res.status === 503 && json?.status === "pending") {
    return {
      orderStatus: data.order_status ?? null,
      paymentStatus: data.payment_status ?? null,
      transactionStatus: null,
      pending: true,
      message: json.message || "Status pembayaran belum dapat dipastikan.",
    };
  }
  if (!res.ok || json?.status !== "success") {
    throw new Error(
      json?.message ?? `Gagal memeriksa status pembayaran (${res.status})`
    );
  }

  return {
    orderStatus: data.order?.status ?? null,
    paymentStatus: data.payment?.status ?? null,
    transactionStatus: data.midtrans?.transaction_status ?? null,
    pending: false,
    message: "",
  };
}

export async function createPayment(orderId: number): Promise<PaymentSession> {
  const token = await AsyncStorage.getItem("access_token");
  if (!token) throw new Error("Sesi habis, silakan login lagi");

  const res = await fetch(`${ENDPOINTS.payments}/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ order_id: orderId }),
  });

  const json = await res.json().catch(() => null);
  const data = json?.data || {};
  const payment = data.payment || {};
  const response = payment.raw_response || {};
  const redirectUrl =
    data.redirect_url ??
    data.payment_url ??
    data.snap_url ??
    data.snap_redirect_url ??
    payment.redirect_url ??
    payment.payment_url ??
    response.redirect_url ??
    response.payment_url ??
    response.snap_redirect_url ??
    response.snap_url ??
    null;

  // 202 = pending / sedang direkonsiliasi → BUKAN error
  if (res.status === 202) {
    return {
      snapToken: data.snap_token ?? response.token ?? null,
      redirectUrl,
      paymentId: payment.id ?? null,
      freeOrder: false,
      pending: !redirectUrl,
      message:
        json?.message ||
        "Sesi pembayaran sedang direkonsiliasi. Mohon tunggu...",
    };
  }

  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message ?? `Gagal membuat pembayaran (${res.status})`);
  }

  return {
    snapToken: data.snap_token ?? response.token ?? null,
    redirectUrl,
    paymentId: payment.id ?? null,
    freeOrder: data.free_order === true,
    pending: false,
    message: "",
  };
}