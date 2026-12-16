// app/user/payment/[id]/page.jsx
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { cancelOrder, getOrder, parseExpiredAt } from "../../../../lib/orderService";
import { createPayment } from "../../../../lib/paymentService";
import {
  Card, State, formatCountdown, primaryBtn, secondaryBtn,
  statusPath, useCountdown,
} from "../../../../components/user/OrderUI";

export default function PaymentPage() {
  const { id } = useParams();
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Return true kalau status sudah final dan halaman dipindah
  const routeByStatus = (status) => {
    if (status === "pending") return false;
    router.replace(statusPath(id, status));
    return true;
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const o = await getOrder(Number(id));
        if (!active || routeByStatus(o.status)) return;
        setOrder(o);

        const session = await createPayment(Number(id));
        if (!active) return;
        if (session.freeOrder) return router.replace(`/user/payment/${id}/confirmed`);
        if (!session.redirectUrl) throw new Error("Link pembayaran tidak tersedia");
        setUrl(session.redirectUrl);
      } catch (e) {
        if (active) setError(e.message || "Gagal memuat pembayaran");
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!order) return undefined;
    const timer = setInterval(() => {
      getOrder(Number(id)).then((o) => routeByStatus(o.status)).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [order?.id]);

  const seconds = useCountdown(parseExpiredAt(order?.expired_at ?? null));

  useEffect(() => {
    if (seconds !== 0) return;
    cancelOrder(Number(id))
      .catch(() => {})
      .finally(() => router.replace(`/user/payment/${id}/not-confirmed`));
  }, [seconds]);

  const check = async () => {
    try {
      const o = await getOrder(Number(id));
      if (!routeByStatus(o.status)) setMessage("Pembayaran belum kami terima. Coba lagi sebentar.");
    } catch (e) {
      setMessage(e.message || "Tidak dapat memeriksa status");
    }
  };

  if (error || !order) return <State error={error} />;

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6">
      <Card className="text-center">
        <h2 className="text-xl font-bold text-[#1F1A1C]">Pembayaran</h2>
        {seconds !== null && (
          <p className="mt-2 text-sm text-[#C2607A]">
            Batas waktu <b>{formatCountdown(seconds)}</b>
          </p>
        )}
        <p className="my-4 text-sm text-[#8C8388]">
          Halaman Midtrans terbuka di tab baru. Setelah membayar, kembali ke sini.
        </p>
        <button
          disabled={!url}
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
          className={primaryBtn}
        >
          {url ? "Buka Halaman Pembayaran" : "Menyiapkan pembayaran..."}
        </button>
        <button onClick={check} className={`${secondaryBtn} mt-2`}>
          Saya Sudah Bayar, Cek Status
        </button>
        {message && <p className="mt-3 text-xs text-[#8C8388]">{message}</p>}
      </Card>
    </main>
  );
}