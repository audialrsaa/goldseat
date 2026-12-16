"use client";

import { useState } from "react";

import { ADMIN_FONT_VARIABLES } from "../admin/adminFonts";
import EventManagerHeader from "./EventManagerHeader";
import EventManagerSidebar from "./EventManagerSidebar";

export default function EventManagerLayout({ children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div
      className={`${ADMIN_FONT_VARIABLES} admin-shell flex min-h-screen bg-[#F7EEED] text-[#3A252D] antialiased`}
    >
      <EventManagerSidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <EventManagerHeader onMenuClick={() => setMobileMenuOpen(true)} />
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
