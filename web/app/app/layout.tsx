"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { ArrowUpRight, CircleUserRound, LogOut, Menu, X } from "lucide-react";
import { LegalLinks } from "@/components/legal";
import { PaletteToggle, ThemeToggle } from "@/components/theme-toggle";
import { Brand } from "@/components/ui";
import {
  api,
  getAuthor,
  getToken,
  setAuthor,
  setToken,
  type Me,
} from "@/lib/api";
import { ACCOUNT, t } from "@/lib/ro";

type Item = { href: string; label: string; icon: string };
const I = {
  home: "M3 11.5l9-8 9 8M5.5 10v10h13V10",
  check: "M8.5 12.5l2.5 2.5 4.5-5M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  folder:
    "M3 7.5A1.5 1.5 0 014.5 6H9l2 2h8.5A1.5 1.5 0 0121 9.5v8a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 17.5z",
  file: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  list: "M4 6h16M4 12h16M4 18h10",
  shield: "M12 3l7.5 3v5.5c0 4.6-3.2 7.9-7.5 9.5-4.3-1.6-7.5-4.9-7.5-9.5V6z",
  people: "M15.5 9a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0zM5 20a7 7 0 0114 0",
  cog: "M10.3 3.6h3.4l.5 2.3 1.6.9 2.2-.7 1.7 3-1.7 1.6v1.800l1.700 1.600-1.700 3-2.200-.700-1.600.900-.500 2.300h-3.400l-.500-2.300-1.600-.900-2.200.700-1.700-3 1.700-1.600v-1.800L4.300 9.100l1.700-3 2.200.7 1.600-.9zM12 14.800a2.800 2.800 0 100-5.600 2.800 2.800 0 000 5.600z",
  more: "M5.5 12h.01M12 12h.01M18.5 12h.01",
};
const MAIN: Item[] = [
  { href: "/app", label: "Acasă", icon: I.home },
  { href: "/app/verificare", label: "Potriviri", icon: I.check },
  { href: "/app/revendicari", label: "Dosare", icon: I.folder },
  { href: "/app/surse", label: "Liste", icon: I.file },
];
const REST: Item[] = [
  { href: "/app/catalog", label: "Catalog", icon: I.list },
  { href: "/app/validare", label: "Validare", icon: I.shield },
];
export function extraNav(me: Me): Item[] {
  const out = [...REST];
  if (me.home_account?.type === "manager")
    out.push({ href: "/app/artisti", label: "Autorii mei", icon: I.people });
  if (me.user.role === "admin" && !me.user.is_superuser)
    out.push({ href: "/app/echipa", label: "Echipă și setări", icon: I.cog });
  return out;
}

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext);

function Icon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    api<Me>("/me")
      .then(setMe)
      .catch(() => {
        setToken(null);
        router.replace("/login");
      });
  }, [router]);

  if (!me)
    return (
      <div
        role="status"
        className="grid min-h-dvh place-items-center text-sm text-zinc-500"
      >
        Se încarcă…
      </div>
    );

  const active = (href: string) =>
    href === "/app" ? pathname === "/app" : pathname.startsWith(href);
  const rest = extraNav(me);
  const isManager = me.home_account?.type === "manager";
  const acting = isManager ? getAuthor() : null;
  const logout = () => {
    void api("/auth/logout", { method: "POST" }).catch(() => undefined);
    setAuthor(null);
    setToken(null);
    router.replace("/login");
  };
  const moreActive =
    rest.some((n) => active(n.href)) || pathname.startsWith("/app/mai-mult");

  return (
    <MeContext.Provider value={me}>
      <a
        href="#continut"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-on-primary"
      >
        Sari la conținut
      </a>
      <div className="workspace">
        <header className="work-top">
          <Link href="/app">
            <Brand size={30} />
          </Link>
          <nav aria-label="Spațiu de lucru">
            {[...MAIN, ...REST].map((n) => (
              <Link
                aria-current={active(n.href) ? "page" : undefined}
                key={n.href}
                href={n.href}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="relative">
            <button
              className="work-user"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <span>{me.user.name.slice(0, 1)}</span>
              <b>{me.user.name}</b>
              {menu ? <X size={17} /> : <Menu size={17} />}
            </button>
            {menu && (
              <>
                <button
                  className="work-underlay"
                  aria-label="Închide"
                  onClick={() => setMenu(false)}
                />
                <div
                  className="work-menu"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setMenu(false);
                  }}
                >
                  <strong>{me.account.name}</strong>
                  <p>
                    {t(ACCOUNT, me.account.type)} · {me.user.email}
                  </p>
                  <Link onClick={() => setMenu(false)} href="/app/cont">
                    <CircleUserRound size={18} />
                    Cont și suport
                  </Link>
                  {rest.map((n) => (
                    <Link
                      onClick={() => setMenu(false)}
                      key={n.href}
                      href={n.href}
                    >
                      <Icon d={n.icon} />
                      {n.label}
                    </Link>
                  ))}
                  <Link href="/">
                    <ArrowUpRight size={18} />
                    Pagina publică
                  </Link>
                  <div className="flex items-center justify-between">
                    <button
                      className="inline-flex items-center gap-2"
                      onClick={logout}
                    >
                      <LogOut size={17} />
                      Ieși din cont
                    </button>
                    <div className="flex">
                      <PaletteToggle />
                      <ThemeToggle />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </header>
        {(me.demo || !me.thresholds_calibrated || isManager) && (
          <div className="work-note">
            {me.demo && (
              <span className="text-amber-900">
                <strong className="font-semibold">Date demonstrative</strong>
              </span>
            )}
            {!me.thresholds_calibrated && (
              <span className="text-amber-900">Praguri necalibrate</span>
            )}
            {isManager && (
              <span className="text-sky-800">
                {acting ? (
                  <>Lucrezi pentru {acting.name}</>
                ) : (
                  "Niciun autor ales"
                )}{" "}
                ·{" "}
                <Link
                  href="/app/artisti"
                  className="underline underline-offset-4"
                >
                  schimbă
                </Link>
              </span>
            )}
          </div>
        )}

        <main id="continut" className="work-main">
          {children}
        </main>
        <footer className="work-footer">
          <LegalLinks />
          <Link href="/app/cont">Cont și suport ↗</Link>
        </footer>

        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-zinc-200 bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {[
            ...MAIN,
            { href: "/app/mai-mult", label: "Mai mult", icon: I.more },
          ].map((n) => {
            const on = n.href === "/app/mai-mult" ? moreActive : active(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium ${on ? "text-zinc-900" : "text-zinc-500"}`}
              >
                {on && (
                  <span
                    aria-hidden
                    className="absolute inset-x-5 top-0 h-0.5 bg-primary"
                  />
                )}
                <Icon d={n.icon} />
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </MeContext.Provider>
  );
}
