"use client";
import { CountUp } from "@/components/motion";
import Link from "next/link";
import { useState } from "react";
import {
  api,
  post,
  type Run,
  type Stats,
  type QueueItem,
  type Page,
} from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { ArrowUpRight, Disc3, ArrowRight } from "lucide-react";
import { btnGhost, btnPrimary, ErrorBox, Skeleton } from "@/components/ui";

const nf = new Intl.NumberFormat("ro-RO");

function Stat({
  label,
  value,
  href,
  hint,
}: {
  label: string;
  value: number;
  href?: string;
  hint?: string;
}) {
  const body = (
    <>
      <dt className="label">{label}</dt>
      <dd className="font-display mt-3 text-4xl leading-[1.12] tabular-nums text-zinc-900">
        <CountUp value={value} duration={560} />
      </dd>
      {hint && <dd className="mt-2 text-xs text-zinc-500">{hint}</dd>}
    </>
  );
  return href ? (
    <Link href={href} className="row-link block bg-bg p-5">
      {body}
    </Link>
  ) : (
    <div className="bg-bg p-5">{body}</div>
  );
}

function Checklist({ s }: { s: Stats }) {
  const steps = [
    {
      done: (s.works ?? 0) > 0,
      label: "Adaugă catalogul",
      href: "/app/catalog",
      cta: "Importă CSV",
    },
    {
      done: s.sources > 0,
      label: "Încarcă o listă UCMR-ADA",
      href: "/app/surse",
      cta: "Încarcă PDF",
    },
    {
      done: Boolean(s.last_run_id),
      label: "Rulează potrivirea",
      href: null,
      cta: "",
    },
  ];
  return (
    <ol className="mb-8 divide-y divide-zinc-200 rounded-xl border border-zinc-200">
      {steps.map((x, i) => (
        <li key={x.label} className="flex items-center gap-4 px-5 py-3.5">
          <span
            aria-hidden
            className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-xs ${x.done ? "bg-emerald-600 text-white" : "ring-1 ring-inset ring-zinc-300 text-zinc-500"}`}
          >
            {x.done ? "✓" : i + 1}
          </span>
          <span
            className={`flex-1 text-sm ${x.done ? "text-zinc-500 line-through" : "font-medium text-zinc-900"}`}
          >
            {x.label}
            <span className="sr-only">{x.done ? " (făcut)" : ""}</span>
          </span>
          {!x.done && x.href && (
            <Link href={x.href} className={`${btnGhost} min-h-9 py-1.5`}>
              {x.cta}
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}

function Progress({ s }: { s: Stats }) {
  const total = s.groups_with_candidate || 0;
  const pending = s.pending ?? 0;
  const parts = [
    { n: s.confirmed, c: "var(--color-emerald-600)", l: "confirmate" },
    { n: s.rejected, c: "var(--color-rose-600)", l: "respinse" },
    { n: s.unsure, c: "var(--color-amber-600)", l: "nesigure" },
  ];
  const done = total ? Math.round(((total - pending) / total) * 100) : 0;
  return (
    <section aria-label="Progresul verificării" className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="label">Progresul verificării</h2>
        <span className="text-sm tabular-nums text-zinc-500">
          {nf.format(total - pending)} din {nf.format(total)} · {done}%
        </span>
      </div>
      <div
        className="mt-3 flex h-2 gap-px overflow-hidden rounded-full bg-zinc-200"
        role="img"
        aria-label={`${done}% dintre potriviri au o decizie`}
      >
        {total > 0 &&
          parts.map(
            (p) =>
              p.n > 0 && (
                <div
                  key={p.l}
                  className="grow-x h-full"
                  style={{ width: `${(p.n / total) * 100}%`, background: p.c }}
                />
              ),
          )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-500">
        {parts.map((p) => (
          <li key={p.l} className="flex items-center gap-1.5">
            <i
              aria-hidden
              className="h-2 w-2 rounded-full"
              style={{ background: p.c }}
            />
            {nf.format(p.n)} {p.l}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <i aria-hidden className="h-2 w-2 rounded-full bg-zinc-300" />
          {nf.format(pending)} în așteptare
        </li>
      </ul>
    </section>
  );
}

export default function Dashboard() {
  const { data: s, error, reload } = useApi<Stats>("/stats");
  const queue = useApi<Page<QueueItem>>(
    "/review/queue?status=pending&page_size=5",
  );
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setRunError(null);
    try {
      const r = await post<Run>("/runs");
      for (let i = 0; i < 180; i++) {
        const cur = await api<Run>(`/runs/${r.id}`);
        if (cur.status === "failed")
          throw new Error(cur.error || "Rularea a eșuat. Încearcă din nou.");
        if (cur.status !== "running") break;
        await new Promise((ok) => setTimeout(ok, 1000));
      }
      await Promise.all([reload(), queue.reload()]);
    } catch (e) {
      setRunError(e instanceof Error ? e.message : "Eroare");
    } finally {
      setRunning(false);
    }
  }

  const pending = s?.pending ?? 0;
  const ready = s && (s.works ?? 0) > 0 && s.sources > 0;
  const runBtn = (primary: boolean) => (
    <button
      type="button"
      className={primary ? btnPrimary : btnGhost}
      onClick={run}
      disabled={running || !ready}
      aria-busy={running}
    >
      {running
        ? "Se caută potriviri…"
        : s?.last_run_id
          ? "Rulează din nou"
          : "Rulează potrivirea"}
    </button>
  );

  return (
    <>
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error && <ErrorBox>{error}</ErrorBox>}
        {runError && <ErrorBox>{runError}</ErrorBox>}
      </div>
      {!s && !error && <Skeleton rows={3} />}

      {s && (
        <>
          <section className="dashboard-intro">
            <div>
              <h1>
                {pending > 0 ? (
                  <>
                    <CountUp value={pending} duration={680} />{" "}
                    {pending === 1 ? "potrivire" : "potriviri"}
                    <br />
                    <em>de verificat.</em>
                  </>
                ) : s.last_run_id ? (
                  <>
                    Ești <em>la zi.</em>
                  </>
                ) : (
                  <>
                    Pregătește <em>catalogul.</em>
                  </>
                )}
              </h1>
              <div className="flex gap-2 flex-wrap">
                {pending > 0 && (
                  <Link
                    className={btnPrimary}
                    href="/app/verificare?status=pending"
                  >
                    Începe verificarea <ArrowRight size={16} />
                  </Link>
                )}
                {runBtn(pending === 0)}
              </div>
            </div>
            <div className="dash-grooves" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} style={{ animationDelay: -i * 0.55 + "s" }} />
              ))}
            </div>
            <div className="dash-disc" aria-hidden>
              <div className="lp">
                <div className="record-label">
                  <b>Repertus</b>
                  <i />
                  <span>Stereo · 33⅓</span>
                </div>
              </div>
            </div>
          </section>
          {!(ready && s.last_run_id) && <Checklist s={s} />}
          <div className="work-columns">
            <section className="work-panel">
              <div className="flex justify-between items-center">
                <h2>Următoarele potriviri</h2>
                <Link
                  className="text-sm text-primary font-bold"
                  href="/app/verificare"
                >
                  Toate ↗
                </Link>
              </div>
              {queue.error && <ErrorBox>{queue.error}</ErrorBox>}
              {queue.data?.items.map((g) => (
                <Link
                  key={g.group_id}
                  className="track"
                  href={"/app/verificare/" + g.group_id}
                >
                  <span>
                    <Disc3 size={20} />
                  </span>
                  <div>
                    <b>{g.top?.title || g.title}</b>
                    <small>{g.writers.join(" / ") || "Autor necunoscut"}</small>
                  </div>
                  <code>
                    {g.top?.band === "STRONG" ? "Puternică" : "De verificat"}
                  </code>
                  <ArrowUpRight size={17} />
                </Link>
              ))}
              {!pending && (
                <p className="my-8 text-zinc-500">
                  Aici apar sugestiile după ce compari o listă cu operele din
                  catalog.
                </p>
              )}
            </section>
            <section className="work-panel">
              <h2>Rezultate</h2>
              <Progress s={s} />
              <dl className="mt-5 grid grid-cols-2 gap-3">
                <Stat
                  label="Sugestii puternice"
                  value={s.strong}
                  href="/app/verificare?band=STRONG&status=pending"
                />
                <Stat
                  label="De verificat"
                  value={s.review}
                  href="/app/verificare?band=REVIEW&status=pending"
                />
                <Stat
                  label="Confirmate"
                  value={s.confirmed}
                  href="/app/verificare?status=confirmed"
                />
                <Stat
                  label="Respinse"
                  value={s.rejected}
                  href="/app/verificare?status=rejected"
                />
              </dl>
            </section>
          </div>
          <h2 className="mt-10 font-display text-2xl">Biblioteca ta</h2>
          <dl className="library grid grid-cols-2 md:grid-cols-4">
            <Stat label="Liste încărcate" value={s.sources} href="/app/surse" />
            <Stat
              label="Rânduri citite"
              value={s.lines}
              hint={
                nf.format(s.lines_insufficient) + " fără titlu și fără autor"
              }
            />
            <Stat
              label="Opere în catalog"
              value={s.works ?? 0}
              href="/app/catalog"
            />
            <Stat
              label="Refuzate automat"
              value={s.performer_only_refused}
              hint="doar interpretul corespunde"
            />
          </dl>

          <p className="mt-8 max-w-2xl text-sm leading-relaxed text-zinc-500">
            Nicio potrivire nu este confirmată automat și aplicația nu depune
            nimic la UCMR-ADA. Listele publice nu conțin sume, așa că aici vezi
            doar numărul de utilizări.
          </p>
        </>
      )}
    </>
  );
}
