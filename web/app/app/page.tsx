"use client";
import Link from "next/link";
import { useState } from "react";
import { post, type Run, type Stats } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { btnGhost, btnPrimary, Card, ErrorBox, PageTitle } from "@/components/ui";

function Tile({ label, value, href, hint }: { label: string; value: number | undefined; href?: string; hint?: string }) {
  const body = (
    <Card className="h-full p-4 transition hover:border-zinc-300">
      <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums text-zinc-900">{value ?? "–"}</div>
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default function Dashboard() {
  const { data: s, error, reload } = useApi<Stats>("/stats");
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setRunError(null);
    try {
      const r = await post<Run>("/runs");
      for (let i = 0; i < 120; i++) {
        const cur = await (await import("@/lib/api")).api<Run>(`/runs/${r.id}`);
        if (cur.status !== "running") break;
        await new Promise((ok) => setTimeout(ok, 1000));
      }
      await reload();
    } catch (e) {
      setRunError(e instanceof Error ? e.message : "Eroare");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <PageTitle
        title="Panou"
        sub="Ce s-a găsit în listele de opere neidentificate, comparat cu catalogul tău."
        action={<button className={btnPrimary} onClick={run} disabled={running}>{running ? "Se caută potriviri…" : "Rulează potrivirea"}</button>}
      />
      {error && <ErrorBox>{error}</ErrorBox>}
      {runError && <ErrorBox>{runError}</ErrorBox>}

      <h2 className="mb-2 mt-2 text-sm font-semibold text-zinc-700">De făcut</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Sugestii puternice" value={s?.strong} href="/app/verificare?band=STRONG&status=pending" hint="necesită confirmarea ta" />
        <Tile label="De verificat" value={s?.review} href="/app/verificare?band=REVIEW&status=pending" />
        <Tile label="Confirmate" value={s?.confirmed} href="/app/verificare?status=confirmed" />
        <Tile label="Respinse" value={s?.rejected} href="/app/verificare?status=rejected" />
      </div>

      <h2 className="mb-2 mt-6 text-sm font-semibold text-zinc-700">Date</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Liste încărcate" value={s?.sources} href="/app/surse" />
        <Tile label="Linii din liste" value={s?.lines} hint={s ? `${s.lines_insufficient} fără titlu și fără autor` : undefined} />
        <Tile label="Opere în catalog" value={s?.works} href="/app/catalog" />
        <Tile label="Refuzate: doar interpret" value={s?.performer_only_refused} hint="potrivirea doar pe interpret nu e permisă" />
      </div>

      <Card className="mt-6 p-4 text-sm text-zinc-600">
        <p><strong className="text-zinc-900">Nicio potrivire nu este confirmată automat.</strong> Fiecare sugestie are nevoie de decizia unui om, iar aplicația nu depune nimic la UCMR-ADA.</p>
        <p className="mt-2">Listele publice UCMR-ADA nu conțin sume, așa că aici nu vei vedea bani, doar numărul de utilizări.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link className={btnGhost} href="/app/surse">Încarcă o listă</Link>
          <Link className={btnGhost} href="/app/verificare">Deschide coada</Link>
        </div>
      </Card>
    </>
  );
}
