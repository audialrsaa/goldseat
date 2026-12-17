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

  // 202 = pending / sedang direkonsiliasi → BUKAN error
  if (res.status === 202) {
    return {
      snapToken: null,
      redirectUrl: null,
      paymentId: json?.data?.payment?.id ?? null,
      freeOrder: false,
      pending: true,
      message:
        json?.message ||
        "Sesi pembayaran sedang direkonsiliasi. Mohon tunggu...",
    };
  }

  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message ?? `Gagal membuat pembayaran (${res.status})`);
  }

  const data = json.data || {};

  return {
    snapToken: data.snap_token ?? null,
    redirectUrl: data.redirect_url ?? null,
    paymentId: data.payment?.id ?? null,
    freeOrder: data.free_order === true,
    pending: false,
    message: "",
  };
}