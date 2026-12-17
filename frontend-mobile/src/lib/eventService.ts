// src/lib/eventService.ts
import { API_BASE, ENDPOINTS } from "./api";

export const fetchCategories = async () => {
  try {
    const res = await fetch(ENDPOINTS.eventCategories);
    const json = await res.json().catch(() => ({}));
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map((cat: any) => ({
      id: String(cat.id),
      name: cat.name,
      icon: "musical-notes",
    }));
  } catch (e) {
    console.error("fetchCategories:", e);
    return [];
  }
};

export const fetchEvents = async () => {
  try {
    // 1) Events
    const resEvents = await fetch(ENDPOINTS.events);
    const jsonEvents = await resEvents.json().catch(() => ({}));

    const events = Array.isArray(jsonEvents?.data)
      ? jsonEvents.data
      : Array.isArray(jsonEvents)
      ? jsonEvents
      : [];

    // 2) Ticket Categories (untuk min price)
    let ticketCats: any[] = [];
    try {
      const resTickets = await fetch(
        `${API_BASE}/ticket-categories/`
      );
      const jsonTickets = await resTickets.json().catch(() => ({}));
      ticketCats = Array.isArray(jsonTickets?.data) ? jsonTickets.data : [];
    } catch {
      ticketCats = [];
    }

    return events.map((ev: any) => {
      // Hitung harga termurah dari ticket category
      const related = ticketCats.filter((tc: any) => tc.event_id === ev.id);
      let priceValue: number | null = null;
      if (related.length > 0) {
        const prices = related
          .map((tc: any) => Number(tc.price))
          .filter((n) => !Number.isNaN(n));
        if (prices.length > 0) priceValue = Math.min(...prices);
      }

      // Venue: string atau object
      const venueName =
        typeof ev.venue === "string"
          ? ev.venue
          : ev.venue?.name || ev.venue_name || null;

      // Artist: string atau object
      const artistName =
        typeof ev.artist === "string"
          ? ev.artist
          : ev.artist?.name || ev.artist_name || null;

      // Category
      const categoryName =
        ev.category_name ||
        ev.category?.name ||
        ev.event_category?.name ||
        null;

      return {
        id: String(ev.id),

        // Field utama — sesuai komponen mobile
        title: ev.title || "Untitled Event",
        description: ev.description || "",
        rules: ev.rules || "",

        // Tanggal — PENTING: simpan event_date (asli)
        event_date: ev.event_date || null,
        start_time: ev.start_time || null,
        end_time: ev.end_time || null,

        // Venue & artist
        venue: venueName,
        artist: artistName,

        // Kategori
        category_name: categoryName,

        // Gambar
        image: ev.poster || ev.banner || ev.image || "",
        poster: ev.poster || null,
        banner: ev.banner || null,

        // Harga minimum (number, bukan string "Rp ...")
        price: priceValue,

        // Status
        publish_status: ev.publish_status || "published",
      };
    });
  } catch (e) {
    console.error("fetchEvents:", e);
    return [];
  }
};