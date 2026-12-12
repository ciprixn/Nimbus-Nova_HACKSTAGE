"use client";
import { Equalizer } from "@/components/kinetic";
import {
  useState,
  useEffect,
  useCallback,
  useRef,
  Suspense,
  type ReactNode,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  ChartColumn,
  ChevronRight,
  ClipboardCheck,
  Disc3,
  FileCheck2,
  Files,
  FolderCheck,
  Headphones,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
  ScrollText,
} from "lucide-react";
import {
  call,
  base,
  key,
  sections,
  groups,
  number,
  money,
  date,
  type Section,
  type Summary,
} from "./data";
import Records from "./records";

const icons = {
  overview: LayoutDashboard,
  users: Users,
  accounts: Building2,
  sessions: Monitor,
  tickets: Headphones,
  ledger: Wallet,
  works: Disc3,
  sources: Files,
  runs: ChartColumn,
  matches: SlidersHorizontal,
  claims: FolderCheck,
  confirmations: FileCheck2,
  decisions: ClipboardCheck,
  operations: History,
  requests: ScrollText,
  system: Server,
};
function Mark() {
  return (
    <div className="mark">
      <Equalizer count={8} />
      Repertus <small>Admin</small>
    </div>
  );
}

function Login({ start }: { start: () => void }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="gate">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const res = await call<{
              token: string;
              user: { is_superuser: boolean };
            }>(
              "/auth/login",
              "POST",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (!res.user.is_superuser) {
              sessionStorage.setItem(key, res.token);
              try {
                await call("/auth/logout", "POST");
              } finally {
                sessionStorage.removeItem(key);
              }
              throw Error("Acest cont nu are acces la consolă.");
            }
            sessionStorage.setItem(key, res.token);
            start();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Mark />
        <h1>Administrare</h1>
        <p>
          Acces exclusiv pentru echipa platformei. Sesiunea este separată de
          contul de utilizator.
        </p>
        <label>
          E-mail
          <input type="email" autoComplete="username" name="email" required />
        </label>
        <label>
          Parolă
          <input
            type="password"
            autoComplete="current-password"
            name="password"
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="solid">
          {busy ? "Se verifică…" : "Intră în consolă"}
          <ShieldCheck size={18} />
        </button>
        <Link href="/login">Autentificare utilizator ↗</Link>
      </form>
    </main>
  );
}

