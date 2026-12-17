// app/user/profile/help/page.jsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";

const FAQS = [
  {
    id: "1",
    question: "Bagaimana cara melihat tiket saya?",
    answer:
      "Buka menu Tiket Saya di sidebar. Tiket dikelompokkan menjadi Aktif, Terpakai, dan Dibatalkan. Klik tiket untuk melihat detail & QR.",
  },
  {
    id: "2",
    question: "Bagaimana cara mengubah profil?",
    answer:
      "Buka Profil Saya → Informasi Pribadi untuk mengubah nama, email, nomor telepon, dan foto profil.",
  },
  {
    id: "3",
    question: "Bagaimana cara mengubah password?",
    answer:
      "Buka Profil Saya → Ubah Password. Masukkan password lama, lalu password baru minimal 8 karakter.",
  },
  {
    id: "4",
    question: "Bagaimana cara logout?",
    answer: "Buka Profil Saya dan klik tombol Logout.",
  },
  {
    id: "5",
    question: "Berapa lama batas waktu pembayaran?",
    answer:
      "Batas waktu pembayaran 15 menit sejak order dibuat. Jika lewat, order otomatis dibatalkan.",
  },
];

export default function HelpPage() {
  const [expandedId, setExpandedId] = useState(null);

  const toggleFaq = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <Link
        href="/user/profile"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#8C8388] transition hover:text-[#C2607A]"
      >
        <ArrowLeft size={16} />
        Kembali ke profil
      </Link>

      <div className="mb-6 rounded-2xl bg-gradient-to-br from-[#F191AC] to-[#C2607A] p-5 text-white">
        <h2 className="text-xl font-bold">Pusat Bantuan</h2>
        <p className="mt-1 text-sm text-white/90">
          Jawaban cepat tentang tiket dan akunmu.
        </p>
      </div>

      <h3 className="mb-3 px-1 text-sm font-bold text-[#1F1A1C]">
        Pertanyaan yang Sering Diajukan
      </h3>

      <div className="overflow-hidden rounded-2xl border border-[#EFEAEB] bg-white">
        {FAQS.map((faq, idx) => {
          const expanded = expandedId === faq.id;
          return (
            <div
              key={faq.id}
              className={`border-b border-[#EFEAEB] px-5 py-4 ${
                idx === FAQS.length - 1 ? "border-b-0" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => toggleFaq(faq.id)}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <span className="text-sm font-semibold text-[#1F1A1C]">
                  {faq.question}
                </span>
                {expanded ? (
                  <ChevronUp size={18} className="shrink-0 text-[#A1A1AA]" />
                ) : (
                  <ChevronDown size={18} className="shrink-0 text-[#A1A1AA]" />
                )}
              </button>
              {expanded && (
                <p className="mt-3 text-sm leading-relaxed text-[#6B6468]">
                  {faq.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}