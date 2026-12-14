import AsyncStorage from "@react-native-async-storage/async-storage";
import { ENDPOINTS } from "./api";

export type PaymentSession = {
  snapToken: string | null;
  redirectUrl: string | null;
  paymentId: number;
  freeOrder: boolean;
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
  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message ?? `Gagal membuat pembayaran (${res.status})`);
  }

  return {
    snapToken: json.data.snap_token ?? null,
    redirectUrl: json.data.redirect_url ?? null,
    paymentId: json.data.payment.id,
    freeOrder: json.data.free_order === true,
  };
}