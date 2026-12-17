// src/lib/ticketService.ts
import { API_BASE, getToken } from "./api";

export async function fetchMyTickets() {
  try {
    const token = await getToken();
    if (!token) return [];

    const res = await fetch(`${API_BASE}/tickets`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json().catch(() => ({}));
    console.log("TICKETS STATUS:", res.status, "DATA:", json);

    if (!res.ok) return [];

    const list = Array.isArray(json?.data) ? json.data : [];

    return list.map((t: any) => ({
      id: String(t.id),
      type: t.ticket_category_name || "E-TICKET",
      title: t.event_title || t.event?.title || t.title || "Event",
      subtitle: t.ticket_number ? `No. ${t.ticket_number}` : "Standard",
      date: t.event_date || "TBA",
      venue: t.venue || t.event?.venue || "Venue TBA",
      status: t.status || "issued",
      seat: t.seat_name || t.seat_number || "General Admission",
      owner_name: t.owner_name || "-",
      qr_code: t.qr_code || "-",
      ticket_number: t.ticket_number || "-",
      ticket_category_name: t.ticket_category_name || null,
      event_title: t.event_title || t.event?.title || null,
      checked_in_at: t.checked_in_at || null,
    }));
  } catch (e) {
    console.error("Error fetch my tickets:", e);
    return [];
  }
}