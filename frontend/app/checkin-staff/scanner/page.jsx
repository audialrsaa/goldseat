
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ScanLine,
  ArrowLeft,
  TicketCheck,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  CalendarDays,
  User,
  Camera,
  CameraOff,
  Keyboard,
  RotateCw,
} from "lucide-react";

import {
  fetchOngoingEvents,
  fetchCheckinHistory,
  submitTicketCheckin,
} from "../../../lib/checkin-api";

import {
  getSelectedCheckinEvent,
  clearSelectedCheckinEvent,
  saveSelectedCheckinEvent,
} from "../../../lib/checkin-session";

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

  const processCheckin = useCallback(async (code, { source = "manual" } = {}) => {
    const cleanCode = String(code || "").trim();

    if (!cleanCode || !event) {
      return;
    }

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
        const history = await fetchCheckinHistory({
          page: 1,
          perPage: 5,
        });
        setRecentCheckins(history.data || []);
      } catch (historyError) {
        console.error("Check-in tersimpan, tetapi riwayat gagal dimuat:", historyError);
        setError("Check-in berhasil, tetapi riwayat terbaru gagal dimuat. Silakan refresh.");
      }
    } catch (err) {
      setError(err.message || "Check-in gagal.");
    } finally {
      setSubmitting(false);
      scanLockRef.current = false;
    }
  }, [event, stopCamera]);

  async function handleManualSubmit(e) {
    e.preventDefault();
    await processCheckin(qrCode);
  }

  const startCamera = useCallback(async () => {
    if (!event) {
      setScannerError("Pilih event terlebih dahulu.");
      return;
    }

    if (submitting || scannerLoading || scannerActive) {
      return;
    }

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

            return {
              width: size,
              height: size,
            };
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
          if (scanner.isScanning) {
            await scanner.stop();
          }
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
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">

        {/* HEADER */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Link
              href="/checkin-staff/dashboard"
              className="mb-3 inline-flex items-center gap-2 text-sm text-violet-400 hover:text-violet-300"
            >
              <ArrowLeft size={16} />
              Kembali ke Dashboard
            </Link>

            <h1 className="flex items-center gap-3 text-3xl font-bold">
              <ScanLine className="text-violet-400" />
              Ticket Scanner
            </h1>

            <p className="mt-2 text-sm text-zinc-400">
              Scan QR Code tiket menggunakan kamera atau input manual.
            </p>
          </div>

          <button
            onClick={loadScannerData}
            disabled={loading || submitting || scannerLoading || scannerActive}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-zinc-900 px-4 py-3 text-sm hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-zinc-900 p-12 text-center text-zinc-400">
            Memuat scanner...
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-7">

              {/* EVENT */}
              <div className="mb-6 flex items-center gap-3">
                <div className="rounded-xl bg-violet-500/10 p-3 text-violet-400">
                  <CalendarDays size={22} />
                </div>

                <div>
                  <h2 className="font-semibold">Event Check-in</h2>
                  <p className="text-sm text-zinc-400">
                    Pilih event yang sedang berlangsung.
                  </p>
                </div>
              </div>

              <select
                value={event?.id || ""}
                onChange={(e) => handleEventChange(e.target.value)}
                disabled={submitting || scannerActive || scannerLoading}
                className="mb-6 w-full rounded-xl border border-white/10 bg-zinc-950 px-4 py-3 text-sm outline-none focus:border-violet-500"
              >
                <option value="">Pilih event</option>

                {ongoingEvents.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>

              {event && (
                <div className="mb-6 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-violet-400">
                    Event terpilih
                  </p>

                  <h3 className="mt-2 text-lg font-semibold">
                    {event.title}
                  </h3>

                  <p className="mt-2 text-sm text-zinc-400">
                    {event.event_date
                      ? new Date(event.event_date).toLocaleDateString(
                          "id-ID",
                          { dateStyle: "long" }
                        )
                      : "-"}
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    {String(event.start_time || "").slice(0, 5)}
                    {" - "}
                    {String(event.end_time || "").slice(0, 5)}
                  </p>
                </div>
              )}

              {/* ERROR */}
              {error && (
                <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
                  <AlertCircle size={19} className="mt-0.5 shrink-0" />
                  <p>{error}</p>
                </div>
              )}

              {/* RESULT */}
              {result && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-5"
                >
                  <div className="flex items-center gap-3 text-emerald-400">
                    <CheckCircle2 size={24} />
                    <h3 className="font-semibold">
                      Check-in berhasil disimpan
                    </h3>
                  </div>

                  <div className="mt-4 space-y-2 text-sm text-zinc-300">
                    <p>
                      Pemilik tiket:{" "}
                      <strong className="text-white">
                        {ticket?.owner_name ||
                          ticket?.user?.name ||
                          ticket?.name ||
                          "-"}
                      </strong>
                    </p>

                    <p>
                      Nomor tiket:{" "}
                      <strong className="text-white">
                        {ticket?.ticket_number || ticket?.code || "-"}
                      </strong>
                    </p>

                    <p>
                      Gate: <strong className="text-white">Main Gate</strong>
                    </p>

                    <p>
                      Waktu check-in:{" "}
                      <strong className="text-white">
                        {formatDateTime(checkin?.checked_in_at)}
                      </strong>
                    </p>
                  </div>

                  <p className="mt-4 text-xs text-emerald-300">
                    Tiket sudah tercatat di riwayat. Scanner kembali siap dalam beberapa detik.
                  </p>
                </div>
              )}

              {/* CAMERA SCANNER */}
              <div className="mb-6">
                <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="flex items-center gap-2 font-semibold">
                      <Camera size={19} className="text-violet-400" />
                      Scan dengan Kamera
                    </h3>

                    <p className="mt-1 text-xs text-zinc-500">
                      Arahkan kamera ke QR Code pada tiket.
                    </p>
                  </div>

                  {scannerActive && (
                    <span className="inline-flex items-center gap-2 text-xs text-emerald-400">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                      Kamera aktif
                    </span>
                  )}
                </div>

                {/* CAMERA BOX - SMALL */}
                <div className="flex justify-center rounded-2xl border border-white/10 bg-black p-3 sm:p-5">
                  <div className="relative w-full max-w-[320px] overflow-hidden rounded-xl bg-zinc-950">
                    <div
                      id="goldseat-qr-reader"
                      ref={scannerRef}
                      className="aspect-square w-full overflow-hidden"
                    />

                    {!scannerActive && !scannerLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                        <div className="mb-3 rounded-xl bg-violet-500/10 p-4 text-violet-400">
                          <Camera size={30} />
                        </div>

                        <h4 className="text-sm font-semibold">
                          Kamera belum aktif
                        </h4>

                        <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                          Tekan tombol mulai scan untuk mengaktifkan kamera.
                        </p>
                      </div>
                    )}

                    {scannerLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950 text-xs text-zinc-400">
                        <RefreshCw
                          className="animate-spin text-violet-400"
                          size={25}
                        />
                        Mengaktifkan kamera...
                      </div>
                    )}
                  </div>
                </div>

                {scannerError && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    {scannerError}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {!scannerActive ? (
                    <button
                      type="button"
                      onClick={startCamera}
                      disabled={!event || submitting || scannerLoading}
                      className="flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-4 font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
                    >
                      <Camera size={19} />
                      {scannerLoading ? "Mengaktifkan..." : "Mulai Scan"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCamera}
                      disabled={submitting}
                      className="flex items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-5 py-4 font-semibold text-red-300 transition hover:bg-red-500/20"
                    >
                      <CameraOff size={19} />
                      Hentikan Kamera
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={switchCamera}
                    disabled={!scannerActive || submitting}
                    className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-zinc-800 px-5 py-4 font-semibold transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <RotateCw size={18} />
                    Ganti Kamera
                  </button>
                </div>
              </div>

              <div className="relative mb-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                  Atau input manual
                </span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              {/* MANUAL INPUT */}
              <form onSubmit={handleManualSubmit}>
                <label
                  htmlFor="qr-code"
                  className="mb-2 flex items-center gap-2 text-sm font-medium text-zinc-300"
                >
                  <Keyboard size={17} />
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
                  className="mb-5 w-full rounded-xl border border-white/10 bg-zinc-950 px-4 py-4 text-sm outline-none transition focus:border-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                />

                <div className="mb-6">
                  <label className="mb-2 block text-sm font-medium text-zinc-300">
                    Lokasi Gate
                  </label>

                  <div className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-zinc-950 px-4 py-3 text-sm text-zinc-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="font-medium text-white">
                      Main Gate
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!event || submitting || !qrCode.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-4 font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={18} className="animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      <TicketCheck size={19} />
                      Konfirmasi Check-in
                    </>
                  )}
                </button>
              </form>
            </section>

            {/* RECENT CHECKINS */}
            <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
              <div className="border-b border-white/10 p-5">
                <h2 className="font-semibold">Check-in Terbaru</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Lima aktivitas check-in terakhir.
                </p>
              </div>

              {recentCheckins.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-500">
                  Belum ada riwayat check-in.
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {recentCheckins.map((item, index) => (
                    <div
                      key={item.checkin_id || index}
                      className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-emerald-500/10 p-3 text-emerald-400">
                          <User size={19} />
                        </div>

                        <div>
                          <p className="font-medium">
                            {item.owner_name || "-"}
                          </p>

                          <p className="mt-1 text-xs text-zinc-500">
                            {item.ticket_number || "-"}
                          </p>
                        </div>
                      </div>

                      <div className="sm:text-right">
                        <p className="text-sm text-zinc-300">
                          {item.event_name || "-"}
                        </p>

                        <p className="mt-1 text-xs text-zinc-500">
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
      </div>
    </main>
  );
}
