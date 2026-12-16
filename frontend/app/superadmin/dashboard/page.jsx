"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CalendarRange,
  Download,
  RotateCcw,
  Ticket,
  Wallet,
} from "lucide-react";

import {
  fetchDashboardStats,
  formatNumber,
  formatRupiahShort,
  formatTimeAgo,
} from "@/lib/dashboard-api";
import { useAuth } from "@/lib/auth-context";
import {
  AdminAlert,
  AdminPageHeader,
  adminClasses,
} from "@/components/admin/AdminUI";

const activityDotColor = {
  order: "bg-emerald-500",
  event: "bg-amber-500",
  refund: "bg-rose-500",
  voucher: "bg-[#C65C7F]",
  staff: "bg-[#3A252D]",
};

function StatSkeleton() {
  return (
    <div className={`${adminClasses.card} p-5`}>
      <div className="h-3 w-24 animate-pulse rounded bg-[#FAE6E7]" />
      <div className="mt-3.5 h-8 w-28 animate-pulse rounded-lg bg-[#FAE6E7]" />
      <div className="mt-3 h-3 w-20 animate-pulse rounded bg-[#FAE6E7]/70" />
    </div>
  );
}

function StatCard({
  label,
  value,
  deltaValue,
  deltaLabel,
  deltaSuffix,
  invertColor,
  forceUp,
  icon: Icon,
  featured = false,
}) {
  const isUp = forceUp || deltaValue >= 0;
  const positiveIsGood = !invertColor;
  const isGood = isUp ? positiveIsGood : !positiveIsGood;
  const arrow = isUp ? "▲" : "▼";

  const text = deltaLabel
    ? `▲ ${deltaLabel}`
    : `${arrow} ${Math.abs(deltaValue)}${deltaSuffix ?? ""}`;

  if (featured) {
    return (
      <div className="rounded-2xl border border-[#3A252D] bg-[#3A252D] p-5 text-[#F7EEED] shadow-md shadow-[#3A252D]/15">
        <div className="flex items-start justify-between gap-3">
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#F6A6BB]/85">
            {label}
          </span>
          {Icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F191AC]/15 text-[#F6A6BB]">
              <Icon size={17} />
            </span>
          )}
        </div>

        <div className="font-display mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#F7EEED] tabular-nums sm:text-[26px]">
          {value}
        </div>

        <div
          className={`mt-2.5 flex items-center gap-1 text-xs font-medium ${
            isGood ? "text-emerald-300" : "text-rose-300"
          }`}
        >
          {text}
        </div>
      </div>
    );
  }

  return (
    <div className={`${adminClasses.card} p-5 transition hover:border-[#3A252D]/20`}>
      <div className="flex items-start justify-between gap-3">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#3A252D]/55">
          {label}
        </span>
        {Icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F191AC]/35 bg-[#FAE6E7] text-[#C65C7F]">
            <Icon size={17} />
          </span>
        )}
      </div>

      <div className="font-display mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#3A252D] tabular-nums sm:text-[26px]">
        {value}
      </div>

      <div
        className={`mt-2.5 flex items-center gap-1 text-xs font-semibold ${
          isGood ? "text-emerald-700" : "text-rose-700"
        }`}
      >
        {text}
      </div>
    </div>
  );
}

