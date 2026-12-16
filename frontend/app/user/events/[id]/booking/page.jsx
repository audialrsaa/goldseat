// app/user/events/[id]/booking/page.jsx
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";

import { createOrderWithItem } from "../../../../../lib/orderService";
import { fetchCategoriesByEvent, fetchEvent } from "../../../../../lib/ticketCategoryService";
import { formatEventDate } from "../../../../../lib/event-utils";
import { Card, Row, State, primaryBtn, rupiah } from "../../../../../components/user/OrderUI";

const available = (c) => Math.max(0, c.available ?? c.stock - c.sold - (c.reserved ?? 0));
const purchasable = (c) => c.active && available(c) > 0;
const maxQty = (c) => Math.max(1, Math.min(available(c), c.max_qty_per_user ?? 6));
const stepBtn = "flex h-9 w-9 items-center justify-center rounded-full bg-[#FDF0F4] text-[#C2607A]";

export default function BookingPage() {
  const { id } = useParams();
  const router = useRouter();
  const [event, setEvent] = useState(null);
  const [categories, setCategories] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchEvent(id), fetchCategoriesByEvent(id)])
      .then(([ev, cats]) => {
        if (!active) return;
        const sorted = [...cats].sort((a, b) => a.price - b.price);
        setEvent(ev);
        setCategories(sorted);
        setSelectedId(sorted.find(purchasable)?.id ?? null);
      })
      .catch((e) => active && setError(e.message || "Gagal memuat data"));
    return () => {
      active = false;
    };
  }, [id]);

  const selected = categories.find((c) => c.id === selectedId);

  const submit = async () => {
    setBusy(true);
    setMessage("");
    try {
      const order = await createOrderWithItem({ ticketCategoryId: selected.id, qty });
      router.replace(`/user/payment/${order.id}`);
    } catch (e) {
      setMessage(e.message || "Gagal memesan, coba lagi.");
      setBusy(false);
    }
  };

  if (error || !event) return <State error={error} />;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <h2 className="text-xl font-bold text-[#1F1A1C]">Pilih Tiket</h2>
      <p className="mb-6 text-sm text-[#8C8388]">
        {event.title} • {formatEventDate(event.event_date)}
      </p>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {categories.length === 0 && (
            <Card><p className="text-sm text-[#8C8388]">Belum ada tiket yang dijual.</p></Card>
          )}
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={!purchasable(c)}
              onClick={() => {
                setSelectedId(c.id);
                setQty(1);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-2xl border bg-white p-4 text-left transition disabled:opacity-50 ${
                c.id === selectedId
                  ? "border-[#F191AC] ring-2 ring-[#F191AC]/30"
                  : "border-[#EFEAEB] hover:border-[#F4BBC9]"
              }`}
            >
              <span>
                <span className="block font-bold text-[#1F1A1C]">{c.name}</span>
                <span className="text-xs text-[#8C8388]">
                  {purchasable(c) ? `Tersisa ${available(c)} tiket` : "Tidak tersedia"}
                </span>
              </span>
              <span className="font-bold text-[#C2607A]">{rupiah(c.price)}</span>
            </button>
          ))}
        </div>

        <aside>
          <Card className="lg:sticky lg:top-24">
            {selected && (
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-[#1F1A1C]">
                  Jumlah (maks. {maxQty(selected)})
                </span>
                <div className="flex items-center gap-3">
                  <button aria-label="Kurangi" className={stepBtn} onClick={() => setQty((q) => Math.max(1, q - 1))}>
                    <Minus size={16} />
                  </button>
                  <b className="text-[#1F1A1C]">{qty}</b>
                  <button aria-label="Tambah" className={stepBtn} onClick={() => setQty((q) => Math.min(maxQty(selected), q + 1))}>
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            )}
            <Row strong label="Subtotal" value={rupiah(selected ? selected.price * qty : 0)} />
            <button disabled={!selected || busy} onClick={submit} className={`${primaryBtn} mt-4`}>
              {busy ? "Memproses..." : "Lanjutkan"}
            </button>
            {message && <p className="mt-2 text-xs text-rose-600">{message}</p>}
          </Card>
        </aside>
      </div>
    </main>
  );
}