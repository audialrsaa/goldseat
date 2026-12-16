"use client";

import { useMemo } from "react";
import { Armchair } from "lucide-react";

const SEATS_PER_VISUAL_ROW = 10;

const SEAT_STATUS_META = {
  available: {
    label: "Tersedia",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
    dot: "bg-emerald-500",
  },
  locked: {
    label: "Terkunci",
    badge: "border-amber-200 bg-amber-50 text-amber-800",
    dot: "bg-amber-500",
  },
  booked: {
    label: "Terjual",
    badge: "border-rose-200 bg-rose-50 text-rose-800",
    dot: "bg-rose-500",
  },
};

const UNKNOWN_STATUS_META = {
  label: "Status tidak dikenal",
  badge: "border-[#3A252D]/15 bg-[#F7EEED] text-[#3A252D]/70",
  dot: "bg-[#3A252D]/40",
};

export default function SeatMap({
  areaName,
  seats = [],
  loading = false,
  subtitle,
  headerAction,
  emptyMessage,
  emptyHint,
  footer,
}) {
  const rows = useMemo(() => {
    const sorted = [...seats].sort((a, b) =>
      String(a.seat_code || "").localeCompare(
        String(b.seat_code || ""),
        undefined,
        { numeric: true }
      )
    );

    const grouped = [];
    for (let index = 0; index < sorted.length; index += SEATS_PER_VISUAL_ROW) {
      grouped.push(sorted.slice(index, index + SEATS_PER_VISUAL_ROW));
    }

    return grouped;
  }, [seats]);

  const hasUnknownStatus = seats.some(
    (seat) => !SEAT_STATUS_META[seat.status]
  );

  return (
    <section className="rounded-2xl border border-[#3A252D]/10 bg-white p-4 shadow-[0_1px_3px_rgba(58,37,45,0.04)] sm:p-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C65C7F]">
            Area Kursi
          </p>
          <h2 className="font-display mt-1 text-lg font-semibold text-[#3A252D]">
            {areaName || "Pilih kategori tiket"}
          </h2>
          {subtitle && (
            <p className="mt-1 text-sm text-[#3A252D]/60">{subtitle}</p>
          )}
        </div>
        {headerAction}
      </header>

      <p className="mt-4 text-xs leading-relaxed text-[#3A252D]/55">
        Baris di bawah hanya pengelompokan visual berdasarkan kode kursi. Data
        posisi baris, blok, dan koordinat venue belum tersedia.
      </p>

      {/* STAGE INDICATOR */}
      <div className="mx-auto mt-6 max-w-3xl rounded-t-[50%] border-t-4 border-[#3A252D] bg-gradient-to-b from-[#FAE6E7] to-transparent px-4 py-4 text-center sm:mt-8">
        <p className="font-display text-xs font-bold tracking-[0.25em] text-[#3A252D]">
          PANGGUNG
        </p>
        <p className="mt-1 text-[10px] text-[#3A252D]/55">Orientasi visual saja</p>
      </div>

      {/* LEGEND */}
      <div
        aria-label="Legenda status kursi"
        className="mt-5 flex flex-wrap gap-x-5 gap-y-3 border-b border-[#3A252D]/10 pb-5"
      >
        {Object.entries(SEAT_STATUS_META).map(([status, meta]) => (
          <div
            key={status}
            className="flex items-center gap-2 text-xs font-medium text-[#3A252D]/75"
          >
            <span className={`h-3 w-3 rounded-sm ${meta.dot}`} />
            {meta.label}
            {status === "locked" && (
              <span className="text-[#3A252D]/45">(sementara tidak tersedia)</span>
            )}
          </div>
        ))}
        {hasUnknownStatus && (
          <div className="flex items-center gap-2 text-xs font-medium text-[#3A252D]/75">
            <span className={`h-3 w-3 rounded-sm ${UNKNOWN_STATUS_META.dot}`} />
            {UNKNOWN_STATUS_META.label}
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#3A252D]/55">
          Memuat denah kursi...
        </div>
      ) : !areaName ? (
        <div className="py-12 text-center text-sm text-[#3A252D]/55">
          Pilih kategori tiket untuk melihat denah.
        </div>
      ) : seats.length === 0 ? (
        <div className="py-12 text-center text-[#3A252D]/55">
          <Armchair
            size={32}
            aria-hidden="true"
            className="mx-auto text-[#C65C7F]/50"
          />
          <p className="mt-3 text-sm font-semibold text-[#3A252D]">
            {emptyMessage || "Kategori ini belum memiliki data kursi."}
          </p>
          {emptyHint && <p className="mt-1 text-xs">{emptyHint}</p>}
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {rows.map((row, rowIndex) => (
            <section
              key={row[0]?.id || rowIndex}
              aria-label={`Baris tampilan ${rowIndex + 1}`}
              className="rounded-xl border border-[#3A252D]/10 bg-[#FDF7F7] p-3 sm:p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-[#3A252D]/60">
                  Baris tampilan {String(rowIndex + 1).padStart(2, "0")}
                </h3>
                <span className="font-mono text-[10px] text-[#3A252D]/50">
                  {row.length} kursi
                </span>
              </div>
              <div className="overflow-x-auto pb-1">
                <div className="flex w-max gap-2">
                  {row.map((seat) => {
                    const meta =
                      SEAT_STATUS_META[seat.status] || UNKNOWN_STATUS_META;

                    return (
                      <div
                        key={seat.id}
                        title={`${seat.seat_code} - ${meta.label}`}
                        aria-label={`${seat.seat_code}, ${meta.label}`}
                        className={`flex min-h-[62px] w-[64px] shrink-0 flex-col items-center justify-center rounded-xl border px-1 py-2 sm:w-[72px] ${meta.badge}`}
                      >
                        <Armchair size={16} aria-hidden="true" />
                        <span className="mt-1 break-all text-center font-mono text-[9px] font-bold leading-3">
                          {seat.seat_code || "-"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {footer && (
        <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-[#3A252D]/10 pt-4 text-xs text-[#3A252D]/60">
          {footer}
        </div>
      )}
    </section>
  );
}
