"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  Users,
} from "lucide-react";

import {
  AdminAlert,
  AdminBadge,
  AdminModal,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

const USERS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/admin/users`;

// ============================================================
// ROLE & STATUS
// ============================================================

const ROLE_LABELS = {
  super_admin: "Super Admin",
  event_manager: "Event Manager",
  cashier: "Cashier",
  checkin_staff: "Check-in Staff",
  user: "User",
};

const STATUS_LABELS = {
  active: "Aktif",
  suspended: "Suspended",
  inactive: "Inactive",
};

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("smencore_token");
}

function formatDate(dateValue) {
  if (!dateValue) return "-";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name) {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function roleLabel(role) {
  if (!role) return "-";
  if (typeof role === "string") return ROLE_LABELS[role] || role;
  if (typeof role === "object") {
    const name = role.name || role.role;
    return ROLE_LABELS[name] || name || "-";
  }
  return "-";
}

function getRoleValue(role) {
  if (!role) return "";
  if (typeof role === "string") return role;
  if (typeof role === "object") return role.name || role.role || "";
  return "";
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status || "-";
}

function statusTone(status) {
  if (status === "active") return "success";
  if (status === "suspended") return "warning";
  return "neutral";
}

export default function StaffUserPage() {
  const router = useRouter();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [page, setPage] = useState(1);
  const [perPage] = useState(5);

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingUser, setDeletingUser] = useState(null);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role: "cashier",
    status: "active",
  });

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

  async function loadUsers() {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("per_page", String(perPage));
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);

      const url = `${USERS_ENDPOINT}/?${params.toString()}`;
      const result = await apiRequest(url);
      const data = result?.data || {};

      setUsers(Array.isArray(data.users) ? data.users : []);
      setTotal(Number(data.total || 0));
      setTotalPages(Number(data.total_pages || 1));
    } catch (err) {
      console.error("LOAD USERS ERROR:", err);
      setError(err?.message || "Gagal mengambil data user");
    } finally {
      setLoading(false);
    }
  }

  async function loadRoles() {
    try {
      const result = await apiRequest(`${USERS_ENDPOINT}/roles`);
      const data = result?.data || [];
      if (!Array.isArray(data)) {
        throw new Error("Format roles tidak valid");
      }
      setRoles(data);
    } catch (err) {
      console.error("LOAD ROLES ERROR:", err);
      setError(err?.message || "Gagal mengambil data role");
      setRoles([]);
    }
  }

  useEffect(() => {
    loadRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, perPage, search, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput);
    }, 400);

    return () => clearTimeout(timer);
  }, [searchInput]);

  function resetForm() {
    setForm({
      full_name: "",
      email: "",
      phone: "",
      password: "",
      role: "cashier",
      status: "active",
    });
  }

  function openAddModal() {
    setEditingUser(null);
    resetForm();
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function openEditModal(user) {
    setEditingUser(user);
    setForm({
      full_name: user.full_name || "",
      email: user.email || "",
      phone: user.phone || "",
      password: "",
      role: getRoleValue(user.role) || "cashier",
      status: user.status || "active",
    });
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;
    setShowModal(false);
    setEditingUser(null);
    resetForm();
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      if (!form.full_name.trim()) throw new Error("Nama lengkap wajib diisi");
      if (!form.email.trim()) throw new Error("Email wajib diisi");
      if (!form.role) throw new Error("Role wajib dipilih");
      if (!editingUser && !form.password.trim()) {
        throw new Error("Password wajib diisi");
      }
      if (!editingUser && form.password.trim().length < 8) {
        throw new Error("Password minimal 8 karakter");
      }
      if (editingUser && form.password.trim() && form.password.trim().length < 8) {
        throw new Error("Password minimal 8 karakter");
      }

      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        role: form.role,
        status: form.status,
      };

      if (form.password.trim()) {
        payload.password = form.password.trim();
      }

      let result;
      if (editingUser) {
        result = await apiRequest(`${USERS_ENDPOINT}/${editingUser.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        result = await apiRequest(`${USERS_ENDPOINT}/`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setSuccess(
        result?.message ||
          (editingUser ? "User berhasil diperbarui" : "User berhasil dibuat")
      );
      setShowModal(false);
      setEditingUser(null);
      resetForm();
      await loadUsers();
    } catch (err) {
      console.error("CREATE / UPDATE USER ERROR:", err);
      setError(err?.message || "Gagal menyimpan user");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(user) {
    const nextStatus = user.status === "active" ? "suspended" : "active";
    const confirmation =
      user.status === "active"
        ? `Suspend akun ${user.full_name}?`
        : `Aktifkan kembali akun ${user.full_name}?`;

    if (!window.confirm(confirmation)) return;

    try {
      setError("");
      setSuccess("");
      const result = await apiRequest(`${USERS_ENDPOINT}/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });

      setSuccess(
        result?.message ||
          (nextStatus === "active"
            ? "Akun berhasil diaktifkan"
            : "Akun berhasil disuspend")
      );
      await loadUsers();
    } catch (err) {
      console.error("CHANGE STATUS ERROR:", err);
      setError(err?.message || "Gagal mengubah status user");
    }
  }

  function openDeleteModal(user) {
    setDeletingUser(user);
    setShowDeleteModal(true);
  }

  function closeDeleteModal() {
    if (saving) return;
    setShowDeleteModal(false);
    setDeletingUser(null);
  }

  async function handleDelete() {
    if (!deletingUser) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const result = await apiRequest(`${USERS_ENDPOINT}/${deletingUser.id}`, {
        method: "DELETE",
      });

      setSuccess(result?.message || "User berhasil dihapus");
      setShowDeleteModal(false);
      setDeletingUser(null);

      if (users.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        await loadUsers();
      }
    } catch (err) {
      console.error("DELETE USER ERROR:", err);
      setError(err?.message || "Gagal menghapus user");
    } finally {
      setSaving(false);
    }
  }

  function previousPage() {
    if (page <= 1) return;
    setPage((previous) => previous - 1);
  }

  function nextPage() {
    if (page >= totalPages) return;
    setPage((previous) => previous + 1);
  }

  const firstItem = total === 0 ? 0 : (page - 1) * perPage + 1;
  const lastItem = total === 0 ? 0 : Math.min(page * perPage, total);

  const roleOptions = useMemo(() => {
    return roles
      .map((role) => {
        if (typeof role === "string") return role;
        return role?.name || role?.role || "";
      })
      .filter(Boolean);
  }, [roles]);

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="User & Access Control"
        title="Manajemen Staff & User"
        description="Kelola akun internal tim operasional dan pengguna aplikasi GoldSeat / SMEncore."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className={adminClasses.btnPrimary}
          >
            <Plus size={16} />
            <span>Tambah Staff</span>
          </button>
        }
      />

      {error && !showModal && <AdminAlert type="error">{error}</AdminAlert>}
      {success && <AdminAlert type="success">{success}</AdminAlert>}

      {/* FILTER BAR */}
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
              placeholder="Cari nama atau email..."
              className={`${adminClasses.input} pl-10`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className={`${adminClasses.select} min-w-[155px]`}
            >
              <option value="">Semua Role</option>
              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {roleLabel(role)}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className={`${adminClasses.select} min-w-[140px]`}
            >
              <option value="">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="suspended">Suspended</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
      </section>

      {/* TABLE */}
      <section className={`${adminClasses.card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className={adminClasses.tableHeaderRow}>
                <th className="px-5 py-3.5">Nama</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Bergabung</th>
                <th className="px-5 py-3.5 text-center">Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className={adminClasses.tableRow}>
                    <td colSpan={6} className="px-5 py-4">
                      <div className="h-5 animate-pulse rounded-lg bg-[#FAE6E7]/70" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6E7] text-[#C65C7F]">
                      <Users size={22} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#3A252D]">
                      Tidak ada user ditemukan
                    </p>
                    <p className="mt-1 text-xs text-[#3A252D]/55">
                      Coba ubah filter pencarian atau tambahkan akun baru.
                    </p>
                  </td>
                </tr>
              ) : (
                users.map((user) => {
                  const currentRole = getRoleValue(user.role);

                  return (
                    <tr key={user.id} className={adminClasses.tableRow}>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {user.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={user.photo}
                              alt={user.full_name}
                              className="h-9 w-9 shrink-0 rounded-xl border border-[#3A252D]/10 object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAE6E7] text-xs font-bold text-[#9B4963]">
                              {getInitials(user.full_name)}
                            </div>
                          )}

                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[#3A252D]">
                              {user.full_name}
                            </div>
                            {user.phone && (
                              <div className="mt-0.5 font-mono text-[11px] text-[#3A252D]/55">
                                {user.phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-sm text-[#3A252D]/80">
                        {user.email}
                      </td>

                      <td className="px-5 py-3.5">
                        <AdminBadge tone="rose">{roleLabel(currentRole)}</AdminBadge>
                      </td>

                      <td className="px-5 py-3.5">
                        <AdminBadge tone={statusTone(user.status)} dot>
                          {statusLabel(user.status)}
                        </AdminBadge>
                      </td>

                      <td className="px-5 py-3.5 font-mono text-xs text-[#3A252D]/65">
                        {formatDate(user.created_at)}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            title="Edit"
                            aria-label={`Edit ${user.full_name}`}
                            className={adminClasses.btnIcon}
                          >
                            <Pencil size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleStatus(user)}
                            title={user.status === "active" ? "Suspend" : "Aktifkan"}
                            aria-label={
                              user.status === "active"
                                ? `Suspend ${user.full_name}`
                                : `Aktifkan ${user.full_name}`
                            }
                            className={adminClasses.btnIcon}
                          >
                            <Power size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => openDeleteModal(user)}
                            title="Hapus"
                            aria-label={`Hapus ${user.full_name}`}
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
            Menampilkan <span className="font-semibold text-[#3A252D]">{firstItem}–{lastItem}</span> dari{" "}
            <span className="font-semibold text-[#3A252D]">{total}</span> akun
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
        maxWidth="max-w-xl"
        title={editingUser ? "Edit Akun" : "Tambah Akun Staff"}
        subtitle="Lengkapi detail identitas, peran, dan status akun."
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
              form="user-form"
              disabled={saving}
              className={adminClasses.btnPrimary}
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              {saving
                ? "Menyimpan..."
                : editingUser
                  ? "Simpan Perubahan"
                  : "Simpan Akun"}
            </button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={adminClasses.label}>Nama Lengkap</label>
            <input
              name="full_name"
              value={form.full_name}
              onChange={handleFormChange}
              placeholder="cth. Rani Kusuma"
              autoComplete="name"
              className={adminClasses.input}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={adminClasses.label}>Email</label>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleFormChange}
                placeholder="rani@smencore.id"
                autoComplete="email"
                className={adminClasses.input}
              />
            </div>

            <div>
              <label className={adminClasses.label}>Role</label>
              <select
                name="role"
                value={form.role}
                onChange={handleFormChange}
                className={`${adminClasses.select} w-full`}
              >
                {roleOptions.length === 0 ? (
                  <option value="">Memuat role...</option>
                ) : (
                  roleOptions.map((role) => (
                    <option key={role} value={role}>
                      {roleLabel(role)}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={adminClasses.label}>Nomor Telepon</label>
              <input
                name="phone"
                value={form.phone}
                onChange={handleFormChange}
                placeholder="08xxxxxxxxxx"
                autoComplete="tel"
                className={adminClasses.input}
              />
            </div>

            <div>
              <label className={adminClasses.label}>Status</label>
              <select
                name="status"
                value={form.status}
                onChange={handleFormChange}
                className={`${adminClasses.select} w-full`}
              >
                <option value="active">Aktif</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className={adminClasses.label}>
              {editingUser ? "Password Baru (opsional)" : "Password Sementara"}
            </label>
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={handleFormChange}
              placeholder={
                editingUser ? "Kosongkan jika tidak diubah" : "Minimal 8 karakter"
              }
              autoComplete="new-password"
              className={adminClasses.input}
            />
          </div>

          {error && <AdminAlert type="error">{error}</AdminAlert>}
        </form>
      </AdminModal>

      {/* DELETE MODAL */}
      <AdminModal
        open={Boolean(showDeleteModal && deletingUser)}
        onClose={closeDeleteModal}
        disabled={saving}
        maxWidth="max-w-md"
        title="Hapus Akun?"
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
          Apakah kamu yakin ingin menghapus akun{" "}
          <span className="font-semibold text-[#3A252D]">
            {deletingUser?.full_name}
          </span>
          ? Tindakan ini bersifat permanen.
        </p>
      </AdminModal>
    </main>
  );
}
