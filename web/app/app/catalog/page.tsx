"use client";
import {AudioLines,Disc3,Orbit} from "lucide-react";
import { useRef, useState } from "react";
import { API, upload, type Page, type Work } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { btnGhost, btnPrimary, Card, Chip, Empty, ErrorBox, input, PageTitle } from "@/components/ui";

export default function CatalogPage() {
  const [q, setQ] = useState("");
  const { data, error, reload } = useApi<Page<Work>>(`/catalog/works?q=${encodeURIComponent(q)}`);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [upError, setUpError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpError(null);
    try {
      const res = await upload<{ works: number; warnings: string[] }>("/catalog/import", file);
      setMsg(`${res.works} opere importate.`);
      setWarnings(res.warnings ?? []);
      await reload();
    } catch (err) {
      setUpError(err instanceof Error ? err.message : "Eroare");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <>
      <PageTitle
        title="Catalog muzical"
        sub="Importă opere din Excel sau CSV. Poți păstra coloanele tale pentru titlu, autori, interpreți și ISWC."
        action={
          <div className="flex gap-2">
            <a className={btnGhost} href={`${API}/catalog/template.csv`}>Șablon CSV</a>
            <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={onFile} />
            <button className={btnPrimary} onClick={() => fileRef.current?.click()}>Importă fișier</button>
          </div>
        }
      />
      {error && <ErrorBox>{error}</ErrorBox>}
      {upError && <ErrorBox>{upError}</ErrorBox>}
      {msg && <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{msg}</div>}
      {warnings.length > 0 && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="font-medium">{warnings.length} avertismente</div>
          <ul className="mt-1 list-disc pl-5">{warnings.slice(0, 8).map((w) => <li key={w}>{w}</li>)}</ul>
          {warnings.length > 8 && <div className="mt-1">și încă {warnings.length - 8}</div>}
        </div>
      )}

      <input className={`${input} mb-4 max-w-sm`} placeholder="Caută după titlu…" value={q} onChange={(e) => setQ(e.target.value)} />
      {data && data.items.length === 0 && <Empty>Nicio operă în catalog.</Empty>}

      <div className="track-list stagger grid gap-3 md:grid-cols-2">
        {data?.items.map((w) => (
          <Card key={w.id} className="p-4">
            <div className="mini" aria-hidden>{w.id%3===0?<Disc3 size={33}/>:w.id%3===1?<AudioLines size={35}/>:<Orbit size={31}/>}</div>
            <div className="flex-1 min-w-0 break-words">
            <div className="flex items-start justify-between gap-2">
              <div className="font-medium text-zinc-900">{w.title}</div>
              <span className="shrink-0 font-mono text-xs text-zinc-400">{w.work_no}</span>
            </div>
            <div className="mt-1 text-sm text-zinc-600">
              {w.writers.map((x) => `${x.first_name} ${x.last_name}`.trim()).join(", ") || "fără autori"}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {w.iswc && <Chip tone="blue">ISWC {w.iswc}</Chip>}
              {w.performers.map((p) => <Chip key={p}>{p}</Chip>)}
              {/demo/i.test(w.nota) && <Chip tone="amber">Demo</Chip>}
            </div>
          </div></Card>
        ))}
      </div>
      {data && <p className="mt-4 text-sm text-zinc-500">{data.total} opere în total</p>}
    </>
  );
}
