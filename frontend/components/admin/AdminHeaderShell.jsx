"use client";

import { usePathname } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import Swal from "sweetalert2";

import { useAuth } from "../../lib/auth-context";
import NotificationBell from "../notifications/NotificationBell";

function resolveTitle(pathname, pageTitles = {}, fallbackTitle = "Admin") {
  if (pageTitles[pathname]) return pageTitles[pathname];

  const matchPrefix = Object.keys(pageTitles).find(
    (key) => pathname !== key && pathname.startsWith(`${key}/`)
  );
  if (matchPrefix) return pageTitles[matchPrefix];

  const lastSegment = pathname.split("/").filter(Boolean).pop();
  return lastSegment
    ? lastSegment.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
    : fallbackTitle;
}

export default function AdminHeaderShell({
  onMenuClick,
  roleLabel = "Admin",
  pageTitles = {},
  notificationsHref,
  fallbackInitials = "SM",
}) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const displayName = user?.full_name || user?.email || roleLabel;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const pageTitle = resolveTitle(pathname, pageTitles, roleLabel);

  const handleLogout = async () => {
    const result = await Swal.fire({
      title: "Yakin ingin logout?",
      text: "Kamu harus login kembali untuk mengakses portal admin.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Logout",
      cancelButtonText: "Batal",
      reverseButtons: true,
      background: "#F7EEED",
      color: "#3A252D",
      confirmButtonColor: "#3A252D",
      cancelButtonColor: "#E6D5D5",
      focusCancel: true,
      customClass: {
        popup: "rounded-2xl border border-[#3A252D]/15",
        confirmButton: "rounded-xl font-semibold px-5 py-2.5",
        cancelButton: "rounded-xl font-semibold px-5 py-2.5 text-[#3A252D]",
      },
    });

    if (result.isConfirmed) {
      await logout();
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#3A252D]/10 bg-[#F7EEED]/90 px-4 text-[#3A252D] backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {onMenuClick && (
          <button
            type="button"
            aria-label="Buka menu navigasi"
            onClick={onMenuClick}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#3A252D]/12 bg-white text-[#3A252D] transition hover:bg-[#FAE6E7] md:hidden"
          >
            <Menu size={18} />
          </button>
        )}

        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#3A252D]/12 bg-white p-0.5 md:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo/SM%20Logo.jpg"
              alt="SMEncore"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-[#C65C7F] sm:inline">
                {roleLabel}
              </span>
              <span className="hidden text-[#3A252D]/25 sm:inline">/</span>
              <h2 className="font-display truncate text-sm font-semibold tracking-[-0.03em] text-[#3A252D] sm:text-[15px]">
                {pageTitle}
              </h2>
            </div>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {notificationsHref && (
          <NotificationBell notificationsHref={notificationsHref} variant="admin" />
        )}

        <div className="hidden items-center gap-2.5 rounded-full border border-[#3A252D]/10 bg-white py-1 pl-1.5 pr-3 sm:flex">
          <div
            aria-label={`Profil ${displayName}`}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FAE6E7] text-[11px] font-bold text-[#9B4963]"
          >
            {initials || fallbackInitials}
          </div>
          <span className="max-w-40 truncate text-xs font-semibold text-[#3A252D]">
            {displayName}
          </span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#3A252D]/12 bg-white px-3 text-xs font-semibold text-[#3A252D] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          title="Logout"
        >
          <LogOut size={14} />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
