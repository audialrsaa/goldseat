// app/user/tickets/[id]/page.jsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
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
    label: "Terpakai",
    className: "border-[#EFEAEB] bg-[#F3F4F6] text-[#8C8388]",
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
    event?.category_name ||
    ticket?.category_name ||
    ticket?.event_category_name ||
    null;

  const handleDownloadQr = () => {
    const name = `${ticket?.ticket_number || "tiket"}-QR.png`;
    downloadQrPng(qrWrapRef.current, name);
  };

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6">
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
          <article className="overflow-hidden rounded-3xl border border-[#EFEAEB] bg-white">
            <header className="bg-[#FDF0F4] p-5">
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
                {ticket.ticket_category_name && (
                  <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[11px] font-medium text-[#8C8388]">
                    {ticket.ticket_category_name}
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-xl font-bold text-[#1F1A1C]">
                {eventTitle}
              </h2>
            </header>

            <div className="space-y-4 p-5">
              {event?.event_date && (
                <InfoRow
                  icon={CalendarDays}
                  label="Tanggal"
                  value={formatEventDate(event.event_date)}
                />
              )}
              {event?.start_time && (
                <InfoRow
                  icon={Clock}
                  label="Waktu"
                  value={formatEventTime(event)}
                />
              )}
              {venue && <InfoRow icon={MapPin} label="Lokasi" value={venue} />}
              <InfoRow
                icon={User}
                label="Pemilik"
                value={ticket.owner_name || "-"}
              />
            </div>

            <div className="flex flex-col items-center border-t border-dashed border-[#EFEAEB] p-6">
              {ticket.status === "issued" && ticket.qr_code ? (
                <>
                  <div ref={qrWrapRef}>
                    <QRCodeSVG value={String(ticket.qr_code)} size={180} />
                  </div>
                  <p className="mt-3 text-xs text-[#8C8388]">
                    Tunjukkan QR ini ke petugas di pintu masuk
                  </p>
                </>
              ) : (
                <p className="text-sm text-[#8C8388]">
                  QR tidak tersedia untuk tiket ini
                </p>
              )}
              <p className="mt-2 font-mono text-sm font-bold text-[#1F1A1C]">
                {ticket.ticket_number}
              </p>
            </div>
          </article>

          <div className="mt-4 space-y-2 print:hidden">
            {ticket.status === "issued" && ticket.qr_code && (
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
              Cetak / Simpan PDF
            </button>
          </div>
        </>
      )}
    </main>
  );
}