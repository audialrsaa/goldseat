// app/user/layout.jsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "../../lib/auth-context";
import UserNavbar from "../../components/user/UserNavbar";

export default function UserLayout({ children }) {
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
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9FA] text-sm text-[#8C8388]">
        Memuat sesi...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <UserNavbar />
      <div className="mx-auto w-full">{children}</div>
    </div>
  );
}