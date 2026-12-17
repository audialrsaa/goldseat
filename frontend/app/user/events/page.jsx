// app/user/events/page.jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  Clock,
  MapPin,
  Music,
  RefreshCw,
  Search,
  Tag,
  X,
} from "lucide-react";

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

const STORAGE_BASE = API_BASE.replace(/\/api$/i, "");

function resolveEventImage(ev) {
  if (!ev) return "";
  const raw =
    ev.image ||
    ev.banner ||
    ev.image_url ||
    ev.poster ||
    ev.thumbnail ||
    ev.cover ||
    ev.banner_url ||
    ev.photo ||
    "";
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:")) return raw;
  const clean = String(raw).replace(/^\/+/, "");
  if (clean.startsWith("storage/")) return `${STORAGE_BASE}/${clean}`;
  if (clean.startsWith("uploads/")) return `${STORAGE_BASE}/${clean}`;
  return `${STORAGE_BASE}/storage/${clean}`;
}

function formatEventDate(dateStr) {
  if (!dateStr) return "Tanggal segera diumumkan";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isPastEvent(ev) {
  const v = new Date(ev?.event_date).getTime();
  if (Number.isNaN(v)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return v < today.getTime();
}

function sortEvents(list) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const time = (e) => {
    const v = new Date(e.event_date).getTime();
    return Number.isNaN(v) ? null : v;
  };
  const upcoming = [];
  const past = [];
  const unknown = [];
  list.forEach((e) => {
    const v = time(e);
    if (v === null) unknown.push(e);
    else if (v >= today.getTime()) upcoming.push(e);
    else past.push(e);
  });
  upcoming.sort((a, b) => time(a) - time(b));
  past.sort((a, b) => time(b) - time(a));
  return [...upcoming, ...unknown, ...past];
}

function formatPrice(price) {
  return price ? `Rp ${Number(price).toLocaleString("id-ID")}` : null;
}

function EventCover({ src, alt, past = false }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-[#FBE4EA] to-[#F4BBC9] ${
          past ? "grayscale" : ""
        }`}
      >
        <Music size={28} className="text-[#C2607A]/60" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || "event"}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
        past ? "grayscale" : ""
      }`}
    />
  );
}

function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#EFEAEB] bg-white">
      <div className="aspect-[16/10] animate-pulse bg-[#F3F4F6]" />
      <div className="space-y-3 p-4">
        <div className="h-3 w-24 animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-[#F3F4F6]" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-[#F3F4F6]" />
      </div>
    </div>
  );
}

