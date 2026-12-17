// app/user/events/[id]/booking/page.jsx
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, Tag, Trash2 } from "lucide-react";

import {
  applyOrderVoucher,
  createOrderWithItem,
  removeOrderVoucher,
  updateOrderItem,
} from "../../../../../lib/orderService";
import {
  fetchCategoriesByEvent,
  fetchEvent,
  getAvailableTicketCount,
  isTicketPurchasable,
} from "../../../../../lib/ticketCategoryService";
import { formatEventDate } from "../../../../../lib/event-utils";
import { Card, Row, State, primaryBtn, rupiah } from "../../../../../components/user/OrderUI";

const maxQty = (c) => Math.max(1, Math.min(getAvailableTicketCount(c), c.max_qty_per_user ?? 6));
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
  const [messageType, setMessageType] = useState("error");
  const [voucherCode, setVoucherCode] = useState("");
  const [draftOrder, setDraftOrder] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchEvent(id), fetchCategoriesByEvent(id)])
      .then(([ev, cats]) => {
        if (!active) return;
        const sorted = [...cats].sort((a, b) => a.price - b.price);
        const preferredId = new URLSearchParams(window.location.search).get(
          "ticketCategoryId",
        );
        const preferred = sorted.find(
          (category) =>
            String(category.id) === preferredId && isTicketPurchasable(category),
        );
        setEvent(ev);
        setCategories(sorted);
        setSelectedId(
          preferredId
            ? preferred?.id ?? null
            : sorted.find(isTicketPurchasable)?.id ?? null,
        );
        setMessage(
          preferredId && !preferred
            ? "Pilihan tiket sudah tidak tersedia. Silakan pilih kategori lain."
            : "",
        );
      })
      .catch((e) => active && setError(e.message || "Gagal memuat data"));
    return () => {
      active = false;
    };
  }, [id]);

  const selected = categories.find((c) => c.id === selectedId);
  const vouchers = draftOrder?.vouchers || [];
  const subtotal = Number(
    draftOrder?.subtotal ?? (selected ? selected.price * qty : 0),
  );
  const discount = Number(draftOrder?.discount_amount || 0);
  const total = Number(draftOrder?.total ?? subtotal);

  const handleBack = () => {
    const historyIndex = window.history.state?.idx;
    if (Number.isInteger(historyIndex) && historyIndex > 0) {
      router.back();
    } else {
      router.replace(`/user/events/${id}`);
    }
  };

  const changeSelection = async (categoryId, nextQty) => {
    if (busy) return;
    const nextCategory = categories.find((category) => category.id === categoryId);
    if (!nextCategory) return;

    if (draftOrder?.items?.[0]) {
      setBusy(true);
      setMessage("");
      try {
        const updated = await updateOrderItem(
          draftOrder.id,
          draftOrder.items[0].id,
          { ticketCategoryId: categoryId, qty: nextQty },
        );
        setDraftOrder(updated);
      } catch (e) {
        setMessage(e.message || "Pilihan tiket gagal diperbarui.");
        setMessageType("error");
        return;
      } finally {
        setBusy(false);
      }
    }

    setSelectedId(categoryId);
    setQty(nextQty);
  };

  const applyVoucher = async (event) => {
    event.preventDefault();
    const code = voucherCode.trim();
    if (!selected || !code || busy) return;

    setBusy(true);
    setMessage("");
    try {
      const order =
        draftOrder ||
        (await createOrderWithItem({
          ticketCategoryId: selected.id,
          qty,
        }));
      if (!draftOrder) setDraftOrder(order);

      const updated = await applyOrderVoucher(order.id, code);
      setDraftOrder({ ...order, ...updated });
      setVoucherCode("");
      setMessageType("success");
      setMessage(`Voucher ${code} berhasil digunakan.`);
    } catch (e) {
      setMessageType("error");
      setMessage(
        e.message || "Voucher tidak valid atau tidak memenuhi persyaratan.",
      );
    } finally {
      setBusy(false);
    }
  };

  const deleteVoucher = async (code) => {
    if (!draftOrder || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const updated = await removeOrderVoucher(draftOrder.id, code);
      setDraftOrder({ ...draftOrder, ...updated });
      setMessageType("success");
      setMessage("Voucher berhasil dihapus.");
    } catch (e) {
      setMessageType("error");
      setMessage(e.message || "Voucher gagal dihapus.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const order = draftOrder?.items?.[0]
        ? await updateOrderItem(
            draftOrder.id,
            draftOrder.items[0].id,
            { ticketCategoryId: selected.id, qty },
          )
        : await createOrderWithItem({
            ticketCategoryId: selected.id,
            qty,
          });
      router.push(`/user/checkout/${order.id}`);
    } catch (e) {
      setMessage(e.message || "Gagal memesan, coba lagi.");
      setBusy(false);
    }
  };

  if (error || !event) return <State error={error} />;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <button
        type="button"
        onClick={handleBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#111111] hover:text-[#C2607A]"
      >
        <ArrowLeft size={16} />
        Kembali
      </button>
      <h2 className="text-xl font-bold text-[#1F1A1C]">Pilih Tiket</h2>
      <p className="mb-6 text-sm text-[#111111]">
        {event.title} • {formatEventDate(event.event_date)}
      </p>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {categories.length === 0 && (
            <Card><p className="text-sm text-[#111111]">Belum ada tiket yang dijual.</p></Card>
          )}
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={!isTicketPurchasable(c) || busy}
              onClick={() => changeSelection(c.id, 1)}
              className={`flex w-full items-center justify-between gap-3 rounded-2xl border bg-white p-4 text-left transition disabled:opacity-50 ${
                c.id === selectedId
                  ? "border-[#F191AC] ring-2 ring-[#F191AC]/30"
                  : "border-[#EFEAEB] hover:border-[#F4BBC9]"
              }`}
            >
              <span>
                <span className="block font-bold text-[#1F1A1C]">{c.name}</span>
              <span className="text-xs text-[#111111]">
                  {isTicketPurchasable(c)
                    ? `Tersisa ${getAvailableTicketCount(c)} tiket`
                    : "Tidak tersedia"}
                </span>
              </span>
              <span className="font-bold text-[#C2607A]">{rupiah(c.price)}</span>
            </button>
          ))}

          <Card>
            <h3 className="mb-3 font-bold text-[#1F1A1C]">
              Punya Kode Voucher?
            </h3>
            {vouchers.map((voucher) => (
              <div
                key={voucher.voucher_code}
                className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-emerald-50 p-3 text-sm"
              >
                <span className="flex items-center gap-2 font-semibold text-emerald-800">
                  <Tag size={16} />
                  {voucher.voucher_code}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteVoucher(voucher.voucher_code)}
                  className="inline-flex items-center gap-1 text-rose-600 disabled:opacity-50"
                >
                  <Trash2 size={15} />
                  Hapus Voucher
                </button>
              </div>
            ))}
            <form onSubmit={applyVoucher} className="flex flex-col gap-2 sm:flex-row">
              <input
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                placeholder="Masukkan kode voucher"
                aria-label="Kode voucher"
                autoCapitalize="off"
                autoCorrect="off"
                disabled={busy || !selected}
                className="min-w-0 flex-1 rounded-xl border border-[#E3E6EA] px-3 py-3 text-sm text-[#111111] outline-none placeholder:text-[#111111] focus:border-[#B28B32]"
              />
              <button
                type="submit"
                disabled={busy || !selected || !voucherCode.trim()}
                className="rounded-xl bg-[#20242B] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Memproses..." : "Gunakan"}
              </button>
            </form>
            {message && (
              <p
                role={messageType === "error" ? "alert" : "status"}
                className={`mt-3 text-sm ${messageType === "error" ? "text-rose-600" : "text-emerald-700"}`}
              >
                {message}
              </p>
            )}
          </Card>
        </div>

        <aside>
          <Card className="lg:sticky lg:top-24">
            {selected && (
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-[#1F1A1C]">
                  Jumlah (maks. {maxQty(selected)})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    aria-label="Kurangi"
                    disabled={busy || qty <= 1}
                    className={stepBtn}
                    onClick={() =>
                      changeSelection(selected.id, Math.max(1, qty - 1))
                    }
                  >
                    <Minus size={16} />
                  </button>
                  <b className="text-[#1F1A1C]">{qty}</b>
                  <button
                    aria-label="Tambah"
                    disabled={busy || qty >= maxQty(selected)}
                    className={stepBtn}
                    onClick={() =>
                      changeSelection(
                        selected.id,
                        Math.min(maxQty(selected), qty + 1),
                      )
                    }
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            )}
            <Row label="Subtotal Tiket" labelClassName="text-[#111111]" value={rupiah(subtotal)} />
            {discount > 0 && (
              <Row
                label="Voucher Diskon"
                labelClassName="text-[#111111]"
                value={`− ${rupiah(discount)}`}
              />
            )}
            <div className="my-3 border-t border-[#E3E6EA]" />
            <Row strong label="Total pembayaran" value={rupiah(total)} />
            <button disabled={!selected || busy} onClick={submit} className={`${primaryBtn} mt-4`}>
              {busy ? "Memproses..." : "Lanjutkan"}
            </button>
          </Card>
        </aside>
      </div>
    </main>
  );
}