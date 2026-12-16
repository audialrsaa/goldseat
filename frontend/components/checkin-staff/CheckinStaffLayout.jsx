"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "../../lib/auth-context";
import { ADMIN_FONT_VARIABLES } from "../admin/adminFonts";
import CheckinStaffHeader from "./CheckinStaffHeader";
import CheckinStaffSidebar from "./CheckinStaffSidebar";

export default function CheckinStaffLayout({ children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/login");
    } else if (user.role !== "checkin_staff") {
      router.replace("/forbidden");
    }
  }, [loading, router, user]);

  if (loading || !user || user.role !== "checkin_staff") {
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
      <CheckinStaffSidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <CheckinStaffHeader onMenuClick={() => setMobileMenuOpen(true)} />
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
