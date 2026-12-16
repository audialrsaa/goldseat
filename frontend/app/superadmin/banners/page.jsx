"use client";

import { useEffect, useState, useCallback } from "react";
import { ImageIcon, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { getToken } from "@/lib/api";
import {
  AdminAlert,
  AdminBadge,
  AdminModal,
  AdminPageHeader,
  AdminToggle,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api";
const BANNERS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/admin/banners`;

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

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Ags", "Sep", "Okt", "Nov", "Des",
];

function formatShort(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getDate().toString().padStart(2, "0")} ${
    MONTHS_SHORT[date.getMonth()]
  } ${date.getFullYear()}`;
}

function formatPeriod(startAt, endAt) {
  if (!startAt && !endAt) return "Tayang terus";

  if (startAt && endAt) {
    const start = new Date(startAt);
    const end = new Date(endAt);
    const sameMonth =
      start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();

    if (sameMonth) {
      return `${start.getDate().toString().padStart(2, "0")}–${end
        .getDate()
        .toString()
        .padStart(2, "0")} ${MONTHS_SHORT[start.getMonth()]} ${start.getFullYear()}`;
    }
    return `${formatShort(startAt)} – ${formatShort(endAt)}`;
  }

  if (startAt) return `Mulai ${formatShort(startAt)}`;
  return `Hingga ${formatShort(endAt)}`;
}

function toDateInputValue(isoValue) {
  if (!isoValue) return "";
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

const EMPTY_FORM = {
  image: "",
  title: "",
  link_url: "",
  sort_order: "1",
  is_active: true,
  start_at: "",
  end_at: "",
};

function BannerModal({ open, onClose, onSubmit, initialData, saving }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");

  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (open) {
      setForm({
        image: initialData?.image || "",
        title: initialData?.title || "",
        link_url: initialData?.link_url || "",
        sort_order: initialData?.sort_order ?? "1",
        is_active: initialData?.is_active ?? true,
        start_at: toDateInputValue(initialData?.start_at),
        end_at: toDateInputValue(initialData?.end_at),
      });
      setError("");
    }
  }, [open, initialData]);

  if (!open) return null;

  const handleChange = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.image.trim()) {
      setError("URL gambar banner wajib diisi");
      return;
    }
    if (form.start_at && form.end_at && form.end_at <= form.start_at) {
      setError("Jadwal selesai harus lebih besar dari jadwal mulai");
      return;
    }

    setError("");

    const payload = {
      image: form.image.trim(),
      title: form.title.trim() || null,
      link_url: form.link_url.trim() || null,
      sort_order: Number(form.sort_order) || 0,
      is_active: Boolean(form.is_active),
      start_at: form.start_at || null,
      end_at: form.end_at || null,
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err?.message || "Gagal menyimpan banner");
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      disabled={saving}
      maxWidth="max-w-lg"
      title={isEdit ? "Edit Banner" : "Tambah Banner"}
      subtitle="Atur visual promosi beranda aplikasi dengan rasio 16:9."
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
            form="banner-form"
            disabled={saving}
            className={adminClasses.btnPrimary}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Simpan Perubahan" : "Simpan Banner"}
          </button>
        </>
      }
    >
      <form id="banner-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={adminClasses.label}>Gambar Banner</label>

          {form.image ? (
            <div className="relative aspect-video overflow-hidden rounded-xl border border-[#3A252D]/15 bg-[#FDF7F7]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={form.image} alt="" className="h-full w-full object-cover" />
            </div>
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#3A252D]/20 bg-[#FDF7F7] text-[#3A252D]/45">
              <ImageIcon className="h-6 w-6" />
              <span className="text-xs font-medium">Preview 16:9</span>
            </div>
          )}

          <input
            type="url"
            value={form.image}
            onChange={handleChange("image")}
            placeholder="https://.../banner.jpg"
            disabled={saving}
            className={`${adminClasses.input} mt-2.5`}
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#3A252D]/55">
            Tempel URL gambar (rasio 16:9) — endpoint banner belum mendukung upload file langsung, jadi gambar perlu di-hosting dulu lalu tempel URL-nya di sini.
          </p>
        </div>

        <div>
          <label className={adminClasses.label}>
            Judul <span className="font-normal lowercase text-[#3A252D]/45">(opsional)</span>
          </label>
          <input
            type="text"
            value={form.title}
            onChange={handleChange("title")}
            placeholder="Presale Kartu Kredit BCA"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div>
          <label className={adminClasses.label}>
            Tautan Tujuan <span className="font-normal lowercase text-[#3A252D]/45">(opsional)</span>
          </label>
          <input
            type="text"
            value={form.link_url}
            onChange={handleChange("link_url")}
            placeholder="/events/riize-world-tour-jakarta"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminClasses.label}>Urutan Tampil</label>
            <input
              type="number"
              min="0"
              value={form.sort_order}
              onChange={handleChange("sort_order")}
              disabled={saving}
              className={adminClasses.input}
            />
          </div>

          <div className="flex items-end">
            <div className="flex h-10 w-full items-center justify-between rounded-xl border border-[#3A252D]/15 bg-[#FDF7F7] px-3.5">
              <span className="text-sm font-medium text-[#3A252D]">Status Aktif</span>
              <AdminToggle
                checked={form.is_active}
                onChange={(v) => setForm((prev) => ({ ...prev, is_active: v }))}
                disabled={saving}
                label="Status Aktif"
              />
            </div>
          </div>
        </div>

        <div>
          <label className={adminClasses.label}>
            Jadwal Tayang{" "}
            <span className="font-normal lowercase text-[#3A252D]/45">
              (kosongkan agar tayang terus)
            </span>
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#3A252D]/60">
                Mulai
              </span>
              <input
                type="date"
                value={form.start_at}
                onChange={handleChange("start_at")}
                disabled={saving}
                className={adminClasses.input}
              />
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#3A252D]/60">
                Selesai
              </span>
              <input
                type="date"
                value={form.end_at}
                onChange={handleChange("end_at")}
                disabled={saving}
                className={adminClasses.input}
              />
            </div>
          </div>
        </div>

        {error && <AdminAlert type="error">{error}</AdminAlert>}
      </form>
    </AdminModal>
  );
}

