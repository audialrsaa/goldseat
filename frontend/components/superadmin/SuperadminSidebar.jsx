"use client";

import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CreditCard,
  Image as ImageIcon,
  LayoutDashboard,
  Radio,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Users,
} from "lucide-react";

import { useAuth } from "../../lib/auth-context";
import AdminSidebarShell from "../admin/AdminSidebarShell";

const MENU_GROUPS = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        icon: LayoutDashboard,
        href: "/superadmin/dashboard",
      },
    ],
  },
  {
    title: "User Management",
    items: [
      {
        label: "Staff & Users",
        icon: Users,
        href: "/superadmin/users",
      },
    ],
  },
  {
    title: "Transactions",
    items: [
      {
        label: "Orders",
        icon: ShoppingCart,
        href: "/superadmin/orders",
      },
      {
        label: "Payments",
        icon: CreditCard,
        href: "/superadmin/payments",
      },
      {
        label: "Refunds",
        icon: RotateCcw,
        href: "/superadmin/refunds",
      },
    ],
  },
  {
    title: "Ticketing",
    items: [
      {
        label: "Ticket Categories",
        icon: Tag,
        href: "/superadmin/ticket-categories",
      },
      {
        label: "Ticket Transfers",
        icon: ArrowLeftRight,
        href: "/superadmin/ticket-transfers",
      },
    ],
  },
  {
    title: "Content & System",
    items: [
      {
        label: "Banners",
        icon: ImageIcon,
        href: "/superadmin/banners",
      },
      {
        label: "Notifikasi",
        icon: Bell,
        href: "/superadmin/notifications",
      },
      {
        label: "Pengaturan Sistem",
        icon: Settings,
        href: "/superadmin/settings",
      },
      {
        label: "Audit Log",
        icon: ShieldCheck,
        href: "/superadmin/audit-log",
      },
      {
        label: "Laporan",
        icon: BarChart3,
        href: "/superadmin/reports",
      },
      {
        label: "Broadcast",
        icon: Radio,
        href: "/superadmin/broadcast",
      },
    ],
  },
];

export default function SuperadminSidebar({ isOpen = false, onClose }) {
  const { user } = useAuth();
  const displayName = user?.full_name || user?.email || "Super Admin";

  return (
    <AdminSidebarShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Navigasi Superadmin"
      consoleLabel="Super Admin"
      roleLabel="Masuk sebagai · Super Admin"
      identityName={displayName}
      groups={MENU_GROUPS}
      exactOnlyPaths={["/superadmin/dashboard"]}
    />
  );
}
