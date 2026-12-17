"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CreditCard, Ticket } from "lucide-react";

import { getOrder, parseExpiredAt } from "../../../../lib/orderService";
import { fetchCategory, fetchEvent } from "../../../../lib/ticketCategoryService";

const ORDER_STATUS = {
  pending: { label: "Menunggu pembayaran", className: "bg-amber-50 text-amber-800" },
  paid: { label: "Dibayar", className: "bg-emerald-50 text-emerald-800" },
  expired: { label: "Kedaluwarsa", className: "bg-slate-100 text-slate-800" },
  cancelled: { label: "Dibatalkan", className: "bg-rose-50 text-rose-700" },
  refunded: { label: "Direfund", className: "bg-violet-50 text-violet-800" },
};

const PAYMENT_STATUS = {
  pending: "Menunggu",
  success: "Berhasil",
  failed: "Gagal",
  expired: "Kedaluwarsa",
};

function rupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await getOrder(Number(id));
        const resolvedLines = await Promise.all(
          (data.items || []).map(async (item) => {
            try {
              const category = await fetchCategory(item.ticket_category_id);
              let event = null;
              try {
                event = await fetchEvent(category.event_id);
              } catch {
                event = null;
              }
              return { item, category, event };
            } catch {
              return { item, category: null, event: null };
            }
          }),
        );
        if (active) {
          setOrder(data);
          setLines(resolvedLines);
        }
      } catch (e) {
        if (active) setError(e.message || "Gagal memuat detail pesanan.");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleBack = () => {
    const historyIndex = window.history.state?.idx;
    if (Number.isInteger(historyIndex) && historyIndex > 0) router.back();
    else router.replace("/user/orders");
  };

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8">
        <button onClick={handleBack} className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-[#111111]">
          <ArrowLeft size={17} /> Kembali
        </button>
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      </main>
    );
  }
  if (!order) {
    return <main className="mx-auto max-w-2xl px-4 py-10 text-center text-[#111111]">Memuat detail pesanan...</main>;
  }

  const latestPayment = order.payments?.[order.payments.length - 1];
  const status = ORDER_STATUS[order.status] || {
    label: order.status || "Status tidak diketahui",
    className: "bg-slate-100 text-slate-800",
  };
  const expiredAt = parseExpiredAt(order.expired_at);
  const canContinue =
    order.status === "pending" &&
    Array.isArray(order.items) &&
    order.items.length > 0 &&
    (!expiredAt || (now > 0 && expiredAt > now));

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <button onClick={handleBack} className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-[#111111] hover:text-[#C2607A]">
        <ArrowLeft size={17} /> Pesanan Saya
      </button>
      <section className="rounded-2xl border border-[#EFEAEB] bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#111111]">Nomor Pesanan</p>
            <h1 className="mt-1 font-mono text-lg font-bold text-[#1F1A1C]">
              {order.order_number || `#${order.id}`}
            </h1>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}>
            {status.label}
          </span>
        </div>

        <div className="mt-5 grid gap-3 border-y border-[#EFEAEB] py-4 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <CreditCard size={17} className="mt-0.5 text-[#C2607A]" />
            <div>
              <p className="text-xs text-[#111111]">Status pembayaran</p>
              <p className="text-sm font-semibold text-[#1F1A1C]">
                {PAYMENT_STATUS[latestPayment?.status] || (order.status === "paid" ? "Berhasil" : "Belum dimulai")}
              </p>
            </div>
          </div>
          <div>
            <p className="text-xs text-[#111111]">Total pembayaran</p>
            <p className="text-sm font-bold text-[#1F1A1C]">{rupiah(order.total)}</p>
          </div>
        </div>

        <h2 className="mb-3 mt-5 flex items-center gap-2 text-sm font-bold text-[#1F1A1C]">
          <Ticket size={17} className="text-[#C2607A]" /> Detail tiket
        </h2>
        <ul className="space-y-3">
          {lines.map(({ item, category, event }, index) => (
            <li key={item.id || index} className="rounded-xl bg-[#FAFAFA] p-3">
              <p className="font-semibold text-[#1F1A1C]">
                {event?.title || "Event"}
              </p>
              <p className="mt-1 text-sm text-[#111111]">
                {category?.name || `Kategori tiket #${item.ticket_category_id}`} · {item.qty} tiket
              </p>
              <p className="mt-1 text-sm font-semibold text-[#1F1A1C]">
                {rupiah(item.subtotal)}
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-5 space-y-2 border-t border-[#EFEAEB] pt-4 text-sm">
          <div className="flex justify-between gap-4 text-[#111111]">
            <span>Subtotal Tiket</span><span>{rupiah(order.subtotal)}</span>
          </div>
          {Number(order.discount_amount) > 0 && (
            <div className="flex justify-between gap-4 text-[#111111]">
              <span>Diskon Voucher{order.voucher_code ? ` (${order.voucher_code})` : ""}</span>
              <span>− {rupiah(order.discount_amount)}</span>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t border-[#EFEAEB] pt-3 font-bold text-[#1F1A1C]">
            <span>Total</span><span>{rupiah(order.total)}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {canContinue && (
            <Link href={`/user/payment/${order.id}`} className="flex-1 rounded-xl bg-[#C2607A] px-4 py-3 text-center text-sm font-bold text-white">
              Lanjutkan Pembayaran
            </Link>
          )}
          {order.status === "paid" && (
            <Link href="/user/tickets" className="flex-1 rounded-xl bg-[#C2607A] px-4 py-3 text-center text-sm font-bold text-white">
              Lihat Tiket Saya
            </Link>
          )}
          <Link href="/user/orders" className="rounded-xl border border-[#EFEAEB] px-4 py-3 text-center text-sm font-semibold text-[#111111]">
            Semua Pesanan
          </Link>
        </div>
      </section>
    </main>
  );
}
