"use client";

import { useEffect, useState, useCallback } from "react";
import { Loader2, Pencil, Plus, Search, Trash2, User } from "lucide-react";

import { getToken } from "@/lib/api";
import {
  AdminAlert,
  AdminModal,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000/api";
const ARTISTS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/artists`;

async function apiRequest(url, options = {}) {
  const token = getToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    throw new Error(data?.message || `Terjadi kesalahan server (${res.status})`);
  }

  return data;
}

async function apiFormRequest(url, method, formData) {
  const token = getToken();
  const res = await fetch(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });

  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    throw new Error(data?.message || `Terjadi kesalahan server (${res.status})`);
  }

  return data;
}

function ArtistModal({ open, onClose, onSubmit, initialData, saving }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [error, setError] = useState("");

  const isEdit = Boolean(initialData);

  useEffect(() => {
    if (open) {
      setName(initialData?.name || "");
      setDescription(initialData?.description || "");
      setPhotoFile(null);
      setPhotoPreview(initialData?.photo || "");
      setError("");
    }
  }, [open, initialData]);

  if (!open) return null;

  const handlePhotoChange = (file) => {
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nama artis wajib diisi");
      return;
    }

    setError("");
    const fd = new FormData();
    fd.append("name", name.trim());
    fd.append("description", description || "");
    if (photoFile) fd.append("photo", photoFile);

    try {
      await onSubmit(fd);
    } catch (err) {
      setError(err?.message || "Gagal menyimpan artis");
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      disabled={saving}
      maxWidth="max-w-md"
      title={isEdit ? "Edit Artis" : "Tambah Artis"}
      subtitle="Unggah foto profil dan lengkapi deskripsi artis."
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
            form="artist-form"
            disabled={saving}
            className={adminClasses.btnPrimary}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Simpan Perubahan" : "Tambah Artis"}
          </button>
        </>
      }
    >
      <form id="artist-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-col items-center gap-2">
          <label className="relative flex h-24 w-24 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[#3A252D]/20 bg-[#FDF7F7] transition hover:border-[#C65C7F]">
            {photoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoPreview} alt="" className="h-full w-full object-cover" />
            ) : (
              <User className="h-8 w-8 text-[#C65C7F]/60" />
            )}
            <input
              type="file"
              accept="image/*"
              disabled={saving}
              onChange={(e) => handlePhotoChange(e.target.files?.[0])}
              className="hidden"
            />
          </label>
          <span className="text-[11px] text-[#3A252D]/55">
            Klik lingkaran untuk unggah foto artis
          </span>
        </div>

        <div>
          <label className={adminClasses.label}>Nama Artis</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: RIIZE"
            disabled={saving}
            className={adminClasses.input}
          />
        </div>

        <div>
          <label className={adminClasses.label}>
            Deskripsi{" "}
            <span className="font-normal lowercase text-[#3A252D]/45">(opsional)</span>
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Ceritakan tentang artis ini"
            disabled={saving}
            className={`${adminClasses.textarea} resize-none`}
          />
        </div>

        {error && <AdminAlert type="error">{error}</AdminAlert>}
      </form>
    </AdminModal>
  );
}

function DeleteConfirmModal({ open, artist, onCancel, onConfirm, deleting }) {
  return (
    <AdminModal
      open={open}
      onClose={onCancel}
      disabled={deleting}
      maxWidth="max-w-sm"
      title="Hapus Artis?"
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
        Artis <span className="font-semibold text-[#3A252D]">{artist?.name}</span>{" "}
        akan dihapus. Seluruh event milik artis ini juga akan ikut terhapus.
        Tindakan ini tidak dapat dibatalkan.
      </p>
    </AdminModal>
  );
}

function SkeletonRow() {
  return (
    <tr className={adminClasses.tableRow}>
      <td className="px-6 py-4">
        <div className="h-10 w-10 animate-pulse rounded-full bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-4 w-32 animate-pulse rounded bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-4 w-64 animate-pulse rounded bg-[#FAE6E7]" />
      </td>
      <td className="px-6 py-4">
        <div className="h-8 w-16 animate-pulse rounded-lg bg-[#FAE6E7]" />
      </td>
    </tr>
  );
}

export default function ArtisManagementPage() {
  const [artists, setArtists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingArtist, setEditingArtist] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchArtists = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiRequest(`${ARTISTS_ENDPOINT}/`, { method: "GET" });
      setArtists(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchArtists();
  }, [fetchArtists]);

  const filteredArtists = artists.filter((a) =>
    a.name?.toLowerCase().includes(search.toLowerCase())
  );

  const openAddModal = () => {
    setEditingArtist(null);
    setModalOpen(true);
  };

  const openEditModal = (artist) => {
    setEditingArtist(artist);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingArtist(null);
  };

  const handleSubmitArtist = async (formData) => {
    setSaving(true);
    try {
      if (editingArtist) {
        const res = await apiFormRequest(
          `${ARTISTS_ENDPOINT}/${editingArtist.id}`,
          "PUT",
          formData
        );
        setArtists((prev) =>
          prev.map((a) => (a.id === editingArtist.id ? res.data : a))
        );
      } else {
        const res = await apiFormRequest(`${ARTISTS_ENDPOINT}/`, "POST", formData);
        setArtists((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
      setEditingArtist(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`${ARTISTS_ENDPOINT}/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setArtists((prev) => prev.filter((a) => a.id !== deleteTarget.id));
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
        eyebrow="Lineup Roster"
        title="Manajemen Artis"
        description="Kelola data artis / performer untuk seluruh event konser di SMEncore."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className={adminClasses.btnPrimary}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Artis</span>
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
            placeholder="Cari artis..."
            className={`${adminClasses.input} pl-10`}
          />
        </div>
      </section>

      {errorMsg && <AdminAlert type="error">{errorMsg}</AdminAlert>}

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="w-20 px-6 py-3.5">Foto</th>
                <th className="px-6 py-3.5">Nama</th>
                <th className="px-6 py-3.5">Deskripsi</th>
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

              {!loading && filteredArtists.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-sm text-[#3A252D]/55">
                    {search ? "Artis tidak ditemukan." : "Belum ada data artis."}
                  </td>
                </tr>
              )}

              {!loading &&
                filteredArtists.map((artist) => (
                  <tr key={artist.id} className={adminClasses.tableRow}>
                    <td className="px-6 py-3.5">
                      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#3A252D]/10 bg-[#FAE6E7]">
                        {artist.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={artist.photo}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-5 w-5 text-[#C65C7F]" />
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-[#3A252D]">
                      {artist.name}
                    </td>
                    <td className="max-w-md truncate px-6 py-3.5 text-[#3A252D]/65">
                      {artist.description || "-"}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(artist)}
                          className={adminClasses.btnIcon}
                          title="Edit artis"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(artist)}
                          className={adminClasses.btnIconDanger}
                          title="Hapus artis"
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

      <ArtistModal
        open={modalOpen}
        onClose={closeModal}
        onSubmit={handleSubmitArtist}
        initialData={editingArtist}
        saving={saving}
      />

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        artist={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        deleting={deleting}
      />
    </main>
  );
}
