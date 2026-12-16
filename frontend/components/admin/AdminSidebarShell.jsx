"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

function isRouteActive(pathname, href, exactOnlyPaths = []) {
  if (exactOnlyPaths.includes(href)) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminSidebarShell({
  isOpen = false,
  onClose,
  ariaLabel = "Navigasi Admin",
  consoleLabel = "Console",
  roleLabel = "Admin",
  identityName,
  groups = [],
  exactOnlyPaths = [],
  footerContent = null,
}) {
  const pathname = usePathname();

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Tutup menu navigasi"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-[#3A252D]/45 backdrop-blur-[2px] md:hidden"
        />
      )}

      <aside
        aria-label={ariaLabel}
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-[264px] shrink-0 flex-col border-r border-[#F7EEED]/10 bg-[#3A252D] text-[#F7EEED] transition-transform duration-200 ease-out md:sticky md:top-0 md:z-20 md:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header with official SM Logo */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#F7EEED]/10 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#F7EEED]/15 bg-white p-1 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo/SM%20Logo.jpg"
                alt="SMEncore"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="font-display truncate text-[15px] font-semibold tracking-[-0.04em] text-[#F7EEED]">
                sm<span className="text-[#F191AC]">Encore</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F6A6BB]/80">
                {consoleLabel}
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Tutup menu navigasi"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#F7EEED]/70 transition hover:bg-[#F7EEED]/10 hover:text-white md:hidden"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3.5 py-5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#F7EEED]/15">
          {groups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F7EEED]/40">
                {group.title}
              </div>

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href
                    ? isRouteActive(pathname, item.href, exactOnlyPaths)
                    : Boolean(item.active);

                  const itemClass = `group flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition-all ${
                    active
                      ? "bg-[#F191AC] text-[#3A252D] font-semibold shadow-sm"
                      : "text-[#F7EEED]/75 hover:bg-[#F7EEED]/10 hover:text-[#F7EEED]"
                  }`;

                  if (item.href) {
                    return (
                      <Link
                        key={item.key || item.href}
                        href={item.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={itemClass}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            size={16}
                            strokeWidth={active ? 2.2 : 1.85}
                            className={
                              active
                                ? "shrink-0 text-[#3A252D]"
                                : "shrink-0 text-[#F6A6BB]/75 transition group-hover:text-[#F6A6BB]"
                            }
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                      </Link>
                    );
                  }

                  return (
                    <button
                      key={item.key || item.label}
                      type="button"
                      onClick={() => {
                        item.onClick?.();
                        onClose?.();
                      }}
                      className={itemClass}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          size={16}
                          strokeWidth={active ? 2.2 : 1.85}
                          className={
                            active
                              ? "shrink-0 text-[#3A252D]"
                              : "shrink-0 text-[#F6A6BB]/75 transition group-hover:text-[#F6A6BB]"
                          }
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Session Identity Footer */}
        <div className="shrink-0 border-t border-[#F7EEED]/10 p-3.5">
          <div className="rounded-xl border border-[#F7EEED]/10 bg-[#2C1B22] px-3.5 py-3">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-[#F7EEED]/50">
              <span>{roleLabel}</span>
              <span
                className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]"
                title="Sesi aktif"
              />
            </div>
            <div className="mt-1 truncate text-[13px] font-semibold text-[#F7EEED]">
              {identityName || roleLabel}
            </div>
          </div>
          {footerContent}
        </div>
      </aside>
    </>
  );
}
