// components/user/EventCard.jsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  Clock,
  MapPin,
  Music,
  Tag,
} from "lucide-react";

import {
  formatEventDate,
  formatEventTime,
  formatPrice,
  isPastEvent,
  resolveEventImage,
} from "../../lib/event-utils";

export function EventCover({ src, alt, variant = "card" }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    if (variant === "hero") {
      return (
        <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#2B1A22] via-[#7A3550] to-[#C2607A]">
          <Music
            size={180}
            className="absolute -right-6 -top-6 rotate-12 text-white/10"
          />
        </div>
      );
    }
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#FBE4EA] to-[#F4BBC9]">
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
      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
    />
  );
}

export function EventCardSkeleton() {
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

export default function EventCard({ ev, highlighted = false }) {
  const price = formatPrice(ev.price);
  const past = isPastEvent(ev);
  const time = formatEventTime(ev);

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
        <EventCover src={resolveEventImage(ev)} alt={ev.title} />

        {/* Kategori di pojok kiri atas */}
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
          {time && (
            <>
              <span className="text-[#D4CDD0]">•</span>
              <Clock size={12} />
              {time}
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
          {price ? (
            <div>
              <span className="block text-[11px] text-[#8C8388]">Mulai dari</span>
              <span className="text-sm font-bold text-[#1F1A1C]">{price}</span>
            </div>
          ) : (
            <span className="text-xs text-[#8C8388]">Harga segera diumumkan</span>
          )}
          <span className="inline-flex items-center text-xs font-semibold text-[#C2607A]">
            Detail <ChevronRight size={14} />
          </span>
        </div>
      </div>
    </Link>
  );
}