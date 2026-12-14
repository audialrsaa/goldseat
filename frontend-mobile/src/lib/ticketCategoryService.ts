import { ENDPOINTS } from "./api";

export type TicketCategory = {
  id: number;
  event_id: number;
  name: string;
  price: number;
  stock: number;
  sold: number;
  reserved?: number;
  available?: number;
  active: boolean;
  sale_start_at: string | null;
  sale_end_at: string | null;
  max_qty_per_user: number | null;
};

export type EventData = {
  id: number;
  title: string;
  poster: string | null;
  banner: string | null;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
};

async function getJson(url: string) {
  const res = await fetch(url, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  const json = await res.json().catch(() => null);

  if (!res.ok || json?.status !== "success") {
    throw new Error(json?.message ?? `Request gagal (${res.status})`);
  }
  return json.data;
}

export const fetchEvent = (id: number | string): Promise<EventData> =>
  getJson(`${ENDPOINTS.events}${id}`);

export const fetchCategoriesByEvent = (
  eventId: number | string
): Promise<TicketCategory[]> =>
  getJson(`${ENDPOINTS.ticketCategories}event/${eventId}`);

export const fetchCategory = (id: number | string): Promise<TicketCategory> =>
  getJson(`${ENDPOINTS.ticketCategories}${id}`);