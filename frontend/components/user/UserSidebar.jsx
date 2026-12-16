// components/user/UserSidebar.jsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarDays,
  LayoutDashboard,
  ShoppingBag,
  Ticket,
  X,
} from "lucide-react";

const MENU_ITEMS = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/user/dashboard" },
  { label: "Konser & Event", icon: CalendarDays, href: "/user/events" },
  { label: "Pesanan Saya", icon: ShoppingBag, href: "/user/orders" },
  { label: "Tiket Saya", icon: Ticket, href: "/user/tickets" },
  { label: "Notifikasi", icon: Bell, href: "/user/notifications" },
];

function isActivePath(pathname, href) {
  if (href === "/user/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function UserSidebar({ isOpen = false, onClose }) {
  const pathname = usePathname();

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Tutup menu navigasi"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      <aside
        aria-label="Navigasi User"
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-[#EFEAEB] bg-white transition-transform md:sticky md:top-0 md:z-10 md:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Tinggi h-16 sama dengan header supaya garis border sejajar */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2.5 border-b border-[#EFEAEB] px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#F191AC] to-[#C2607A] text-[13px] font-bold text-white">
              SM
            </div>
            <div className="leading-tight">
              <div className="text-[15px] font-semibold text-[#1F1A1C]">
                sm<span className="text-[#F191AC]">Encore</span>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-[#A1A1AA]">
                Fan Portal
              </div>
            </div>
          </Link>

          <button
            type="button"
            aria-label="Tutup menu navigasi"
            onClick={onClose}
            className="rounded-lg p-2 text-[#8C8388] transition hover:bg-[#F3F4F6] hover:text-[#1F1A1C] md:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                  active
                    ? "bg-[#FDF0F4] font-semibold text-[#C2607A]"
                    : "text-[#6B6468] hover:bg-[#F3F4F6] hover:text-[#1F1A1C]"
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.25 : 2} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}