// frontend/lib/ticketCategoryService.js
import { API_BASE, getToken } from "./api";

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
  return Array.isArray(json?.data) ? json.data : [];
}