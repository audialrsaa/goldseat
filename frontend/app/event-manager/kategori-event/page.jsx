"use client";

import { useEffect, useState, useCallback } from "react";
import {
  CalendarDays,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Tag,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";

import { getToken } from "@/lib/api";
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
    const message = payload?.message || "Terjadi kesalahan pada server";
    throw new Error(message);
  }

  return payload;
}

const ICON_MAP = {
  calendar: CalendarDays,
  users: Users,
  ticket: Ticket,
  megaphone: Megaphone,
};

function CategoryIcon({ icon, className = "w-4 h-4" }) {
  const Icon = ICON_MAP[icon] || Tag;
  return <Icon className={className} />;
}

function CategoryModal({ open, onClose, onSubmit, initialData, saving }) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState("");

  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (open) {
      setName(initialData?.name || "");
      setIcon(initialData?.icon || "");
      setIsActive(initialData?.is_active ?? true);
      setError("");
    }
  }, [open, initialData]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nama kategori wajib diisi");
      return;
    }
    setError("");
    try {
      await onSubmit({
        name: name.trim(),
        icon: icon.trim() || null,
        is_active: isActive,
      });
    } catch (err) {
      setError(err?.message || "Gagal menyimpan kategori");
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      disabled={saving}
      maxWidth="max-w-md"
      title={isEdit ? "Edit Kategori" : "Tambah Kategori"}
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
            form="category-form"
            disabled={saving}
            className={adminClasses.btnPrimary}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Simpan Perubahan" : "Tambah Kategori"}
          </button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={adminClasses.label}>Nama Kategori</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Konser"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div>
          <label className={adminClasses.label}>
            Icon{" "}
            <span className="font-normal lowercase text-[#3A252D]/45">
              (opsional — calendar, users, ticket, megaphone)
            </span>
          </label>
          <input
            type="text"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            placeholder="calendar"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#3A252D]/15 bg-[#FDF7F7] px-3.5 py-2.5">
          <span className="text-sm font-medium text-[#3A252D]">Status Aktif</span>
          <AdminToggle
            checked={isActive}
            onChange={setIsActive}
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
      title="Hapus Kategori?"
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
        <span className="font-semibold text-[#3A252D]">{category?.name}</span> akan
        dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
      </p>
    </AdminModal>
  );
}

function SkeletonRow() {
  return (
    <tr className={adminClasses.tableRow}>
      <td className="px-6 py-4">
        <div className="h-9 w-9 animate-pulse rounded-xl bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-4 w-32 animate-pulse rounded bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-5 w-24 animate-pulse rounded-full bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-6 w-11 animate-pulse rounded-full bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-8 w-16 animate-pulse rounded-lg bg-[#FAE6E7]" />
      </td>
    </tr>
  );
}

export default function KategoriEventPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch("/admin/event-categories/", { method: "GET" });
      setCategories(res?.data || []);
    } catch (err) {
      console.error("Fetch categories error:", err);
      setErrorMsg(err?.message || "Gagal mengambil data kategori event");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const filteredCategories = categories.filter((cat) =>
    cat.name?.toLowerCase().includes(search.toLowerCase())
  );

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
        const res = await apiFetch(
          `/admin/event-categories/${editingCategory.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
        setCategories((prev) =>
          prev.map((cat) => (cat.id === editingCategory.id ? res.data : cat))
        );
      } else {
        const res = await apiFetch("/admin/event-categories/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setCategories((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
      setEditingCategory(null);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (category, nextValue) => {
    setTogglingId(category.id);
    const prevCategories = categories;

    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === category.id ? { ...cat, is_active: nextValue } : cat
      )
    );

    try {
      await apiFetch(`/admin/event-categories/${category.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: nextValue }),
      });
    } catch (err) {
      setCategories(prevCategories);
      setErrorMsg(err?.message || "Gagal mengubah status kategori");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/event-categories/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setCategories((prev) => prev.filter((cat) => cat.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(err?.message || "Gagal menghapus kategori");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Event Taxonomy"
        title="Kategori Event"
        description="Klasifikasi jenis event yang tersedia untuk pengelompokan konser."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className={adminClasses.btnPrimary}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kategori</span>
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
            placeholder="Cari kategori..."
            className={`${adminClasses.input} pl-10`}
          />
        </div>
      </section>

      {errorMsg && <AdminAlert type="error">{errorMsg}</AdminAlert>}

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-6 py-3.5">Ikon</th>
                <th className="px-6 py-3.5">Nama</th>
                <th className="px-6 py-3.5">Slug</th>
                <th className="px-6 py-3.5">Aktif</th>
                <th className="px-6 py-3.5">Aksi</th>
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

              {!loading && filteredCategories.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-[#3A252D]/55">
                    {search ? "Kategori tidak ditemukan." : "Belum ada kategori event."}
                  </td>
                </tr>
              )}

              {!loading &&
                filteredCategories.map((category) => (
                  <tr key={category.id} className={adminClasses.tableRow}>
                    <td className="px-6 py-4">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAE6E7] text-[#C65C7F]">
                        <CategoryIcon icon={category.icon} />
                      </div>
                    </td>

                    <td className="px-6 py-4 font-semibold text-[#3A252D]">
                      {category.name}
                    </td>

                    <td className="px-6 py-4">
                      <span className="inline-block rounded-lg border border-[#3A252D]/10 bg-[#FDF7F7] px-2.5 py-1 font-mono text-xs text-[#3A252D]/70">
                        {category.slug}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <AdminToggle
                        checked={Boolean(category.is_active)}
                        disabled={togglingId === category.id}
                        onChange={(next) => handleToggleStatus(category, next)}
                        label={`Aktifkan ${category.name}`}
                      />
                    </td>

                    <td className="px-6 py-4">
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
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <CategoryModal
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmitCategory}
        initialData={editingCategory}
        saving={saving}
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
