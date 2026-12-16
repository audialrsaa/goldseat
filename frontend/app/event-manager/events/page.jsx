"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import {
  AdminAlert,
  AdminBadge,
  AdminModal,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

const RAW_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000"
).replace(/\/+$/, "");

const API_URL = /\/api$/i.test(RAW_API_URL)
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;

const EVENTS_ENDPOINT = `${API_URL}/events`;
const ARTISTS_ENDPOINT = `${API_URL}/artists`;
const VENUES_ENDPOINT = `${API_URL}/venues`;
const CATEGORIES_ENDPOINT = `${API_URL}/admin/event-categories`;

const STATUS_META = {
  draft: {
    label: "Draft",
    dot: "bg-[#3A252D]/40",
    pill: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
  },
  published: {
    label: "Published",
    dot: "bg-emerald-500",
    pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  unpublished: {
    label: "Unpublished",
    dot: "bg-amber-500",
    pill: "border-amber-200 bg-amber-50 text-amber-800",
  },
};

const STATUS_OPTIONS = ["draft", "published", "unpublished"];

const EMPTY_FORM = {
  id: null,
  artist_id: "",
  venue_id: "",
  category_id: "",
  title: "",
  description: "",
  rules: "",
  faq: "",
  event_date: "",
  start_time: "",
  end_time: "",
  min_age: "",
  terms_url: "",
  publish_status: "draft",
};

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("smencore_token");
}

function formatDate(dateValue) {
  if (!dateValue) return "-";
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function nameFromList(list, id) {
  const match = list.find((item) => String(item.id) === String(id));
  return match ? match.name : "-";
}

function statusMeta(status) {
  return STATUS_META[status] || STATUS_META.draft;
}

function extractArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.results)) return response.results;
  return [];
}

