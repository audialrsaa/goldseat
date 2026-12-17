// app/user/payment/[id]/page.jsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, XCircle, Ticket, RefreshCw } from "lucide-react";

import {
  cancelOrder,
  getOrder,
  parseExpiredAt,
} from "../../../../lib/orderService";
import {
  createPayment,
  getPaymentStatus,
} from "../../../../lib/paymentService";
import {
  Card,
  State,
  formatCountdown,
  primaryBtn,
  secondaryBtn,
  rupiah,
  useCountdown,
} from "../../../../components/user/OrderUI";

function getOrderRedirectUrl(order) {
  const payments = Array.isArray(order?.payments) ? order.payments : [];
  for (let index = payments.length - 1; index >= 0; index -= 1) {
    const payment = payments[index];
    if (payment?.status !== "pending") continue;
    const url = payment.redirect_url;
    if (typeof url === "string" && url.trim()) return url;
  }
  return "";
}

export default function PaymentPage() {
  const { id } = useParams();
  const router = useRouter();

  const [order, setOrder] = useState(null);
  const [paymentUrl, setPaymentUrl] = useState({ orderId: null, url: "" });
  const url = paymentUrl.orderId === Number(id) ? paymentUrl.url : "";
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const [preparing, setPreparing] = useState(false);

  const cancelledRef = useRef(null);
  const preparingRef = useRef(null);
  const routeOrderIdRef = useRef(Number(id));
  useEffect(() => {
    routeOrderIdRef.current = Number(id);
  }, [id]);
  const handleBack = () => {
    const historyIndex = window.history.state?.idx;
    if (Number.isInteger(historyIndex) && historyIndex > 0) router.back();
    else router.replace("/user/orders");
  };

  const ensurePaymentLink = useCallback(async () => {
    const requestedOrderId = Number(id);
    if (!id || preparingRef.current === requestedOrderId) return;
    preparingRef.current = requestedOrderId;

    try {
      const currentOrder = await getOrder(requestedOrderId);
      if (routeOrderIdRef.current !== requestedOrderId) return;
      setPreparing(true);
      setError("");
      setOrder(currentOrder);
      if (currentOrder.status !== "pending") return;

      setPaymentUrl({ orderId: requestedOrderId, url: "" });
      const savedUrl = getOrderRedirectUrl(currentOrder);
      if (savedUrl) {
        setPaymentUrl({ orderId: requestedOrderId, url: savedUrl });
        setMessage("");
        return;
      }

      const session = await createPayment(requestedOrderId);
      if (routeOrderIdRef.current !== requestedOrderId) return;
      if (session.freeOrder) {
        const freshOrder = await getOrder(requestedOrderId);
        if (routeOrderIdRef.current !== requestedOrderId) return;
        setOrder(freshOrder);
        return;
      }
      if (session.redirectUrl) {
        setPaymentUrl({ orderId: requestedOrderId, url: session.redirectUrl });
        setMessage("");
        return;
      }

      setMessage(
        session.message ||
          "Sesi pembayaran masih disiapkan atau sedang diverifikasi.",
      );
    } catch (e) {
      try {
        const freshOrder = await getOrder(requestedOrderId);
        if (routeOrderIdRef.current !== requestedOrderId) return;
        setOrder(freshOrder);
      } catch {
        if (routeOrderIdRef.current !== requestedOrderId) return;
        setOrder(null);
        setError(e.message || "Gagal memuat status pesanan.");
        return;
      }
      setMessage(
        e.message || "Pembayaran belum siap. Silakan coba lagi sebentar.",
      );
    } finally {
      if (preparingRef.current === requestedOrderId) {
        preparingRef.current = null;
        setPreparing(false);
      }
    }
  }, [id]);

  // 1) Load the order and restore or create its existing payment session.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      ensurePaymentLink();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ensurePaymentLink]);

  // 2) Safely retry while the order remains pending and no URL is available.
  const orderPending = order?.status === "pending";
  useEffect(() => {
    if (!orderPending || url) return undefined;
    const timer = setInterval(ensurePaymentLink, 3000);
    return () => clearInterval(timer);
  }, [ensurePaymentLink, orderPending, url]);

  // 3) Countdown
  const seconds = useCountdown(parseExpiredAt(order?.expired_at ?? null));

  useEffect(() => {
    if (seconds !== 0) return;
    if (cancelledRef.current === Number(id)) return;
    if (Number(order?.id) !== Number(id)) return;
    if (order?.status !== "pending") return;
    cancelledRef.current = Number(id);
    cancelOrder(Number(id))
      .catch(() => {})
      .finally(() => {
        getOrder(Number(id))
          .then((o) => setOrder(o))
          .catch(() => {});
      });
  }, [seconds, id, order?.id, order?.status]);

  // 4) Tombol cek manual
  const check = async () => {
    setChecking(true);
    setMessage("");
    try {
      const paymentStatus = await getPaymentStatus(Number(id));
      const o = await getOrder(Number(id));
      setOrder(o);
      const savedUrl = getOrderRedirectUrl(o);
      if (savedUrl) setPaymentUrl({ orderId: Number(id), url: savedUrl });
      if (paymentStatus.pending) {
        setMessage(paymentStatus.message);
      } else if (o.status === "pending") {
        setMessage("Pembayaran masih menunggu konfirmasi Midtrans.");
      }
    } catch (e) {
      setMessage(e.message || "Tidak dapat memeriksa status");
    } finally {
      setChecking(false);
    }
  };

  const hasCurrentOrder = Number(order?.id) === Number(id);
  if (error && (!order || hasCurrentOrder)) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <State error={error} />
        <Link href="/user/orders" className={`${primaryBtn} mt-4`}>
          Kembali ke Pesanan Saya
        </Link>
      </main>
    );
  }
  if (!hasCurrentOrder) return <State loading />;

  // ===== STATE: PAID / SUCCESS =====
  if (order.status === "paid" || order.status === "success") {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <button onClick={handleBack} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#111111]">
          <ArrowLeft size={16} /> Kembali
        </button>
        <Card className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={28} />
          </span>
          <h2 className="mt-4 text-xl font-bold text-[#1F1A1C]">
            Pembayaran Berhasil
          </h2>
          <p className="mt-1 text-sm text-[#111111]">
            Tiket kamu sudah diterbitkan dan bisa dilihat di menu Tiket Saya.
          </p>

          <div className="mt-5 space-y-1.5 rounded-xl bg-[#FAFAFA] p-4 text-left text-sm">
            <div className="flex justify-between">
              <span className="text-[#111111]">Order</span>
              <span className="font-semibold text-[#1F1A1C]">
                {order.order_number || `#${order.id}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#111111]">Total</span>
              <span className="font-semibold text-[#1F1A1C]">
                {rupiah(order.total)}
              </span>
            </div>
          </div>

          <Link href="/user/tickets" className={`${primaryBtn} mt-6`}>
            <Ticket size={17} className="mr-2" />
            Lihat Tiket Saya
          </Link>
          <Link
            href="/user/orders"
            className="mt-2 block text-xs font-medium text-[#111111] hover:text-[#C2607A]"
          >
            Lihat semua pesanan
          </Link>
        </Card>
      </main>
    );
  }

  // ===== STATE: CANCELLED / EXPIRED / FAILED =====
  if (
    order.status === "cancelled" ||
    order.status === "canceled" ||
    order.status === "expired" ||
    order.status === "failed"
  ) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <button onClick={handleBack} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#111111]">
          <ArrowLeft size={16} /> Kembali
        </button>
        <Card className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <XCircle size={28} />
          </span>
          <h2 className="mt-4 text-xl font-bold text-[#1F1A1C]">
            Pembayaran Tidak Berhasil
          </h2>
          <p className="mt-1 text-sm text-[#111111]">
            Pesanan dibatalkan atau waktu pembayaran sudah habis.
          </p>

          <Link href="/user/orders" className={`${primaryBtn} mt-6`}>
            Lihat Pesanan Saya
          </Link>
          <Link
            href="/user/events"
            className="mt-2 block text-xs font-medium text-[#111111] hover:text-[#C2607A]"
          >
            Cari event lain
          </Link>
        </Card>
      </main>
    );
  }

  // ===== STATE: PENDING (default) =====
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6">
      <button onClick={handleBack} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#111111]">
        <ArrowLeft size={16} /> Kembali
      </button>
      <Card className="text-center">
        <h2 className="text-xl font-bold text-[#1F1A1C]">Pembayaran</h2>
        <p className="mt-1 text-sm text-[#111111]">
          Order {order.order_number || `#${order.id}`} • Total{" "}
          <b className="text-[#C2607A]">{rupiah(order.total)}</b>
        </p>

        {seconds !== null && (
          <p className="mt-3 text-sm text-[#C2607A]">
            Batas waktu <b>{formatCountdown(seconds)}</b>
          </p>
        )}

        <p className="my-4 text-sm text-[#111111]">
          Halaman Midtrans terbuka di tab baru. Setelah membayar, kembali ke
          sini.
        </p>

        {url ? (
          <button
            onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
            className={primaryBtn}
          >
            Buka Halaman Pembayaran
          </button>
        ) : (
          <div
            role="status"
            className="my-4 rounded-xl bg-[#FAFAFA] p-4 text-left"
          >
            <p className="flex items-center gap-2 text-sm font-semibold text-[#1F1A1C]">
              <RefreshCw
                size={16}
                className={
                  preparing
                    ? "animate-spin text-[#C2607A]"
                    : "text-[#C2607A]"
                }
              />
              Sedang menyiapkan pembayaran Anda
            </p>
            <p className="mt-2 text-xs text-[#111111]">
              {message ||
                "Kami sedang memeriksa sesi pembayaran yang sudah dibuat."}
            </p>
            <button
              type="button"
              onClick={() => ensurePaymentLink()}
              disabled={preparing}
              className={`${secondaryBtn} mt-3`}
            >
              {preparing ? "Memeriksa..." : "Coba Lagi"}
            </button>
          </div>
        )}

        <button
          onClick={check}
          disabled={checking}
          className={`${secondaryBtn} mt-2`}
        >
          <RefreshCw
            size={15}
            className={`mr-2 ${checking ? "animate-spin" : ""}`}
          />
          {checking ? "Memeriksa..." : "Saya Sudah Bayar, Cek Status"}
        </button>

        {message && <p className="mt-3 text-xs text-[#111111]">{message}</p>}
      </Card>
    </main>
  );
}