"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken, type Me } from "@/lib/api";
import { ACCOUNT, t } from "@/lib/ro";

const NAV = [
  { href: "/app", label: "Panou", icon: "M3 12l9-9 9 9M5 10v10h14V10" },
  { href: "/app/verificare", label: "Verificare", icon: "M9 12l2 2 4-4M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
  { href: "/app/surse", label: "Liste", icon: "M7 3h7l5 5v13H7zM14 3v5h5" },
  { href: "/app/catalog", label: "Catalog", icon: "M4 5h16M4 12h16M4 19h16" },
];

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext);

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    api<Me>("/me").then(setMe).catch(() => {
      setToken(null);
      router.replace("/login");
    });
  }, [router]);

  if (!me) return <div className="grid min-h-dvh place-items-center text-sm text-zinc-500">Se încarcă…</div>;

  const active = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));
  const logout = () => {
    setToken(null);
    router.replace("/login");
  };

  return (
    <MeContext.Provider value={me}>
      <div className="min-h-dvh md:pl-60">
        {/* desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-zinc-200 bg-white md:flex">
          <Link href="/app" className="flex items-center gap-2 px-5 py-5 text-lg font-semibold tracking-tight">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-600 text-sm text-white">R</span>
            Regăsit
          </Link>
          <nav className="flex-1 space-y-1 px-3">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${active(n.href) ? "bg-emerald-50 text-emerald-800" : "text-zinc-600 hover:bg-zinc-100"}`}>
                <Icon d={n.icon} />
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="border-t border-zinc-200 p-4 text-sm">
            <div className="font-medium text-zinc-900">{me.account.name}</div>
            <div className="text-zinc-500">{t(ACCOUNT, me.account.type)} · {me.user.name}</div>
            <button onClick={logout} className="mt-2 text-zinc-500 underline-offset-2 hover:underline">Ieșire</button>
          </div>
        </aside>

        {/* mobile top bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/app" className="flex items-center gap-2 font-semibold">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-emerald-600 text-xs text-white">R</span>
            Regăsit
          </Link>
          <button onClick={logout} className="text-sm text-zinc-500">Ieșire</button>
        </header>

        {(me.demo || !me.thresholds_calibrated) && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 md:px-8">
            {me.demo && <span>DATE DEMONSTRATIVE — catalog demo, rezultatele sunt doar ilustrative</span>}
            {!me.thresholds_calibrated && <span>Praguri necalibrate</span>}
          </div>
        )}

        <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 md:px-8 md:pb-10">{children}</main>

        {/* mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active(n.href) ? "text-emerald-700" : "text-zinc-500"}`}>
              <Icon d={n.icon} />
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </MeContext.Provider>
  );
}
