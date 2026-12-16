"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { getToken } from "@/lib/api";
import {
  AdminAlert,
  AdminModal,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api";
const VOUCHERS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/vouchers`;
const EVENTS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/events`;

async function apiFetch(url, options = {}) {
  const token = getToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new Error(payload?.message || `Terjadi kesalahan server (${res.status})`);
  }

  return payload;
}

function extractArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  return [];
}

const TYPE_META = {
  percentage: "Persentase",
  fixed: "Nominal Tetap",
};

function formatRupiah(value) {
  const num = Number(value) || 0;
  return `Rp ${num.toLocaleString("id-ID")}`;
}

function formatCompactRupiah(value) {
  const num = Number(value) || 0;
  if (num >= 1000000) {
    const jt = num / 1000000;
    return `Rp${jt % 1 === 0 ? jt : jt.toFixed(1)}jt`;
  }
  if (num >= 1000) {
    const rb = num / 1000;
    return `Rp${rb % 1 === 0 ? rb : rb.toFixed(1)}rb`;
  }
  return `Rp${num}`;
}

function formatNilai(voucher) {
  if (voucher.type === "percentage") {
    const maks =
      voucher.max_discount !== null && voucher.max_discount !== undefined
        ? ` (maks ${formatCompactRupiah(voucher.max_discount)})`
        : "";
    return `${Number(voucher.discount)}%${maks}`;
  }
  return formatRupiah(voucher.discount);
}

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Ags", "Sep", "Okt", "Nov", "Des",
];

