import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Regăsit" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro">
      <body className="bg-gray-50 text-gray-900">
        <header className="border-b bg-white px-6 py-3 flex items-center justify-between">
          <a href="/" className="font-semibold">Regăsit</a>
          <span className="text-xs text-gray-500">Nimic nu se depune automat</span>
        </header>
        <main className="mx-auto max-w-5xl p-6">{children}</main>
      </body>
    </html>
  );
}
