// app/user/dashboard/page.jsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  MapPin,
  Search,
  ShoppingBag,
  Tag,
  Ticket,
  X,
} from "lucide-react";

import { getToken } from "../../../lib/api";
import { useAuth } from "../../../lib/auth-context";
import {
  API_BASE,
  formatEventDate,
  formatPrice,
  isPastEvent,
  resolveEventImage,
  sortEvents,
} from "../../../lib/event-utils";
import EventCard, {
  EventCardSkeleton,
  EventCover,
} from "../../../components/user/EventCard";

function FeaturedEvent({ ev }) {
  const price = formatPrice(ev.price);
  return (
    <Link
      href={`/user/events/${ev.id}`}
      className="group relative mb-8 block h-56 overflow-hidden rounded-2xl bg-[#1F1A1C] sm:h-72"
    >
      <div className="absolute inset-0">
        <EventCover
          src={resolveEventImage(ev)}
          alt={ev.title}
          variant="hero"
        />
      </div>
      <div className="absolute inset-0 bg-black/40 transition group-hover:bg-black/50" />

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/85">
              Event pilihan
            </span>
            {ev.category_name && (
              <span className="inline-flex items-center gap-1 border-l border-white/50 pl-2.5 text-[11px] font-medium text-white">
                <Tag size={11} />
                {ev.category_name}
              </span>
            )}
          </div>
          <h2 className="truncate text-xl font-bold text-white sm:text-3xl">
            {ev.title}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={14} />
              {formatEventDate(ev.event_date)}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin size={14} className="shrink-0" />
              <span className="truncate">{ev.venue || "Venue segera diumumkan"}</span>
            </span>
          </p>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 self-start bg-white px-4 py-2.5 text-sm font-semibold text-[#1F1A1C] transition group-hover:bg-[#FDF0F4] sm:self-auto">
          {price ? `Beli • ${price}` : "Lihat Event"}
          <ChevronRight size={15} />
        </span>
      </div>
    </Link>
  );
}

export default function UserDashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [counts, setCounts] = useState({ orders: 0, tickets: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    async function load() {
      const token = getToken();
      const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      try {
        const [eventsRes, ordersRes, ticketsRes] = await Promise.all([
          fetch(`${API_BASE}/events`, { cache: "no-store" })
            .then((r) => r.json())
            .catch(() => ({ data: [] })),
          fetch(`${API_BASE}/orders/my`, {
            headers: authHeaders,
            cache: "no-store",
          })
            .then((r) => r.json())
            .catch(() => ({ data: [] })),
          fetch(`${API_BASE}/tickets`, {
            headers: authHeaders,
            cache: "no-store",
          })
            .then((r) => r.json())
            .catch(() => ({ data: [] })),
        ]);

        if (!active) return;

        const published = Array.isArray(eventsRes?.data)
          ? eventsRes.data.filter((e) => e.publish_status === "published")
          : [];
        const orders = Array.isArray(ordersRes?.data) ? ordersRes.data : [];
        const tickets = Array.isArray(ticketsRes?.data) ? ticketsRes.data : [];

        setEvents(sortEvents(published));
        setCounts({ orders: orders.length, tickets: tickets.length });
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [user]);

  const displayName = user?.name || user?.full_name || user?.username || "";
  const rawFirst = displayName.trim().split(" ")[0] || "";
  const firstName = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1);

  const keyword = searchQuery.trim().toLowerCase();
  const isSearching = keyword.length > 0;

  const searchResults = events.filter(
    (ev) =>
      (ev.title || "").toLowerCase().includes(keyword) ||
      (ev.venue || "").toLowerCase().includes(keyword) ||
      (ev.category_name || "").toLowerCase().includes(keyword)
  );

  // Event Pilihan hanya untuk event yang belum lewat
  const featured =
    !isSearching && events.length > 0 && !isPastEvent(events[0])
      ? events[0]
      : null;
  const noUpcoming =
    !loading && !isSearching && events.length > 0 && !featured;

  const gridEvents = isSearching
    ? searchResults
    : events.slice(featured ? 1 : 0, 7);

  const stats = [
    { label: "Event", value: events.length, href: "/user/events", icon: CalendarDays },
    { label: "Pesanan", value: counts.orders, href: "/user/orders", icon: ShoppingBag },
    { label: "Tiket", value: counts.tickets, href: "/user/tickets", icon: Ticket },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      {/* Greeting + Search */}
      <section className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-[#1F1A1C]">
            Halo{firstName ? `, ${firstName}` : ""}
          </h2>
          <p className="mt-0.5 text-sm text-[#8C8388]">
            Mau nonton konser apa hari ini?
          </p>
        </div>

        <div className="relative w-full sm:w-80 lg:w-96">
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
      </section>

      {/* Account overview */}
      {!isSearching && (
        <section className="mb-8 grid grid-cols-3 border-y border-[#E8E2E4] bg-white">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.label}
                href={s.href}
                className="flex min-w-0 items-center gap-2 border-r border-[#EFEAEB] px-3 py-3.5 transition hover:bg-[#FDF7F9] last:border-r-0 sm:gap-3 sm:px-5"
              >
                <Icon size={17} className="shrink-0 text-[#A94F68]" />
                <span className="min-w-0">
                  <span className="block text-lg font-semibold leading-tight text-[#1F1A1C]">
                    {loading ? "–" : s.value}
                  </span>
                  <span className="block truncate text-[11px] text-[#8C8388] sm:text-xs">
                    {s.label}
                  </span>
                </span>
              </Link>
            );
          })}
        </section>
      )}

      {/* Featured */}
      {!loading && featured && <FeaturedEvent ev={featured} />}

      {noUpcoming && (
        <div className="mb-8 flex items-center gap-3 rounded-2xl border border-[#EFEAEB] bg-white px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF0F4] text-[#C2607A]">
            <CalendarDays size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1F1A1C]">
              Belum ada event mendatang
            </p>
            <p className="text-xs text-[#8C8388]">
              Event yang sudah selesai masih bisa kamu lihat di bawah.
            </p>
          </div>
        </div>
      )}

      {/* Event list */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#1F1A1C]">
            {isSearching ? `Hasil untuk "${searchQuery.trim()}"` : "Jelajahi Event"}
          </h2>
          {!isSearching && (
            <Link
              href="/user/events"
              className="inline-flex items-center text-sm font-semibold text-[#C2607A] hover:underline"
            >
              Lihat semua <ChevronRight size={15} />
            </Link>
          )}
        </div>

        {loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <EventCardSkeleton key={i} />
            ))}
          </div>
        )}

        {!loading && gridEvents.length === 0 && !featured && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-14 text-center">
            <CalendarDays size={32} className="text-[#A1A1AA]" />
            <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
              {isSearching ? "Event tidak ditemukan" : "Belum ada event"}
            </p>
            <p className="mt-1 text-xs text-[#8C8388]">
              {isSearching ? "Coba kata kunci lain." : "Cek lagi nanti ya."}
            </p>
          </div>
        )}

        {!loading && gridEvents.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {gridEvents.map((ev) => (
              <EventCard key={ev.id} ev={ev} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}