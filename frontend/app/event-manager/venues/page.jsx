"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ExternalLink,
  ImageIcon,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import {
  AdminAlert,
  AdminModal,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const API_URL = API_BASE_URL.replace(/\/$/, "");
const VENUES_ENDPOINT = `${API_URL}/venues`;

const EMPTY_VENUE_FORM = {
  name: "",
  address: "",
  city: "",
  maps_url: "",
  latitude: "",
  longitude: "",
  capacity: "",
};

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("smencore_token");
}

function extractArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.results)) return response.results;
  return [];
}

export default function VenueManagementPage() {
  const router = useRouter();

  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingVenue, setSavingVenue] = useState(false);
  const [deletingVenue, setDeletingVenue] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [view, setView] = useState("list");
  const [editingVenue, setEditingVenue] = useState(null);
  const [venueForm, setVenueForm] = useState(EMPTY_VENUE_FORM);
  const [venuePhotoFile, setVenuePhotoFile] = useState(null);
  const [venuePhotoPreview, setVenuePhotoPreview] = useState("");
  const [venueFormError, setVenueFormError] = useState("");

  const [deleteVenueTarget, setDeleteVenueTarget] = useState(null);
  const [searchInput, setSearchInput] = useState("");

  async function apiRequest(url, options = {}) {
    const token = getToken();
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.status === 401) {
      localStorage.removeItem("smencore_token");
      localStorage.removeItem("smencore_user");
      document.cookie = "smencore_token=; path=/; max-age=0";
      router.push("/login");
      throw new Error("Sesi login sudah berakhir");
    }

    if (response.status === 403) {
      throw new Error(data.message || "Anda tidak memiliki akses ke halaman ini");
    }

    if (!response.ok) {
      throw new Error(data.message || `Terjadi kesalahan server (${response.status})`);
    }

    return data;
  }

  async function apiFormRequest(url, method, formData) {
    const token = getToken();
    const response = await fetch(url, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (response.status === 401) {
      localStorage.removeItem("smencore_token");
      localStorage.removeItem("smencore_user");
      document.cookie = "smencore_token=; path=/; max-age=0";
      router.push("/login");
      throw new Error("Sesi login sudah berakhir");
    }

    if (response.status === 403) {
      throw new Error(data.message || "Anda tidak memiliki akses ke halaman ini");
    }

    if (!response.ok) {
      throw new Error(data.message || `Terjadi kesalahan server (${response.status})`);
    }

    return data;
  }

  async function loadVenues() {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest(`${VENUES_ENDPOINT}/`);
      setVenues(extractArray(result));
    } catch (err) {
      console.error("LOAD VENUES ERROR:", err);
      setError(err?.message || "Gagal mengambil data venue");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadVenues();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetVenueForm() {
    setVenueForm({ ...EMPTY_VENUE_FORM });
    setVenuePhotoFile(null);
    setVenuePhotoPreview("");
    setVenueFormError("");
  }

  function openAddVenueForm() {
    setEditingVenue(null);
    resetVenueForm();
    setError("");
    setSuccess("");
    setView("form");
  }

  function openEditVenueForm(venue) {
    setEditingVenue(venue);
    setVenueForm({
      name: venue.name ?? "",
      address: venue.address ?? "",
      city: venue.city ?? "",
      maps_url: venue.maps_url ?? "",
      latitude: venue.latitude ?? "",
      longitude: venue.longitude ?? "",
      capacity: venue.capacity ?? "",
    });
    setVenuePhotoFile(null);
    setVenuePhotoPreview(venue.photo || "");
    setVenueFormError("");
    setError("");
    setSuccess("");
    setView("form");
  }

  function backToVenueList() {
    if (savingVenue) return;
    setView("list");
    setEditingVenue(null);
    resetVenueForm();
  }

  function handleVenueFormChange(event) {
    const { name, value } = event.target;
    setVenueForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleVenuePhoto(file) {
    if (!file) return;
    setVenuePhotoFile(file);
    setVenuePhotoPreview(URL.createObjectURL(file));
  }

  async function handleSubmitVenue(event) {
    event.preventDefault();
    if (!venueForm.name.trim()) {
      setVenueFormError("Nama venue wajib diisi");
      return;
    }

    setSavingVenue(true);
    setVenueFormError("");
    setError("");
    setSuccess("");

    try {
      const fd = new FormData();
      fd.append("name", venueForm.name.trim());
      fd.append("address", venueForm.address || "");
      fd.append("city", venueForm.city || "");
      fd.append("maps_url", venueForm.maps_url || "");
      fd.append("latitude", venueForm.latitude || "");
      fd.append("longitude", venueForm.longitude || "");
      fd.append("capacity", venueForm.capacity || "");
      if (venuePhotoFile) fd.append("photo", venuePhotoFile);

      let result;
      if (editingVenue) {
        result = await apiFormRequest(
          `${VENUES_ENDPOINT}/${editingVenue.id}`,
          "PUT",
          fd
        );
        setVenues((prev) =>
          prev.map((v) => (v.id === editingVenue.id ? result.data : v))
        );
        setSuccess(result?.message || "Venue berhasil diperbarui");
      } else {
        result = await apiFormRequest(`${VENUES_ENDPOINT}/`, "POST", fd);
        setVenues((prev) => [result.data, ...prev]);
        setSuccess(result?.message || "Venue berhasil dibuat");
      }

      setView("list");
      setEditingVenue(null);
      resetVenueForm();
    } catch (err) {
      console.error("CREATE / UPDATE VENUE ERROR:", err);
      setVenueFormError(err?.message || "Gagal menyimpan venue");
    } finally {
      setSavingVenue(false);
    }
  }

  function openDeleteVenueModal(venue) {
    setDeleteVenueTarget(venue);
  }

  function closeDeleteVenueModal() {
    if (deletingVenue) return;
    setDeleteVenueTarget(null);
  }

  async function handleDeleteVenue() {
    if (!deleteVenueTarget) return;
    setDeletingVenue(true);
    setError("");
    setSuccess("");

    try {
      const result = await apiRequest(
        `${VENUES_ENDPOINT}/${deleteVenueTarget.id}`,
        { method: "DELETE" }
      );
      setVenues((prev) => prev.filter((v) => v.id !== deleteVenueTarget.id));
      setSuccess(result?.message || "Venue berhasil dihapus");
      setDeleteVenueTarget(null);
    } catch (err) {
      console.error("DELETE VENUE ERROR:", err);
      setError(err?.message || "Gagal menghapus venue");
      setDeleteVenueTarget(null);
    } finally {
      setDeletingVenue(false);
    }
  }

  const filteredVenues = venues.filter((venue) => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return true;
    const name = String(venue.name || "").toLowerCase();
    const address = String(venue.address || "").toLowerCase();
    const city = String(venue.city || "").toLowerCase();
    return name.includes(q) || address.includes(q) || city.includes(q);
  });

  return (
    <main className={adminClasses.page}>
      {view === "list" ? (
        <>
          <AdminPageHeader
            eyebrow="Venue Directory"
            title="Manajemen Venue"
            description="Kelola seluruh stadion, arena, dan lokasi konser yang digunakan untuk event."
            actions={
              <button
                type="button"
                onClick={openAddVenueForm}
                className={adminClasses.btnPrimary}
              >
                <Plus size={16} />
                <span>Tambah Venue</span>
              </button>
            }
          />

          {error && <AdminAlert type="error">{error}</AdminAlert>}
          {success && <AdminAlert type="success">{success}</AdminAlert>}

          {/* SEARCH */}
          <section className={`${adminClasses.card} p-4`}>
            <div className="relative w-full sm:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
              />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari venue atau kota..."
                className={`${adminClasses.input} pl-10`}
              />
            </div>
          </section>

          {/* VENUE LIST */}
          <section className={`${adminClasses.card} overflow-hidden`}>
            {loading ? (
              <div className="px-5 py-16 text-center text-sm text-[#3A252D]/55">
                Memuat data venue...
              </div>
            ) : filteredVenues.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
                  <MapPin size={22} />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#3A252D]">
                  {searchInput ? "Venue tidak ditemukan." : "Belum ada data venue."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#3A252D]/8">
                {filteredVenues.map((venue) => (
                  <div
                    key={venue.id}
                    className="flex flex-col gap-4 px-5 py-4 transition hover:bg-[#FAE6E7]/25 sm:flex-row sm:items-center"
                  >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#3A252D]/10 bg-[#FAE6E7]">
                      {venue.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={venue.photo}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <MapPin size={20} className="text-[#C65C7F]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[#3A252D]">
                        {venue.name}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-[#3A252D]/60">
                        {[venue.address, venue.city].filter(Boolean).join(", ") ||
                          "-"}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
                        <span className="font-mono text-[11px] text-[#3A252D]/65">
                          Kapasitas:{" "}
                          <strong className="text-[#3A252D]">
                            {venue.capacity
                              ? Number(venue.capacity).toLocaleString("id-ID")
                              : "-"}
                          </strong>
                        </span>
                        {venue.maps_url && (
                          <a
                            href={venue.maps_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#C65C7F] transition hover:text-[#3A252D]"
                          >
                            <span>Lihat Maps</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => openEditVenueForm(venue)}
                        title="Edit"
                        className={adminClasses.btnIcon}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteVenueModal(venue)}
                        title="Hapus"
                        className={adminClasses.btnIconDanger}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <AdminPageHeader
            eyebrow="Venue Directory"
            title={editingVenue ? "Edit Venue" : "Tambah Venue"}
            description={
              editingVenue
                ? "Perbarui informasi lokasi dan kapasitas venue."
                : "Tambahkan lokasi venue konser baru ke sistem."
            }
            actions={
              <button
                type="button"
                onClick={backToVenueList}
                disabled={savingVenue}
                className={adminClasses.btnSecondary}
              >
                <ChevronLeft size={15} />
                <span>Kembali ke Daftar</span>
              </button>
            }
          />

          <div className="max-w-3xl">
            <form
              onSubmit={handleSubmitVenue}
              className={`${adminClasses.card} overflow-hidden`}
            >
              <div className="space-y-5 p-6">
                <div>
                  <label className={adminClasses.label}>Foto Venue</label>
                  <label className="flex h-[180px] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-[#3A252D]/20 bg-[#FDF7F7] text-xs font-medium text-[#3A252D]/55 transition hover:border-[#C65C7F] hover:text-[#3A252D]">
                    {venuePhotoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={venuePhotoPreview}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <>
                        <ImageIcon size={24} className="text-[#C65C7F]" />
                        <span>Unggah foto venue</span>
                        <span className="text-[11px] text-[#3A252D]/45">
                          JPG, PNG, atau WEBP
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={savingVenue}
                      onChange={(e) => handleVenuePhoto(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className={adminClasses.label}>Nama Venue</label>
                  <input
                    name="name"
                    value={venueForm.name}
                    onChange={handleVenueFormChange}
                    disabled={savingVenue}
                    placeholder="Contoh: Jakarta International Stadium"
                    className={adminClasses.input}
                  />
                </div>

                <div>
                  <label className={adminClasses.label}>Alamat</label>
                  <textarea
                    name="address"
                    value={venueForm.address}
                    onChange={handleVenueFormChange}
                    disabled={savingVenue}
                    rows={3}
                    placeholder="Alamat lengkap venue"
                    className={`${adminClasses.textarea} resize-none`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className={adminClasses.label}>Kota</label>
                    <input
                      name="city"
                      value={venueForm.city}
                      onChange={handleVenueFormChange}
                      disabled={savingVenue}
                      placeholder="Contoh: Jakarta Utara"
                      className={adminClasses.input}
                    />
                  </div>

                  <div>
                    <label className={adminClasses.label}>Kapasitas</label>
                    <input
                      type="number"
                      min="0"
                      name="capacity"
                      value={venueForm.capacity}
                      onChange={handleVenueFormChange}
                      disabled={savingVenue}
                      placeholder="Contoh: 80000"
                      className={adminClasses.input}
                    />
                  </div>
                </div>

                <div>
                  <label className={adminClasses.label}>Tautan Google Maps</label>
                  <input
                    type="url"
                    name="maps_url"
                    value={venueForm.maps_url}
                    onChange={handleVenueFormChange}
                    disabled={savingVenue}
                    placeholder="https://maps.google.com/..."
                    className={adminClasses.input}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className={adminClasses.label}>Latitude</label>
                    <input
                      name="latitude"
                      value={venueForm.latitude}
                      onChange={handleVenueFormChange}
                      disabled={savingVenue}
                      placeholder="Contoh: -6.1234"
                      className={adminClasses.input}
                    />
                  </div>

                  <div>
                    <label className={adminClasses.label}>Longitude</label>
                    <input
                      name="longitude"
                      value={venueForm.longitude}
                      onChange={handleVenueFormChange}
                      disabled={savingVenue}
                      placeholder="Contoh: 106.8456"
                      className={adminClasses.input}
                    />
                  </div>
                </div>

                {venueFormError && (
                  <AdminAlert type="error">{venueFormError}</AdminAlert>
                )}
              </div>

              <div className="flex justify-end gap-3 border-t border-[#3A252D]/10 bg-[#FDF7F7] px-6 py-4">
                <button
                  type="button"
                  onClick={backToVenueList}
                  disabled={savingVenue}
                  className={adminClasses.btnSecondary}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingVenue}
                  className={adminClasses.btnPrimary}
                >
                  {savingVenue && <Loader2 size={15} className="animate-spin" />}
                  {savingVenue
                    ? "Menyimpan..."
                    : editingVenue
                      ? "Simpan Perubahan"
                      : "Simpan Venue"}
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      <AdminModal
        open={Boolean(deleteVenueTarget)}
        onClose={closeDeleteVenueModal}
        disabled={deletingVenue}
        maxWidth="max-w-sm"
        title="Hapus Venue?"
        footer={
          <>
            <button
              type="button"
              onClick={closeDeleteVenueModal}
              disabled={deletingVenue}
              className={adminClasses.btnSecondary}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDeleteVenue}
              disabled={deletingVenue}
              className={adminClasses.btnDestructive}
            >
              {deletingVenue && <Loader2 size={15} className="animate-spin" />}
              {deletingVenue ? "Menghapus..." : "Hapus"}
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-[#3A252D]/75">
          Apakah kamu yakin ingin menghapus venue{" "}
          <span className="font-semibold text-[#3A252D]">
            {deleteVenueTarget?.name}
          </span>
          ? Jika venue ini masih dipakai oleh event yang ada, penghapusan bisa gagal.
        </p>
      </AdminModal>
    </main>
  );
}
