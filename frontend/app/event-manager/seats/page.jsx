"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Armchair,
  CalendarDays,
  ChevronDown,
  LayoutGrid,
  ListChecks,
  LoaderCircle,
  RefreshCw,
  Search,
  Ticket,
  WandSparkles,
} from "lucide-react";

import SeatMap from "@/components/event-manager/SeatMap";
import {
  AdminAlert,
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/$/, "");

const CATEGORY_PREFIXES = {
  VIP: "VIP",
  Platinum: "PLAT",
  "CAT 1": "CAT1",
  "CAT 2": "CAT2",
  "CAT 3": "CAT3",
};

const STATUS_CONFIG = {
  available: {
    label: "Tersedia",
    color: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  locked: {
    label: "Terkunci",
    color: "border-amber-200 bg-amber-50 text-amber-800",
  },
  booked: {
    label: "Terjual",
    color: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

async function handleResponse(res) {
  let data = {};
  try {
    data = await res.json();
  } catch {
    // Response kosong atau bukan JSON.
  }
  if (!res.ok) {
    throw new Error(data.message || "Terjadi kesalahan pada server.");
  }
  return data;
}

function extractArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.events)) return response.events;
  if (Array.isArray(response?.items)) return response.items;
  return [];
}

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function getCategoryPrefix(name) {
  const normalized = String(name || "").trim();
  return (
    CATEGORY_PREFIXES[normalized] ||
    normalized.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 8) ||
    "SEAT"
  );
}

function generateSeatCodes(categoryName, stock, existingSeats = []) {
  const prefix = getCategoryPrefix(categoryName);
  const capacity = Math.max(0, Math.floor(Number(stock) || 0));
  const remaining = Math.max(capacity - existingSeats.length, 0);
  const existingCodes = new Set(existingSeats.map((seat) => seat.seat_code));
  const codes = [];

  for (
    let number = 1;
    number <= capacity && codes.length < remaining;
    number++
  ) {
    const code = `${prefix}-A${String(number).padStart(3, "0")}`;
    if (!existingCodes.has(code)) {
      codes.push(code);
    }
  }
  return codes;
}

function SeatStatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || {
    label: status || "Unknown",
    color: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${config.color}`}
    >
      {config.label}
    </span>
  );
}

export default function SeatManagementPage() {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [categories, setCategories] = useState([]);
  const [seatCounts, setSeatCounts] = useState({});

  const [activeTab, setActiveTab] = useState("generate");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [searchSeat, setSearchSeat] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generatingId, setGeneratingId] = useState(null);
  const [generatingAll, setGeneratingAll] = useState(false);
  const generationInProgress = generatingId !== null || generatingAll;

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const getAuthHeaders = useCallback(() => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("smencore_token")
        : null;
    if (!token) {
      throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
    }
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  }, []);

  const fetchEvents = useCallback(async () => {
    const res = await fetch(`${API_BASE_URL}/events/`, {
      headers: getAuthHeaders(),
      cache: "no-store",
    });
    const response = await handleResponse(res);
    return extractArray(response);
  }, [getAuthHeaders]);

  const fetchCategories = useCallback(
    async (eventId) => {
      const res = await fetch(
        `${API_BASE_URL}/ticket-categories/?event_id=${eventId}`,
        {
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );
      const response = await handleResponse(res);
      return extractArray(response);
    },
    [getAuthHeaders]
  );

  const fetchSeats = useCallback(
    async (categoryId) => {
      const res = await fetch(
        `${API_BASE_URL}/seats/?ticket_category_id=${categoryId}`,
        {
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );
      const response = await handleResponse(res);
      return extractArray(response);
    },
    [getAuthHeaders]
  );

  const loadSeatCounts = useCallback(
    async (categoryList) => {
      const results = await Promise.all(
        categoryList.map(async (category) => {
          const seats = await fetchSeats(category.id);
          return {
            id: category.id,
            count: seats.length,
            seats,
          };
        })
      );

      const counts = {};
      results.forEach((item) => {
        counts[item.id] = {
          count: item.count,
          seats: item.seats,
        };
      });
      setSeatCounts(counts);
    },
    [fetchSeats]
  );

  const loadPage = useCallback(
    async (showRefresh = false) => {
      try {
        setError("");
        setSuccess("");

        if (showRefresh) setRefreshing(true);
        else setLoading(true);

        const eventList = await fetchEvents();
        setEvents(eventList);

        const currentEventId = selectedEventId || eventList[0]?.id;
        if (!currentEventId) {
          setSelectedEventId("");
          setCategories([]);
          setSeatCounts({});
          setSelectedCategoryId("");
          return;
        }

        setSelectedEventId(String(currentEventId));
        const categoryList = await fetchCategories(currentEventId);
        setCategories(categoryList);

        setSelectedCategoryId((previous) => {
          const stillExists = categoryList.some(
            (category) => String(category.id) === String(previous)
          );
          return stillExists ? previous : String(categoryList[0]?.id || "");
        });

        await loadSeatCounts(categoryList);
      } catch (err) {
        setError(err.message || "Gagal memuat data.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fetchEvents, fetchCategories, loadSeatCounts, selectedEventId]
  );

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const selectedEvent = useMemo(
    () => events.find((event) => String(event.id) === String(selectedEventId)),
    [events, selectedEventId]
  );

  const selectedCategory = useMemo(
    () =>
      categories.find(
        (category) => String(category.id) === String(selectedCategoryId)
      ),
    [categories, selectedCategoryId]
  );

  const selectedSeats = useMemo(
    () => seatCounts[selectedCategoryId]?.seats || [],
    [seatCounts, selectedCategoryId]
  );

  const filteredSeats = useMemo(() => {
    const keyword = searchSeat.trim().toLowerCase();
    const sorted = [...selectedSeats].sort((a, b) =>
      String(a.seat_code).localeCompare(String(b.seat_code), undefined, {
        numeric: true,
      })
    );
    if (!keyword) return sorted;
    return sorted.filter((seat) =>
      String(seat.seat_code || "").toLowerCase().includes(keyword)
    );
  }, [selectedSeats, searchSeat]);

  const statusSummary = useMemo(() => {
    return selectedSeats.reduce(
      (summary, seat) => {
        if (seat.status === "available") summary.available++;
        else if (seat.status === "locked") summary.locked++;
        else if (seat.status === "booked") summary.booked++;
        else summary.other++;
        return summary;
      },
      { available: 0, locked: 0, booked: 0, other: 0 }
    );
  }, [selectedSeats]);

  const totalStock = categories.reduce(
    (total, category) => total + Number(category.stock || 0),
    0
  );

  const totalCreated = categories.reduce(
    (total, category) => total + Number(seatCounts[category.id]?.count || 0),
    0
  );

  const remainingSeats = Math.max(totalStock - totalCreated, 0);

  async function handleEventChange(eventId) {
    setSelectedEventId(eventId);
    setCategories([]);
    setSeatCounts({});
    setSelectedCategoryId("");
    setSearchSeat("");
    setError("");
    setSuccess("");

    if (!eventId) return;

    try {
      setLoading(true);
      const categoryList = await fetchCategories(eventId);
      setCategories(categoryList);
      setSelectedCategoryId(String(categoryList[0]?.id || ""));
      await loadSeatCounts(categoryList);
    } catch (err) {
      setError(err.message || "Gagal memuat kategori tiket.");
    } finally {
      setLoading(false);
    }
  }

  function getCategorySeatPlan(category) {
    const existingSeats = seatCounts[category.id]?.seats || [];
    const stock = Math.max(0, Math.floor(Number(category.stock) || 0));
    return {
      seatCodes: generateSeatCodes(category.name, stock, existingSeats),
      remainingStock: Math.max(stock - existingSeats.length, 0),
    };
  }

  async function generateCategorySeats(category, seatCodes) {
    const headers = getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/seats/bulk`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        ticket_category_id: category.id,
        seat_codes: seatCodes,
      }),
    });

    const response = await handleResponse(res);
    const result = response?.data;

    if (
      !Number.isInteger(result?.created) ||
      result.created !== seatCodes.length ||
      !Number.isInteger(result?.remaining_stock)
    ) {
      throw new Error("Response generate kursi dari server tidak valid.");
    }

    return {
      created: result.created,
      remainingStock: result.remaining_stock,
    };
  }

  async function refreshSeatCountsAfterGeneration() {
    try {
      await loadSeatCounts(categories);
    } catch (err) {
      const message = err.message || "Gagal memuat ulang daftar kursi.";
      setError((currentError) =>
        currentError ? `${currentError} ${message}` : message
      );
    }
  }

  async function handleGenerateOne(category) {
    if (generationInProgress) return;
    const plan = getCategorySeatPlan(category);

    if (plan.seatCodes.length === 0) {
      setError("");
      setSuccess(`${category.name}: stok kursi sudah penuh.`);
      return;
    }

    const confirmed = window.confirm(
      `Kategori: ${category.name}\n` +
        `Kursi yang akan dibuat: ${plan.seatCodes.length}\n` +
        `Sisa stok saat ini: ${plan.remainingStock}\n\nLanjutkan?`
    );
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      setGeneratingId(category.id);
      const result = await generateCategorySeats(category, plan.seatCodes);
      setSuccess(
        `${category.name}: ${result.created} kursi berhasil dibuat. ` +
          `Sisa stok: ${result.remainingStock}.`
      );
    } catch (err) {
      setError(err.message || "Gagal membuat kursi.");
    } finally {
      await refreshSeatCountsAfterGeneration();
      setGeneratingId(null);
    }
  }

  async function handleGenerateAll() {
    if (!categories.length || generationInProgress) return;

    const plans = categories.map((category) => ({
      category,
      ...getCategorySeatPlan(category),
    }));
    const plansToGenerate = plans.filter((plan) => plan.seatCodes.length > 0);
    const totalToCreate = plansToGenerate.reduce(
      (total, plan) => total + plan.seatCodes.length,
      0
    );
    const totalRemainingStock = plansToGenerate.reduce(
      (total, plan) => total + plan.remainingStock,
      0
    );

    if (totalToCreate === 0) {
      setError("");
      setSuccess("Seluruh kursi pada kategori yang dipilih sudah dibuat.");
      return;
    }

    const confirmed = window.confirm(
      `Jumlah kursi yang akan dibuat: ${totalToCreate}\n` +
        `Sisa stok saat ini: ${totalRemainingStock}\n\n` +
        "Lanjutkan generate kursi untuk kategori yang masih memiliki stok?"
    );
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      setGeneratingAll(true);

      let totalCreated = 0;
      const failures = [];

      for (const plan of plansToGenerate) {
        try {
          const result = await generateCategorySeats(
            plan.category,
            plan.seatCodes
          );
          totalCreated += result.created;
        } catch (err) {
          failures.push(
            `${plan.category.name}: ${err.message || "Gagal membuat kursi."}`
          );
        }
      }

      setSuccess(
        totalCreated > 0
          ? `${totalCreated} kursi berhasil dibuat dari ${totalToCreate} yang direncanakan.`
          : ""
      );
      setError(
        failures.length > 0
          ? `${totalCreated} kursi berhasil dibuat. ${failures.join(" ")}`
          : ""
      );
    } catch (err) {
      setError(err.message || "Gagal melakukan generate kursi.");
    } finally {
      await refreshSeatCountsAfterGeneration();
      setGeneratingAll(false);
    }
  }

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Seating Allocation"
        title="Seat Management"
        description="Generate kursi secara otomatis per kategori dan pantau ketersediaannya untuk setiap event."
        actions={
          <button
            type="button"
            onClick={() => loadPage(true)}
            disabled={refreshing || loading || generationInProgress}
            className={adminClasses.btnSecondary}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <AdminAlert type="error">{error}</AdminAlert>}
      {success && <AdminAlert type="success">{success}</AdminAlert>}

      {/* EVENT SELECTOR */}
      <section className={`${adminClasses.card} p-5`}>
        <div className="mb-3 flex items-center gap-2">
          <CalendarDays size={18} className="text-[#C65C7F]" />
          <h2 className="font-display text-sm font-semibold text-[#3A252D]">
            Pilih Event
          </h2>
        </div>

        <div className="relative">
          <select
            value={selectedEventId}
            onChange={(e) => handleEventChange(e.target.value)}
            disabled={loading || events.length === 0 || generationInProgress}
            className={`${adminClasses.select} h-11 w-full appearance-none bg-[#FDF7F7] pr-10 font-medium`}
          >
            <option value="">Pilih event</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title || `Event #${event.id}`}
              </option>
            ))}
          </select>
          <ChevronDown
            size={16}
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/50"
          />
        </div>

        {selectedEvent && (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs text-[#3A252D]/60">
            <span>Event ID: {selectedEvent.id}</span>
            {selectedEvent.event_date && (
              <span>
                Tanggal:{" "}
                {new Date(
                  `${selectedEvent.event_date}T00:00:00`
                ).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            )}
            {selectedEvent.publish_status && (
              <span>Status: {selectedEvent.publish_status}</span>
            )}
          </div>
        )}
      </section>

      {/* MAIN TABS */}
      <div className="flex flex-wrap gap-2 border-b border-[#3A252D]/12">
        <button
          type="button"
          onClick={() => setActiveTab("generate")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeTab === "generate"
              ? "border-[#C65C7F] text-[#3A252D]"
              : "border-transparent text-[#3A252D]/55 hover:text-[#3A252D]"
          }`}
        >
          <WandSparkles size={16} className={activeTab === "generate" ? "text-[#C65C7F]" : ""} />
          Generate Seat
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("layout")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeTab === "layout"
              ? "border-[#C65C7F] text-[#3A252D]"
              : "border-transparent text-[#3A252D]/55 hover:text-[#3A252D]"
          }`}
        >
          <LayoutGrid size={16} className={activeTab === "layout" ? "text-[#C65C7F]" : ""} />
          Seat Layout
        </button>
      </div>

      {loading ? (
        <div
          className={`${adminClasses.card} flex items-center justify-center py-16 text-sm text-[#3A252D]/60`}
        >
          <LoaderCircle size={20} className="mr-2 animate-spin text-[#C65C7F]" />
          Memuat data...
        </div>
      ) : !selectedEventId ? (
        <div className="rounded-2xl border border-dashed border-[#3A252D]/20 bg-white px-5 py-12 text-center">
          <Ticket size={32} className="mx-auto text-[#C65C7F]/50" />
          <p className="mt-3 font-semibold text-[#3A252D]">Belum ada event</p>
          <p className="mt-1 text-sm text-[#3A252D]/55">
            Tambahkan event terlebih dahulu untuk mengelola kursi.
          </p>
        </div>
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#3A252D]/20 bg-white px-5 py-12 text-center">
          <Ticket size={32} className="mx-auto text-[#C65C7F]/50" />
          <p className="mt-3 font-semibold text-[#3A252D]">
            Kategori tiket belum tersedia
          </p>
          <p className="mt-1 text-sm text-[#3A252D]/55">
            Buat kategori tiket terlebih dahulu untuk event ini.
          </p>
        </div>
      ) : activeTab === "generate" ? (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <AdminStatCard
              label="Total Kategori"
              value={categories.length}
              icon={Ticket}
              tone="dark"
            />
            <AdminStatCard
              label="Total Stok Kursi"
              value={totalStock.toLocaleString("id-ID")}
              icon={Armchair}
              tone="rose"
            />
            <AdminStatCard
              label="Kursi Sudah Dibuat"
              value={totalCreated.toLocaleString("id-ID")}
              sub={`${remainingSeats.toLocaleString("id-ID")} kursi belum dibuat`}
              icon={WandSparkles}
              tone="success"
            />
          </section>

          <section className="space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#3A252D]">
                  Kategori Tiket
                </h2>
                <p className="mt-0.5 text-sm text-[#3A252D]/60">
                  Generate kursi sesuai jumlah stok setiap kategori.
                </p>
              </div>

              <button
                type="button"
                onClick={handleGenerateAll}
                disabled={
                  generatingAll ||
                  generatingId !== null ||
                  !categories.length ||
                  remainingSeats === 0
                }
                className={adminClasses.btnPrimary}
              >
                {generatingAll ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <WandSparkles size={16} />
                )}
                {generatingAll ? "Sedang Generate..." : "Generate Semua Kursi"}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {categories.map((category) => {
                const created = seatCounts[category.id]?.count || 0;
                const stock = Number(category.stock || 0);
                const remaining = Math.max(stock - created, 0);
                const progress =
                  stock > 0 ? Math.min((created / stock) * 100, 100) : 0;
                const isGenerating =
                  generatingId === category.id || generatingAll;

                return (
                  <article key={category.id} className={`${adminClasses.card} p-5`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#3A252D]">
                          {category.name}
                        </h3>
                        <p className="mt-1 font-mono text-xs text-[#C65C7F] font-semibold">
                          {formatRupiah(category.price)}
                        </p>
                      </div>

                      <span
                        className={`rounded-full border px-3 py-0.5 text-[11px] font-semibold ${
                          remaining === 0
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {remaining === 0 ? "Lengkap" : "Belum lengkap"}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[#3A252D]/8 bg-[#FDF7F7] p-3">
                        <p className="text-xs text-[#3A252D]/55">Total stok</p>
                        <p className="font-display mt-1 text-xl font-semibold text-[#3A252D] tabular-nums">
                          {stock.toLocaleString("id-ID")}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#3A252D]/8 bg-[#FDF7F7] p-3">
                        <p className="text-xs text-[#3A252D]/55">Kursi dibuat</p>
                        <p className="font-display mt-1 text-xl font-semibold text-[#3A252D] tabular-nums">
                          {created.toLocaleString("id-ID")}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-[#3A252D]/55">
                          Progres pembuatan kursi
                        </span>
                        <span className="font-mono font-semibold text-[#3A252D]">
                          {Math.round(progress)}%
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-[#FAE6E7]">
                        <div
                          className="h-full rounded-full bg-[#3A252D] transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <p className="mt-1.5 font-mono text-[11px] text-[#3A252D]/55">
                        {remaining.toLocaleString("id-ID")} kursi tersisa
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleGenerateOne(category)}
                      disabled={generationInProgress || remaining === 0}
                      className={`${adminClasses.btnAccent} mt-4 w-full`}
                    >
                      {isGenerating ? (
                        <LoaderCircle size={16} className="animate-spin" />
                      ) : (
                        <WandSparkles size={16} />
                      )}
                      {remaining === 0
                        ? "Semua Kursi Sudah Dibuat"
                        : `Generate ${remaining} Kursi`}
                    </button>

                    <p className="mt-2.5 text-center font-mono text-[11px] text-[#3A252D]/45">
                      Category ID: {category.id}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className={`${adminClasses.card} p-5`}>
            <div className="mb-4 flex items-center gap-2">
              <LayoutGrid size={18} className="text-[#C65C7F]" />
              <h2 className="font-display text-sm font-semibold text-[#3A252D]">
                Pengaturan Denah Kursi
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className={adminClasses.label}>Kategori Tiket</label>
                <select
                  value={selectedCategoryId}
                  onChange={(e) => {
                    setSelectedCategoryId(e.target.value);
                    setSearchSeat("");
                  }}
                  className={`${adminClasses.select} w-full`}
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={adminClasses.label}>Cari Kode Kursi</label>
                <div className="relative">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3A252D]/40"
                  />
                  <input
                    type="text"
                    value={searchSeat}
                    onChange={(e) => setSearchSeat(e.target.value)}
                    placeholder="Contoh: VIP-A001"
                    className={`${adminClasses.input} pl-10`}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <AdminStatCard
              label="Total Kursi"
              value={selectedSeats.length}
              tone="dark"
            />
            <AdminStatCard
              label="Tersedia"
              value={statusSummary.available}
              tone="success"
            />
            <AdminStatCard
              label="Terkunci"
              value={statusSummary.locked}
              tone="warning"
            />
            <AdminStatCard
              label="Terjual"
              value={statusSummary.booked}
              tone="danger"
            />
          </section>

          <SeatMap
            areaName={selectedCategory?.name}
            subtitle={
              selectedCategory ? formatRupiah(selectedCategory.price) : ""
            }
            seats={filteredSeats}
            loading={loading}
            headerAction={
              <button
                type="button"
                onClick={() => loadPage(true)}
                disabled={refreshing}
                className={adminClasses.btnSecondary}
              >
                <RefreshCw
                  size={15}
                  className={refreshing ? "animate-spin" : ""}
                />
                Refresh Denah
              </button>
            }
            emptyMessage={
              selectedSeats.length === 0
                ? "Belum ada kursi pada kategori ini."
                : "Kursi tidak ditemukan."
            }
            emptyHint={
              selectedSeats.length === 0
                ? "Generate kursi terlebih dahulu melalui tab Generate Seat."
                : "Coba gunakan kata kunci pencarian lain."
            }
            footer={
              <>
                <span>
                  Menampilkan {filteredSeats.length} dari {selectedSeats.length}{" "}
                  kursi
                </span>
                <span>Category ID: {selectedCategoryId || "-"}</span>
              </>
            }
          />

          <section className={`${adminClasses.card} overflow-hidden`}>
            <div className="flex items-center gap-2.5 border-b border-[#3A252D]/10 p-5">
              <ListChecks size={18} className="text-[#C65C7F]" />
              <div>
                <h2 className="font-display text-sm font-semibold text-[#3A252D]">
                  Detail Data Kursi
                </h2>
                <p className="text-xs text-[#3A252D]/55">
                  Data yang diambil langsung dari database.
                </p>
              </div>
            </div>

            {filteredSeats.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#3A252D]/55">
                Tidak ada data kursi.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead>
                    <tr className={adminClasses.tableHeaderRow}>
                      <th className="px-5 py-3">ID</th>
                      <th className="px-5 py-3">Kode Kursi</th>
                      <th className="px-5 py-3">Kategori ID</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Locked By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSeats.map((seat) => (
                      <tr key={seat.id} className={adminClasses.tableRow}>
                        <td className="px-5 py-3 font-mono text-xs text-[#3A252D]/60">
                          {seat.id}
                        </td>
                        <td className="px-5 py-3 font-mono font-semibold text-[#3A252D]">
                          {seat.seat_code}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-[#3A252D]/60">
                          {seat.ticket_category_id}
                        </td>
                        <td className="px-5 py-3">
                          <SeatStatusBadge status={seat.status} />
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-[#3A252D]/60">
                          {seat.locked_by ?? "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
