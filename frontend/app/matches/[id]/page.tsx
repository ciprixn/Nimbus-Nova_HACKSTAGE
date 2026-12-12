import { api } from "@/lib/api";
import Decide from "./Decide";

type Ev = { potrivit?: boolean | null; scor?: number | null; rand?: unknown; catalog?: unknown; nota?: string; diferenta_relativa?: number | null };
type Detail = {
  id: number; stare: string; scor_final: number; text_brut: string; rand_brut: Record<string, string>;
  dovezi: Record<string, Ev>; opera_catalog: { titlu: string; autori: { nume: string; cota: number | null }[]; interpret: string; durata_sec: number | null; iswc: string; isrc: string; sursa: string } | null;
  decizii: { cine: string; cand: string; motiv: string; stare_noua: string }[];
};

const badge = (p?: boolean | null) =>
  p === true ? "bg-green-100 text-green-800" : p === false ? "bg-red-100 text-red-800" : "bg-gray-100 text-gray-600";
const label = (p?: boolean | null) => (p === true ? "se potrivește" : p === false ? "NU se potrivește" : "necunoscut");

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await api<Detail>(`/matches/${id}`);
  const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
  return (
    <div className="space-y-6">
      <a href="/" className="text-sm text-blue-700 underline">← Coada</a>
      <h1 className="text-xl font-semibold">Potrivire #{m.id} <span className="ml-2 text-sm font-normal text-gray-500">scor {m.scor_final.toFixed(0)} · {m.stare}</span></h1>
      <div className="grid grid-cols-2 gap-4">
        <section className="rounded border bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Rândul brut (UCMR-ADA)</h2>
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1">
            {Object.entries(m.rand_brut).filter(([, v]) => v).map(([k, v]) => (<><dt key={k} className="text-gray-500">{k}</dt><dd key={k + "v"}>{v}</dd></>))}
          </dl>
        </section>
        <section className="rounded border bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Opera candidată (catalog)</h2>
          {m.opera_catalog && (
            <dl className="grid grid-cols-[8rem_1fr] gap-y-1">
              <dt className="text-gray-500">Titlu</dt><dd>{m.opera_catalog.titlu}</dd>
              <dt className="text-gray-500">Autori</dt><dd>{m.opera_catalog.autori.map((a) => `${a.nume} (${fmt(a.cota)}%)`).join("; ")}</dd>
              <dt className="text-gray-500">Interpret</dt><dd>{fmt(m.opera_catalog.interpret)}</dd>
              <dt className="text-gray-500">Durată (s)</dt><dd>{fmt(m.opera_catalog.durata_sec)}</dd>
              <dt className="text-gray-500">ISWC / ISRC</dt><dd>{fmt(m.opera_catalog.iswc)} / {fmt(m.opera_catalog.isrc)}</dd>
              <dt className="text-gray-500">Sursă</dt><dd>{fmt(m.opera_catalog.sursa)}</dd>
            </dl>
          )}
        </section>
      </div>
      <section className="rounded border bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">Dovezi pe câmpuri</h2>
        <ul className="space-y-2">
          {Object.entries(m.dovezi).map(([camp, e]) => (
            <li key={camp} className="flex items-start gap-3">
              <span className={`mt-0.5 rounded px-2 py-0.5 text-xs ${badge(e.potrivit)}`}>{label(e.potrivit)}</span>
              <div><b>{camp}</b>{e.scor != null && <> · scor {e.scor.toFixed(0)}</>}{e.diferenta_relativa != null && <> · diferență {(e.diferenta_relativa * 100).toFixed(0)}%</>}
                <div className="text-gray-600">listă: {fmt(e.rand)} → catalog: {fmt(e.catalog)}</div>
                {e.nota && <div className="text-xs text-gray-500">{e.nota}</div>}</div>
            </li>
          ))}
        </ul>
      </section>
      <Decide id={m.id} stare={m.stare} />
      {m.decizii.length > 0 && (
        <section className="rounded border bg-white p-4 text-sm"><h2 className="mb-2 font-semibold">Istoric decizii</h2>
          <ul>{m.decizii.map((d, i) => <li key={i}>{d.cand.slice(0, 16).replace("T", " ")} · {d.cine} → {d.stare_noua}{d.motiv && ` · ${d.motiv}`}</li>)}</ul>
        </section>
      )}
      <details className="text-xs text-gray-500"><summary>Text brut</summary><pre className="whitespace-pre-wrap">{m.text_brut}</pre></details>
    </div>
  );
}
