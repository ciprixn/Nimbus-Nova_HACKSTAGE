"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { download, post, send, type Claim, type ConfirmLink } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { CLAIM_STATUS, OUTCOME, t } from "@/lib/ro";
import { btnGhost, btnPrimary, Card, Chip, ErrorBox, input } from "@/components/ui";

export default function ClaimPage() {
  const { id } = useParams<{ id: string }>();
  const { data: c, error, reload } = useApi<Claim>(`/claims/${id}`);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<(ConfirmLink & { name: string }) | null>(null);
  const [copied, setCopied] = useState(false);

  const act = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Eroare");
    }
  };

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!c) return <p className="text-sm text-zinc-500">Se încarcă…</p>;

  return (
    <>
      <Link href="/app/revendicari" className="text-sm text-zinc-500 underline-offset-4 hover:text-zinc-900 hover:underline">← Dosare</Link>
      <div className="mb-4 mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl leading-[1.12] text-zinc-900 md:text-4xl">{c.work.title}</h1>
          <p className="mt-2 text-sm text-zinc-500">Dosar #{c.id} · pregătit de {c.created_by}</p>
        </div>
        <button className={btnPrimary} onClick={() => act(() => download(`/claims/${c.id}/download`, `revendicare_${c.id}.zip`))}>
          Descarcă dosarul (ZIP)
        </button>
      </div>

      <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">{c.notice}</div>
      {err && <div className="mb-3"><ErrorBox>{err}</ErrorBox></div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-800">Pași</h2>
            <select aria-label="Starea dosarului" name="status" className={`${input} w-auto`} value={c.status}
              onChange={(e) => act(() => send("PATCH", `/claims/${c.id}/status`, { status: e.target.value }))}>
              {Object.entries(CLAIM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <ul className="space-y-2">
            {c.checklist.map((x, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--primary)]" checked={x.done}
                    onChange={(e) => act(() => send("PATCH", `/claims/${c.id}/checklist`, { index: i, done: e.target.checked }))} />
                  <span className={x.done ? "text-zinc-400 line-through" : "text-zinc-800"}>{x.item}</span>
                </label>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4">
          <h2 className="mb-1 text-sm font-semibold text-zinc-800">Confirmarea autorilor</h2>
          <p className="mb-3 text-xs text-zinc-500">Trimite fiecărui autor un link sau un cod QR. Răspunsul este o preconfirmare, nu o semnătură.</p>
          <ul className="divide-y divide-zinc-100">
            {c.work.writers.map((w) => {
              const name = `${w.first_name} ${w.last_name}`.trim();
              const confs = c.confirmations.filter((x) => x.writer_id === w.id);
              const last = confs[confs.length - 1];
              return (
                <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div>
                    <div className="font-medium text-zinc-900">{name}</div>
                    <div className="text-xs text-zinc-500">{w.pr_share != null ? `cotă ${w.pr_share}%` : "cotă necunoscută"}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {last && (
                      <Chip tone={last.outcome === "DA" ? "green" : last.outcome === "NU" ? "red" : last.outcome ? "amber" : "gray"}>
                        {last.outcome ? t(OUTCOME, last.outcome) : "link trimis, fără răspuns"}
                      </Chip>
                    )}
                    <button className={btnGhost} onClick={() => act(async () => {
                      const l = await post<ConfirmLink>(`/claims/${c.id}/confirmations`, { writer_id: w.id });
                      setLink({ ...l, name });
                      setCopied(false);
                    })}>Link + QR</button>
                  </div>
                </li>
              );
            })}
          </ul>
          {link && (
            <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <div className="text-sm font-medium text-zinc-900">Link pentru {link.name}</div>
              <div role="img" aria-label={`Cod QR cu linkul de confirmare pentru ${link.name}`} className="mx-auto my-4 w-48 rounded-lg bg-[#fff] p-3 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: link.qr_svg }} />
              <div className="flex gap-2">
                <input className={input} readOnly value={link.url} onFocus={(e) => e.target.select()} />
                <button className={btnGhost} onClick={async () => { await navigator.clipboard.writeText(link.url); setCopied(true); }}>
                  {copied ? "Copiat" : "Copiază"}
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-500">Valabil până la {new Date(link.expires_at).toLocaleDateString("ro-RO")}. Se poate răspunde o singură dată.</p>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-5 overflow-x-auto p-4">
        <h2 className="mb-2 text-sm font-semibold text-zinc-800">Linii din liste incluse ({c.lines?.length ?? 0})</h2>
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-xs text-zinc-500">
            <tr><th className="py-1 pr-3">Listă</th><th className="pr-3">ID linie</th><th className="pr-3">Titlu în listă</th><th className="pr-3">Autor în listă</th><th>Interpret</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {c.lines?.slice(0, 100).map((l) => (
              <tr key={`${l.source_code}-${l.cmo_line_id}`}>
                <td className="py-1.5 pr-3 font-mono text-xs">{l.source_code}</td>
                <td className="pr-3 font-mono text-xs">{l.cmo_line_id}</td>
                <td className="pr-3">{l.raw["Titlu piesa"]}</td>
                <td className="pr-3">{l.raw["Autor"]}</td>
                <td>{l.raw["Interpret"]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
