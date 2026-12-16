"use client";

import {
  Armchair,
  Bell,
  CalendarDays,
  LayoutDashboard,
  MapPin,
  Music2,
  Percent,
  Tag,
  Ticket,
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
        href: "/event-manager/dashboard",
      },
    ],
  },
  {
    title: "Event Management",
    items: [
      {
        label: "Events",
        icon: CalendarDays,
        href: "/event-manager/events",
      },
      {
        label: "Event Categories",
        icon: Tag,
        href: "/event-manager/kategori-event",
      },
      {
        label: "Artists",
        icon: Music2,
        href: "/event-manager/artist",
      },
      {
        label: "Venues",
        icon: MapPin,
        href: "/event-manager/venues",
      },
    ],
  },
  {
    title: "Ticketing & Promo",
    items: [
      {
        label: "Tickets",
        icon: Ticket,
        href: "/event-manager/tickets",
      },
      {
        label: "Seat Management",
        icon: Armchair,
        href: "/event-manager/seats",
      },
      {
        label: "Vouchers",
        icon: Percent,
        href: "/event-manager/vouchers",
      },
    ],
  },
  {
    title: "Updates",
    items: [
      {
        label: "Notifikasi",
        icon: Bell,
        href: "/event-manager/notifications",
      },
    ],
  },
];

export default function EventManagerSidebar({ isOpen = false, onClose }) {
  const { user } = useAuth();
  const displayName = user?.full_name || user?.email || "Event Manager";

  return (
    <AdminSidebarShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Navigasi Event Manager"
      consoleLabel="Event Manager"
      roleLabel="Masuk sebagai · Event Manager"
      identityName={displayName}
      groups={MENU_GROUPS}
      exactOnlyPaths={["/event-manager/dashboard"]}
    />
  );
}
