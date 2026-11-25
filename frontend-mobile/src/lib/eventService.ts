// src/lib/eventService.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ENDPOINTS } from "./api";

const getToken = async () => await AsyncStorage.getItem("access_token");

export const fetchCategories = async () => {
  try {
    const token = await getToken();
    if (!token) return [];

    const response = await fetch(ENDPOINTS.eventCategories, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    const json = await response.json();
    if (json.status === "success") {
      return json.data.map((cat: any) => ({
        id: cat.id.toString(),
        name: cat.name,
        icon: "musical-notes", // Icon default
      }));
    }
    return [];
  } catch (error) {
    console.error("Error fetch categories:", error);
    return [];
  }
};

export const fetchEvents = async () => {
  try {
    // 1. Ambil data Events
    const responseEvents = await fetch(ENDPOINTS.events, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });
    const jsonEvents = await responseEvents.json();

    // 2. Ambil data Ticket Categories (Untuk mendapatkan harga)
    // Asumsi endpoint-nya adalah /api/ticket-categories/ (sesuaikan jika beda)
    let allTicketCategories: any[] = [];
    try {
        const responseTickets = await fetch(`${ENDPOINTS.events.split('/api/')[0]}/api/ticket-categories/`, {
            method: "GET",
            headers: { "Content-Type": "application/json" },
        });
        const jsonTickets = await responseTickets.json();
        if (jsonTickets.status === "success") {
            allTicketCategories = jsonTickets.data;
        }
    } catch (ticketError) {
        console.warn("Gagal mengambil harga tiket, menggunakan fallback.");
    }

    if (jsonEvents.status === "success") {
      return jsonEvents.data.map((ev: any) => {
        const dateObj = ev.event_date ? new Date(ev.event_date) : new Date();
        const month = dateObj.toLocaleString("default", { month: "short" });
        const day = dateObj.getDate();

        // --- LOGIKA PENCARIAN HARGA ---
        let displayPrice = "Rp -";
        
        // Cari tiket yang memiliki event_id sama dengan id event ini
        const relatedTickets = allTicketCategories.filter((tc: any) => tc.event_id === ev.id);
        
        if (relatedTickets.length > 0) {
            // Ambil harga termurah
            const prices = relatedTickets.map((tc: any) => Number(tc.price));
            const minPrice = Math.min(...prices);
            displayPrice = `Rp ${minPrice.toLocaleString("id-ID")}`;
        } else if (ev.ticket_price) {
            // Fallback jika backend mengirim langsung
            displayPrice = `Rp ${Number(ev.ticket_price).toLocaleString("id-ID")}`;
        } else {
            // FALLBACK SEMENTARA: Jika data harga benar-benar kosong di database
            displayPrice = "Rp 500.000"; 
        }

        return {
          id: ev.id.toString(),
          title: ev.title || "Untitled Event",
          subtitle: ev.description || "Event description",
          venue: ev.venue?.name || ev.venue_name || "Venue TBA",
          price: displayPrice,
          image: ev.poster || ev.banner || "https://via.placeholder.com/400",
          date: `${day} ${month}`,
          rawDate: ev.event_date,
        };
      });
    }
    return [];
  } catch (error) {
    console.error("Error fetch events:", error);
    return [];
  }
};