function Chart({
  data,
  finance = false,
}: {
  data: Summary;
  finance?: boolean;
}) {
  const [metric, setMetric] = useState(finance ? "net" : "users"),
    [days, setDays] = useState(14);
  const rows = data.daily.slice(-days),
    values = rows.map((d) => Number(d[metric]));
  const hi = Math.max(1, ...values),
    lo = Math.min(0, ...values),
    span = hi - lo;
  const fmt = finance ? money : number;
  return (
    <section className="panel graph">
      <div className="line">
        <h2>{finance ? "Încasări nete" : "Activitate"}</h2>
        <select
          aria-label="Perioada"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              {n} zile
            </option>
          ))}
        </select>
      </div>
      {!finance && (
        <div className="switch">
          {Object.entries({
            users: "Utilizatori noi",
            sources: "Liste",
            runs: "Rulări",
            decisions: "Decizii",
          }).map(([m, t]) => (
            <button
              aria-pressed={metric === m}
              key={m}
              onClick={() => setMetric(m)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <strong className="big">{fmt(values.reduce((a, b) => a + b, 0))}</strong>
      <div className="bars" key={metric + days}>
        {rows.map((d, i) => (
          <div
            key={d.day}
            tabIndex={0}
            aria-label={d.day + " · " + fmt(values[i])}
          >
            <span
              style={{
                animationDelay: i * 13 + "ms",
                transformOrigin: values[i] < 0 ? "top" : "bottom",
                bottom: (100 * (Math.min(0, values[i]) - lo)) / span + "%",
                height: (Math.abs(values[i]) * 100) / span + "%",
                background: values[i] < 0 ? "var(--danger)" : undefined,
              }}
            />
            <i style={{ bottom: (-lo * 100) / span + "%" }} />
            <b>
              {d.day.slice(5)} · {fmt(values[i])}
            </b>
          </div>
        ))}
      </div>
      <div className="line muted">
        <small>{rows[0].day}</small>
        <small>Zile UTC</small>
        <small>{rows.at(-1)?.day}</small>
      </div>
    </section>
  );
}
export function Financial({ data }: { data: Summary }) {
  const s = data.stats;
  return (
    <>
      <div className="split">
        <Chart data={data} finance />
        <section className="panel">
          <h2>Registru integral</h2>
          {[
            ["Încasări", s.gross],
            ["Rambursări", s.refunds],
            ["Net", s.gross - s.refunds],
          ].map(([l, n]) => (
            <div key={l} className="fact">
              {l}
              <strong>{money(Number(n))}</strong>
            </div>
          ))}
          <p>
            Registru manual al platformei. Nu procesează plăți și nu estimează
            drepturi de autor.
          </p>
        </section>
      </div>
    </>
  );
}
function Overview({
  data,
  go,
}: {
  data: Summary;
  go: (s: Section, params?: string) => void;
}) {
  const s = data.stats;
  return (
    <>
      <div className="split">
        <Chart data={data} />
        <section className="panel">
          <h2>De urmărit</h2>
          {(
            [
              ["tickets", "Tichete deschise", s.tickets, "open"],
              ["matches", "Potriviri de verificat", s.pending, "pending"],
              ["sources", "Liste în carantină sau eșuate", s.flagged, ""],
              ["runs", "Rulări eșuate", s.failed, "failed"],
              ["requests", "Erori de server în jurnal", s.errors, "5"],
            ] as const
          ).map(([k, t, n, f]) => (
            <button
              key={k}
              className="fact"
              onClick={() => go(k, "filter=" + f)}
            >
              {t}
              <strong>{n}</strong>
              <ChevronRight size={15} />
            </button>
          ))}
        </section>
      </div>
      <div className="split">
        <section className="panel">
          <div className="line">
            <h2>Cereri recente</h2>
            <button className="link" onClick={() => go("requests")}>
              Vezi jurnalul ↗
            </button>
          </div>
          {data.recent.map((r) => (
            <div className="event" key={r.id}>
              <span className={Number(r.code) >= 400 ? "bad" : "good"}>
                {r.code}
              </span>
              <code>{r.route}</code>
              <small>{r.duration_ms} ms</small>
              <time>{new Date(String(r.ts)).toLocaleTimeString("ro-RO")}</time>
            </div>
          ))}
          {!data.recent.length && <p>Nu sunt încă cereri.</p>}
        </section>
        <section className="panel">
          <h2>Platformă</h2>
          {(
            [
              "users",
              "accounts",
              "works",
              "claims",
              "sessions",
              "ledger",
            ] as const
          ).map((k) => (
            <button className="fact" key={k} onClick={() => go(k)}>
              {k === "ledger" ? "Venit net înregistrat" : sections[k]}
              <strong>
                {k === "ledger" ? money(s.gross - s.refunds) : number(s[k])}
              </strong>
              <ChevronRight size={15} />
            </button>
          ))}
        </section>
      </div>
    </>
  );
}
function System({ data: d }: { data: Summary }) {
  return (
    <div className="split">
      {Object.entries({
        "Serviciu API": {
          Versiune: d.version,
          Proces: d.runtime,
          "Pornit de": Math.floor(d.uptime / 60) + " min",
          "Lucrări în execuție": d.jobs + " / " + d.slots,
          "Bază de date": (d.stats.db_bytes / 1048576).toFixed(2) + " MB",
          "Conexiuni SQLite": d.connections,
        },
        Monitorizare: {
          "Ultimul răspuns": date(d.time),
          "Cereri păstrate": d.stats.requests,
          "Răspunsuri 5xx": d.stats.errors,
          "Sesiuni valide": d.stats.sessions,
          "Utilizatori activi": d.stats.enabled,
          "Confirmări în așteptare": d.stats.waiting,
        },
      }).map(([title, items]) => (
        <section className="panel" key={title}>
          <h2>{title}</h2>
          {Object.entries(items).map(([k, v]) => (
            <div className="fact" key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function Modal({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet">
        <button className="close" aria-label="Închide" onClick={close}>
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function Desk({ exit }: { exit: () => void }) {
  const params = useSearchParams(),
    router = useRouter();
  const chosen = params.get("s") || "overview",
    section: Section = Object.hasOwn(sections, chosen)
      ? (chosen as Section)
      : "overview";
  const [data, setData] = useState<Summary>(),
    [error, setError] = useState(""),
    [open, setOpen] = useState(false),
    [search, setSearch] = useState(false),
    [query, setQuery] = useState(""),
    [tick, refresh] = useState(0);
  const reload = useCallback(() => refresh((x) => x + 1), []);
  useEffect(() => {
    let active = true;
    call<Summary>(base + "/overview")
      .then((v) => {
        if (active) {
          setData(v);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [tick]);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearch((x) => !x);
      }
      if (e.key === "Escape") setOpen(false);
    }
    const id = setInterval(() => {
      if (!document.hidden) reload();
    }, 60000);
    window.addEventListener("keydown", press);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", press);
    };
  }, [reload]);
  function go(k: Section, more = "") {
    setOpen(false);
    setSearch(false);
    setQuery("");
    router.push("/admin?s=" + k + (more ? "&" + more : ""));
  }
  return (
    <div className="desk">
      {open && (
        <button
          className="shade"
          aria-label="Închide meniul"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={open ? "shown" : ""}>
        <Mark />
        <nav>
          {groups.map(([name, links]) => (
            <div key={name}>
              <h3>{name}</h3>
              {links.map((k) => {
                const Icon = icons[k];
                return (
                  <button
                    key={k}
                    aria-current={section === k ? "page" : undefined}
                    onClick={() => go(k)}
                  >
                    <Icon size={17} />
                    {sections[k]}
                    {k === "tickets" && !!data?.stats.tickets && (
                      <b>{data.stats.tickets}</b>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <footer>
          <div>
            {data?.user.name}
            <small>{data?.user.email}</small>
          </div>
          <button
            title="Ieși din consolă"
            aria-label="Ieși din consolă"
            onClick={exit}
          >
            <LogOut size={18} />
          </button>
        </footer>
      </aside>
      <div className="board">
        <header>
          <button
            className="menu"
            onClick={() => setOpen(true)}
            aria-label="Meniu"
          >
            <Menu size={20} />
          </button>
          <button className="finder" onClick={() => setSearch(true)}>
            <Search size={16} /> Caută <kbd>⌘ K</kbd>
          </button>
          <span className="spacer" />
          <Link href="/">
            Site <ArrowUpRight size={15} />
          </Link>
          <button
            title="Actualizează"
            aria-label="Actualizează"
            onClick={reload}
          >
            <RefreshCw
              key={tick}
              className={tick ? "refresh-turn" : ""}
              size={16}
            />
          </button>
        </header>
        <main key={section}>
          <div className="line heading">
            <h1>{sections[section]}</h1>
            {data && (
              <small>
                Actualizat la {new Date(data.time).toLocaleTimeString("ro-RO")}
              </small>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {!data && !error && <p>Se încarcă…</p>}
          {data &&
            (section === "overview" ? (
              <Overview data={data} go={go} />
            ) : section === "system" ? (
              <System data={data} />
            ) : (
              <Records
                kind={section}
                key={section + params.toString()}
                data={data}
                tick={tick}
                reload={reload}
                go={go}
              />
            ))}
        </main>
      </div>
      {search && (
        <Modal close={() => setSearch(false)}>
          <h2>Caută în consolă</h2>
          <input
            placeholder="Secțiune, utilizator, titlu…"
            aria-label="Caută în consolă"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query &&
            (
              ["users", "accounts", "works", "tickets", "requests"] as const
            ).map((k) => (
              <button
                key={k}
                className="fact"
                onClick={() => go(k, "q=" + encodeURIComponent(query))}
              >
                Caută în {sections[k].toLowerCase()} <ChevronRight size={16} />
              </button>
            ))}
          {groups
            .flatMap((g) => g[1])
            .filter((k) =>
              sections[k].toLowerCase().includes(query.toLowerCase()),
            )
            .map((k) => (
              <button className="fact" key={k} onClick={() => go(k)}>
                {sections[k]}
                <ChevronRight size={16} />
              </button>
            ))}
        </Modal>
      )}
    </div>
  );
}
export default function Page() {
  const [logged, set] = useState<boolean | null>(null);
  useEffect(() => {
    const reset = () => set(false);
    window.addEventListener("platform-exit", reset);
    queueMicrotask(() => set(!!sessionStorage.getItem(key)));
    return () => window.removeEventListener("platform-exit", reset);
  }, []);
  if (logged === null) return null;
  return logged ? (
    <Suspense>
      <Desk
        exit={() => {
          void call("/auth/logout", "POST").catch(() => {});
          sessionStorage.removeItem(key);
          set(false);
        }}
      />
    </Suspense>
  ) : (
    <Login start={() => set(true)} />
  );
}
