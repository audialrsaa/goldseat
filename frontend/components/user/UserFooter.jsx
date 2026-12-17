// components/user/UserFooter.jsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { API_BASE } from "../../lib/event-utils";

const MENU_LINKS = [
  { href: "/user/dashboard", label: "Home" },
  { href: "/user/events", label: "Konser & Event" },
  { href: "/user/orders", label: "Pesanan Saya" },
  { href: "/user/tickets", label: "Tiket Saya" },
];

// TODO: ganti "#" dengan halaman sebenarnya kalau sudah ada
const INFO_LINKS = [
  { href: "#", label: "Syarat & Ketentuan" },
  { href: "#", label: "Kebijakan Privasi" },
  { href: "#", label: "FAQ" },
  { href: "#", label: "Hubungi Kami" },
];

// Ikon brand sebagai SVG inline (lucide-react versi baru tidak punya ikon brand)
function SocialSvg({ size = 17, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function InstagramIcon(props) {
  return (
    <SocialSvg {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
    </SocialSvg>
  );
}

function XIcon(props) {
  return (
    <SocialSvg {...props}>
      <path d="M4 4l11.733 16H20L8.267 4z" />
      <path d="M4 20l6.768-6.768m2.46-2.46L20 4" />
    </SocialSvg>
  );
}

function YoutubeIcon(props) {
  return (
    <SocialSvg {...props}>
      <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
      <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
    </SocialSvg>
  );
}

function FacebookIcon(props) {
  return (
    <SocialSvg {...props}>
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </SocialSvg>
  );
}

// TODO: ganti "#" dengan akun sosial media sebenarnya
const SOCIALS = [
  { href: "#", label: "Instagram", Icon: InstagramIcon },
  { href: "#", label: "X", Icon: XIcon },
  { href: "#", label: "YouTube", Icon: YoutubeIcon },
  { href: "#", label: "Facebook", Icon: FacebookIcon },
];

const MAX_CATEGORIES = 4;

function FooterColumn({ title, children }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-[#1F1A1C]">{title}</h3>
      <ul className="mt-4 space-y-3">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }) {
  return (
    <li>
      <Link
        href={href}
        className="text-sm text-[#8C8388] transition hover:text-[#C2607A]"
      >
        {children}
      </Link>
    </li>
  );
}

export default function UserFooter() {
  const [logoError, setLogoError] = useState(false);
  const [categories, setCategories] = useState([]);

  // kategori diambil dari event yang dipublikasikan (unik per nama)
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/events`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        const list = Array.isArray(json?.data) ? json.data : [];
        const seen = new Set();
        const names = [];
        list
          .filter((e) => !e.publish_status || e.publish_status === "published")
          .forEach((e) => {
            const name = (e.category_name || "").trim();
            const key = name.toLowerCase();
            if (name && !seen.has(key)) {
              seen.add(key);
              names.push(name);
            }
          });
        if (active) setCategories(names);
      } catch {
        // diam
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const shownCategories = categories.slice(0, MAX_CATEGORIES);

  return (
    <footer className="mt-10 border-t border-[#EFEAEB] bg-white text-[#1F1A1C]">
      <div className="mx-auto w-full max-w-7xl px-4 pb-8 pt-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div>
            <Link href="/user/dashboard" className="inline-flex items-center gap-2.5">
              {!logoError ? (
                <img
                  src="/logo/SM Logo.jpg"
                  alt="SM Encore"
                  className="h-10 w-10 rounded-[10px] object-cover"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-[10px] text-xs font-bold text-white"
                  style={{ background: "linear-gradient(135deg, #F191AC, #C2607A)" }}
                >
                  SM
                </span>
              )}
              <span className="text-2xl font-bold tracking-tight text-[#1F1A1C]">
                sm<span className="text-[#F191AC]">Encore</span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#8C8388]">
              Partner tiket konser dan event favoritmu.
            </p>
          </div>

          <FooterColumn title="Menu">
            {MENU_LINKS.map((l) => (
              <FooterLink key={l.href} href={l.href}>
                {l.label}
              </FooterLink>
            ))}
          </FooterColumn>

          <FooterColumn title="Informasi">
            {INFO_LINKS.map((l) => (
              <FooterLink key={l.label} href={l.href}>
                {l.label}
              </FooterLink>
            ))}
          </FooterColumn>

          <FooterColumn title="Kategori Event">
            {shownCategories.map((name) => (
              <FooterLink
                key={name}
                href={`/user/events?category=${encodeURIComponent(name)}`}
              >
                {name}
              </FooterLink>
            ))}
            <FooterLink href="/user/events">Semua Kategori</FooterLink>
          </FooterColumn>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[#EFEAEB] pt-6 sm:flex-row">
          <p className="text-sm text-[#8C8388]">
            © {new Date().getFullYear()} SMEncore. Hak Cipta Dilindungi.
          </p>
          <div className="flex items-center gap-3">
            {SOCIALS.map(({ href, label, Icon }) => (
              <a
                key={label}
                href={href}
                aria-label={label}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FDF0F4] text-[#C2607A] transition hover:bg-[#C2607A] hover:text-white"
              >
                <Icon size={17} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}