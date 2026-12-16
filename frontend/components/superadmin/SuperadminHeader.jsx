"use client";

import AdminHeaderShell from "../admin/AdminHeaderShell";

const PAGE_TITLES = {
  "/superadmin/dashboard": "Dashboard",
  "/superadmin/users": "Staff & Users",
  "/superadmin/orders": "Orders",
  "/superadmin/payments": "Payments",
  "/superadmin/refunds": "Refunds",
  "/superadmin/banners": "Banners",
  "/superadmin/vouchers": "Vouchers",
  "/superadmin/ticket-categories": "Ticket Categories",
  "/superadmin/ticket-transfers": "Ticket Transfers",
  "/superadmin/notifications": "Notifikasi",
};

export default function SuperadminHeader({ onMenuClick }) {
  return (
    <AdminHeaderShell
      onMenuClick={onMenuClick}
      roleLabel="Super Admin"
      pageTitles={PAGE_TITLES}
      notificationsHref="/superadmin/notifications"
      fallbackInitials="SA"
    />
  );
}
