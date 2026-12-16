"use client";

import AdminHeaderShell from "../admin/AdminHeaderShell";

const PAGE_TITLES = {
  "/event-manager/dashboard": "Dashboard",
  "/event-manager/events": "Events",
  "/event-manager/kategori-event": "Event Categories",
  "/event-manager/artist": "Artists",
  "/event-manager/venues": "Venues",
  "/event-manager/tickets": "Tickets",
  "/event-manager/seats": "Seat Management",
  "/event-manager/vouchers": "Vouchers",
  "/event-manager/notifications": "Notifikasi",
};

export default function EventManagerHeader({ onMenuClick }) {
  return (
    <AdminHeaderShell
      onMenuClick={onMenuClick}
      roleLabel="Event Manager"
      pageTitles={PAGE_TITLES}
      notificationsHref="/event-manager/notifications"
      fallbackInitials="EM"
    />
  );
}
