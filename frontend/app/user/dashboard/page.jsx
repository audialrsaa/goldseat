// app/user/dashboard/page.jsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Map as MapIcon,
  MapPin,
  Mic,
  Music,
  Palette,
  Presentation,
  Tag,
  Trophy,
} from "lucide-react";

import {
  API_BASE,
  resolveEventImage,
  formatEventDate,
  sortEvents,
} from "../../../lib/event-utils";
import EventCard from "../../../components/user/EventCard";

const MAX_BANNERS = 6;
// jeda antar pergantian banner (ms). Makin kecil = makin cepat
const AUTOPLAY_MS = 3000;

// geser per level (persen dari lebar slide) -> slide samping menyembul di belakang
const PEEK_SHIFT = 9;
// tiap level makin kecil
const SCALE_STEP = 0.1;
// jumlah minimal slide supaya 2 lapis kiri-kanan selalu terisi
const MIN_SLIDES = 6;

// Icon dipetakan dari nama kategori. Tidak cocok -> icon Tag.
const CATEGORY_ICONS = [
  { match: ["musik", "music", "konser", "concert"], Icon: Music },
  { match: ["pameran", "exhibition", "seni", "art"], Icon: Palette },
  { match: ["teater", "theater", "theatre", "film"], Icon: Clapperboard },
  { match: ["wisata", "travel", "tour"], Icon: MapIcon },
  { match: ["talkshow", "talk", "seminar"], Icon: Mic },
  { match: ["workshop", "kelas", "class"], Icon: Presentation },
  {
    match: ["kompetisi", "competition", "lomba", "olahraga", "sport"],
    Icon: Trophy,
  },
];

function getCategoryIcon(name = "") {
  const n = String(name).toLowerCase();
  const found = CATEGORY_ICONS.find((c) => c.match.some((m) => n.includes(m)));
  return found ? found.Icon : Tag;
}

