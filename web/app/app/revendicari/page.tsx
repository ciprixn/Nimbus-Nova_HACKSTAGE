"use client";
import Link from "next/link";
import type { Claim, Page } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { CLAIM_STATUS, t } from "@/lib/ro";
import { Card, Chip, Empty, ErrorBox, PageTitle } from "@/components/ui";

export default function ClaimsPage() {
  const { data, error } = useApi<Page<Claim>>("/claims");
  return (
    <>
      <PageTitle title="Dosare de revendicare" sub="Documente pregătite pentru operele confirmate. Aplicația nu depune nimic: semnezi și depui tu." />
      {error && <ErrorBox>{error}</ErrorBox>}
      {data && data.items.length === 0 && (
        <Empty>Niciun dosar încă. Deschide o potrivire <Link className="font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4 hover:text-primary" href="/app/verificare?status=confirmed">confirmată</Link> și apasă „Pregătește dosar”.</Empty>
      )}
      <div className="stagger space-y-2">
        {data?.items.map((c) => {
          const done = c.checklist.filter((x) => x.done).length;
          return (
            <Link key={c.id} href={`/app/revendicari/${c.id}`}>
              <Card className="claim-row mb-2 p-4 transition hover:border-emerald-300">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-zinc-900">{c.work.title}</div>
                    <div className="text-sm text-zinc-500">
                      Dosar #{c.id} · {c.line_count ?? c.lines?.length ?? 0} linii · {done}/{c.checklist.length} pași făcuți
                    </div>
                  </div>
                  <div className="flex items-center gap-4"><progress aria-label="Completare dosar" value={done} max={c.checklist.length||1}/><Chip tone={c.status === "draft" ? "gray" : "green"}>{t(CLAIM_STATUS, c.status)}</Chip></div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}
