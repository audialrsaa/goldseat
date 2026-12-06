"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "../../lib/auth-context";
import UserHeader from "./UserHeader";
import UserSidebar from "./UserSidebar";

export default function UserLayout({ children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/login");
    } else if (user.role !== "user") {
      router.replace("/forbidden");
    }
  }, [loading, router, user]);

  if (loading || !user || user.role !== "user") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0e] text-sm text-zinc-500">
        Memuat sesi...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0e] text-zinc-100">
      <UserSidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="min-w-0 flex-1">
        <UserHeader onMenuClick={() => setMobileMenuOpen(true)} />
        {children}
      </div>
    </div>
  );
}
