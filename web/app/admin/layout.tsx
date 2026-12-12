import type { Metadata } from "next";
import "./console.css";

export const metadata: Metadata = {
  title: "Administrare · Repertus",
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="console">{children}</div>;
}
