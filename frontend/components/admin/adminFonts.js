import { Fraunces, Plus_Jakarta_Sans, Unbounded } from "next/font/google";

export const adminDisplayFont = Unbounded({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-admin-display",
});

export const adminAccentFont = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["italic"],
  variable: "--font-admin-accent",
});

export const adminBodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-admin-body",
});

export const ADMIN_FONT_VARIABLES = `${adminDisplayFont.variable} ${adminAccentFont.variable} ${adminBodyFont.variable}`;
