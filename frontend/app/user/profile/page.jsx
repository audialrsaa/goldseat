// app/user/profile/page.jsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ChevronRight,
  Lock,
  LogOut,
  ShoppingBag,
  Ticket,
  User,
} from "lucide-react";
import Swal from "sweetalert2";

import { getToken } from "../../../lib/api";
import { useAuth } from "../../../lib/auth-context";
import { API_BASE, STORAGE_BASE } from "../../../lib/event-utils";

// href: null = halaman belum ada (tampil "Segera hadir"). Isi href kalau halamannya sudah dibuat.
const MENU_SECTIONS = [
  {
    title: "Akun",
    items: [
      {
        label: "Informasi Pribadi",
        desc: "Nama, email, dan foto profil",
        icon: User,
        href: null, // nanti: "/user/profile/edit"
      },
      {
        label: "Ubah Password",
        desc: "Perbarui kata sandi akunmu",
        icon: Lock,
        href: null, // nanti: "/user/profile/change-password"
      },
    ],
  },
  {
    title: "Aktivitas",
    items: [
      {
        label: "Pesanan Saya",
        desc: "Riwayat transaksi dan status pembayaran",
        icon: ShoppingBag,
        href: "/user/orders",
      },
      {
        label: "Tiket Saya",
        desc: "Tiket konser aktif dan riwayat check-in",
        icon: Ticket,
        href: "/user/tickets",
      },
      {
        label: "Notifikasi",
        desc: "Update konser, pembayaran, dan tiket",
        icon: Bell,
        href: "/user/notifications",
      },
    ],
  },
];

function resolvePhoto(raw) {
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:")) return raw;
  const clean = String(raw).replace(/^\/+/, "");
  if (clean.startsWith("storage/") || clean.startsWith("uploads/")) {
    return `${STORAGE_BASE}/${clean}`;
  }
  return `${STORAGE_BASE}/storage/${clean}`;
}

function Avatar({ src, initials }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#FDF0F4] text-2xl font-bold text-[#C2607A]">
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Foto profil"
      onError={() => setFailed(true)}
      className="h-24 w-24 rounded-full border-4 border-[#FDF0F4] object-cover"
    />
  );
}

function MenuRow({ item }) {
  const Icon = item.icon;

  const content = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0F4] text-[#C2607A]">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[#1F1A1C]">
          {item.label}
        </span>
        <span className="block truncate text-xs text-[#8C8388]">
          {item.desc}
        </span>
      </span>
      {item.href ? (
        <ChevronRight size={18} className="shrink-0 text-[#A1A1AA]" />
      ) : (
        <span className="shrink-0 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#8C8388]">
          Segera hadir
        </span>
      )}
    </>
  );

  if (!item.href) {
    return (
      <div
        aria-disabled="true"
        className="flex items-center gap-3.5 px-4 py-3.5 opacity-70"
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-[#FDF7F9]"
    >
      {content}
    </Link>
  );
}

export default function UserProfilePage() {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    async function load() {
      try {
        const token = getToken();
        const res = await fetch(`${API_BASE}/tickets`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!active) return;

        const list = Array.isArray(json?.data) ? json.data : [];
        setStats({
          total: list.length,
          active: list.filter((t) => t.status === "issued").length,
        });
      } catch {
        if (active) setStats(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [user]);

  const displayName = user?.full_name || user?.name || user?.email || "Member";
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const photo = resolvePhoto(user?.photo);

  const statValue = (key) => (loading || !stats ? "–" : stats[key]);

  const handleLogout = async () => {
    const result = await Swal.fire({
      title: "Yakin ingin logout?",
      text: "Kamu harus login kembali untuk mengakses akunmu.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Logout",
      cancelButtonText: "Batal",
      reverseButtons: true,
      background: "#FFFFFF",
      color: "#1F1A1C",
      confirmButtonColor: "#F191AC",
      cancelButtonColor: "#E5E7EB",
      focusCancel: true,
      customClass: {
        popup: "rounded-2xl",
        confirmButton: "rounded-lg font-semibold",
        cancelButton: "rounded-lg font-semibold text-[#1F1A1C]",
      },
    });

    if (result.isConfirmed) {
      await logout();
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <section className="mb-6">
        <h2 className="text-xl font-bold text-[#1F1A1C]">Pengaturan Akun</h2>
        <p className="mt-0.5 text-sm text-[#8C8388]">
          Kelola data diri dan pantau aktivitasmu.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Kartu profil */}
        <aside className="space-y-4 lg:col-span-1">
          <div className="overflow-hidden rounded-2xl border border-[#EFEAEB] bg-white">
            <div className="flex flex-col items-center px-6 pb-6 pt-8 text-center">
              <Avatar src={photo} initials={initials || "SM"} />
              <h3 className="mt-4 max-w-full truncate text-lg font-bold text-[#1F1A1C]">
                {displayName}
              </h3>
              {user?.email && (
                <p className="max-w-full truncate text-sm text-[#8C8388]">
                  {user.email}
                </p>
              )}
            </div>

            <Link
              href="/user/tickets"
              className="grid grid-cols-2 divide-x divide-[#EFEAEB] border-t border-[#EFEAEB] transition hover:bg-[#FDF7F9]"
            >
              <div className="px-4 py-4 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C2607A]">
                  Total Tiket
                </p>
                <p className="mt-1 text-2xl font-bold text-[#1F1A1C]">
                  {statValue("total")}
                </p>
              </div>
              <div className="px-4 py-4 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C2607A]">
                  Tiket Aktif
                </p>
                <p className="mt-1 text-2xl font-bold text-[#1F1A1C]">
                  {statValue("active")}
                </p>
              </div>
            </Link>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-100"
          >
            <LogOut size={17} />
            Logout
          </button>
        </aside>

        {/* Menu */}
        <div className="space-y-6 lg:col-span-2">
          {MENU_SECTIONS.map((section) => (
            <div key={section.title}>
              <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {section.title}
              </h3>
              <div className="divide-y divide-[#EFEAEB] overflow-hidden rounded-2xl border border-[#EFEAEB] bg-white">
                {section.items.map((item) => (
                  <MenuRow key={item.label} item={item} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}