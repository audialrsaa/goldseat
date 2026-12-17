// src/lib/event-utils.ts
const RAW_API_BASE = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

export const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

export const STORAGE_BASE = API_BASE.replace(/\/api$/i, "");

export function resolveEventImage(ev: any): string {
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

export function formatEventDate(dateStr?: string | null): string {
  if (!dateStr) return "Tanggal segera diumumkan";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatLongDate(dateStr?: string | null): string {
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

export function formatEventTime(ev: any): string {
  if (!ev?.start_time) return "";
  const start = String(ev.start_time).slice(0, 5);
  const end = ev.end_time ? `–${String(ev.end_time).slice(0, 5)}` : "";
  return `${start}${end} WIB`;
}

export function formatPrice(price: any): string | null {
  if (price == null) return null;
  if (typeof price === "string" && price.toLowerCase().startsWith("rp")) {
    return price;
  }
  const n = Number(price);
  if (Number.isNaN(n)) return null;
  return "Rp" + n.toLocaleString("id-ID");
}

export function isPastEvent(ev: any): boolean {
  const v = new Date(ev?.event_date).getTime();
  if (Number.isNaN(v)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return v < today.getTime();
}

export function getVenueName(ev: any): string {
  const v = ev?.venue;
  const name = typeof v === "string" ? v : v?.name;
  return name || "Venue segera diumumkan";
}

export function getArtistName(ev: any): string {
  const a = ev?.artist;
  return (typeof a === "string" ? a : a?.name) || "";
}

export function sortEvents(list: any[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const time = (e: any) => {
    const v = new Date(e.event_date).getTime();
    return Number.isNaN(v) ? null : v;
  };
  const upcoming: any[] = [];
  const past: any[] = [];
  const unknown: any[] = [];
  list.forEach((e) => {
    const v = time(e);
    if (v === null) unknown.push(e);
    else if (v >= today.getTime()) upcoming.push(e);
    else past.push(e);
  });
  upcoming.sort((a, b) => (time(a) as number) - (time(b) as number));
  past.sort((a, b) => (time(b) as number) - (time(a) as number));
  return [...upcoming, ...unknown, ...past];
}