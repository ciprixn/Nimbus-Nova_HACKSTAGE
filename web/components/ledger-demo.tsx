"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motionOn, subscribeMotion } from "@/lib/motion-pref";

/* Invented rows in the shape of a real "Neidentificate" list. No real people or works. */
const ROWS = [
  { id: "156 802 611", title: "Noapte Alba", author: "", performer: "Trupa Nord", n: 3, hit: false },
  { id: "156 802 612", title: "Drumul Spre Casa", author: "Popescu Ana / Ionescu M.", performer: "Ana P.", n: 14, hit: true },
  { id: "156 802 613", title: "Ecou", author: "Stan V.", performer: "V. Stan Band", n: 1, hit: false },
  { id: "156 802 614", title: "Ultimul Tren", author: "", performer: "DJ Mira", n: 6, hit: false },
  { id: "156 802 615", title: "Vara Tarzie", author: "Ionescu M. / Duma R.", performer: "Radu D.", n: 9, hit: true },
  { id: "156 802 616", title: "Instrumental 4", author: "", performer: "", n: 2, hit: false },
  { id: "156 802 617", title: "Pe Mal", author: "Cristea L.", performer: "L. Cristea", n: 4, hit: false },
  { id: "156 802 618", title: "Cer De Septembrie", author: "Popescu Ana", performer: "Ana P.", n: 21, hit: true },
];
const STEP = 800;
const HOLD = 4;

export function LedgerDemo() {
  const [cursor, setCursor] = useState(ROWS.length);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const reduced = useSyncExternalStore(subscribeMotion, () => !motionOn(), () => false);
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      // The static markup shows the finished ledger; the first time it scrolls into view, start reading from the top.
      if (e.isIntersecting && !started.current && motionOn()) {
        started.current = true;
        setCursor(-1);
      }
    }, { threshold: 0.3 });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible || reduced) return;
    const id = setInterval(() => setCursor((c) => (c >= ROWS.length + HOLD ? -1 : c + 1)), STEP);
    return () => clearInterval(id);
  }, [playing, visible, reduced]);

  const read = Math.min(Math.max(cursor + 1, 0), ROWS.length);
  const found = ROWS.slice(0, read).filter((r) => r.hit).length;

  return (
    <div ref={ref} className="card overflow-hidden rounded-xl">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5">
        <span className="label">Listă de neidentificate, exemplu</span>
        {!reduced && (
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-pressed={!playing}
            className="btn label rounded px-1.5 py-1 hover:text-zinc-900">
            {playing ? "Pauză" : "Redă"}
          </button>
        )}
      </div>
      <div role="img" aria-label="Animație: o listă de opere neidentificate este citită rând cu rând, iar trei rânduri sunt marcate ca regăsite în catalog.">
        <div aria-hidden className="grid grid-cols-[5.6rem_1fr_2.2rem] gap-x-3 border-b border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-500 sm:grid-cols-[5.6rem_1.2fr_1fr_2.2rem]">
          <span>ID</span><span>Titlu piesă / Autor</span><span className="hidden sm:block">Interpret</span><span className="text-right">Exec.</span>
        </div>
        <ol aria-hidden>
          {ROWS.map((r, i) => {
            const done = i <= cursor;
            const current = i === cursor;
            return (
              <li key={r.id} className="relative grid grid-cols-[5.6rem_1fr_2.2rem] items-center gap-x-3 border-b border-zinc-200 px-4 py-2 text-[13px] last:border-b-0 sm:grid-cols-[5.6rem_1.2fr_1fr_2.2rem]"
                style={{ opacity: done && !r.hit ? 0.38 : 1, background: current ? "color-mix(in srgb, var(--ink) 6%, transparent)" : undefined, transition: "opacity 250ms ease, background-color 150ms ease" }}>
                {current && <span className="absolute inset-y-0 left-0 w-1 bg-pop1" />}
                <span className="font-mono text-xs tabular-nums text-zinc-500">{r.id}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-zinc-900">{r.title}</span>
                  <span className="block truncate text-xs text-zinc-500">{r.author || "—"}</span>
                </span>
                <span className="hidden truncate text-zinc-500 sm:block">{r.performer || "—"}</span>
                <span className="text-right tabular-nums text-zinc-500">{r.n}</span>
                {r.hit && done && <span className="stamp stamp-in absolute right-12 top-1/2 -mt-2.5 bg-white sm:right-16">Regăsit</span>}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 text-xs tabular-nums text-zinc-500">
        <span>Citite {read} din {ROWS.length}</span>
        <span className={found ? "font-semibold text-found" : ""}>Regăsite: {found}</span>
      </div>
    </div>
  );
}
