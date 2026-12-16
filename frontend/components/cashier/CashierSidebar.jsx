"use client";

import {
  Bell,
  CreditCard,
  LayoutDashboard,
  Receipt,
  Settings,
} from "lucide-react";

import { useAuth } from "../../lib/auth-context";
import AdminSidebarShell from "../admin/AdminSidebarShell";

const MENU_GROUPS = [
  {
    title: "Counter Operations",
    items: [
      {
        key: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        href: "/cashier/dashboard",
      },
      {
        key: "transactions",
        label: "Transactions",
        icon: CreditCard,
      },
      {
        key: "receipts",
        label: "Receipts",
        icon: Receipt,
      },
      {
        key: "settings",
        label: "Settings",
        icon: Settings,
      },
    ],
  },
  {
    title: "Updates",
    items: [
      {
        key: "notifications",
        label: "Notifikasi",
        icon: Bell,
        href: "/cashier/notifications",
      },
    ],
  },
];

export default function CashierSidebar({ isOpen = false, onClose }) {
  const { user } = useAuth();
  const displayName = user?.full_name || user?.email || "Cashier";

  return (
    <AdminSidebarShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Navigasi Cashier"
      consoleLabel="Cashier Desk"
      roleLabel="Masuk sebagai · Cashier"
      identityName={displayName}
      groups={MENU_GROUPS}
      exactOnlyPaths={["/cashier/dashboard"]}
    />
  );
}
