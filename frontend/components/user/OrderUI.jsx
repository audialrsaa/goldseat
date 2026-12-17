// frontend/components/user/OrderUI.jsx
"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

export function rupiah(n) {
  if (n == null || Number.isNaN(Number(n))) return "Rp0";
  return "Rp" + Number(n).toLocaleString("id-ID");
}

export function Card({ children, className = "" }) {
  return (
    <div className={`rounded-2xl border border-[#EFEAEB] bg-white p-5 ${className}`}>
      {children}
    </div>
  );
}

export function Row({ label, value, strong = false, labelClassName = "" }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <span className={strong ? "font-semibold text-[#1F1A1C]" : labelClassName || "text-[#8C8388]"}>
        {label}
      </span>
      <span className={strong ? "font-bold text-[#1F1A1C]" : "text-[#1F1A1C]"}>
        {value}
      </span>
    </div>
  );
}

export function State({ error, loading }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="animate-spin text-[#C2607A]" size={28} />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center">
      <AlertCircle size={28} className="text-rose-500" />
      <p className="mt-3 text-sm font-medium text-rose-600">
        {error || "Terjadi kesalahan."}
      </p>
    </div>
  );
}

export const primaryBtn =
  "flex w-full items-center justify-center rounded-xl bg-[#C2607A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#A94F68] disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryBtn =
  "flex w-full items-center justify-center rounded-xl border border-[#EFEAEB] bg-white px-4 py-3 text-sm font-semibold text-[#1F1A1C] transition hover:border-[#F4BBC9] hover:bg-[#FDF7F9] disabled:cursor-not-allowed disabled:opacity-60";

export function formatCountdown(totalSeconds) {
  if (totalSeconds == null || totalSeconds < 0) return "00:00";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function statusPath(orderId, status) {
  if (status === "paid" || status === "success") {
    return `/user/payment/${orderId}/confirmed`;
  }
  if (
    status === "cancelled" ||
    status === "canceled" ||
    status === "expired" ||
    status === "failed"
  ) {
    return `/user/payment/${orderId}/not-confirmed`;
  }
  return `/user/payment/${orderId}`;
}

export function useCountdown(targetMs) {
  const [seconds, setSeconds] = useState(() => {
    if (targetMs == null) return null;
    return Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  });

  useEffect(() => {
    if (targetMs == null) {
      setSeconds(null);
      return undefined;
    }
    const tick = () => {
      setSeconds(Math.max(0, Math.floor((targetMs - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetMs]);

  return seconds;
}