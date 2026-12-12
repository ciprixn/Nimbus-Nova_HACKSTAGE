"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { post, type PublicConfirm } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { OUTCOME, t } from "@/lib/ro";
import Link from "next/link";
import { Brand } from "@/components/ui";

const big = "btn w-full min-h-14 rounded-xl px-4 py-4 text-base font-semibold disabled:opacity-50";

export default function AuthorConfirmPage() {
  const { token } = useParams<{ token: string }>();
  const { data, error } = useApi<PublicConfirm>(`/confirm/${token}`);
  const [shareOk, setShareOk] = useState(true);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function answer(outcome: "DA" | "NU" | "NU_STIU") {
    setBusy(true);
    setErr(null);
    try {
      await post(`/confirm/${token}`, { outcome, share_ok: outcome === "DA" && hasShares ? shareOk : null, comment: comment || null });
      setSent(outcome);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Eroare");
    } finally {
      setBusy(false);
    }
  }

  const hasShares = Boolean(data?.writers.every((w) => w.pr_share != null));
  const done = sent ?? (data?.answered ? data.outcome : null);

  return (
    <div className="mx-auto min-h-dvh max-w-md px-5 py-8">
      <Brand />

      {error && <p className="mt-10 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
      {!data && !error && <p className="mt-10 text-zinc-500">Se încarcă…</p>}

      {data && (
        <>
          <p className="mt-8 text-sm text-zinc-500">{data.account_name} te întreabă:</p>
          <h1 className="font-display mt-2 text-3xl leading-[1.12] text-zinc-900">Este „{data.work_title}” opera ta?</h1>
          <p className="mt-3 text-sm text-zinc-600">Opera apare în {data.lines_summary}, printre piesele pentru care nu s-a putut stabili cui i se cuvin drepturile.</p>

          <div className="mt-5 rounded-xl border border-zinc-200 p-4">
            <div className="label">Autori și cote</div>
            <ul className="mt-2 space-y-1.5">
              {data.writers.map((w) => (
                <li key={w.name} className="flex items-center justify-between text-sm">
                  <span className={w.is_you ? "font-semibold text-zinc-900" : "text-zinc-700"}>{w.name}{w.is_you ? " (tu)" : ""}</span>
                  <span className="tabular-nums text-zinc-600">{w.pr_share != null ? `${w.pr_share}%` : "cotă necompletată"}</span>
                </li>
              ))}
            </ul>
          </div>

          {done ? (
            <div role="status" className="enter mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
              <div className="text-lg font-semibold">Mulțumim, am înregistrat răspunsul.</div>
              <div className="mt-1 text-sm">Răspunsul tău: {t(OUTCOME, done)}</div>
            </div>
          ) : (
            <>
{hasShares && (
              <label className="mt-5 flex items-center gap-3 text-sm text-zinc-800">
                <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={shareOk} onChange={(e) => setShareOk(e.target.checked)} />
                Cotele de mai sus sunt corecte
              </label>
              )}
              <textarea name="comment" aria-label="Comentariu" className="mt-3 w-full rounded-xl border border-zinc-300 bg-zinc-50 p-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:border-primary" rows={2}
                placeholder="Comentariu (opțional)…" value={comment} onChange={(e) => setComment(e.target.value)} />
              {err && <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{err}</p>}
              <div className="mt-4 space-y-3">
                <button disabled={busy} onClick={() => answer("DA")} className={`${big} border border-zinc-300 text-zinc-900 hover:bg-zinc-50`}>Da, este opera mea</button>
                <button disabled={busy} onClick={() => answer("NU")} className={`${big} border border-zinc-300 text-zinc-900 hover:bg-zinc-50`}>Nu este opera mea</button>
                <button disabled={busy} onClick={() => answer("NU_STIU")} className={`${big} border border-zinc-300 text-zinc-900 hover:bg-zinc-50`}>Nu știu</button>
              </div>
            </>
          )}
          <p className="mt-6 text-xs leading-relaxed text-zinc-500">{data.notice} Linkul expiră la {new Date(data.expires_at).toLocaleDateString("ro-RO")}. Păstrăm doar răspunsul, comentariul și momentul în care ai răspuns; nu îți facem cont. <Link href="/confidentialitate" className="underline underline-offset-4 hover:text-zinc-900">Cum îți folosim datele</Link></p>
        </>
      )}
    </div>
  );
}
