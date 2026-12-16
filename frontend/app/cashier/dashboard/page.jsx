"use client";

import Link from "next/link";
import { Bell, Clock3, CreditCard, Receipt, Wallet } from "lucide-react";

import { useAuth } from "../../../lib/auth-context";
import {
  AdminPageHeader,
  AdminStatCard,
  adminClasses,
} from "@/components/admin/AdminUI";

export default function CashierDashboardPage() {
  const { user } = useAuth();

  return (
    <main className={adminClasses.page}>
      <AdminPageHeader
        eyebrow="Counter Operations"
        title="Cashier Dashboard"
        description={`Selamat bertugas, ${
          user?.full_name || user?.email || "Cashier"
        }. Kelola penjualan tiket dan transaksi offline di loket.`}
        actions={
          <Link href="/cashier/notifications" className={adminClasses.btnSecondary}>
            <Bell size={15} />
            <span>Lihat Notifikasi</span>
          </Link>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard
          label="Today's Sales"
          value="—"
          sub="Penjualan tiket loket hari ini"
          icon={Wallet}
          tone="dark"
        />
        <AdminStatCard
          label="Total Transactions"
          value="—"
          sub="Transaksi selesai tercatat"
          icon={Receipt}
          tone="rose"
        />
        <AdminStatCard
          label="Pending Payments"
          value="—"
          sub="Menunggu konfirmasi pembayaran"
          icon={Clock3}
          tone="warning"
        />
      </section>

      <section className={`${adminClasses.tintedCard} p-6`}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3A252D] text-[#F191AC]">
              <CreditCard size={20} />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#3A252D]">
                Meja Kasir SMEncore
              </h2>
              <p className="mt-1 text-sm text-[#3A252D]/65">
                Panel kasir siap digunakan untuk memantau aktivitas loket dan notifikasi transaksi terbaru.
              </p>
            </div>
          </div>

          <Link href="/cashier/notifications" className={adminClasses.btnPrimary}>
            Buka Pusat Notifikasi
          </Link>
        </div>
      </section>
    </main>
  );
}