export default function SuperAdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && (!user || user.role !== "super_admin")) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;

    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("smencore_token") ?? ""
        : "";

    fetchDashboardStats(token)
      .then((data) => {
        setStats(data);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user]);

  const grafik = stats?.grafik_penjualan ?? [];
  const maxTotal = Math.max(1, ...grafik.map((g) => g.total));

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm font-medium text-[#3A252D]/60">
        Memuat dashboard...
      </div>
    );
  }

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Executive overview"
        title="Dashboard"
        description="Ringkasan performa seluruh event, penjualan tiket, dan aktivitas operasional di SMEncore."
        actions={
          <>
            <button type="button" className={adminClasses.btnSecondary}>
              <CalendarRange size={15} />
              <span>30 Hari Terakhir</span>
            </button>
            <button type="button" className={adminClasses.btnPrimary}>
              <Download size={15} />
              <span>Export Ringkasan</span>
            </button>
          </>
        }
      />

      {error && (
        <AdminAlert type="error" title="Gagal memuat data dashboard">
          {error}. Pastikan endpoint GET /api/admin/dashboard sudah aktif dan token super admin valid.
        </AdminAlert>
      )}

      {/* STAT CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading || !stats ? (
          <>
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
          </>
        ) : (
          <>
            <StatCard
              featured
              icon={Wallet}
              label="Total Revenue"
              value={formatRupiahShort(stats.total_revenue.value)}
              deltaValue={stats.total_revenue.growth_percent}
              deltaSuffix="% dari bulan lalu"
            />

            <StatCard
              icon={CalendarCheck2}
              label="Event Aktif"
              value={formatNumber(stats.event_aktif.value)}
              deltaLabel={`${stats.event_aktif.new_this_period} event baru`}
              deltaValue={stats.event_aktif.new_this_period}
              forceUp
            />

            <StatCard
              icon={Ticket}
              label="Tiket Terjual"
              value={formatNumber(stats.tiket_terjual.value)}
              deltaValue={stats.tiket_terjual.growth_percent}
              deltaSuffix="%"
            />

            <StatCard
              icon={RotateCcw}
              label="Refund Diproses"
              value={formatRupiahShort(stats.refund_diproses.value)}
              deltaValue={stats.refund_diproses.growth_percent}
              deltaSuffix="%"
              invertColor
            />
          </>
        )}
      </section>

      {/* ANALYTICS & ACTIVITY */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.55fr_1fr]">
        {/* GRAFIK PENJUALAN */}
        <div className={`${adminClasses.card} p-6`}>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#3A252D]/8 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[#3A252D]">
                Grafik Penjualan
              </h2>
              <p className="mt-0.5 text-xs text-[#3A252D]/55">
                Volume transaksi harian dalam 7 hari terakhir
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs text-[#3A252D]/60">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F191AC]" />
                Puncak
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#3A252D]" />
                Harian
              </span>
            </div>
          </div>

          {grafik.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-[#3A252D]/15 bg-[#FDF7F7] text-sm text-[#3A252D]/55">
              {loading ? "Memuat grafik..." : "Belum ada data penjualan"}
            </div>
          ) : (
            <div className="flex h-56 items-end justify-between gap-2.5 pt-4 sm:gap-4">
              {grafik.map((point) => {
                const isPeak = point.total === maxTotal && maxTotal > 0;
                const heightPct = Math.max(8, (point.total / maxTotal) * 100);

                return (
                  <div
                    key={point.date}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-2.5"
                  >
                    <span className="font-mono text-[10px] font-medium text-[#3A252D]/55 opacity-0 transition group-hover:opacity-100">
                      {formatRupiahShort(point.total)}
                    </span>

                    <div
                      className={`w-full max-w-[44px] rounded-t-xl rounded-b-sm transition-all duration-300 ${
                        isPeak
                          ? "bg-[#F191AC] shadow-sm shadow-[#F191AC]/40"
                          : "bg-[#3A252D] group-hover:bg-[#C65C7F]"
                      }`}
                      style={{ height: `${heightPct}%` }}
                      title={`${point.label}: ${formatRupiahShort(point.total)}`}
                    />

                    <span className="font-mono text-[11px] font-medium text-[#3A252D]/60">
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* AKTIVITAS TERBARU */}
        <div className={`${adminClasses.card} p-6`}>
          <div className="mb-4 border-b border-[#3A252D]/8 pb-4">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[#3A252D]">
              Aktivitas Terbaru
            </h2>
            <p className="mt-0.5 text-xs text-[#3A252D]/55">
              Log peristiwa operasional terkini
            </p>
          </div>

          <div className="flex flex-col">
            {loading ? (
              <div className="space-y-3 py-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-xl bg-[#FAE6E7]/60" />
                ))}
              </div>
            ) : stats && stats.aktivitas_terbaru.length > 0 ? (
              stats.aktivitas_terbaru.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 border-b border-[#3A252D]/8 py-3 text-[13px] last:border-none"
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      activityDotColor[item.type] ?? "bg-emerald-500"
                    }`}
                  />

                  <span className="flex-1 leading-relaxed text-[#3A252D]/85">
                    {item.message}
                  </span>

                  <span className="shrink-0 font-mono text-[11px] text-[#3A252D]/45">
                    {formatTimeAgo(item.timestamp)}
                  </span>
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-sm text-[#3A252D]/55">
                Belum ada aktivitas terbaru
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
