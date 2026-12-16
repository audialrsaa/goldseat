"use client";

import AdminHeaderShell from "../admin/AdminHeaderShell";

const PAGE_TITLES = {
  "/cashier/dashboard": "Dashboard",
  "/cashier/notifications": "Notifikasi",
};

export default function CashierHeader({ onMenuClick }) {
  return (
    <AdminHeaderShell
      onMenuClick={onMenuClick}
      roleLabel="Cashier"
      pageTitles={PAGE_TITLES}
      notificationsHref="/cashier/notifications"
      fallbackInitials="CS"
    />
  );
}
