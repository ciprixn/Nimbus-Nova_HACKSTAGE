import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import { themeScript } from "@/components/theme-toggle";
import "./globals.css";

// Newsreader for headings (optical sizes, real italics), IBM Plex for text and tabular data.
const sans = IBM_Plex_Sans({ variable: "--ff-sans", subsets: ["latin", "latin-ext"], display: "swap" });
const serif = Newsreader({ variable: "--ff-serif", style: ["normal", "italic"], axes: ["opsz"], subsets: ["latin", "latin-ext"], display: "swap" });
const mono = IBM_Plex_Mono({ variable: "--ff-mono", weight: ["400", "500", "600"], subsets: ["latin", "latin-ext"], display: "swap" });

export const metadata: Metadata = {
  title: "Regăsit",
  description: "Găsește-ți operele în listele de opere neidentificate ale UCMR-ADA.",
};
export const viewport: Viewport = { themeColor: "#f5f3ee", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro" suppressHydrationWarning className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
