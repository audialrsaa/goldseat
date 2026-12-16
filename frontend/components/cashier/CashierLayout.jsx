"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "../../lib/auth-context";
import { ADMIN_FONT_VARIABLES } from "../admin/adminFonts";
import CashierHeader from "./CashierHeader";
import CashierSidebar from "./CashierSidebar";

export default function CashierLayout({ children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || user.role !== "cashier")) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading || !user || user.role !== "cashier") {
    return (
      <div
        className={`${ADMIN_FONT_VARIABLES} admin-shell flex min-h-screen items-center justify-center bg-[#F7EEED] text-sm font-medium text-[#3A252D]/60`}
      >
        Memuat sesi...
      </div>
    );
  }

  return (
    <div
      className={`${ADMIN_FONT_VARIABLES} admin-shell flex min-h-screen bg-[#F7EEED] text-[#3A252D] antialiased`}
    >
      <CashierSidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <CashierHeader onMenuClick={() => setMobileMenuOpen(true)} />
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
