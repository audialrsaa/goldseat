// frontend/lib/ticketCategoryService.js
import { API_BASE, getToken } from "./api";

export function getAvailableTicketCount(category) {
  const count = Number(
    category?.available ??
      Number(category?.stock) -
        Number(category?.sold) -
        Number(category?.reserved ?? 0),
  );
  return Number.isFinite(count) ? Math.max(0, count) : 0;
}

function saleTimestamp(value) {
  if (!value) return null;
  const normalized = String(value).trim().replace(" ", "T");
  const hasTimezone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(normalized);
  const timestamp = Date.parse(hasTimezone ? normalized : `${normalized}Z`);
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
}

export function isTicketPurchasable(category) {
  if (!category?.active || getAvailableTicketCount(category) === 0) return false;

  const now = Date.now();
  const saleStartsAt = saleTimestamp(category.sale_start_at);
  const saleEndsAt = saleTimestamp(category.sale_end_at);
  return (
    (saleStartsAt === null ||
      (Number.isFinite(saleStartsAt) && saleStartsAt <= now)) &&
    (saleEndsAt === null ||
      (Number.isFinite(saleEndsAt) && saleEndsAt >= now))
  );
}

export async function fetchEvent(id) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/events/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data) {
    throw new Error(json?.message || "Event tidak ditemukan");
  }
  return json.data;
}

export async function fetchCategoriesByEvent(eventId) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/ticket-categories/event/${eventId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Gagal memuat kategori tiket");
  }
  if (!Array.isArray(json?.data)) {
    throw new Error(json?.message || "Respons kategori tiket tidak valid.");
  }
  return json.data;
}

export async function fetchCategory(id) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/ticket-categories/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data) {
    throw new Error(json?.message || "Kategori tiket tidak ditemukan");
  }
  return json.data;
}