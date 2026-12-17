// components/user/UserNavbar.jsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  LogOut,
  Menu,
  User,
  X,
} from "lucide-react";
import Swal from "sweetalert2";

import { useAuth } from "../../lib/auth-context";
import NotificationBell from "../notifications/NotificationBell";

// Menu tengah — sama seperti sidebar, tapi TANPA Notifikasi
const MENU_ITEMS = [
  { href: "/user/dashboard", label: "Home" },
  { href: "/user/events", label: "Konser & Event" },
  { href: "/user/orders", label: "Pesanan Saya" },
  { href: "/user/tickets", label: "Tiket Saya" },
];

function isActivePath(pathname, href) {
  if (href === "/user/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function UserNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef(null);
  const [logoError, setLogoError] = useState(false);

  const displayName = user?.full_name || user?.email || "Member";
  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onOut = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOut);
    return () => document.removeEventListener("mousedown", onOut);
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
    });
    if (result.isConfirmed) {
      await logout();
      router.replace("/login");
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#EFEAEB] bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5">
          {!logoError ? (
            <img
              src="/logo/SM Logo.jpg"
              alt="SM Encore"
              className="h-9 w-9 rounded-[10px] object-cover"
              onError={() => setLogoError(true)}
            />
          ) : (
            <span
              className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[11px] font-bold text-white"
              style={{ background: "linear-gradient(135deg, #F191AC, #C2607A)" }}
            >
              SM
            </span>
          )}
          <span className="text-[15px] font-semibold" style={{ color: "#1F1A1C" }}>
            sm<span style={{ color: "#F191AC" }}>Encore</span>
          </span>
        </Link>

        {/* Menu tengah — tanpa icon, text only, seperti gambar pertama */}
        <nav className="hidden items-center gap-6 md:flex">
          {MENU_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm font-medium transition-colors ${
                  active
                    ? "text-[#C2607A]"
                    : "text-[#6B6468] hover:text-[#1F1A1C]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Kanan: Bell notif + Avatar dropdown */}
        <div className="flex items-center gap-1 sm:gap-2">
          {user ? (
            <>
              <NotificationBell notificationsHref="/user/notifications" />

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-[#1F1A1C] transition hover:bg-[#FDF0F4] sm:pr-3"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDF0F4] text-xs font-semibold text-[#C2607A]">
                    {initials || "SM"}
                  </span>
                  <span className="hidden max-w-36 truncate text-sm font-medium text-[#1F1A1C] sm:block">
                    {displayName}
                  </span>
                  <ChevronDown size={14} className="hidden text-[#8C8388] sm:block" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#EFEAEB] bg-white p-1 shadow-lg">
                    <Link
                      href="/user/profile"
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#1F1A1C] hover:bg-[#FDF0F4] hover:text-[#C2607A]"
                    >
                      <User size={15} /> Profil Saya
                    </Link>
                    <div className="my-1 h-px bg-[#EFEAEB]" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#1F1A1C] hover:bg-[#FDF0F4] hover:text-[#C2607A]"
                    >
                      <LogOut size={15} /> Logout
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl bg-[#C2607A]/90 px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#C2607A]"
            >
              Masuk
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg p-2 text-[#8C8388] md:hidden"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown — menu sama seperti tengah */}
      {mobileOpen && (
        <nav className="border-t border-[#EFEAEB] bg-white px-4 py-3 md:hidden">
          {MENU_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`block rounded-lg px-3 py-2 text-sm ${
                  active
                    ? "bg-[#FDF0F4] font-semibold text-[#C2607A]"
                    : "text-[#6B6468] hover:bg-[#F3F4F6]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}