function formatPeriod(startValue, endValue) {
  if (!startValue || !endValue) return "-";
  const start = new Date(`${startValue}T00:00:00`);
  const end = new Date(`${endValue}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "-";

  const sameMonth =
    start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();

  if (sameMonth) {
    return `${start.getDate().toString().padStart(2, "0")}–${end
      .getDate()
      .toString()
      .padStart(2, "0")} ${MONTHS_SHORT[start.getMonth()]} ${start.getFullYear()}`;
  }

  return `${start.getDate().toString().padStart(2, "0")} ${
    MONTHS_SHORT[start.getMonth()]
  }–${end.getDate().toString().padStart(2, "0")} ${MONTHS_SHORT[end.getMonth()]}`;
}

function eventLabel(events, eventId) {
  if (!eventId) return "Semua Event";
  const found = events.find((ev) => String(ev.id) === String(eventId));
  return found ? found.title : "-";
}

const EMPTY_FORM = {
  event_id: "",
  code: "",
  type: "percentage",
  discount: "",
  min_transaction: "0",
  max_discount: "",
  quota: "",
  status: "draft",
  allow_combination: true,
  start_date: "",
  end_date: "",
};

function VoucherModal({ open, onClose, onSubmit, initialData, saving, events }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (open) {
      setForm({
        event_id: initialData?.event_id ?? events[0]?.id ?? "",
        code: initialData?.code || "",
        type: initialData?.type || "percentage",
        discount: initialData?.discount ?? "",
        min_transaction: initialData?.min_transaction ?? "0",
        max_discount: initialData?.max_discount ?? "",
        quota: initialData?.quota ?? "",
        status: initialData?.status || "draft",
        allow_combination: initialData?.allow_combination !== false,
        start_date: initialData?.start_date || "",
        end_date: initialData?.end_date || "",
      });
      setError("");
    }
  }, [open, initialData, events]);

  if (!open) return null;

  const handleChange = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };
  const handleCheckbox = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.checked }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.code.trim()) return setError("Kode voucher wajib diisi");
    if (form.discount === "" || Number(form.discount) <= 0)
      return setError("Nilai diskon wajib diisi dan lebih dari 0");
    if (form.type === "percentage" && Number(form.discount) > 100)
      return setError("Diskon persentase tidak boleh lebih dari 100");
    if (form.quota === "" || Number(form.quota) < 1)
      return setError("Kuota minimal 1");
    if (!form.start_date || !form.end_date)
      return setError("Periode voucher wajib diisi");
    if (!form.event_id) return setError("Event wajib dipilih");
    if (form.end_date < form.start_date)
      return setError("Tanggal selesai tidak boleh sebelum tanggal mulai");

    setError("");

    const payload = {
      event_id: form.event_id === "" ? null : Number(form.event_id),
      code: form.code.trim().toUpperCase(),
      type: form.type,
      discount: Number(form.discount),
      min_transaction: Number(form.min_transaction) || 0,
      max_discount:
        form.type === "percentage" && form.max_discount !== ""
          ? Number(form.max_discount)
          : null,
      quota: Number(form.quota),
      status: form.status,
      allow_combination: form.allow_combination,
      start_date: form.start_date,
      end_date: form.end_date,
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err?.message || "Gagal menyimpan voucher");
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      disabled={saving}
      maxWidth="max-w-lg"
      title={isEdit ? "Edit Voucher" : "Tambah Voucher"}
      subtitle="Atur kode promo, nominal diskon, kuota, dan masa berlaku."
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={adminClasses.btnSecondary}
          >
            Batal
          </button>
          <button
            type="submit"
            form="voucher-form"
            disabled={saving}
            className={adminClasses.btnPrimary}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Simpan Perubahan" : "Tambah Voucher"}
          </button>
        </>
      }
    >
      <form id="voucher-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>Kode Voucher</label>
            <input
              type="text"
              value={form.code}
              onChange={handleChange("code")}
              placeholder="SMENCORE10"
              disabled={saving}
              className={`${adminClasses.input} font-mono uppercase`}
            />
          </div>
          <div>
            <label className={adminClasses.label}>Tipe</label>
            <select
              value={form.type}
              onChange={handleChange("type")}
              disabled={saving}
              className={`${adminClasses.select} w-full`}
            >
              <option value="percentage">Persentase</option>
              <option value="fixed">Nominal Tetap</option>
            </select>
          </div>
        </div>

        <div>
          <label className={adminClasses.label}>Event</label>
          <select
            value={form.event_id}
            onChange={handleChange("event_id")}
            disabled={saving}
            className={`${adminClasses.select} w-full`}
          >
            <option value="" disabled>
              Pilih Event
            </option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>Status Voucher</label>
            <select
              value={form.status}
              onChange={handleChange("status")}
              disabled={saving}
              className={`${adminClasses.select} w-full`}
            >
              <option value="draft">Draft</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>
          <label className="flex items-center gap-2.5 self-end pb-2 text-sm font-medium text-[#3A252D]">
            <input
              type="checkbox"
              checked={form.allow_combination}
              onChange={handleCheckbox("allow_combination")}
              disabled={saving}
              className="h-4 w-4 rounded accent-[#3A252D]"
            />
            Dapat dikombinasikan
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>
              {form.type === "percentage" ? "Diskon (%)" : "Diskon (Rp)"}
            </label>
            <input
              type="number"
              min="0"
              max={form.type === "percentage" ? 100 : undefined}
              value={form.discount}
              onChange={handleChange("discount")}
              placeholder={form.type === "percentage" ? "10" : "50000"}
              disabled={saving}
              className={adminClasses.input}
            />
          </div>

          {form.type === "percentage" ? (
            <div>
              <label className={adminClasses.label}>
                Maks. Diskon (Rp){" "}
                <span className="font-normal lowercase text-[#3A252D]/45">
                  (opsional)
                </span>
              </label>
              <input
                type="number"
                min="0"
                value={form.max_discount}
                onChange={handleChange("max_discount")}
                placeholder="100000"
                disabled={saving}
                className={adminClasses.input}
              />
            </div>
          ) : (
            <div>
              <label className={adminClasses.label}>Kuota</label>
              <input
                type="number"
                min="1"
                value={form.quota}
                onChange={handleChange("quota")}
                placeholder="500"
                disabled={saving}
                className={adminClasses.input}
              />
            </div>
          )}
        </div>

        {form.type === "percentage" && (
          <div>
            <label className={adminClasses.label}>Kuota</label>
            <input
              type="number"
              min="1"
              value={form.quota}
              onChange={handleChange("quota")}
              placeholder="500"
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
        )}

        <div>
          <label className={adminClasses.label}>Minimal Transaksi (Rp)</label>
          <input
            type="number"
            min="0"
            value={form.min_transaction}
            onChange={handleChange("min_transaction")}
            placeholder="300000"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>Tanggal Mulai</label>
            <input
              type="date"
              value={form.start_date}
              onChange={handleChange("start_date")}
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
          <div>
            <label className={adminClasses.label}>Tanggal Selesai</label>
            <input
              type="date"
              value={form.end_date}
              onChange={handleChange("end_date")}
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
        </div>

        {error && <AdminAlert type="error">{error}</AdminAlert>}
      </form>
    </AdminModal>
  );
}

function DeleteConfirmModal({ open, voucher, onCancel, onConfirm, deleting }) {
  return (
    <AdminModal
      open={open}
      onClose={onCancel}
      disabled={deleting}
      maxWidth="max-w-sm"
      title="Hapus Voucher?"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className={adminClasses.btnSecondary}
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className={adminClasses.btnDestructive}
          >
            {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
            Hapus
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-[#3A252D]/75">
        Voucher{" "}
        <span className="font-mono font-semibold text-[#3A252D]">
          {voucher?.code}
        </span>{" "}
        akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
      </p>
    </AdminModal>
  );
}

function SkeletonRow() {
  return (
    <tr className={adminClasses.tableRow}>
      {Array.from({ length: 9 }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <div className="h-4 w-20 animate-pulse rounded bg-[#FAE6E7]" />
        </td>
      ))}
    </tr>
  );
}

export default function VoucherManagementPage() {
  const [vouchers, setVouchers] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [voucherRes, eventRes] = await Promise.all([
        apiFetch(`${VOUCHERS_ENDPOINT}/`, { method: "GET" }),
        apiFetch(`${EVENTS_ENDPOINT}/`, { method: "GET" }).catch(() => ({
          data: [],
        })),
      ]);
      setVouchers(extractArray(voucherRes));
      setEvents(extractArray(eventRes));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredVouchers = vouchers.filter((v) =>
    v.code?.toLowerCase().includes(search.toLowerCase())
  );

  const openAddModal = () => {
    setEditingVoucher(null);
    setModalOpen(true);
  };

  const openEditModal = (voucher) => {
    setEditingVoucher(voucher);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingVoucher(null);
  };

  const handleSubmitVoucher = async (payload) => {
    setSaving(true);
    try {
      if (editingVoucher) {
        const res = await apiFetch(`${VOUCHERS_ENDPOINT}/${editingVoucher.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setVouchers((prev) =>
          prev.map((v) => (v.id === editingVoucher.id ? res.data : v))
        );
      } else {
        const res = await apiFetch(`${VOUCHERS_ENDPOINT}/`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setVouchers((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
      setEditingVoucher(null);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (voucher, status) => {
    setUpdatingStatus(voucher.id);
    setErrorMsg("");
    try {
      const res = await apiFetch(`${VOUCHERS_ENDPOINT}/${voucher.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setVouchers((prev) =>
        prev.map((item) => (item.id === voucher.id ? res.data : item))
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`${VOUCHERS_ENDPOINT}/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setVouchers((prev) => prev.filter((v) => v.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Promotions & Discounts"
        title="Manajemen Voucher"
        description="Kode promo, potongan persentase, dan kuota diskon untuk event yang dikelola."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className={adminClasses.btnPrimary}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Voucher</span>
          </button>
        }
      />

      {/* SEARCH */}
      <section className={`${adminClasses.card} p-4`}>
        <div className="relative w-full sm:max-w-sm">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode voucher..."
            className={`${adminClasses.input} pl-10`}
          />
        </div>
      </section>

      {errorMsg && <AdminAlert type="error">{errorMsg}</AdminAlert>}

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">Kode</th>
                <th className="px-5 py-3.5">Tipe</th>
                <th className="px-5 py-3.5">Nilai</th>
                <th className="px-5 py-3.5">Min. Transaksi</th>
                <th className="px-5 py-3.5">Kuota</th>
                <th className="px-5 py-3.5">Periode</th>
                <th className="px-5 py-3.5">Event</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <>
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </>
              )}

              {!loading && filteredVouchers.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-sm text-[#3A252D]/55">
                    {search ? "Voucher tidak ditemukan." : "Belum ada voucher."}
                  </td>
                </tr>
              )}

              {!loading &&
                filteredVouchers.map((voucher) => (
                  <tr key={voucher.id} className={adminClasses.tableRow}>
                    <td className="px-5 py-4">
                      <span className="inline-block rounded-lg border border-[#F191AC]/50 bg-[#FAE6E7] px-2.5 py-1 font-mono text-xs font-semibold text-[#9B4963]">
                        {voucher.code}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-[#3A252D]/80">
                      {TYPE_META[voucher.type] || voucher.type}
                    </td>
                    <td className="px-5 py-4 font-mono font-semibold text-[#3A252D]">
                      {formatNilai(voucher)}
                    </td>
                    <td className="px-5 py-4 font-mono text-[#3A252D]/80 tabular-nums">
                      {formatRupiah(voucher.min_transaction)}
                    </td>
                    <td className="px-5 py-4 font-mono font-medium text-[#3A252D]">
                      {voucher.quota}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/65">
                      {formatPeriod(voucher.start_date, voucher.end_date)}
                    </td>
                    <td className="px-5 py-4 text-[#3A252D]/80">
                      {eventLabel(events, voucher.event_id)}
                    </td>
                    <td className="px-5 py-4">
                      <select
                        value={voucher.status}
                        onChange={(event) =>
                          handleStatusChange(voucher, event.target.value)
                        }
                        disabled={updatingStatus === voucher.id}
                        aria-label={`Status voucher ${voucher.code}`}
                        className="h-8 rounded-lg border border-[#3A252D]/15 bg-white px-2.5 text-xs font-semibold text-[#3A252D] outline-none focus:border-[#C65C7F] disabled:opacity-50"
                      >
                        <option value="draft">Draft</option>
                        <option value="active">Aktif</option>
                        <option value="inactive">Nonaktif</option>
                      </select>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(voucher)}
                          className={adminClasses.btnIcon}
                          title="Edit voucher"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(voucher)}
                          className={adminClasses.btnIconDanger}
                          title="Hapus voucher"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <VoucherModal
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmitVoucher}
        initialData={editingVoucher}
        saving={saving}
        events={events}
      />

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        voucher={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        deleting={deleting}
      />
    </main>
  );
}
