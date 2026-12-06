"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CalendarDays,
  ChevronRight,
  ShoppingBag,
  Ticket,
} from "lucide-react";

import { getToken } from "../../../lib/api";
import { useAuth } from "../../../lib/auth-context";
import {
  fetchNotifications,
  formatNotificationTime,
} from "../../../lib/notification-api";

const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

export default function UserDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState({
    eventsCount: 0,
    ordersCount: 0,
    ticketsCount: 0,
    unreadCount: 0,
    recentEvents: [],
    recentNotifications: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;

    async function load() {
      const token = getToken();
      try {
        const [eventsRes, ordersRes, ticketsRes, notifData] = await Promise.all([
          fetch(`${API_BASE}/events`, { cache: "no-store" })
            .then((r) => r.json())
            .catch(() => ({ data: [] })),
          fetch(`${API_BASE}/orders/my`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            cache: "no-store",
          })
            .then((r) => r.json())
            .catch(() => ({ data: [] })),
          fetch(`${API_BASE}/tickets`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            cache: "no-store",
          })
            .then((r) => r.json())
            .catch(() => ({ data: [] })),
          fetchNotifications({ page: 1, perPage: 4 }).catch(() => ({
            notifications: [],
            unread_count: 0,
          })),
        ]);

        if (!active) return;

        const publishedEvents = Array.isArray(eventsRes?.data)
          ? eventsRes.data.filter((e) => e.publish_status === "published")
          : [];
        const orders = Array.isArray(ordersRes?.data) ? ordersRes.data : [];
        const tickets = Array.isArray(ticketsRes?.data) ? ticketsRes.data : [];

        setSummary({
          eventsCount: publishedEvents.length,
          ordersCount: orders.length,
          ticketsCount: tickets.length,
          unreadCount: Number(notifData?.unread_count || 0),
          recentEvents: publishedEvents.slice(0, 4),
          recentNotifications: Array.isArray(notifData?.notifications)
            ? notifData.notifications
            : [],
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [user]);

  const cards = [
    {
      label: "Event Tersedia",
      value: summary.eventsCount,
      href: "/user/events",
      icon: CalendarDays,
      accent: "text-[#F6A6BB]",
    },
    {
      label: "Pesanan Saya",
      value: summary.ordersCount,
      href: "/user/orders",
      icon: ShoppingBag,
      accent: "text-emerald-400",
    },
    {
      label: "Tiket Saya",
      value: summary.ticketsCount,
      href: "/user/tickets",
      icon: Ticket,
      accent: "text-violet-400",
    },
    {
      label: "Notifikasi Baru",
      value: summary.unreadCount,
      href: "/user/notifications",
      icon: Bell,
      accent: "text-amber-400",
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:px-8">
      <div className="mb-6">
        <h2 className="font-display text-2xl font-bold text-white">
          Halo, {user?.full_name || "Fans"}
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Pantau konser terbaru, pesanan, tiket QR, dan notifikasi akunmu di satu tempat.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5 transition hover:border-[#F191AC]/40 hover:bg-zinc-900/60"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] uppercase tracking-widest text-zinc-500">
                  {card.label}
                </span>
                <Icon size={17} className={card.accent} />
              </div>
              <div className="font-display mt-3 text-3xl font-bold text-white">
                {loading ? "—" : card.value}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 text-xs text-zinc-400 group-hover:text-[#F6A6BB]">
                <span>Lihat detail</span>
                <ChevronRight size={13} />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">
              Konser Terbaru
            </h3>
            <Link
              href="/user/events"
              className="text-xs font-medium text-[#F6A6BB] hover:underline"
            >
              Lihat semua
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {!loading && summary.recentEvents.length === 0 && (
              <p className="py-6 text-center text-xs text-zinc-500">
                Belum ada event yang dipublikasikan.
              </p>
            )}

            {summary.recentEvents.map((ev) => (
              <Link
                key={ev.id}
                href={`/user/events?eventId=${ev.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0a0a0e] p-3.5 transition hover:border-[#F191AC]/40"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {ev.event_date || "-"}
                    {ev.start_time ? ` · ${ev.start_time.slice(0, 5)} WIB` : ""}
                  </p>
                </div>
                <ChevronRight size={15} className="shrink-0 text-zinc-500" />
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">
              Notifikasi Terbaru
            </h3>
            <Link
              href="/user/notifications"
              className="text-xs font-medium text-[#F6A6BB] hover:underline"
            >
              Semua notifikasi
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {!loading && summary.recentNotifications.length === 0 && (
              <p className="py-6 text-center text-xs text-zinc-500">
                Belum ada notifikasi.
              </p>
            )}

            {summary.recentNotifications.map((item) => (
              <Link
                key={item.id}
                href="/user/notifications"
                className={`block rounded-xl border p-3.5 transition ${
                  item.is_read
                    ? "border-zinc-800/80 bg-[#0a0a0e]"
                    : "border-[#F191AC]/35 bg-[#F191AC]/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-white">
                    {item.title}
                  </p>
                  <span className="shrink-0 text-[10px] text-zinc-500">
                    {formatNotificationTime(item.created_at)}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                  {item.message}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
