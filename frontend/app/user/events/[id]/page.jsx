// app/user/events/[id]/page.jsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarX2,
  Clock,
  FileText,
  MapPin,
  Mic,
  RefreshCw,
  ShieldCheck,
  Tag,
  Ticket,
} from "lucide-react";

import {
  API_BASE,
  formatEventTime,
  formatPrice,
  isPastEvent,
  resolveEventImage,
} from "../../../../lib/event-utils";
import {
  fetchCategoriesByEvent,
  isTicketPurchasable,
} from "../../../../lib/ticketCategoryService";
import { EventCover } from "../../../../components/user/EventCard";

function formatLongDate(dateStr) {
  if (!dateStr) return "Tanggal segera diumumkan";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getVenueName(ev) {
  const v = ev?.venue;
  const name = typeof v === "string" ? v : v?.name;
  return name || "Venue segera diumumkan";
}

function getArtistName(ev) {
  const a = ev?.artist;
  return (typeof a === "string" ? a : a?.name) || "";
}

function DetailSkeleton() {
  return (
    <>
      <div className="h-56 animate-pulse rounded-3xl bg-[#F3F4F6] sm:h-72 lg:h-80" />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="h-40 animate-pulse rounded-2xl bg-[#F3F4F6]" />
          <div className="h-32 animate-pulse rounded-2xl bg-[#F3F4F6]" />
        </div>
        <div className="h-80 animate-pulse rounded-2xl bg-[#F3F4F6]" />
      </div>
    </>
  );
}

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF0F4] text-[#C2607A]">
        <Icon size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-[#111111]">
          {label}
        </p>
        <p className="text-sm font-semibold text-[#1F1A1C]">{value}</p>
      </div>
    </div>
  );
}

function ContentCard({ icon: Icon, title, children }) {
  return (
    <section className="rounded-2xl border border-[#EFEAEB] bg-white p-5">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDF0F4] text-[#C2607A]">
          <Icon size={16} />
        </span>
        <h3 className="text-base font-bold text-[#1F1A1C]">{title}</h3>
      </div>
      <div className="whitespace-pre-line text-sm leading-relaxed text-[#111111]">
        {children}
      </div>
    </section>
  );
}