function EventCard({ ev, highlighted }) {
  const price = formatPrice(ev.price);
  const past = isPastEvent(ev);

  return (
    <Link
      id={`event-${ev.id}`}
      href={`/user/events/${ev.id}`}
      className={`group flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border bg-white transition hover:shadow-md ${
        highlighted
          ? "border-[#F191AC] ring-2 ring-[#F191AC]/30"
          : "border-[#EFEAEB] hover:border-[#F4BBC9]"
      }`}
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-[#F3F4F6]">
        <EventCover src={resolveEventImage(ev)} alt={ev.title} past={past} />

        {ev.category_name && !past && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#C2607A] backdrop-blur">
            <Tag size={11} />
            {ev.category_name}
          </span>
        )}

        {past && (
          <span className="absolute left-3 top-3 rounded-full bg-[#1F1A1C]/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
            Selesai
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p
          className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium ${
            past ? "text-[#8C8388]" : "text-[#C2607A]"
          }`}
        >
          <CalendarDays size={13} />
          {formatEventDate(ev.event_date)}
          {ev.start_time && (
            <>
              <span className="text-[#D4CDD0]">•</span>
              <Clock size={12} />
              {String(ev.start_time).slice(0, 5)}
              {ev.end_time ? `–${String(ev.end_time).slice(0, 5)}` : ""} WIB
            </>
          )}
        </p>
        <h3 className="mt-1.5 truncate text-base font-semibold text-[#1F1A1C]">
          {ev.title}
        </h3>
        <p className="mt-1 flex items-center gap-1 text-sm text-[#8C8388]">
          <MapPin size={13} className="shrink-0" />
          <span className="truncate">{ev.venue || "Venue segera diumumkan"}</span>
        </p>

        <div className="mt-4 flex items-end justify-between border-t border-[#EFEAEB] pt-3">
          <div>
            {price && (
              <span className="block text-[11px] text-[#8C8388]">Mulai dari</span>
            )}
            <span className="text-sm font-bold text-[#1F1A1C]">
              {price || "Lihat detail"}
            </span>
          </div>
          <span className="inline-flex items-center text-xs font-semibold text-[#C2607A]">
            Detail <ChevronRight size={14} />
          </span>
        </div>
      </div>
    </Link>
  );
}

function UserEventsContent() {
  const searchParams = useSearchParams();
  const highlightedEventId = searchParams.get("eventId");
  const categoryParam = (searchParams.get("category") || "").trim();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const loadEvents = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/events`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || "Gagal memuat daftar event.");
      const published = Array.isArray(json.data)
        ? json.data.filter((item) => item.publish_status === "published")
        : [];
      setEvents(sortEvents(published));
    } catch (err) {
      setError(err?.message || "Gagal memuat event.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => loadEvents(), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (loading || !highlightedEventId) return;
    const el = document.getElementById(`event-${highlightedEventId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [loading, highlightedEventId]);

  const keyword = searchQuery.trim().toLowerCase();
  const isSearching = keyword.length > 0;
  const hasCategory = categoryParam.length > 0;

  // filter kategori dulu, baru pencarian
  const byCategory = hasCategory
    ? events.filter(
        (ev) =>
          (ev.category_name || "").trim().toLowerCase() ===
          categoryParam.toLowerCase()
      )
    : events;

  const filteredEvents = isSearching
    ? byCategory.filter(
        (ev) =>
          (ev.title || "").toLowerCase().includes(keyword) ||
          (ev.venue || "").toLowerCase().includes(keyword) ||
          (ev.category_name || "").toLowerCase().includes(keyword)
      )
    : byCategory;

  const isFiltering = isSearching || hasCategory;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <section className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-[#1F1A1C]">
            {hasCategory ? `Kategori: ${categoryParam}` : "Semua Event"}
          </h2>
          <p className="mt-0.5 text-sm text-[#8C8388]">
            {loading
              ? "Memuat event..."
              : isFiltering
                ? `${filteredEvents.length} hasil ditemukan`
                : `${events.length} event tersedia`}
          </p>
          {hasCategory && (
            <Link
              href="/user/events"
              className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#F4BBC9] bg-[#FDF0F4] px-3 py-1 text-xs font-semibold text-[#C2607A] transition hover:bg-[#FBE4EA]"
            >
              <Tag size={11} />
              {categoryParam}
              <X size={12} />
            </Link>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-72 lg:w-80">
            <Search
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A1A1AA]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari konser, artis, atau venue"
              className="w-full rounded-xl border border-[#EFEAEB] bg-white py-2.5 pl-10 pr-9 text-sm text-[#1F1A1C] outline-none transition placeholder:text-[#A1A1AA] focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
            />
            {searchQuery.length > 0 && (
              <button
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#8C8388] hover:bg-[#F3F4F6]"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadEvents}
            disabled={loading}
            aria-label="Muat ulang"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-xs text-[#1F1A1C] transition hover:border-[#F4BBC9] hover:bg-[#FDF7F9] disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Muat ulang</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <section>
        {loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <EventCardSkeleton key={i} />
            ))}
          </div>
        )}

        {!loading && !error && filteredEvents.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-14 text-center">
            <CalendarDays size={32} className="text-[#A1A1AA]" />
            <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
              {isFiltering
                ? "Event tidak ditemukan"
                : "Belum ada konser yang dipublikasikan"}
            </p>
            <p className="mt-1 text-xs text-[#8C8388]">
              {isFiltering ? "Coba kata kunci atau kategori lain." : "Cek lagi nanti ya."}
            </p>
          </div>
        )}

        {!loading && filteredEvents.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) => {
              const isHighlighted =
                highlightedEventId &&
                String(event.id) === String(highlightedEventId);
              return (
                <EventCard
                  key={event.id}
                  ev={event}
                  highlighted={isHighlighted}
                />
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

export default function UserEventsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-[#8C8388]">Memuat daftar event...</div>
      }
    >
      <UserEventsContent />
    </Suspense>
  );
}