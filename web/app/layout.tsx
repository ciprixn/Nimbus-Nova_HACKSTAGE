import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Open_Sans, Poppins } from "next/font/google";
import { themeScript } from "@/components/theme-toggle";
import "./globals.css";

// Poppins for headings, Open Sans for text (the "Modern Professional" pairing); Plex Mono only for IDs and codes.
const display = Poppins({ variable: "--ff-display", weight: ["500", "600", "700"], subsets: ["latin", "latin-ext"], display: "swap" });
const sans = Open_Sans({ variable: "--ff-sans", subsets: ["latin", "latin-ext"], display: "swap" });
const mono = IBM_Plex_Mono({ variable: "--ff-mono", weight: ["400", "500"], subsets: ["latin", "latin-ext"], display: "swap" });

export const metadata: Metadata = {
  title: "Regăsit",
  description: "Găsește-ți operele în listele de opere neidentificate ale UCMR-ADA.",
};
export const viewport: Viewport = { themeColor: "#fbf6ee", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro" suppressHydrationWarning className={`${sans.variable} ${mono.variable} ${display.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
