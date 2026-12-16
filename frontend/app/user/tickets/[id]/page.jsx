// app/user/tickets/[id]/page.jsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Printer,
  Tag,
  Ticket,
  User,
} from "lucide-react";

import { getToken } from "../../../../lib/api";
import {
  API_BASE,
  formatEventDate,
  formatEventTime,
} from "../../../../lib/event-utils";

const STATUS_META = {
  issued: {
    label: "Aktif",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  used: {
    label: "Sudah Check-in",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  transferred: {
    label: "Dipindahtangankan",
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  cancelled: {
    label: "Dibatalkan",
    className: "border-rose-200 bg-rose-50 text-rose-600",
  },
};

function formatCheckinDateTime(value) {
  if (!value) return null;

  const dateValue =
    typeof value === "string" &&
    !value.endsWith("Z") &&
    !/[+-]\d{2}:\d{2}$/.test(value)
      ? `${value}Z`
      : value;
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF0F4] text-[#C2607A]">
        <Icon size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-[#8C8388]">
          {label}
        </p>
        <p className="text-sm font-semibold text-[#1F1A1C]">{value}</p>
      </div>
    </div>
  );
}

async function downloadQrPng(container, filename) {
  if (!container) return;

  const svg = container.querySelector("svg");
  if (!svg) return;

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svg);
  const svgBlob = new Blob([svgStr], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);

  const size = 600;

  const img = new Image();
  img.crossOrigin = "anonymous";

  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, size, size);

    ctx.drawImage(img, 0, 0, size, size);
    URL.revokeObjectURL(url);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const pngUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
    }, "image/png");
  };

  img.onerror = () => {
    URL.revokeObjectURL(url);
  };

  img.src = url;
}

