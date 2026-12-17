"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Tag, Trash2 } from "lucide-react";
import { applyOrderVoucher, getOrder, removeOrderVoucher } from "../../../../lib/orderService";
import { Card, Row, State, primaryBtn, secondaryBtn, rupiah } from "../../../../components/user/OrderUI";

export default function CheckoutPage() {
  const { id } = useParams();
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleBack = () => {
    const historyIndex = window.history.state?.idx;
    if (Number.isInteger(historyIndex) && historyIndex > 0) router.back();
    else router.replace("/user/orders");
  };

  useEffect(() => {
    let active = true;
    getOrder(Number(id)).then((data) => active && setOrder(data))
      .catch((e) => active && setError(e.message || "Gagal memuat pesanan"));
    return () => { active = false; };
  }, [id]);

  const apply = async (event) => {
    event.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true); setMessage("");
    try {
      const updated = await applyOrderVoucher(Number(id), code.trim());
      setOrder((current) => current ? { ...current, ...updated } : current);
      setCode("");
      setMessageType("success");
      setMessage("Voucher berhasil diterapkan.");
    } catch (e) {
      setMessageType("error");
      setMessage(e.message || "Kode voucher tidak valid atau tidak memenuhi ketentuan.");
    }
    finally { setBusy(false); }
  };

  const remove = async (voucherCode) => {
    setBusy(true); setMessage("");
    try {
      const updated = await removeOrderVoucher(Number(id), voucherCode);
      setOrder((current) => current ? { ...current, ...updated } : current);
      setMessageType("success");
      setMessage("Voucher dihapus.");
    } catch (e) {
      setMessageType("error");
      setMessage(e.message || "Voucher gagal dihapus.");
    }
    finally { setBusy(false); }
  };

  if (error) return <main className="mx-auto max-w-xl px-4 py-10"><State error={error} /></main>;
  if (!order) return <main className="mx-auto max-w-xl px-4 py-10"><State loading /></main>;
  if ([order.subtotal, order.discount_amount, order.total].some((value) =>
    value == null || !Number.isFinite(Number(value))
  )) {
    return <main className="mx-auto max-w-xl px-4 py-10"><State error="Ringkasan harga order tidak valid." /></main>;
  }
  const vouchers = order.vouchers || [];
  const subtotal = Number(order.subtotal);
  const discount = Number(order.discount_amount);
  const total = Number(order.total);
  return <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
    <h1 className="mb-1 text-2xl font-bold text-[#20242B]">Checkout</h1>
    <p className="mb-6 text-sm text-[#111111]">Periksa ringkasan pesanan sebelum melanjutkan pembayaran.</p>
    <Card>
      <h2 className="mb-3 font-bold text-[#20242B]">Punya Kode Voucher?</h2>
      {vouchers.map((voucher) => <div key={voucher.voucher_code} className="mb-3 flex items-center justify-between rounded-xl bg-emerald-50 p-3 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-semibold text-emerald-800"><Tag size={16}/>{voucher.voucher_code}</span>
        <button type="button" disabled={busy} onClick={() => remove(voucher.voucher_code)} className="flex items-center gap-1 text-rose-600 disabled:opacity-50"><Trash2 size={15}/> Hapus Voucher</button>
      </div>)}
      <form onSubmit={apply} className="flex flex-col gap-2 sm:flex-row">
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Masukkan kode voucher" aria-label="Kode voucher" autoCapitalize="off" autoCorrect="off" disabled={busy} className="min-w-0 flex-1 rounded-xl border border-[#E3E6EA] px-3 py-3 text-sm outline-none placeholder:text-[#111111] focus:border-[#B28B32]" />
        <button disabled={busy || !code.trim()} className="rounded-xl bg-[#20242B] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Memeriksa…" : "Gunakan"}</button>
      </form>
      {message && <p role={messageType === "error" ? "alert" : "status"} className={`mt-3 text-sm ${messageType === "error" ? "text-rose-600" : "text-emerald-700"}`}>{message}</p>}
    </Card>
    <Card className="mt-4">
      <h2 className="mb-3 font-bold text-[#20242B]">Rincian pembayaran</h2>
      <Row label="Subtotal Tiket" labelClassName="text-[#111111]" value={rupiah(subtotal)} />
      {discount > 0 && <Row label={vouchers.length ? `Voucher Diskon (${vouchers.map((v) => v.voucher_code).join(", ")})` : "Voucher Diskon"} labelClassName="text-[#111111]" value={`− ${rupiah(discount)}`} />}
      <div className="my-3 border-t border-[#E3E6EA]" />
      <Row strong label="Total pembayaran" value={rupiah(total)} />
      <button type="button" disabled={busy} onClick={() => router.push(`/user/payment/${id}`)} className={`${primaryBtn} mt-5`}>Lanjut ke pembayaran</button>
      <button type="button" disabled={busy} onClick={handleBack} className={`${secondaryBtn} mt-2`}>Kembali</button>
    </Card>
  </main>;
}
