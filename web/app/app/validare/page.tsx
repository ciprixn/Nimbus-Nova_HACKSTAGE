"use client";
import { useState } from "react";
import type { Page, ValidationResult, Work } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { SEVERITY, t } from "@/lib/ro";
import { Card, Chip, Empty, ErrorBox, PageTitle } from "@/components/ui";

const tone = (s: string) => (s === "ERROR" ? "red" : s === "WARNING" ? "amber" : "blue");
const SEVS = ["", "ERROR", "WARNING", "INFO"] as const;

export default function ValidatorPage() {
  const { data, error } = useApi<Page<ValidationResult>>("/validate/catalog?page_size=500");
  const { data: works } = useApi<Page<Work>>("/catalog/works?page_size=500");
  const [sev, setSev] = useState<string>("");

  const title = new Map(works?.items.map((w) => [w.id, w.title]));
  const items = data?.items.filter((r) => !sev || r.severity === sev) ?? [];
  const count = (s: string) => data?.items.filter((r) => r.severity === s).length ?? 0;
  const byWork = new Map<number, ValidationResult[]>();
  for (const r of items) byWork.set(r.work_id ?? 0, [...(byWork.get(r.work_id ?? 0) ?? []), r]);

  return (
    <>
      <PageTitle title="Verificarea datelor" sub="Probleme în catalog care pot face ca o operă să ajungă „neidentificată”: coduri greșite, cote care nu dau 100%, autori lipsă." />
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="mb-4 flex flex-wrap gap-2">
        {SEVS.map((s) => (
          <button key={s} onClick={() => setSev(s)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${sev === s ? "bg-zinc-900 text-white" : "bg-white text-zinc-600 ring-1 ring-inset ring-zinc-200 hover:bg-zinc-50"}`}>
            {s ? `${t(SEVERITY, s)} (${count(s)})` : `Toate (${data?.items.length ?? 0})`}
          </button>
        ))}
      </div>
      {data && items.length === 0 && <Empty>Nicio problemă găsită.</Empty>}
      <div className="space-y-3">
        {[...byWork.entries()].map(([wid, rs]) => (
          <Card key={wid} className="p-4">
            <div className="font-medium text-zinc-900">{title.get(wid) ?? `Opera #${wid}`}</div>
            <ul className="mt-2 space-y-1.5">
              {rs.map((r, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-2 text-sm">
                  <Chip tone={tone(r.severity)}>{t(SEVERITY, r.severity)}</Chip>
                  <span className="text-zinc-700">{r.message_ro}</span>
                  <span className="font-mono text-xs text-zinc-400">{r.rule_code}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
