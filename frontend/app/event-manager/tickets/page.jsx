"use client";

import { useEffect, useState, useCallback } from "react";
import { ChevronDown, Loader2, Pencil, Plus, Trash2 } from "lucide-react";

import { getToken } from "@/lib/api";
import SeatMap from "@/components/event-manager/SeatMap";
import {
  AdminAlert,
  AdminModal,
  AdminPageHeader,
  AdminToggle,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api";

async function apiFetch(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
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
    throw new Error(payload?.message || "Terjadi kesalahan pada server");
  }

  return payload;
}

function formatRupiah(value) {
  const num = Number(value) || 0;
  return `Rp ${num.toLocaleString("id-ID")}`;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

function formatShortDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function formatSalePeriod(start, end) {
  const s = formatShortDate(start);
  const e = formatShortDate(end);
  if (!s && !e) return "-";
  if (s && e) return `${s} – ${e}`;
  return s || e;
}

function formatMaxQty(value) {
  if (value === null || value === undefined || value === "") return "-";
  return `${value}/user`;
}

function EventDropdown({ events, value, onChange, loading }) {
  const [open, setOpen] = useState(false);
  const selected = events.find((ev) => String(ev.id) === String(value));

  return (
    <div className="relative w-full sm:w-auto">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={loading || events.length === 0}
        className="flex h-10 w-full min-w-[260px] items-center justify-between gap-3 rounded-xl border border-[#3A252D]/15 bg-white px-3.5 text-sm font-medium text-[#3A252D] transition hover:border-[#C65C7F]/50 disabled:opacity-50 sm:w-auto"
      >
        <span className="truncate">
          {loading
            ? "Memuat event..."
            : selected?.title || selected?.name || "Pilih event"}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[#3A252D]/50" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-[#3A252D]/12 bg-white py-1 shadow-xl shadow-[#3A252D]/10">
            {events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => {
                  onChange(ev.id);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left text-sm transition ${
                  String(ev.id) === String(value)
                    ? "bg-[#FAE6E7] font-semibold text-[#9B4963]"
                    : "text-[#3A252D] hover:bg-[#F7EEED]"
                }`}
              >
                {ev.title || ev.name}
              </button>
            ))}
            {events.length === 0 && (
              <div className="px-3.5 py-3 text-sm text-[#3A252D]/55">
                Belum ada event
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const EMPTY_CATEGORY_FORM = {
  name: "",
  price: "",
  stock: "",
  active: true,
  sale_start_at: "",
  sale_end_at: "",
  max_qty_per_user: "",
};

function CategoryModal({
  open,
  onClose,
  onSubmit,
  initialData,
  saving,
  eventLabel,
}) {
  const [form, setForm] = useState(EMPTY_CATEGORY_FORM);
  const [error, setError] = useState("");
  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (open) {
      setForm({
        name: initialData?.name || "",
        price: initialData?.price ?? "",
        stock: initialData?.stock ?? "",
        active: initialData?.active ?? true,
        sale_start_at: initialData?.sale_start_at
          ? initialData.sale_start_at.slice(0, 16)
          : "",
        sale_end_at: initialData?.sale_end_at
          ? initialData.sale_end_at.slice(0, 16)
          : "",
        max_qty_per_user: initialData?.max_qty_per_user ?? "",
      });
      setError("");
    }
  }, [open, initialData]);

  if (!open) return null;

  const handleChange = (key) => (e) => {
    const value =
      e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Nama kategori wajib diisi");
      return;
    }
    if (form.price === "" || Number(form.price) < 0) {
      setError("Harga wajib diisi dan tidak boleh negatif");
      return;
    }
    if (form.stock === "" || Number(form.stock) < 0) {
      setError("Stok wajib diisi dan tidak boleh negatif");
      return;
    }

    setError("");
    const payload = {
      name: form.name.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      active: Boolean(form.active),
      sale_start_at: form.sale_start_at || null,
      sale_end_at: form.sale_end_at || null,
      max_qty_per_user:
        form.max_qty_per_user === "" ? null : Number(form.max_qty_per_user),
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err?.message || "Gagal menyimpan kategori tiket");
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      disabled={saving}
      maxWidth="max-w-lg"
      title={isEdit ? "Edit Kategori Tiket" : "Tambah Kategori Tiket"}
      subtitle={eventLabel ? `Untuk event: ${eventLabel}` : undefined}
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
            form="ticket-category-form"
            disabled={saving}
            className={adminClasses.btnPrimary}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Simpan Perubahan" : "Tambah Kategori"}
          </button>
        </>
      }
    >
      <form id="ticket-category-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={adminClasses.label}>Nama Kategori</label>
          <input
            type="text"
            value={form.name}
            onChange={handleChange("name")}
            placeholder="Contoh: VIP Standing"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>Harga (Rp)</label>
            <input
              type="number"
              min="0"
              value={form.price}
              onChange={handleChange("price")}
              placeholder="2850000"
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
          <div>
            <label className={adminClasses.label}>Stok</label>
            <input
              type="number"
              min="0"
              value={form.stock}
              onChange={handleChange("stock")}
              placeholder="1200"
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>Jadwal Jual Mulai</label>
            <input
              type="datetime-local"
              value={form.sale_start_at}
              onChange={handleChange("sale_start_at")}
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
          <div>
            <label className={adminClasses.label}>Jadwal Jual Selesai</label>
            <input
              type="datetime-local"
              value={form.sale_end_at}
              onChange={handleChange("sale_end_at")}
              disabled={saving}
              className={adminClasses.input}
            />
          </div>
        </div>

        <div>
          <label className={adminClasses.label}>
            Batas Beli per User{" "}
            <span className="font-normal lowercase text-[#3A252D]/45">(opsional)</span>
          </label>
          <input
            type="number"
            min="0"
            value={form.max_qty_per_user}
            onChange={handleChange("max_qty_per_user")}
            placeholder="4"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#3A252D]/15 bg-[#FDF7F7] px-3.5 py-2.5">
          <span className="text-sm font-medium text-[#3A252D]">Status Aktif</span>
          <AdminToggle
            checked={form.active}
            onChange={(v) => setForm((prev) => ({ ...prev, active: v }))}
            disabled={saving}
            label="Status Aktif"
          />
        </div>

        {error && <AdminAlert type="error">{error}</AdminAlert>}
      </form>
    </AdminModal>
  );
}

function DeleteConfirmModal({ open, category, onCancel, onConfirm, deleting }) {
  return (
    <AdminModal
      open={open}
      onClose={onCancel}
      disabled={deleting}
      maxWidth="max-w-sm"
      title="Hapus Kategori Tiket?"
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
        Kategori{" "}
        <span className="font-semibold text-[#3A252D]">{category?.name}</span>{" "}
        beserta seluruh kursi di dalamnya akan dihapus. Tindakan ini tidak dapat
        dibatalkan.
      </p>
    </AdminModal>
  );
}

function SkeletonRow() {
  return (
    <tr className={adminClasses.tableRow}>
      {Array.from({ length: 8 }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <div className="h-4 w-20 animate-pulse rounded bg-[#FAE6E7]" />
        </td>
      ))}
    </tr>
  );
}

export default function TiketKursiPage() {
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState(null);

  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [seats, setSeats] = useState([]);
  const [seatsLoading, setSeatsLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const selectedEvent = events.find(
    (ev) => String(ev.id) === String(selectedEventId)
  );
  const selectedCategory = categories.find(
    (c) => String(c.id) === String(selectedCategoryId)
  );

  useEffect(() => {
    (async () => {
      setEventsLoading(true);
      try {
        const res = await apiFetch("/events/", { method: "GET" });
        const data = Array.isArray(res?.data) ? res.data : [];
        setEvents(data);
        if (data.length > 0) setSelectedEventId(data[0].id);
      } catch (err) {
        setErrorMsg(err.message);
      } finally {
        setEventsLoading(false);
      }
    })();
  }, []);

  const fetchCategories = useCallback(async (eventId) => {
    if (!eventId) return;
    setCategoriesLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch(`/ticket-categories/event/${eventId}`, {
        method: "GET",
      });
      const data = Array.isArray(res?.data) ? res.data : [];
      setCategories(data);
      setSelectedCategoryId(data.length > 0 ? data[0].id : null);
    } catch (err) {
      setErrorMsg(err.message);
      setCategories([]);
      setSelectedCategoryId(null);
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      fetchCategories(selectedEventId);
    } else if (!eventsLoading) {
      setCategoriesLoading(false);
      setCategories([]);
      setSelectedCategoryId(null);
    }
  }, [selectedEventId, eventsLoading, fetchCategories]);

  useEffect(() => {
    if (!selectedCategoryId) {
      setSeats([]);
      return;
    }
    (async () => {
      setSeatsLoading(true);
      try {
        const res = await apiFetch(
          `/seats/?ticket_category_id=${selectedCategoryId}`,
          { method: "GET" }
        );
        setSeats(Array.isArray(res?.data) ? res.data : []);
      } catch {
        setSeats([]);
      } finally {
        setSeatsLoading(false);
      }
    })();
  }, [selectedCategoryId]);

  const openAddModal = () => {
    setEditingCategory(null);
    setModalOpen(true);
  };

  const openEditModal = (category) => {
    setEditingCategory(category);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingCategory(null);
  };

  const handleSubmitCategory = async (payload) => {
    setSaving(true);
    try {
      if (editingCategory) {
        const res = await apiFetch(`/ticket-categories/${editingCategory.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setCategories((prev) =>
          prev.map((c) => (c.id === editingCategory.id ? res.data : c))
        );
      } else {
        const res = await apiFetch("/ticket-categories/", {
          method: "POST",
          body: JSON.stringify({ ...payload, event_id: selectedEventId }),
        });
        setCategories((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
      setEditingCategory(null);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (category, nextValue) => {
    setTogglingId(category.id);
    const prev = categories;
    setCategories((cur) =>
      cur.map((c) => (c.id === category.id ? { ...c, active: nextValue } : c))
    );
    try {
      await apiFetch(`/ticket-categories/${category.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: nextValue }),
      });
    } catch (err) {
      setCategories(prev);
      setErrorMsg(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/ticket-categories/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setCategories((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (selectedCategoryId === deleteTarget.id) setSelectedCategoryId(null);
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
        eyebrow="Ticketing & Seating"
        title="Tiket & Kursi"
        description="Pengaturan kategori tiket, kuota penjualan, dan pratinjau denah kursi per event."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            disabled={!selectedEventId}
            className={adminClasses.btnPrimary}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kategori Tiket</span>
          </button>
        }
      />

      {errorMsg && <AdminAlert type="error">{errorMsg}</AdminAlert>}

      <section className={`${adminClasses.card} p-4`}>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#3A252D]/55">
              Event Terpilih
            </span>
            <div className="mt-1.5">
              <EventDropdown
                events={events}
                value={selectedEventId}
                onChange={setSelectedEventId}
                loading={eventsLoading}
              />
            </div>
          </div>
          <p className="text-xs text-[#3A252D]/55">
            Klik salah satu baris kategori di bawah untuk melihat denah kursinya.
          </p>
        </div>
      </section>

      {/* TABLE KATEGORI TIKET */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">Kategori</th>
                <th className="px-5 py-3.5">Harga</th>
                <th className="px-5 py-3.5">Stok</th>
                <th className="px-5 py-3.5">Terjual</th>
                <th className="px-5 py-3.5">Jadwal Jual</th>
                <th className="px-5 py-3.5">Batas Beli</th>
                <th className="px-5 py-3.5">Aktif</th>
                <th className="px-5 py-3.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {categoriesLoading && (
                <>
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </>
              )}

              {!categoriesLoading && categories.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#3A252D]/55">
                    Belum ada kategori tiket untuk event ini.
                  </td>
                </tr>
              )}

              {!categoriesLoading &&
                categories.map((category) => {
                  const isSelected =
                    String(category.id) === String(selectedCategoryId);
                  return (
                    <tr
                      key={category.id}
                      onClick={() => setSelectedCategoryId(category.id)}
                      className={`cursor-pointer border-b border-[#3A252D]/8 transition-colors last:border-b-0 ${
                        isSelected
                          ? "bg-[#FAE6E7]/65"
                          : "hover:bg-[#FAE6E7]/25"
                      }`}
                    >
                      <td className="px-5 py-4 font-semibold text-[#3A252D]">
                        {category.name}
                      </td>
                      <td className="px-5 py-4 font-mono text-[#3A252D] tabular-nums">
                        {formatRupiah(category.price)}
                      </td>
                      <td className="px-5 py-4 font-mono text-[#3A252D]/80 tabular-nums">
                        {formatNumber(category.stock)}
                      </td>
                      <td className="px-5 py-4 font-mono text-[#3A252D]/80 tabular-nums">
                        {formatNumber(category.sold)}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/65">
                        {formatSalePeriod(
                          category.sale_start_at,
                          category.sale_end_at
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-[#3A252D]/65">
                        {formatMaxQty(category.max_qty_per_user)}
                      </td>
                      <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                        <AdminToggle
                          checked={category.active}
                          disabled={togglingId === category.id}
                          onChange={(next) => handleToggleActive(category, next)}
                          label={`Aktifkan ${category.name}`}
                        />
                      </td>
                      <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(category)}
                            className={adminClasses.btnIcon}
                            title="Edit kategori"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(category)}
                            className={adminClasses.btnIconDanger}
                            title="Hapus kategori"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      <SeatMap
        areaName={selectedCategory?.name}
        seats={seats}
        loading={seatsLoading}
      />

      <CategoryModal
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmitCategory}
        initialData={editingCategory}
        saving={saving}
        eventLabel={selectedEvent?.title || selectedEvent?.name}
      />

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        category={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        deleting={deleting}
      />
    </main>
  );
}
