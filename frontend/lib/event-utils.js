// lib/event-utils.js
const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

export const API_BASE = /\/api$/i.test(RAW_API_BASE)
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

export const STORAGE_BASE = API_BASE.replace(/\/api$/i, "");

/** Resolve gambar event dari berbagai kemungkinan field backend. */
export function resolveEventImage(ev) {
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

/** "2026-12-09" -> "9 Des 2026" */
export function formatEventDate(dateStr) {
  if (!dateStr) return "Tanggal segera diumumkan";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "09:00:00" + "16:09:00" -> "09:00–16:09 WIB" */
export function formatEventTime(ev) {
  if (!ev?.start_time) return "";
  const start = String(ev.start_time).slice(0, 5);
  const end = ev.end_time ? `–${String(ev.end_time).slice(0, 5)}` : "";
  return `${start}${end} WIB`;
}

export function formatPrice(price) {
  if (price == null || price === "" || !Number.isFinite(Number(price))) return null;
  return `Rp ${Number(price).toLocaleString("id-ID")}`;
}

/** True kalau tanggal event sudah lewat (sebelum hari ini). */
export function isPastEvent(ev) {
  const v = new Date(ev?.event_date).getTime();
  if (Number.isNaN(v)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return v < today.getTime();
}

/** Event mendatang duluan (terdekat -> terjauh), yang sudah lewat di belakang (terbaru -> terlama). */
export function sortEvents(list) {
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