export default function EventManagementPage() {
  const router = useRouter();

  const [events, setEvents] = useState([]);
  const [artists, setArtists] = useState([]);
  const [venues, setVenues] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadingReferences, setLoadingReferences] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [page, setPage] = useState(1);
  const [perPage] = useState(6);

  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState(null);

  const [statusMenuId, setStatusMenuId] = useState(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [posterFile, setPosterFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState("");
  const [bannerPreview, setBannerPreview] = useState("");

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

  async function loadEvents() {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest(`${EVENTS_ENDPOINT}/`);
      setEvents(extractArray(result));
    } catch (err) {
      console.error("LOAD EVENTS ERROR:", err);
      setError(err?.message || "Gagal mengambil data event");
    } finally {
      setLoading(false);
    }
  }

  async function loadReferences() {
    try {
      setLoadingReferences(true);
      const [artistResult, venueResult, categoryResult] = await Promise.all([
        apiRequest(`${ARTISTS_ENDPOINT}/`),
        apiRequest(`${VENUES_ENDPOINT}/`),
        apiRequest(`${CATEGORIES_ENDPOINT}/`),
      ]);

      const artistData = extractArray(artistResult);
      const venueData = extractArray(venueResult);
      const categoryData = extractArray(categoryResult);

      setArtists(artistData);
      setVenues(venueData);
      setCategories(categoryData);

      return {
        artists: artistData,
        venues: venueData,
        categories: categoryData,
      };
    } catch (err) {
      console.error("LOAD REFERENCES ERROR:", err);
      setError(
        err?.message || "Gagal mengambil data artist, venue, atau kategori"
      );
      return null;
    } finally {
      setLoadingReferences(false);
    }
  }

  useEffect(() => {
    loadEvents();
    loadReferences();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (statusFilter && ev.publish_status !== statusFilter) return false;
      if (categoryFilter && String(ev.category_id) !== String(categoryFilter))
        return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const title = String(ev.title || "").toLowerCase();
        const venueName = nameFromList(venues, ev.venue_id).toLowerCase();
        if (!title.includes(q) && !venueName.includes(q)) return false;
      }
      return true;
    });
  }, [events, statusFilter, categoryFilter, search, venues]);

  const total = filteredEvents.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const pageItems = filteredEvents.slice((page - 1) * perPage, page * perPage);
  const firstItem = total === 0 ? 0 : (page - 1) * perPage + 1;
  const lastItem = total === 0 ? 0 : Math.min(page * perPage, total);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, categoryFilter, search]);

  function resetForm() {
    setForm({ ...EMPTY_FORM });
    setPosterFile(null);
    setBannerFile(null);
    setPosterPreview("");
    setBannerPreview("");
  }

  async function openAddModal() {
    setEditingEvent(null);
    resetForm();
    setError("");
    setSuccess("");
    await loadReferences();
    setShowModal(true);
  }

  async function openEditModal(ev) {
    setEditingEvent(ev);
    setForm({
      id: ev.id,
      artist_id: ev.artist_id ?? "",
      venue_id: ev.venue_id ?? "",
      category_id: ev.category_id ?? "",
      title: ev.title ?? "",
      description: ev.description ?? "",
      rules: ev.rules ?? "",
      faq: ev.faq ?? "",
      event_date: ev.event_date ?? "",
      start_time: ev.start_time ?? "",
      end_time: ev.end_time ?? "",
      min_age: ev.min_age ?? "",
      terms_url: ev.terms_url ?? "",
      publish_status: ev.publish_status ?? "draft",
    });
    setPosterFile(null);
    setBannerFile(null);
    setPosterPreview(ev.poster || "");
    setBannerPreview(ev.banner || "");
    setError("");
    setSuccess("");
    await loadReferences();
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;
    setShowModal(false);
    setEditingEvent(null);
    resetForm();
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleFile(key, file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (key === "poster") {
      setPosterFile(file);
      setPosterPreview(url);
    } else {
      setBannerFile(file);
      setBannerPreview(url);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      setSuccess("");

      if (!form.artist_id) throw new Error("Artist wajib dipilih");
      if (!form.venue_id) throw new Error("Venue wajib dipilih");
      if (!form.category_id) throw new Error("Kategori event wajib dipilih");
      if (!form.title.trim()) throw new Error("Judul event wajib diisi");
      if (!form.event_date) throw new Error("Tanggal event wajib diisi");
      if (!form.start_time) throw new Error("Jam mulai event wajib diisi");

      const fd = new FormData();
      fd.append("artist_id", form.artist_id);
      fd.append("venue_id", form.venue_id);
      fd.append("category_id", form.category_id);
      fd.append("title", form.title.trim());
      fd.append("description", form.description || "");
      fd.append("rules", form.rules || "");
      fd.append("faq", form.faq || "");
      fd.append("event_date", form.event_date);
      fd.append("start_time", form.start_time);
      if (form.end_time) fd.append("end_time", form.end_time);
      if (form.min_age) fd.append("min_age", form.min_age);
      fd.append("terms_url", form.terms_url || "");
      fd.append("publish_status", form.publish_status);
      if (posterFile) fd.append("poster", posterFile);
      if (bannerFile) fd.append("banner", bannerFile);

      let result;
      if (editingEvent) {
        result = await apiFormRequest(
          `${EVENTS_ENDPOINT}/${editingEvent.id}`,
          "PUT",
          fd
        );
      } else {
        result = await apiFormRequest(`${EVENTS_ENDPOINT}/`, "POST", fd);
      }

      setSuccess(
        result?.message ||
          (editingEvent ? "Event berhasil diperbarui" : "Event berhasil dibuat")
      );
      setShowModal(false);
      setEditingEvent(null);
      resetForm();
      await loadEvents();
      await loadReferences();
    } catch (err) {
      console.error("CREATE / UPDATE EVENT ERROR:", err);
      setError(err?.message || "Gagal menyimpan event");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(ev, newStatus) {
    setStatusMenuId(null);
    if (newStatus === ev.publish_status) return;

    setStatusUpdatingId(ev.id);
    const previousEvents = events;
    setEvents((current) =>
      current.map((e) =>
        e.id === ev.id ? { ...e, publish_status: newStatus } : e
      )
    );

    try {
      const result = await apiRequest(`${EVENTS_ENDPOINT}/${ev.id}/publish`, {
        method: "PATCH",
        body: JSON.stringify({ publish_status: newStatus }),
      });
      setSuccess(result?.message || "Status publikasi berhasil diubah");
    } catch (err) {
      console.error("CHANGE STATUS ERROR:", err);
      setEvents(previousEvents);
      setError(err?.message || "Gagal mengubah status publikasi");
    } finally {
      setStatusUpdatingId(null);
    }
  }

  function openDeleteModal(ev) {
    setDeletingEvent(ev);
    setShowDeleteModal(true);
  }

  function closeDeleteModal() {
    if (saving) return;
    setShowDeleteModal(false);
    setDeletingEvent(null);
  }

  async function handleDelete() {
    if (!deletingEvent) return;
    try {
      setSaving(true);
      setError("");
      setSuccess("");
      const result = await apiRequest(`${EVENTS_ENDPOINT}/${deletingEvent.id}`, {
        method: "DELETE",
      });
      setSuccess(result?.message || "Event berhasil dihapus");
      setShowDeleteModal(false);
      setDeletingEvent(null);
      await loadEvents();
    } catch (err) {
      console.error("DELETE EVENT ERROR:", err);
      setError(err?.message || "Gagal menghapus event");
    } finally {
      setSaving(false);
    }
  }

  function previousPage() {
    if (page <= 1) return;
    setPage((prev) => prev - 1);
  }

  function nextPage() {
    if (page >= totalPages) return;
    setPage((prev) => prev + 1);
  }

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Event Catalog"
        title="Manajemen Event"
        description="Kelola jadwal konser, poster, venue, serta status publikasi event."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className={adminClasses.btnPrimary}
          >
            <Plus size={16} />
            <span>Tambah Event</span>
          </button>
        }
      />

      {error && !showModal && <AdminAlert type="error">{error}</AdminAlert>}
      {success && <AdminAlert type="success">{success}</AdminAlert>}

      {/* FILTERS */}
      <section className={`${adminClasses.card} p-4`}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
            />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari event atau venue..."
              className={`${adminClasses.input} pl-10`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${adminClasses.select} min-w-[150px]`}
            >
              <option value="">Semua Status</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={`${adminClasses.select} min-w-[160px]`}
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">Event</th>
                <th className="px-5 py-3.5">Venue</th>
                <th className="px-5 py-3.5">Tanggal</th>
                <th className="px-5 py-3.5">Kategori</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-center">Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className={adminClasses.tableRow}>
                    <td colSpan={6} className="px-5 py-4">
                      <div className="h-5 animate-pulse rounded-lg bg-[#FAE6E7]/70" />
                    </td>
                  </tr>
                ))
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
                      <CalendarDays size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#3A252D]">
                      Tidak ada event ditemukan
                    </p>
                    <p className="mt-1 text-xs text-[#3A252D]/55">
                      Coba ubah kata pencarian atau tambahkan event baru.
                    </p>
                  </td>
                </tr>
              ) : (
                pageItems.map((ev) => {
                  const meta = statusMeta(ev.publish_status);

                  return (
                    <tr key={ev.id} className={adminClasses.tableRow}>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#3A252D]/10 bg-[#FAE6E7]">
                            {ev.poster ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={ev.poster}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <CalendarDays size={16} className="text-[#C65C7F]" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[#3A252D]">
                              {ev.title}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[#3A252D]/55">
                              {nameFromList(artists, ev.artist_id)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-sm text-[#3A252D]/80">
                        {nameFromList(venues, ev.venue_id)}
                      </td>

                      <td className="px-5 py-3.5 font-mono text-xs text-[#3A252D]/70">
                        {formatDate(ev.event_date)}
                      </td>

                      <td className="px-5 py-3.5">
                        <AdminBadge tone="rose">
                          {nameFromList(categories, ev.category_id)}
                        </AdminBadge>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="relative inline-block">
                          <button
                            type="button"
                            onClick={() =>
                              setStatusMenuId(statusMenuId === ev.id ? null : ev.id)
                            }
                            disabled={statusUpdatingId === ev.id}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition hover:brightness-95 ${meta.pill}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                            <span>
                              {statusUpdatingId === ev.id ? "Menyimpan..." : meta.label}
                            </span>
                            <ChevronDown size={12} />
                          </button>

                          {statusMenuId === ev.id && (
                            <>
                              <div
                                className="fixed inset-0 z-10"
                                onClick={() => setStatusMenuId(null)}
                              />
                              <div className="absolute left-0 top-full z-20 mt-1.5 w-40 overflow-hidden rounded-xl border border-[#3A252D]/12 bg-white py-1 shadow-xl shadow-[#3A252D]/15">
                                {STATUS_OPTIONS.map((s) => (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() => handleStatusChange(ev, s)}
                                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-[#3A252D] transition hover:bg-[#FAE6E7]/60"
                                  >
                                    <span className="flex items-center gap-2">
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${STATUS_META[s].dot}`}
                                      />
                                      {STATUS_META[s].label}
                                    </span>
                                    {s === ev.publish_status && (
                                      <Check size={13} className="text-[#C65C7F]" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(ev)}
                            title="Edit"
                            aria-label={`Edit ${ev.title}`}
                            className={adminClasses.btnIcon}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(ev)}
                            title="Hapus"
                            aria-label={`Hapus ${ev.title}`}
                            className={adminClasses.btnIconDanger}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="flex flex-col justify-between gap-3 border-t border-[#3A252D]/10 bg-[#FDF7F7] px-5 py-3.5 sm:flex-row sm:items-center">
          <div className="text-xs text-[#3A252D]/60">
            Menampilkan{" "}
            <span className="font-semibold text-[#3A252D]">
              {firstItem}–{lastItem}
            </span>{" "}
            dari <span className="font-semibold text-[#3A252D]">{total}</span> event
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={previousPage}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3A252D]/15 bg-white text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={15} />
            </button>

            <span className="rounded-lg border border-[#3A252D]/12 bg-white px-3 py-1 font-mono text-xs font-semibold text-[#3A252D]">
              {page} / {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={nextPage}
              aria-label="Halaman berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3A252D]/15 bg-white text-[#3A252D] transition hover:bg-[#FAE6E7] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>

      {/* ADD / EDIT MODAL */}
      <AdminModal
        open={showModal}
        onClose={closeModal}
        disabled={saving}
        maxWidth="max-w-2xl"
        title={editingEvent ? "Edit Event" : "Tambah Event"}
        subtitle={
          loadingReferences
            ? "Memuat data artist, venue, dan kategori..."
            : !loadingReferences && categories.length === 0
              ? "Tidak ada kategori dari server"
              : "Lengkapi informasi konser, media visual, dan jadwal tampil."
        }
        footer={
          <>
            <button
              type="button"
              onClick={closeModal}
              disabled={saving}
              className={adminClasses.btnSecondary}
            >
              Batal
            </button>
            <button
              type="submit"
              form="event-form"
              disabled={saving || loadingReferences || categories.length === 0}
              className={adminClasses.btnPrimary}
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              {saving
                ? "Menyimpan..."
                : editingEvent
                  ? "Simpan Perubahan"
                  : "Simpan Event"}
            </button>
          </>
        }
      >
        <form id="event-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={adminClasses.label}>Artist</label>
              <select
                name="artist_id"
                value={form.artist_id}
                onChange={handleFormChange}
                disabled={loadingReferences}
                className={`${adminClasses.select} w-full`}
              >
                <option value="">Pilih artist</option>
                {artists.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={adminClasses.label}>Venue</label>
              <select
                name="venue_id"
                value={form.venue_id}
                onChange={handleFormChange}
                disabled={loadingReferences}
                className={`${adminClasses.select} w-full`}
              >
                <option value="">Pilih venue</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={adminClasses.label}>Kategori</label>
              <select
                name="category_id"
                value={form.category_id}
                onChange={handleFormChange}
                disabled={loadingReferences}
                className={`${adminClasses.select} w-full`}
              >
                <option value="">
                  {loadingReferences
                    ? "Memuat kategori..."
                    : categories.length === 0
                      ? "Tidak ada kategori"
                      : "Pilih kategori"}
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={adminClasses.label}>Judul Event</label>
            <input
              name="title"
              value={form.title}
              onChange={handleFormChange}
              placeholder="Contoh: RIIZE World Tour — Jakarta"
              className={adminClasses.input}
            />
            {form.title && (
              <div className="mt-1 font-mono text-[11px] text-[#3A252D]/50">
                Slug: {slugify(form.title)}
              </div>
            )}
          </div>

          <div>
            <label className={adminClasses.label}>Deskripsi</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleFormChange}
              rows={3}
              placeholder="Ceritakan tentang event ini"
              className={`${adminClasses.textarea} resize-none`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className={adminClasses.label}>Rules</label>
              <textarea
                name="rules"
                value={form.rules}
                onChange={handleFormChange}
                rows={3}
                placeholder="Aturan selama event"
                className={`${adminClasses.textarea} resize-none`}
              />
            </div>

            <div>
              <label className={adminClasses.label}>FAQ</label>
              <textarea
                name="faq"
                value={form.faq}
                onChange={handleFormChange}
                rows={3}
                placeholder="Pertanyaan yang sering diajukan"
                className={`${adminClasses.textarea} resize-none`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className={adminClasses.label}>Poster</label>
              <label className="flex h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-[#3A252D]/20 bg-[#FDF7F7] text-xs font-medium text-[#3A252D]/55 transition hover:border-[#C65C7F] hover:text-[#3A252D]">
                {posterPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={posterPreview}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <ImageIcon size={20} className="text-[#C65C7F]" />
                    <span>Unggah poster</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFile("poster", e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className={adminClasses.label}>Banner</label>
              <label className="flex h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-[#3A252D]/20 bg-[#FDF7F7] text-xs font-medium text-[#3A252D]/55 transition hover:border-[#C65C7F] hover:text-[#3A252D]">
                {bannerPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={bannerPreview}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <ImageIcon size={20} className="text-[#C65C7F]" />
                    <span>Unggah banner</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFile("banner", e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={adminClasses.label}>Tanggal Event</label>
              <input
                type="date"
                name="event_date"
                value={form.event_date}
                onChange={handleFormChange}
                className={adminClasses.input}
              />
            </div>

            <div>
              <label className={adminClasses.label}>Jam Mulai</label>
              <input
                type="time"
                step="1"
                name="start_time"
                value={form.start_time}
                onChange={handleFormChange}
                className={adminClasses.input}
              />
            </div>

            <div>
              <label className={adminClasses.label}>Jam Selesai</label>
              <input
                type="time"
                step="1"
                name="end_time"
                value={form.end_time}
                onChange={handleFormChange}
                className={adminClasses.input}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className={adminClasses.label}>Batas Usia Minimum</label>
              <input
                type="number"
                min="0"
                name="min_age"
                value={form.min_age}
                onChange={handleFormChange}
                placeholder="Contoh: 17"
                className={adminClasses.input}
              />
            </div>

            <div>
              <label className={adminClasses.label}>
                Tautan Syarat & Ketentuan
              </label>
              <input
                type="url"
                name="terms_url"
                value={form.terms_url}
                onChange={handleFormChange}
                placeholder="https://..."
                className={adminClasses.input}
              />
            </div>
          </div>

          <div>
            <label className={adminClasses.label}>Status Publikasi</label>
            <select
              name="publish_status"
              value={form.publish_status}
              onChange={handleFormChange}
              className={`${adminClasses.select} w-full`}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          {error && <AdminAlert type="error">{error}</AdminAlert>}
        </form>
      </AdminModal>

      {/* DELETE MODAL */}
      <AdminModal
        open={Boolean(showDeleteModal && deletingEvent)}
        onClose={closeDeleteModal}
        disabled={saving}
        maxWidth="max-w-md"
        title="Hapus Event?"
        footer={
          <>
            <button
              type="button"
              onClick={closeDeleteModal}
              disabled={saving}
              className={adminClasses.btnSecondary}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className={adminClasses.btnDestructive}
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              {saving ? "Menghapus..." : "Hapus"}
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-[#3A252D]/75">
          Apakah kamu yakin ingin menghapus event{" "}
          <span className="font-semibold text-[#3A252D]">
            {deletingEvent?.title}
          </span>
          ? Tindakan ini tidak bisa dibatalkan.
        </p>
      </AdminModal>
    </main>
  );
}
