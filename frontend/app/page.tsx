import { api } from "@/lib/api";

type Stats = { total: number; cu_titlu: number; cu_autor: number; cu_ambele: number };
type M = { id: number; stare: string; scor_final: number; cod_fisier: string; titlu_brut: string; autor_brut: string; opera: string | null };

export default async function Queue({ searchParams }: { searchParams: Promise<{ stare?: string }> }) {
  const { stare = "candidat" } = await searchParams;
  let stats: Stats | null = null, matches: M[] = [], error = "";
  try {
    [stats, matches] = await Promise.all([api<Stats>("/stats"), api<M[]>(`/matches?stare=${stare}`)]);
  } catch (e) { error = String(e); }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Coada de potriviri</h1>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">Nu pot citi API-ul: {error}</p>}
      {stats && (
        <div className="grid grid-cols-4 gap-3 text-sm">
          {[["Rânduri", stats.total], ["Cu titlu", stats.cu_titlu], ["Cu autor", stats.cu_autor], ["Cu ambele", stats.cu_ambele]].map(([k, v]) => (
            <div key={k as string} className="rounded border bg-white p-3"><div className="text-gray-500">{k}</div><div className="text-lg font-semibold">{v}</div></div>
          ))}
        </div>
      )}
      <nav className="flex gap-2 text-sm">
        {["candidat", "de_revizuit", "confirmat", "respins"].map((s) => (
          <a key={s} href={`/?stare=${s}`} className={`rounded px-3 py-1 border ${s === stare ? "bg-gray-900 text-white" : "bg-white"}`}>{s.replace("_", " ")}</a>
        ))}
      </nav>
      <table className="w-full rounded border bg-white text-sm">
        <thead className="text-left text-gray-500"><tr><th className="p-2">Scor</th><th>Titlu în listă</th><th>Autor în listă</th><th>Operă din catalog</th><th>Fișier</th></tr></thead>
        <tbody>
          {matches.map((m) => (
            <tr key={m.id} className="border-t hover:bg-gray-50">
              <td className="p-2 font-mono">{m.scor_final.toFixed(0)}</td>
              <td><a className="text-blue-700 underline" href={`/matches/${m.id}`}>{m.titlu_brut || "(fără titlu)"}</a></td>
              <td>{m.autor_brut}</td><td>{m.opera}</td><td className="text-gray-500">{m.cod_fisier}</td>
            </tr>
          ))}
          {!matches.length && !error && <tr><td colSpan={5} className="p-4 text-gray-500">Nicio potrivire în această stare.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
