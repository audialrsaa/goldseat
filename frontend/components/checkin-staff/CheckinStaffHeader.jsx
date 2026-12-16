"use client";

import AdminHeaderShell from "../admin/AdminHeaderShell";

const PAGE_TITLES = {
  "/checkin-staff/dashboard": "Dashboard",
  "/checkin-staff/scanner": "Ticket Scanner",
  "/checkin-staff/history": "Check-in History",
  "/checkin-staff/notifications": "Notifikasi",
};

export default function CheckinStaffHeader({ onMenuClick }) {
  return (
    <AdminHeaderShell
      onMenuClick={onMenuClick}
      roleLabel="Check-in Staff"
      pageTitles={PAGE_TITLES}
      notificationsHref="/checkin-staff/notifications"
      fallbackInitials="CS"
    />
  );
}
