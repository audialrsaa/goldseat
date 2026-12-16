// app/user/payment/[id]/page.jsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, XCircle, Ticket, RefreshCw } from "lucide-react";

import {
  cancelOrder,
  getOrder,
  parseExpiredAt,
} from "../../../../lib/orderService";
import { createPayment } from "../../../../lib/paymentService";
import {
  Card,
  State,
  formatCountdown,
  primaryBtn,
  secondaryBtn,
  rupiah,
  useCountdown,
} from "../../../../components/user/OrderUI";

export default function PaymentPage() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);

  const cancelledRef = useRef(false);

  // 1) Load order + buat sesi pembayaran (hanya kalau masih pending)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const o = await getOrder(Number(id));
        if (!active) return;
        setOrder(o);

        if (o.status === "pending") {
          const session = await createPayment(Number(id));
          if (!active) return;
          if (session.freeOrder) {
            // order gratis -> langsung refresh status
            const fresh = await getOrder(Number(id));
            if (active) setOrder(fresh);
            return;
          }
          if (!session.redirectUrl) {
            throw new Error("Link pembayaran tidak tersedia");
          }
          setUrl(session.redirectUrl);
        }
      } catch (e) {
        if (active) setError(e.message || "Gagal memuat pembayaran");
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  // 2) Polling status selama masih pending
  useEffect(() => {
    if (!order || order.status !== "pending") return undefined;
    const timer = setInterval(() => {
      getOrder(Number(id))
        .then((o) => {
          if (o.status !== "pending") setOrder(o);
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [id, order?.status]);

  // 3) Countdown
  const seconds = useCountdown(parseExpiredAt(order?.expired_at ?? null));

  useEffect(() => {
    if (seconds !== 0) return;
    if (cancelledRef.current) return;
    cancelledRef.current = true;
    cancelOrder(Number(id))
      .catch(() => {})
      .finally(() => {
        getOrder(Number(id))
          .then((o) => setOrder(o))
          .catch(() => {});
      });
  }, [seconds, id]);

  // 4) Tombol cek manual
  const check = async () => {
    setChecking(true);
    setMessage("");
    try {
      const o = await getOrder(Number(id));
      setOrder(o);
      if (o.status === "pending") {
        setMessage("Pembayaran belum kami terima. Coba lagi sebentar.");
      }
    } catch (e) {
      setMessage(e.message || "Tidak dapat memeriksa status");
    } finally {
      setChecking(false);
    }
  };

  if (error) return <State error={error} />;
  if (!order) return <State loading />;

  // ===== STATE: PAID / SUCCESS =====
  if (order.status === "paid" || order.status === "success") {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <Card className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={28} />
          </span>
          <h2 className="mt-4 text-xl font-bold text-[#1F1A1C]">
            Pembayaran Berhasil
          </h2>
          <p className="mt-1 text-sm text-[#8C8388]">
            Tiket kamu sudah diterbitkan dan bisa dilihat di menu Tiket Saya.
          </p>

          <div className="mt-5 space-y-1.5 rounded-xl bg-[#FAFAFA] p-4 text-left text-sm">
            <div className="flex justify-between">
              <span className="text-[#8C8388]">Order</span>
              <span className="font-semibold text-[#1F1A1C]">
                {order.order_number || `#${order.id}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8C8388]">Total</span>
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
            className="mt-2 block text-xs font-medium text-[#8C8388] hover:text-[#C2607A]"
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
        <Card className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <XCircle size={28} />
          </span>
          <h2 className="mt-4 text-xl font-bold text-[#1F1A1C]">
            Pembayaran Tidak Berhasil
          </h2>
          <p className="mt-1 text-sm text-[#8C8388]">
            Pesanan dibatalkan atau waktu pembayaran sudah habis.
          </p>

          <Link href="/user/orders" className={`${primaryBtn} mt-6`}>
            Lihat Pesanan Saya
          </Link>
          <Link
            href="/user/events"
            className="mt-2 block text-xs font-medium text-[#8C8388] hover:text-[#C2607A]"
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
      <Card className="text-center">
        <h2 className="text-xl font-bold text-[#1F1A1C]">Pembayaran</h2>
        <p className="mt-1 text-sm text-[#8C8388]">
          Order {order.order_number || `#${order.id}`} • Total{" "}
          <b className="text-[#C2607A]">{rupiah(order.total)}</b>
        </p>

        {seconds !== null && (
          <p className="mt-3 text-sm text-[#C2607A]">
            Batas waktu <b>{formatCountdown(seconds)}</b>
          </p>
        )}

        <p className="my-4 text-sm text-[#8C8388]">
          Halaman Midtrans terbuka di tab baru. Setelah membayar, kembali ke
          sini.
        </p>

        <button
          disabled={!url}
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
          className={primaryBtn}
        >
          {url ? "Buka Halaman Pembayaran" : "Menyiapkan pembayaran..."}
        </button>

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

        {message && <p className="mt-3 text-xs text-[#8C8388]">{message}</p>}
      </Card>
    </main>
  );
}