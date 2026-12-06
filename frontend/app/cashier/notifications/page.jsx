"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { useAuth } from "../../../lib/auth-context";
import NotificationBell from "../../../components/notifications/NotificationBell";
import NotificationsPageContent from "../../../components/notifications/NotificationsPageContent";

export default function CashierNotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && (!user || user.role !== "cashier")) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0e]">
        <div className="text-sm text-zinc-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0e] text-zinc-100">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-[#0a0a0e]/95 px-6 py-4 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <Link
            href="/cashier/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
          >
            <ArrowLeft size={14} />
            <span>Dashboard</span>
          </Link>
          <div>
            <div className="font-display text-[17px] font-semibold">
              Notifikasi
            </div>
            <div className="font-mono text-[11px] tracking-wide text-zinc-500">
              Cashier / Notifications
            </div>
          </div>
        </div>
        <NotificationBell notificationsHref="/cashier/notifications" />
      </header>
      <NotificationsPageContent />
    </div>
  );
}