function BannerCarousel({ items }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = items.length;

  // kalau banner sedikit, diulang (klon visual) supaya 2 lapis kiri-kanan penuh
  const slides = useMemo(() => {
    if (total <= 1) return items;
    const reps = Math.ceil(MIN_SLIDES / total);
    return Array.from({ length: total * reps }, (_, i) => items[i % total]);
  }, [items, total]);

  const count = slides.length;
  const maxLevel = count >= 5 ? 2 : 0;

  const go = useCallback(
    (dir) => setActive((i) => (i + dir + count) % count),
    [count]
  );

  useEffect(() => {
    if (paused || total <= 1) return;
    const t = setInterval(() => go(1), AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [paused, total, go]);

  const activeDot = active % total;

  return (
    <section
      className="relative w-full overflow-hidden pb-1 pt-6"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* penentu tinggi stage: slide tengah (84% lebar) berasio ~3.3:1 di desktop */}
      <div className="relative mx-auto aspect-[16/7] w-full max-w-[1920px] sm:aspect-[10/2.6]">
        {slides.map((ev, i) => {
          // offset melingkar supaya loop terasa mulus
          let offset = i - active;
          if (offset > count / 2) offset -= count;
          if (offset < -count / 2) offset += count;

          const level = Math.abs(offset);
          const isActive = offset === 0;
          const visible = level <= maxLevel;
          const img = resolveEventImage(ev);

          return (
            <div
              key={i}
              onClick={() => !isActive && setActive(i)}
              className={`absolute inset-y-0 left-1/2 w-[84%] overflow-hidden rounded-[28px] bg-[#F3F4F6] transition-all duration-300 ease-out ${
                isActive ? "cursor-default shadow-lg" : "cursor-pointer"
              }`}
              style={{
                transform: `translateX(-50%) translateX(${
                  offset * PEEK_SHIFT
                }%) scale(${1 - level * SCALE_STEP})`,
                opacity: visible ? 1 : 0,
                zIndex: 10 - level,
                pointerEvents: visible ? "auto" : "none",
              }}
            >
              {img ? (
                <img
                  src={img}
                  alt={ev.title}
                  className="h-full w-full object-cover"
                  draggable={false}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2B1A22] via-[#7A3550] to-[#C2607A]">
                  <Music size={96} className="text-white/15" />
                </div>
              )}

              {/* gradient + teks hanya di slide aktif */}
              <div
                className={`absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent transition-opacity duration-300 ${
                  isActive ? "opacity-100" : "opacity-0"
                }`}
              />

              <div
                className={`absolute inset-x-0 bottom-0 p-4 transition-opacity duration-300 sm:p-6 ${
                  isActive ? "opacity-100" : "opacity-0"
                }`}
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/85">
                  Event Pilihan
                </span>
                <h2 className="mt-1 line-clamp-2 max-w-3xl text-lg font-extrabold leading-tight text-white sm:text-3xl">
                  {ev.title}
                </h2>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-white/90 sm:text-sm">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays size={14} />
                    {formatEventDate(ev.event_date)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={14} />
                    {ev.venue || "Venue segera diumumkan"}
                  </span>
                </p>
              </div>

              {/* seluruh banner aktif bisa diklik */}
              {isActive && (
                <Link
                  href={`/user/events/${ev.id}`}
                  aria-label={`Lihat ${ev.title}`}
                  className="absolute inset-0 z-10"
                />
              )}
            </div>
          );
        })}

        {total > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Sebelumnya"
              className="absolute left-[8%] top-1/2 z-20 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1F1A1C] shadow-md transition hover:bg-[#FDF0F4]"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Selanjutnya"
              className="absolute right-[8%] top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full bg-white text-[#1F1A1C] shadow-md transition hover:bg-[#FDF0F4]"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          {items.map((ev, i) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Ke banner ${i + 1}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                i === activeDot
                  ? "w-8 bg-[#C2607A]"
                  : "w-2 bg-[#C2607A]/30 hover:bg-[#C2607A]/60"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// kartu poster: 1 besar + 2 sempit ala "Laris Manis"
function PosterCard({ ev, className = "" }) {
  const img = resolveEventImage(ev);
  return (
    <Link
      href={`/user/events/${ev.id}`}
      className={`group relative block h-64 overflow-hidden rounded-3xl bg-[#F3F4F6] sm:h-[420px] ${className}`}
    >
      {img ? (
        <img
          src={img}
          alt={ev.title}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          draggable={false}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2B1A22] via-[#7A3550] to-[#C2607A]">
          <Music size={64} className="text-white/15" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
        <h3 className="line-clamp-2 text-base font-bold leading-tight text-white sm:text-lg">
          {ev.title}
        </h3>
        <p className="mt-1 text-xs text-white/85">
          {formatEventDate(ev.event_date)}
        </p>
      </div>
    </Link>
  );
}

function PopularSection({ items }) {
  if (items.length < 3) return null;
  const [big, ...rest] = items;
  return (
    <section className="mt-14">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#1F1A1C]">Laris Manis</h2>
        <p className="mt-1 text-sm text-[#C2607A]">
          Kumpulan event laris manis yang mungkin kamu sukai
        </p>
      </div>
      <div className="mt-6 flex flex-col gap-4 sm:flex-row">
        <PosterCard ev={big} className="sm:flex-[3.5]" />
        <PosterCard ev={rest[0]} className="sm:flex-1" />
        <PosterCard ev={rest[1]} className="sm:flex-1" />
      </div>
    </section>
  );
}

function CategorySection({ categories }) {
  if (categories.length === 0) return null;
  return (
    <section className="mt-14 pb-6">
      <h2 className="text-xl font-bold text-[#1F1A1C]">Kategori Event</h2>
      <div className="mt-6 grid grid-cols-4 gap-y-6 sm:grid-cols-6 lg:grid-cols-8">
        {categories.map((name) => {
          const Icon = getCategoryIcon(name);
          return (
            <Link
              key={name}
              href={`/user/events?category=${encodeURIComponent(name)}`}
              className="group flex flex-col items-center gap-3"
            >
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#FDF0F4] text-[#C2607A] transition group-hover:bg-[#C2607A] group-hover:text-white">
                <Icon size={30} />
              </span>
              <span className="rounded-full border border-[#C2607A] px-4 py-1 text-sm font-medium text-[#C2607A] transition group-hover:bg-[#C2607A] group-hover:text-white">
                {name}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default function UserDashboardPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/events`, { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        const list = Array.isArray(json?.data) ? json.data : [];
        const published = list.filter(
          (e) => !e.publish_status || e.publish_status === "published"
        );
        if (active) setEvents(sortEvents(published));
      } catch {
        // diam
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const banners = useMemo(() => events.slice(0, MAX_BANNERS), [events]);
  const recommendations = events.slice(0, 8);
  // sementara: 3 event teratas. Ganti dengan sort by jumlah tiket terjual kalau API sudah punya field-nya
  const popular = events.slice(0, 3);

  // kategori diambil dari event yang dipublikasikan (unik per nama)
  const categories = useMemo(() => {
    const seen = new Set();
    const list = [];
    events.forEach((e) => {
      const name = (e.category_name || "").trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        list.push(name);
      }
    });
    return list;
  }, [events]);

  return (
    <div className="bg-[#FAFAFA]">
      {loading ? (
        <div className="mx-auto mt-6 aspect-[1.92/1] w-[84%] max-w-[1613px] animate-pulse rounded-[28px] bg-[#F3F4F6] sm:aspect-[3.23/1]" />
      ) : (
        banners.length > 0 && <BannerCarousel items={banners} />
      )}

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#1F1A1C]">
            Rekomendasi Event
          </h2>
          <Link
            href="/events"
            className="inline-flex items-center text-sm font-semibold text-[#C2607A] hover:underline"
          >
            Lihat semua <ChevronRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-2xl bg-[#F3F4F6]"
              />
            ))}
          </div>
        ) : recommendations.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-14 text-center">
            <CalendarDays size={32} className="text-[#A1A1AA]" />
            <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
              Belum ada event tersedia
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map((ev) => (
              <EventCard key={ev.id} ev={ev} />
            ))}
          </div>
        )}

        {!loading && <PopularSection items={popular} />}
        {!loading && <CategorySection categories={categories} />}
      </main>
    </div>
  );
}