"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api, getAuthor, getToken, setAuthor, setToken, type Me } from "@/lib/api";
import { ACCOUNT, t } from "@/lib/ro";

type Item = { href: string; label: string; icon: string };
const I = {
  home: "M3 12l9-9 9 9M5 10v10h14V10",
  check: "M9 12l2 2 4-4M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  file: "M7 3h7l5 5v13H7zM14 3v5h5",
  list: "M4 5h16M4 12h16M4 19h16",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  people: "M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21a8 8 0 0116 0",
  cog: "M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1l2-1.6-2-3.4-2.4 1a7 7 0 00-1.7-1L14.5 3h-4l-.4 3a7 7 0 00-1.7 1l-2.4-1-2 3.4L6 11a7 7 0 000 2l-2 1.6 2 3.4 2.4-1a7 7 0 001.7 1l.4 3h4l.4-3a7 7 0 001.7-1l2.4 1 2-3.4-2-1.6a7 7 0 00.1-1z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};
const MAIN: Item[] = [
  { href: "/app", label: "Panou", icon: I.home },
  { href: "/app/verificare", label: "Verificare", icon: I.check },
  { href: "/app/revendicari", label: "Dosare", icon: I.folder },
  { href: "/app/surse", label: "Liste", icon: I.file },
];
const REST: Item[] = [
  { href: "/app/catalog", label: "Catalog", icon: I.list },
  { href: "/app/validare", label: "Verificarea datelor", icon: I.shield },
];
export function extraNav(me: Me): Item[] {
  const out = [...REST];
  if (me.home_account?.type === "manager") out.push({ href: "/app/artisti", label: "Autorii mei", icon: I.people });
  if (me.user.role === "admin" || me.user.is_superuser) out.push({ href: "/app/admin", label: "Administrare", icon: I.cog });
  return out;
}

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
  const rest = extraNav(me);
  const isManager = me.home_account?.type === "manager";
  const acting = isManager ? getAuthor() : null;
  const logout = () => {
    setAuthor(null);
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
            {[...MAIN, ...rest].map((n) => (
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

        {isManager && (
          <div className="flex flex-wrap items-center gap-2 border-b border-sky-200 bg-sky-50 px-4 py-2 text-xs font-medium text-sky-900 md:px-8">
            {acting ? <span>Lucrezi pentru autorul <strong>{acting.name}</strong></span> : <span>Niciun autor ales: vezi contul tău de manager</span>}
            <Link href="/app/artisti" className="underline underline-offset-2">Schimbă</Link>
          </div>
        )}

        <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 md:px-8 md:pb-10">{children}</main>

        {/* mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
          {[...MAIN, { href: "/app/mai-mult", label: "Mai mult", icon: I.more }].map((n) => (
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