function EventDetail({ event }) {
  const past = isPastEvent(event);
  const [categories, setCategories] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [ticketLoading, setTicketLoading] = useState(true);
  const [ticketError, setTicketError] = useState("");
  const [ticketReloadKey, setTicketReloadKey] = useState(0);
  const artistName = getArtistName(event);
  const venueName = getVenueName(event);
  const time = event.start_time
    ? formatEventTime(event)
    : "Waktu segera diumumkan";

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      setTicketLoading(true);
      setTicketError("");
      setCategories([]);
      setSelectedId("");

      try {
        const result = await fetchCategoriesByEvent(event.id);
        if (!active) return;

        setCategories(result);
        const availableCategories = result.filter(isTicketPurchasable);
        if (availableCategories.length === 1) {
          setSelectedId(String(availableCategories[0].id));
        }
      } catch (err) {
        if (active) {
          setTicketError(err?.message || "Gagal memuat pilihan tiket.");
        }
      } finally {
        if (active) setTicketLoading(false);
      }
    }

    loadCategories();
    return () => {
      active = false;
    };
  }, [event.id, ticketReloadKey]);

  const selected = categories.find(
    (category) => String(category.id) === selectedId,
  );
  const selectedAvailable = selected && isTicketPurchasable(selected);
  const activeCategories = categories.filter((category) => category.active);
  const availableCategories = categories.filter(isTicketPurchasable);
  const availablePrices = availableCategories
    .map((category) => Number(category.price))
    .filter(Number.isFinite);
  const selectedPrice = selectedAvailable
    ? formatPrice(selected.price)
    : null;
  const singleCategory =
    availableCategories.length === 1 ? availableCategories[0] : null;
  const price = selectedPrice || (
    availablePrices.length === 1
      ? formatPrice(availablePrices[0])
      : availablePrices.length > 1
        ? `${formatPrice(Math.min(...availablePrices))} – ${formatPrice(Math.max(...availablePrices))}`
        : null
  );

  return (
    <>
      <div className="relative h-56 overflow-hidden rounded-3xl bg-[#1F1A1C] sm:h-72 lg:h-80">
        <div className="absolute inset-0">
          <EventCover
            src={resolveEventImage(event)}
            alt={event.title}
            variant="hero"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          {(event.category_name || artistName || past) && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {event.category_name && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C2607A]/90 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                  <Tag size={12} />
                  {event.category_name}
                </span>
              )}
              {artistName && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                  <Mic size={12} />
                  {artistName}
                </span>
              )}
              {past && (
                <span className="rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                  Selesai
                </span>
              )}
            </div>
          )}
          <h2 className="text-2xl font-bold leading-tight text-white sm:text-4xl">
            {event.title}
          </h2>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <aside className="order-first lg:order-last lg:col-span-1">
          <div className="rounded-2xl border border-[#EFEAEB] bg-white p-5 lg:sticky lg:top-24">
            <p className="text-xs text-[#111111]">
              {selectedAvailable ? "Harga tiket" : "Harga mulai"}
            </p>
            <p className="mt-0.5 min-h-8 text-2xl font-bold text-[#C2607A]">
              {ticketLoading
                ? "Memuat harga..."
                : ticketError
                  ? "Gagal memuat harga"
                  : price ||
                    (activeCategories.length === 0
                      ? "Segera diumumkan"
                      : "Tiket belum tersedia")}
            </p>

            {!ticketLoading && !ticketError && categories.length > 1 && (
              <label className="mt-4 block">
                <span className="mb-1.5 block text-xs font-medium text-[#111111]">
                  Pilih Tiket
                </span>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3 py-2.5 text-sm text-[#1F1A1C] outline-none focus:border-[#C2607A]"
                >
                  <option value="">Pilih Tiket</option>
                  {categories.map((category) => (
                    <option
                      key={category.id}
                      value={String(category.id)}
                      disabled={!isTicketPurchasable(category)}
                    >
                      {category.name}
                      {!isTicketPurchasable(category) ? " — Tidak tersedia" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!ticketLoading && !ticketError && singleCategory && (
              <p className="mt-2 text-sm font-medium text-[#1F1A1C]">
                {singleCategory.name}
                {!isTicketPurchasable(singleCategory) && (
                  <span className="ml-1 text-xs font-normal text-[#8C8388]">
                    (Tidak tersedia)
                  </span>
                )}
              </p>
            )}

            {!ticketLoading && !ticketError && activeCategories.length === 0 && (
              <p className="mt-2 text-xs text-[#111111]">
                Kategori tiket aktif belum tersedia untuk event ini.
              </p>
            )}
            {!ticketLoading &&
              !ticketError &&
              activeCategories.length > 0 &&
              availableCategories.length === 0 && (
                <p className="mt-2 text-xs text-[#111111]">
                  Tiket belum dapat dibeli saat ini.
                </p>
              )}

            {ticketError && (
              <div className="mt-2">
                <p role="alert" className="text-xs text-rose-600">
                  {ticketError}
                </p>
                <button
                  type="button"
                  onClick={() => setTicketReloadKey((key) => key + 1)}
                  className="mt-1 text-xs font-semibold text-[#C2607A] hover:underline"
                >
                  Coba muat ulang tiket
                </button>
              </div>
            )}

            <div className="mb-5 space-y-4 border-t border-[#EFEAEB] pt-5">
              <InfoRow
                icon={CalendarDays}
                label="Tanggal"
                value={formatLongDate(event.event_date)}
              />
              <InfoRow icon={Clock} label="Waktu" value={time} />
              <InfoRow icon={MapPin} label="Lokasi" value={venueName} />
            </div>

            {past ? (
              <div className="flex items-center justify-center rounded-xl bg-[#F3F4F6] px-4 py-3 text-sm font-semibold text-[#8C8388]">
                Event telah selesai
              </div>
            ) : selectedAvailable ? (
              <Link
                href={`/user/events/${event.id}/booking?ticketCategoryId=${encodeURIComponent(selected.id)}`}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#C2607A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#A94F68]"
              >
                <Ticket size={17} />
                Beli Tiket
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C2607A] px-4 py-3 text-sm font-semibold text-white opacity-50"
              >
                <Ticket size={17} />
                {ticketLoading
                  ? "Memuat Tiket..."
                  : ticketError
                    ? "Tiket Tidak Tersedia"
                    : categories.length
                      ? "Pilih Tiket"
                      : "Tiket Tidak Tersedia"}
              </button>
            )}
          </div>
        </aside>

        <div className="space-y-4 lg:col-span-2">
          <ContentCard icon={FileText} title="Deskripsi">
            {event.description || "Belum ada deskripsi untuk event ini."}
          </ContentCard>
          <ContentCard icon={ShieldCheck} title="Syarat & Ketentuan">
            {event.rules || "Tidak ada syarat dan ketentuan khusus."}
          </ContentCard>
        </div>
      </div>
    </>
  );
}

export default function UserEventDetailPage() {
  const { id } = useParams();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      setEvent(null);
      try {
        const res = await fetch(`${API_BASE}/events/${id}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!active) return;

        if (res.status === 404) return;
        if (!res.ok || !json?.data) {
          throw new Error(json?.message || "Gagal memuat detail event.");
        }

        const data = json.data;
        if (data.publish_status && data.publish_status !== "published") return;

        setEvent(data);
      } catch (err) {
        if (active) setError(err?.message || "Gagal memuat detail event.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <Link
        href="/user/events"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#111111] transition hover:text-[#C2607A]"
      >
        <ArrowLeft size={16} />
        Semua event
      </Link>

      {loading && <DetailSkeleton />}

      {!loading && error && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center">
          <AlertCircle size={28} className="text-rose-500" />
          <p className="mt-3 text-sm font-medium text-rose-600">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
          >
            <RefreshCw size={14} />
            Coba lagi
          </button>
        </div>
      )}

      {!loading && !error && !event && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF0F4] text-[#C2607A]">
            <CalendarX2 size={22} />
          </span>
          <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
            Event tidak ditemukan
          </p>
          <p className="mt-1 text-xs text-[#8C8388]">
            Event ini mungkin sudah dihapus atau belum dipublikasikan.
          </p>
          <Link
            href="/user/events"
            className="mt-4 inline-flex rounded-xl bg-[#C2607A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A94F68]"
          >
            Lihat semua event
          </Link>
        </div>
      )}

      {!loading && !error && event && <EventDetail event={event} />}
    </main>
  );
}