function DeleteConfirmModal({ open, banner, onCancel, onConfirm, deleting }) {
  return (
    <AdminModal
      open={open}
      onClose={onCancel}
      disabled={deleting}
      maxWidth="max-w-sm"
      title="Hapus Banner?"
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
        Banner{" "}
        <span className="font-semibold text-[#3A252D]">
          {banner?.title || `#${banner?.id}`}
        </span>{" "}
        akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
      </p>
    </AdminModal>
  );
}

function SkeletonCard() {
  return (
    <div className={`${adminClasses.card} overflow-hidden`}>
      <div className="aspect-video animate-pulse bg-[#FAE6E7]" />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-[#FAE6E7]" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-[#FAE6E7]/70" />
      </div>
    </div>
  );
}

export default function BannerManagementPage() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [togglingId, setTogglingId] = useState(null);

  const fetchBanners = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch(`${BANNERS_ENDPOINT}/`, { method: "GET" });
      setBanners(extractArray(res));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBanners();
  }, [fetchBanners]);

  const filteredBanners = banners.filter((b) =>
    (b.title || "").toLowerCase().includes(search.toLowerCase())
  );

  const openAddModal = () => {
    setEditingBanner(null);
    setModalOpen(true);
  };

  const openEditModal = (banner) => {
    setEditingBanner(banner);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingBanner(null);
  };

  const handleSubmitBanner = async (payload) => {
    setSaving(true);
    try {
      if (editingBanner) {
        const res = await apiFetch(`${BANNERS_ENDPOINT}/${editingBanner.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setBanners((prev) =>
          prev.map((b) => (b.id === editingBanner.id ? res.data : b))
        );
      } else {
        const res = await apiFetch(`${BANNERS_ENDPOINT}/`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setBanners((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
      setEditingBanner(null);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (banner, nextValue) => {
    setTogglingId(banner.id);
    const prev = banners;
    setBanners((cur) =>
      cur.map((b) => (b.id === banner.id ? { ...b, is_active: nextValue } : b))
    );
    try {
      await apiFetch(`${BANNERS_ENDPOINT}/${banner.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: nextValue }),
      });
    } catch (err) {
      setBanners(prev);
      setErrorMsg(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`${BANNERS_ENDPOINT}/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setBanners((prev) => prev.filter((b) => b.id !== deleteTarget.id));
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
        eyebrow="Content Management"
        title="Manajemen Banner"
        description="Kelola banner promosi yang tampil pada beranda aplikasi mobile dan portal."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className={adminClasses.btnPrimary}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Banner</span>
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
            placeholder="Cari judul banner..."
            className={`${adminClasses.input} pl-10`}
          />
        </div>
      </section>

      {errorMsg && <AdminAlert type="error">{errorMsg}</AdminAlert>}

      {/* GRID */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {loading && (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        )}

        {!loading && filteredBanners.length === 0 && (
          <div
            className={`${adminClasses.card} col-span-full flex flex-col items-center justify-center py-16 text-center`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
              <ImageIcon size={22} />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#3A252D]">
              {search ? "Banner tidak ditemukan" : "Belum ada banner"}
            </p>
            <p className="mt-1 text-xs text-[#3A252D]/55">
              Tambahkan banner promosi pertama untuk mulai menayangkannya.
            </p>
          </div>
        )}

        {!loading &&
          filteredBanners.map((banner) => (
            <article
              key={banner.id}
              className={`${adminClasses.card} group relative overflow-hidden transition hover:border-[#3A252D]/20`}
            >
              <div className="relative aspect-video bg-[#FAE6E7]/60">
                {banner.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={banner.image}
                    alt={banner.title || ""}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#C65C7F]/50">
                    <ImageIcon className="h-8 w-8" />
                  </div>
                )}

                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => openEditModal(banner)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3A252D]/15 bg-white/95 text-[#3A252D] shadow-sm transition hover:bg-[#FAE6E7]"
                    title="Edit banner"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(banner)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white/95 text-rose-600 shadow-sm transition hover:bg-rose-50"
                    title="Hapus banner"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4">
                <h3 className="truncate text-sm font-semibold text-[#3A252D]">
                  {banner.title || `Banner #${banner.id}`}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-[#3A252D]/55">
                  Urutan #{banner.sort_order} ·{" "}
                  {formatPeriod(banner.start_at, banner.end_at)}
                </p>

                <div className="mt-4 flex items-center justify-between border-t border-[#3A252D]/8 pt-3">
                  <AdminBadge tone={banner.is_active ? "success" : "neutral"} dot>
                    {banner.is_active ? "Aktif" : "Nonaktif"}
                  </AdminBadge>

                  <AdminToggle
                    checked={banner.is_active}
                    disabled={togglingId === banner.id}
                    onChange={(next) => handleToggleActive(banner, next)}
                    label={`Aktifkan banner ${banner.title || banner.id}`}
                  />
                </div>
              </div>
            </article>
          ))}
      </section>

      <BannerModal
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmitBanner}
        initialData={editingBanner}
        saving={saving}
      />

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        banner={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        deleting={deleting}
      />
    </main>
  );
}
