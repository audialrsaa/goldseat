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

function saleTimestamp(value: string | null): number | null {
  if (!value) return null;
  const normalized = value.trim().replace(" ", "T");
  const hasTimezone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(normalized);
  const timestamp = Date.parse(hasTimezone ? normalized : `${normalized}Z`);
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
}

function numericField(value: unknown, field: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Data kategori tiket tidak valid (${field}).`);
  }
  return parsed;
}

function normalizeTicketCategory(value: unknown): TicketCategory {
  if (!value || typeof value !== "object") {
    throw new Error("Respons kategori tiket tidak valid.");
  }
  const category = value as Record<string, unknown>;
  const activeValue = category.active;
  const activeString =
    typeof activeValue === "string" ? activeValue.trim().toLowerCase() : "";
  const active =
    activeValue === true ||
    activeValue === 1 ||
    activeValue === "1" ||
    activeString === "true";
  if (
    activeValue !== true &&
    activeValue !== false &&
    activeValue !== 1 &&
    activeValue !== 0 &&
    activeValue !== "1" &&
    activeValue !== "0" &&
    !["true", "false", "1", "0"].includes(activeString)
  ) {
    throw new Error("Data kategori tiket tidak valid (active).");
  }

  const saleDate = (field: "sale_start_at" | "sale_end_at") => {
    const date = category[field];
    if (date == null || date === "") return null;
    if (typeof date !== "string") {
      throw new Error(`Data kategori tiket tidak valid (${field}).`);
    }
    return date;
  };

  return {
    id: numericField(category.id, "id"),
    event_id: numericField(category.event_id, "event_id"),
    name: typeof category.name === "string" ? category.name : "",
    price: numericField(category.price, "price"),
    stock: numericField(category.stock, "stock"),
    sold: numericField(category.sold, "sold"),
    reserved:
      category.reserved == null
        ? undefined
        : numericField(category.reserved, "reserved"),
    available:
      category.available == null
        ? undefined
        : numericField(category.available, "available"),
    active,
    sale_start_at: saleDate("sale_start_at"),
    sale_end_at: saleDate("sale_end_at"),
    max_qty_per_user:
      category.max_qty_per_user == null
        ? null
        : numericField(category.max_qty_per_user, "max_qty_per_user"),
  };
}

export function isTicketPurchasable(
  category: TicketCategory
): boolean {
  const now = Date.now();
  const available = Number(
    category.available ??
      category.stock - category.sold - (category.reserved ?? 0)
  );
  if (!category.active || !Number.isFinite(available) || available <= 0) {
    return false;
  }

  const saleStartsAt = saleTimestamp(category.sale_start_at);
  const saleEndsAt = saleTimestamp(category.sale_end_at);
  return (
    (saleStartsAt === null ||
      (Number.isFinite(saleStartsAt) && saleStartsAt <= now)) &&
    (saleEndsAt === null ||
      (Number.isFinite(saleEndsAt) && saleEndsAt >= now))
  );
}

async function getJson(url: string) {
  const res = await fetch(url, {
    method: "GET",
    cache: "no-store",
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
  getJson(`${ENDPOINTS.ticketCategories}event/${encodeURIComponent(eventId)}`).then(
    (data) => {
      if (!Array.isArray(data)) {
        throw new Error("Respons kategori tiket tidak valid.");
      }
      const expectedEventId = Number(eventId);
      return data.map((item) => {
        const category = normalizeTicketCategory(item);
        if (category.event_id !== expectedEventId) {
          throw new Error("Kategori tiket tidak sesuai dengan event ini.");
        }
        return category;
      });
    }
  );

export const fetchCategory = (id: number | string): Promise<TicketCategory> =>
  getJson(`${ENDPOINTS.ticketCategories}${id}`);