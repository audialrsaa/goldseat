"use client";

import {
  Bell,
  ClipboardList,
  LayoutDashboard,
  ScanLine,
} from "lucide-react";

import { useAuth } from "../../lib/auth-context";
import AdminSidebarShell from "../admin/AdminSidebarShell";

const MENU_GROUPS = [
  {
    title: "Gate Operations",
    items: [
      {
        label: "Dashboard",
        icon: LayoutDashboard,
        href: "/checkin-staff/dashboard",
      },
      {
        label: "Ticket Scanner",
        icon: ScanLine,
        href: "/checkin-staff/scanner",
      },
      {
        label: "Check-in History",
        icon: ClipboardList,
        href: "/checkin-staff/history",
      },
    ],
  },
  {
    title: "Updates",
    items: [
      {
        label: "Notifikasi",
        icon: Bell,
        href: "/checkin-staff/notifications",
      },
    ],
  },
];

export default function CheckinStaffSidebar({ isOpen = false, onClose }) {
  const { user } = useAuth();
  const displayName = user?.full_name || user?.email || "Check-in Staff";

  return (
    <AdminSidebarShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Navigasi Check-in Staff"
      consoleLabel="Check-in Gate"
      roleLabel="Masuk sebagai · Check-in Staff"
      identityName={displayName}
      groups={MENU_GROUPS}
      exactOnlyPaths={["/checkin-staff/dashboard"]}
    />
  );
}