export default function UserTicketDetailPage() {
  const { id } = useParams();
  const [ticket, setTicket] = useState(null);
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const qrWrapRef = useRef(null);

  useEffect(() => {
    let active = true;
    document.body.classList.add("ticket-print-page");

    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = getToken();
        const res = await fetch(`${API_BASE}/tickets`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.message || "Gagal memuat tiket.");

        const found = (Array.isArray(json.data) ? json.data : []).find(
          (t) => String(t.id) === String(id)
        );

        let eventData =
          found?.event ||
          found?.ticket_category?.event ||
          found?.order_item?.ticket_category?.event ||
          null;

        const eventId =
          found?.event_id ||
          found?.event?.id ||
          found?.ticket_category?.event_id ||
          found?.order_item?.ticket_category?.event_id;

        if (eventId && !eventData?.title) {
          const eventRes = await fetch(`${API_BASE}/events/${eventId}`, {
            cache: "no-store",
          }).catch(() => null);
          const eventJson = await eventRes?.json().catch(() => null);
          if (eventRes?.ok && eventJson?.data) eventData = eventJson.data;
        }

        if (!active) return;
        setTicket(found || null);
        setEvent(eventData);
      } catch (err) {
        if (active) setError(err?.message || "Gagal memuat tiket.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      document.body.classList.remove("ticket-print-page");
    };
  }, [id]);

  const status = STATUS_META[ticket?.status] || {
    label: ticket?.status || "-",
    className: "border-[#EFEAEB] bg-[#F3F4F6] text-[#8C8388]",
  };

  const venue =
    (typeof event?.venue === "string" ? event.venue : event?.venue?.name) ||
    ticket?.venue ||
    null;

  const eventTitle =
    event?.title ||
    ticket?.event_title ||
    ticket?.event?.title ||
    ticket?.ticket_category?.event?.title ||
    "E-Ticket";

  const categoryName =
    ticket?.ticket_category_name ||
    event?.category_name ||
    ticket?.category_name ||
    ticket?.event_category_name ||
    null;
  const checkedInAt = formatCheckinDateTime(ticket?.checked_in_at);
  const hasActiveQr =
    ["issued", "transferred"].includes(ticket?.status) && ticket?.qr_code;
  const eventDate = event?.event_date || ticket?.event_date;
  const eventStartTime = event?.start_time || ticket?.start_time;

  const handleDownloadQr = () => {
    const name = `${ticket?.ticket_number || "tiket"}-QR.png`;
    downloadQrPng(qrWrapRef.current, name);
  };

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6 print:mx-0 print:w-full print:max-w-none print:p-0">
      <Link
        href="/user/tickets"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#8C8388] transition hover:text-[#C2607A] print:hidden"
      >
        <ArrowLeft size={16} />
        Semua tiket
      </Link>

      {loading && (
        <div className="h-[32rem] animate-pulse rounded-3xl bg-[#F3F4F6]" />
      )}

      {!loading && error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && !ticket && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#EFEAEB] bg-white py-14">
          <Ticket size={32} className="text-[#A1A1AA]" />
          <p className="mt-3 text-sm font-medium text-[#1F1A1C]">
            Tiket tidak ditemukan
          </p>
        </div>
      )}

      {!loading && !error && ticket && (
        <>
          <article
            id="ticket-print"
            className="ticket-print-sheet overflow-hidden rounded-3xl border border-[#EFEAEB] bg-white"
          >
            <header
              className={`ticket-print-header p-5 ${
                ticket.status === "used" ? "bg-emerald-50" : "bg-[#FDF0F4]"
              }`}
            >
              <div className="ticket-print-brand">
                <Image
                  src="/logo/SM%20Logo.jpg"
                  alt="SMEncore"
                  width={40}
                  height={40}
                  className="ticket-print-logo"
                />
                <div>
                  <p className="text-sm font-bold tracking-tight text-[#1F1A1C]">
                    SMEncore
                  </p>
                  <p className="text-[9px] font-medium uppercase tracking-[0.18em] text-[#8C8388]">
                    Live event ticket
                  </p>
                </div>
                <span className="ticket-print-label">ADMIT ONE</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}
                >
                  {status.label}
                </span>
                {categoryName && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#C2607A]">
                    <Tag size={11} />
                    {categoryName}
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-xl font-bold text-[#1F1A1C]">
                {eventTitle}
              </h2>
            </header>

            <div className="ticket-print-body">
              <div className="ticket-print-details space-y-4 p-5">
                {eventDate && (
                  <InfoRow
                    icon={CalendarDays}
                    label="Tanggal"
                    value={formatEventDate(eventDate)}
                  />
                )}
                {eventStartTime && (
                  <InfoRow
                    icon={Clock}
                    label="Waktu"
                    value={formatEventTime({
                      ...event,
                      start_time: eventStartTime,
                      end_time: event?.end_time || ticket?.end_time,
                    })}
                  />
                )}
                {venue && (
                  <InfoRow icon={MapPin} label="Lokasi" value={venue} />
                )}
                <InfoRow
                  icon={User}
                  label="Pemilik"
                  value={ticket.owner_name || "-"}
                />
              </div>

            {ticket.status === "used" && (
              <section className="ticket-checkin-summary mx-5 mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 sm:mx-6">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <CheckCircle2 size={19} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-emerald-900">
                      Tiket berhasil digunakan
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                      Check-in telah tercatat. QR tiket ini sudah dinonaktifkan
                      dan tidak dapat digunakan kembali.
                    </p>
                    {checkedInAt && (
                      <p className="mt-3 text-xs font-medium text-emerald-900">
                        Waktu check-in: {checkedInAt}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            <div className="ticket-print-code flex flex-col items-center border-t border-dashed border-[#EFEAEB] p-6">
              {hasActiveQr ? (
                <>
                  <div ref={qrWrapRef}>
                    <QRCodeSVG value={String(ticket.qr_code)} size={180} />
                  </div>
                  <p className="mt-3 text-xs text-[#8C8388]">
                    Tunjukkan QR ini ke petugas di pintu masuk
                  </p>
                  {ticket.status === "transferred" && (
                    <p className="mt-1 text-xs text-violet-600">
                      Tiket transfer aktif atas nama pemilik saat ini.
                    </p>
                  )}
                </>
              ) : ticket.status === "used" ? (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                  <CheckCircle2 size={18} />
                  QR tidak aktif setelah check-in
                </div>
              ) : ticket.status === "cancelled" ? (
                <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  QR dinonaktifkan karena tiket dibatalkan.
                </p>
              ) : (
                <p className="rounded-xl bg-[#F3F4F6] px-4 py-3 text-sm text-[#8C8388]">
                  QR tiket tidak aktif.
                </p>
              )}
              <p className="mt-2 font-mono text-sm font-bold text-[#1F1A1C]">
                {ticket.ticket_number}
              </p>
            </div>
            </div>
          </article>

          <div className="mt-4 space-y-2 print:hidden">
            {hasActiveQr && (
              <button
                type="button"
                onClick={handleDownloadQr}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#EFEAEB] bg-white px-4 py-3 text-sm font-semibold text-[#1F1A1C] transition hover:border-[#F4BBC9] hover:bg-[#FDF7F9]"
              >
                <Download size={17} />
                Download QR (PNG)
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C2607A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#A94F68]"
            >
              <Printer size={17} />
              Cetak Tiket / Simpan sebagai PDF
            </button>
            <p className="text-center text-xs leading-relaxed text-[#8C8388]">
              Pada dialog cetak, nonaktifkan opsi <strong>Header and footers</strong>{" "}
              agar URL halaman tidak ikut tercetak.
            </p>
          </div>
        </>
      )}
    </main>
  );
}