"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  RefreshCw,
  RotateCw,
  ScanLine,
  TicketCheck,
  User,
} from "lucide-react";

import {
  fetchCheckinHistory,
  fetchOngoingEvents,
  submitTicketCheckin,
} from "../../../lib/checkin-api";
import {
  clearSelectedCheckinEvent,
  getSelectedCheckinEvent,
  saveSelectedCheckinEvent,
} from "../../../lib/checkin-session";
import {
  AdminAlert,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

function formatDateTime(value) {
  if (!value) return "-";

  let dateValue = value;
  if (
    typeof dateValue === "string" &&
    !dateValue.endsWith("Z") &&
    !/[+-]\d{2}:\d{2}$/.test(dateValue)
  ) {
    dateValue += "Z";
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default function CheckinScannerPage() {
  const [event, setEvent] = useState(null);
  const [ongoingEvents, setOngoingEvents] = useState([]);

  const [qrCode, setQrCode] = useState("");
  const [recentCheckins, setRecentCheckins] = useState([]);
  const [result, setResult] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [scannerActive, setScannerActive] = useState(false);
  const [scannerLoading, setScannerLoading] = useState(false);
  const [scannerError, setScannerError] = useState("");
  const [cameraId, setCameraId] = useState("");

  const scannerRef = useRef(null);
  const scannerInstanceRef = useRef(null);
  const scanLockRef = useRef(false);
  const processedCodesRef = useRef(new Set());
  const resumeCameraAfterSuccessRef = useRef(false);
  const mountedRef = useRef(false);

  async function loadScannerData() {
    try {
      setLoading(true);
      setError("");

      const [events, history] = await Promise.all([
        fetchOngoingEvents(),
        fetchCheckinHistory({ page: 1, perPage: 5 }),
      ]);

      setOngoingEvents(events);
      setRecentCheckins(history.data || []);

      const savedEvent = getSelectedCheckinEvent();

      if (savedEvent) {
        const activeEvent = events.find(
          (item) => Number(item.id) === Number(savedEvent.id)
        );

        if (activeEvent) {
          setEvent(activeEvent);
          saveSelectedCheckinEvent(activeEvent);
        } else {
          setEvent(null);
          clearSelectedCheckinEvent();
          setError(
            "Event yang dipilih sudah tidak berlangsung. Silakan pilih event lain."
          );
        }
      } else {
        setEvent(null);
      }
    } catch (err) {
      setError(err.message || "Gagal memuat scanner.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    const timer = setTimeout(() => loadScannerData(), 0);

    return () => {
      clearTimeout(timer);
      mountedRef.current = false;
      const scanner = scannerInstanceRef.current;
      if (scanner) {
        scanner.stop().catch(() => {});
      }
    };
  }, []);

  const stopCamera = useCallback(async () => {
    const scanner = scannerInstanceRef.current;
    if (!scanner) {
      if (mountedRef.current) {
        setScannerActive(false);
        setScannerLoading(false);
      }
      return;
    }

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch (err) {
      console.warn("Gagal menghentikan kamera:", err);
    } finally {
      try {
        scanner.clear();
      } catch (err) {
        console.warn("Gagal membersihkan scanner:", err);
      }

      if (scannerInstanceRef.current === scanner) {
        scannerInstanceRef.current = null;
      }

      if (mountedRef.current) {
        setScannerActive(false);
        setScannerLoading(false);
      }
    }
  }, []);

  async function handleEventChange(eventId) {
    if (scannerInstanceRef.current) {
      await stopCamera();
    }

    const selected = ongoingEvents.find(
      (item) => String(item.id) === String(eventId)
    );

    setEvent(selected || null);
    setResult(null);
    setError("");
    setScannerError("");

    if (selected) {
      saveSelectedCheckinEvent(selected);
    } else {
      clearSelectedCheckinEvent();
    }
  }

  const processCheckin = useCallback(
    async (code, { source = "manual" } = {}) => {
      const cleanCode = String(code || "").trim();
      if (!cleanCode || !event) return;

      if (processedCodesRef.current.has(cleanCode)) {
        if (source === "manual") {
          setError("QR atau kode tiket ini sudah berhasil diproses.");
        }
        return;
      }

      if (scanLockRef.current) return;

      scanLockRef.current = true;
      resumeCameraAfterSuccessRef.current = false;
      const resumeCamera = Boolean(scannerInstanceRef.current?.isScanning);

      setError("");
      setResult(null);
      setSubmitting(true);

      try {
        await stopCamera();

        const latestEvents = await fetchOngoingEvents();
        const stillActive = latestEvents.find(
          (item) => Number(item.id) === Number(event.id)
        );

        if (!stillActive) {
          setEvent(null);
          clearSelectedCheckinEvent();
          setOngoingEvents(latestEvents);
          throw new Error(
            "Event sudah tidak berlangsung. Silakan pilih event lain."
          );
        }

        const response = await submitTicketCheckin({
          qr_code: cleanCode,
          event_id: event.id,
        });

        processedCodesRef.current.add(cleanCode);
        resumeCameraAfterSuccessRef.current = resumeCamera;
        setResult(response);
        setQrCode("");

        try {
          const history = await fetchCheckinHistory({ page: 1, perPage: 5 });
          setRecentCheckins(history.data || []);
        } catch (historyError) {
          console.error(
            "Check-in tersimpan, tetapi riwayat gagal dimuat:",
            historyError
          );
          setError(
            "Check-in berhasil, tetapi riwayat terbaru gagal dimuat. Silakan refresh."
          );
        }
      } catch (err) {
        setError(err.message || "Check-in gagal.");
      } finally {
        setSubmitting(false);
        scanLockRef.current = false;
      }
    },
    [event, stopCamera]
  );

  async function handleManualSubmit(e) {
    e.preventDefault();
    await processCheckin(qrCode);
  }

  const startCamera = useCallback(async () => {
    if (!event) {
      setScannerError("Pilih event terlebih dahulu.");
      return;
    }

    if (submitting || scannerLoading || scannerActive) return;

    setScannerError("");
    setError("");
    setResult(null);
    setScannerLoading(true);

    let scanner = null;

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (!scannerRef.current) {
        throw new Error("Area kamera belum siap. Coba refresh halaman.");
      }

      scanner = new Html5Qrcode("goldseat-qr-reader");
      scannerInstanceRef.current = scanner;

      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        throw new Error("Tidak ada kamera yang terdeteksi.");
      }

      const selectedCamera =
        cameras.find((camera) => camera.id === cameraId) ||
        cameras.find((camera) =>
          /back|rear|environment|belakang/i.test(camera.label)
        ) ||
        cameras[0];

      setCameraId(selectedCamera.id);

      await scanner.start(
        selectedCamera.id,
        {
          fps: 10,
          qrbox: (viewWidth, viewHeight) => {
            const size = Math.min(
              220,
              Math.floor(Math.min(viewWidth, viewHeight) * 0.7)
            );
            return { width: size, height: size };
          },
          aspectRatio: 1,
        },
        async (decodedText) => {
          if (scanLockRef.current) return;
          await processCheckin(decodedText, { source: "camera" });
        },
        () => {}
      );

      if (mountedRef.current) {
        setScannerActive(true);
      }
    } catch (err) {
      if (scanner) {
        try {
          if (scanner.isScanning) await scanner.stop();
          scanner.clear();
        } catch (cleanupError) {
          console.warn("Gagal membersihkan kamera:", cleanupError);
        }
      }

      if (scannerInstanceRef.current === scanner) {
        scannerInstanceRef.current = null;
      }

      setScannerError(
        err?.message ||
          "Tidak dapat mengakses kamera. Periksa izin kamera browser."
      );
      setScannerActive(false);
    } finally {
      if (mountedRef.current) {
        setScannerLoading(false);
      }
    }
  }, [
    cameraId,
    event,
    processCheckin,
    scannerActive,
    scannerLoading,
    submitting,
  ]);

  async function switchCamera() {
    if (!scannerActive || submitting) return;
    await stopCamera();
    setCameraId("");
    setTimeout(() => {
      startCamera();
    }, 200);
  }

  const ticket = result?.ticket || result?.data?.ticket;
  const checkin = result?.checkin || result?.data?.checkin;

  useEffect(() => {
    if (!result || submitting) return undefined;

    const timer = setTimeout(() => {
      const shouldResumeCamera = resumeCameraAfterSuccessRef.current;
      resumeCameraAfterSuccessRef.current = false;
      setResult(null);

      if (shouldResumeCamera && mountedRef.current) {
        startCamera();
      }
    }, 3500);

    return () => clearTimeout(timer);
  }, [result, submitting, startCamera]);

  return (
    <main className={`${adminClasses.page} max-w-5xl`}>
      <AdminPageHeader
        eyebrow="Gate Scanner"
        title="Ticket Scanner"
        description="Scan QR Code tiket menggunakan kamera atau input manual kode tiket."
        actions={
          <>
            <Link
              href="/checkin-staff/dashboard"
              className={adminClasses.btnSecondary}
            >
              <ArrowLeft size={15} />
              <span>Dashboard</span>
            </Link>
            <button
              type="button"
              onClick={loadScannerData}
              disabled={loading || submitting || scannerLoading || scannerActive}
              className={adminClasses.btnPrimary}
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
          </>
        }
      />

      {loading ? (
        <div
          className={`${adminClasses.card} py-14 text-center text-sm text-[#3A252D]/60`}
        >
          Memuat scanner...
        </div>
      ) : (
        <>
          <section className={`${adminClasses.card} space-y-6 p-5 sm:p-7`}>
            {/* EVENT */}
            <div>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAE6E7] text-[#C65C7F]">
                  <CalendarDays size={19} />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-[#3A252D]">
                    Event Check-in
                  </h2>
                  <p className="text-xs text-[#3A252D]/60">
                    Pilih event yang sedang berlangsung.
                  </p>
                </div>
              </div>

              <select
                value={event?.id || ""}
                onChange={(e) => handleEventChange(e.target.value)}
                disabled={submitting || scannerActive || scannerLoading}
                className={`${adminClasses.select} h-11 w-full`}
              >
                <option value="">Pilih event</option>
                {ongoingEvents.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>

              {event && (
                <div className="mt-4 rounded-xl border border-[#F191AC]/45 bg-[#FAE6E7]/45 p-4">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9B4963]">
                    Event Terpilih
                  </p>
                  <h3 className="font-display mt-1.5 text-lg font-semibold text-[#3A252D]">
                    {event.title}
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3A252D]/70">
                    <span>
                      {event.event_date
                        ? new Date(event.event_date).toLocaleDateString(
                            "id-ID",
                            { dateStyle: "long" }
                          )
                        : "-"}
                    </span>
                    <span className="font-mono">
                      {String(event.start_time || "").slice(0, 5)} –{" "}
                      {String(event.end_time || "").slice(0, 5)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {error && <AdminAlert type="error">{error}</AdminAlert>}

            {/* RESULT */}
            {result && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5"
              >
                <div className="flex items-center gap-2.5 text-emerald-800">
                  <CheckCircle2 size={22} />
                  <h3 className="font-display text-base font-semibold">
                    Check-in Berhasil Disimpan
                  </h3>
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-emerald-900/85">
                  <p>
                    Pemilik tiket:{" "}
                    <strong className="text-emerald-950">
                      {ticket?.owner_name ||
                        ticket?.user?.name ||
                        ticket?.name ||
                        "-"}
                    </strong>
                  </p>
                  <p>
                    Nomor tiket:{" "}
                    <strong className="font-mono text-emerald-950">
                      {ticket?.ticket_number || ticket?.code || "-"}
                    </strong>
                  </p>
                  <p>
                    Gate: <strong className="text-emerald-950">Main Gate</strong>
                  </p>
                  <p>
                    Waktu check-in:{" "}
                    <strong className="font-mono text-emerald-950">
                      {formatDateTime(checkin?.checked_in_at)}
                    </strong>
                  </p>
                </div>

                <p className="mt-3 text-xs font-medium text-emerald-700">
                  Tiket sudah tercatat di riwayat. Scanner kembali siap dalam beberapa detik.
                </p>
              </div>
            )}

            {/* CAMERA SCANNER */}
            <div>
              <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[#3A252D]">
                    <Camera size={17} className="text-[#C65C7F]" />
                    Scan dengan Kamera
                  </h3>
                  <p className="mt-0.5 text-xs text-[#3A252D]/55">
                    Arahkan kamera ke QR Code pada tiket pengunjung.
                  </p>
                </div>

                {scannerActive && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    Kamera aktif
                  </span>
                )}
              </div>

              <div className="flex justify-center rounded-2xl border border-[#3A252D]/15 bg-[#24151B] p-4 sm:p-6">
                <div className="relative w-full max-w-[320px] overflow-hidden rounded-xl bg-[#180E12]">
                  <div
                    id="goldseat-qr-reader"
                    ref={scannerRef}
                    className="aspect-square w-full overflow-hidden"
                  />

                  {!scannerActive && !scannerLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center text-[#F7EEED]">
                      <div className="mb-3 rounded-2xl bg-[#F191AC]/15 p-4 text-[#F6A6BB]">
                        <Camera size={28} />
                      </div>
                      <h4 className="text-sm font-semibold">
                        Kamera belum aktif
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#F7EEED]/60">
                        Tekan tombol mulai scan untuk mengaktifkan kamera.
                      </p>
                    </div>
                  )}

                  {scannerLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#180E12] text-xs text-[#F7EEED]/75">
                      <RefreshCw
                        className="animate-spin text-[#F191AC]"
                        size={24}
                      />
                      Mengaktifkan kamera...
                    </div>
                  )}
                </div>
              </div>

              {scannerError && (
                <div className="mt-3">
                  <AdminAlert type="error">{scannerError}</AdminAlert>
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!scannerActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={!event || submitting || scannerLoading}
                    className={`${adminClasses.btnPrimary} h-12`}
                  >
                    <Camera size={18} />
                    <span>
                      {scannerLoading ? "Mengaktifkan..." : "Mulai Scan"}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    disabled={submitting}
                    className={`${adminClasses.btnDestructiveSoft} h-12`}
                  >
                    <CameraOff size={18} />
                    <span>Hentikan Kamera</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={switchCamera}
                  disabled={!scannerActive || submitting}
                  className={`${adminClasses.btnSecondary} h-12`}
                >
                  <RotateCw size={17} />
                  <span>Ganti Kamera</span>
                </button>
              </div>
            </div>

            <div className="relative flex items-center gap-3">
              <div className="h-px flex-1 bg-[#3A252D]/12" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3A252D]/45">
                Atau input manual
              </span>
              <div className="h-px flex-1 bg-[#3A252D]/12" />
            </div>

            {/* MANUAL INPUT */}
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="qr-code"
                  className={`${adminClasses.label} flex items-center gap-2`}
                >
                  <Keyboard size={14} className="text-[#C65C7F]" />
                  QR Code / Kode Tiket
                </label>

                <input
                  id="qr-code"
                  type="text"
                  value={qrCode}
                  onChange={(e) => setQrCode(e.target.value)}
                  placeholder="Masukkan kode tiket..."
                  autoComplete="off"
                  disabled={!event || submitting}
                  className={`${adminClasses.input} h-12 font-mono`}
                />
              </div>

              <div>
                <label className={adminClasses.label}>Lokasi Gate</label>
                <div className="flex h-11 w-full items-center gap-3 rounded-xl border border-[#3A252D]/12 bg-[#FDF7F7] px-4 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="font-semibold text-[#3A252D]">
                    Main Gate
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={!event || submitting || !qrCode.trim()}
                className={`${adminClasses.btnAccent} h-12 w-full`}
              >
                {submitting ? (
                  <>
                    <RefreshCw size={17} className="animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <TicketCheck size={18} />
                    <span>Konfirmasi Check-in</span>
                  </>
                )}
              </button>
            </form>
          </section>

          {/* RECENT CHECKINS */}
          <section className={`${adminClasses.card} overflow-hidden`}>
            <div className="border-b border-[#3A252D]/10 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-[#3A252D]">
                Check-in Terbaru
              </h2>
              <p className="mt-0.5 text-xs text-[#3A252D]/55">
                Lima aktivitas check-in terakhir.
              </p>
            </div>

            {recentCheckins.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#3A252D]/55">
                Belum ada riwayat check-in.
              </div>
            ) : (
              <div className="divide-y divide-[#3A252D]/8">
                {recentCheckins.map((item, index) => (
                  <div
                    key={item.checkin_id || index}
                    className="flex flex-col gap-3 p-4 transition hover:bg-[#FAE6E7]/25 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                        <User size={18} />
                      </div>
                      <div>
                        <p className="font-semibold text-[#3A252D]">
                          {item.owner_name || "-"}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#3A252D]/55">
                          {item.ticket_number || "-"}
                        </p>
                      </div>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-sm font-medium text-[#3A252D]">
                        {item.event_name || "-"}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-[#3A252D]/55">
                        {formatDateTime(item.checked_in_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
