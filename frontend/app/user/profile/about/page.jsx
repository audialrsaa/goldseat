// app/user/profile/about/page.jsx
"use client";

import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";

export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <Link
        href="/user/profile"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#8C8388] transition hover:text-[#C2607A]"
      >
        <ArrowLeft size={16} />
        Kembali ke profil
      </Link>

      <div className="rounded-2xl border border-[#EFEAEB] bg-white p-6 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FDF0F4] text-[#C2607A]">
          <Info size={28} />
        </span>
        <h2 className="mt-4 text-xl font-bold text-[#1F1A1C]">
          sm<span className="text-[#F191AC]">Encore</span>
        </h2>
        <p className="mt-1 text-xs uppercase tracking-widest text-[#A1A1AA]">
          Fan Portal
        </p>
        <p className="mt-4 text-sm leading-relaxed text-[#6B6468]">
          smEncore adalah platform pemesanan tiket konser resmi SM
          Entertainment. Pesan tiket, kelola pesanan, dan dapatkan e-ticket
          dengan QR code langsung di akunmu.
        </p>
        <p className="mt-4 text-xs text-[#8C8388]">
          Versi 1.0.0 · © 2026 smEncore
        </p>
      </div>
    </main>
  );
}