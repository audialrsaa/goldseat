// components/user/UserHeader.jsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Menu, User as UserIcon } from "lucide-react";
import Swal from "sweetalert2";

import { useAuth } from "../../lib/auth-context";
import NotificationBell from "../notifications/NotificationBell";

const PAGE_TITLES = {
  "/user/dashboard": "Dashboard",
  "/user/events": "Konser & Event",
  "/user/orders": "Pesanan Saya",
  "/user/tickets": "Tiket Saya",
  "/user/notifications": "Notifikasi",
  "/user/profile": "Profil Saya",
};

// Halaman bersarang (mis. /user/events/12, /user/tickets/3, /user/payment/5)
const TITLE_PREFIXES = [
  ["/user/events/", "Detail Event"],
  ["/user/events/", "Detail Event"],
  ["/user/tickets/", "Detail Tiket"],
  ["/user/payment/", "Pembayaran"],
  ["/user/orders/", "Detail Pesanan"],
];

function getPageTitle(pathname) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];

  const prefixMatch = TITLE_PREFIXES.find(([prefix]) =>
    pathname.startsWith(prefix)
  );
  if (prefixMatch) return prefixMatch[1];

  const lastSegment = pathname.split("/").filter(Boolean).pop();
  return lastSegment
    ? lastSegment.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())
    : "SMEncore";
}

export default function UserHeader({ onMenuClick }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const displayName = user?.full_name || user?.email || "Member";
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const onClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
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
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#EFEAEB] bg-white px-4 text-[#1F1A1C] sm:px-6 md:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Buka menu navigasi"
          onClick={onMenuClick}
          className="rounded-lg p-2 text-[#8C8388] transition hover:bg-[#F3F4F6] hover:text-[#1F1A1C] md:hidden"
        >
          <Menu size={20} />
        </button>
        <h1 className="truncate text-base font-semibold">
          {getPageTitle(pathname)}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <NotificationBell notificationsHref="/user/notifications" />

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-[#F3F4F6] sm:pr-3"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDF0F4] text-xs font-semibold text-[#C2607A]">
              {initials || "SM"}
            </span>
            <span className="hidden max-w-36 truncate text-sm font-medium sm:block">
              {displayName}
            </span>
            <ChevronDown
              size={14}
              className={`hidden text-[#8C8388] transition sm:block ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 rounded-xl border border-[#EFEAEB] bg-white p-1 shadow-lg"
            >
              <div className="px-3 py-2.5">
                <p className="truncate text-sm font-semibold">{displayName}</p>
                {user?.email && user.email !== displayName && (
                  <p className="truncate text-xs text-[#8C8388]">{user.email}</p>
                )}
              </div>
              <div className="my-1 h-px bg-[#EFEAEB]" />
              <Link
                href="/user/profile"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#1F1A1C] transition hover:bg-[#FDF0F4] hover:text-[#C2607A]"
              >
                <UserIcon size={15} />
                Profil Saya
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#1F1A1C] transition hover:bg-[#FDF0F4] hover:text-[#C2607A]"
              >
                <LogOut size={15} />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}