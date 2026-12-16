
const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/$/, "");

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("smencore_token");
}

async function apiRequest(endpoint, options = {}) {
  const token = getToken();

  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    console.error("API connection error:", error);

    throw new Error(
      `Tidak dapat terhubung ke backend. Periksa server Flask, URL API, dan konfigurasi CORS. (${API_BASE_URL})`
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    result = null;
  }

  if (response.status === 401) {
    localStorage.removeItem("smencore_token");
    window.location.href = "/login";

    throw new Error("Sesi login berakhir. Silakan login kembali.");
  }

  if (response.status === 403) {
    throw new Error("Kamu tidak memiliki akses ke fitur ini.");
  }

  if (!response.ok || result?.status === "error") {
    throw new Error(
      result?.message ||
        result?.error ||
        `Request gagal (${response.status})`
    );
  }

  return result;
}

function unwrapData(result) {
  if (Array.isArray(result?.data)) return result.data;
  return result?.data ?? result;
}

// DASHBOARD
export async function fetchCheckinDashboard() {
  const result = await apiRequest("/check-ins/dashboard");
  return unwrapData(result);
}

// HISTORY
export async function fetchCheckinHistory({
  page = 1,
  perPage = 10,
  eventId = "",
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });

  if (eventId) {
    params.set("event_id", String(eventId));
  }

  const result = await apiRequest(
    `/check-ins/history?${params.toString()}`
  );

  const data = unwrapData(result);

  return {
    data: Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [],
    pagination: result?.pagination || data?.pagination || {
      page,
      per_page: perPage,
      total: 0,
      pages: 0,
    },
  };
}

// EVENT BERLANGSUNG
export async function fetchOngoingEvents() {
  const result = await apiRequest("/events/ongoing");
  const data = unwrapData(result);

  return Array.isArray(data) ? data : [];
}

// SEMUA EVENT
export async function fetchAllEvents() {
  const result = await apiRequest("/events/");
  const data = unwrapData(result);

  // Mendukung response berupa array langsung atau object berisi array.
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.events)) return data.events;

  return [];
}

// CHECK-IN TIKET
export async function submitTicketCheckin({ qr_code, event_id }) {
  if (!qr_code?.trim()) {
    throw new Error("QR Code tiket wajib diisi.");
  }

  if (!event_id) {
    throw new Error("Pilih event terlebih dahulu.");
  }

  const result = await apiRequest("/tickets/check-in", {
    method: "POST",
    body: JSON.stringify({
      qr_code: qr_code.trim(),
      event_id: Number(event_id),
      gate: "Main Gate",
    }),
  });

  return unwrapData(result);
}
