"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, post, type Candidate, type Claim, type Evidence, type GroupDetail, type Page, type QueueItem } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { ACTION, BAND, FIELD, FLAG, GATE, LEVEL, REASON, STATUS, t } from "@/lib/ro";
import { bandTone, btnDanger, btnGhost, btnPrimary, Card, Chip, ErrorBox, input, statusTone } from "@/components/ui";

const SHOWN_CELLS = ["Titlu piesa", "Autor", "Textier", "Interpret", "Producator", "Emisiune", "Orchestra", "Spatiu emisie", "Post", "Executii"];

function EvidenceRow({ e }: { e: Evidence }) {
  const tone = e.field === "duration" ? "gray" : e.weight > 0 ? "green" : e.weight < 0 ? "red" : "gray";
  const corroboration = e.field === "performer" || e.field === "label";
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1.5 text-sm">
      <Chip tone={tone}>{t(FIELD, e.field)}: {t(LEVEL, e.level)}</Chip>
      {(e.usage_value || e.catalogue_value) && (
        <span className="text-zinc-600">
          <span className="text-zinc-400">listă </span>„{e.usage_value || "–"}”
          <span className="text-zinc-400"> · catalog </span>„{e.catalogue_value || "–"}”
        </span>
      )}
      {corroboration && <span className="text-xs text-zinc-400">nu poate susține singur o potrivire</span>}
    </li>
  );
}

function CandidateCard({ c, n, onConfirm, disabled }: { c: Candidate; n: number; onConfirm: () => void; disabled: boolean }) {
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-medium text-zinc-900">{c.work.title}</div>
          <div className="text-sm text-zinc-600">
            {c.work.writers.map((w) => `${w.first_name} ${w.last_name}`.trim()).join(", ") || "fără autori"}
          </div>
          <div className="mt-0.5 font-mono text-xs text-zinc-400">{c.work.work_no}{c.work.iswc ? ` · ${c.work.iswc}` : ""}</div>
        </div>
        <div className="flex items-center gap-1.5">
          <Chip tone={bandTone(c.band)}>{t(BAND, c.band)}</Chip>
          <span className="font-mono text-xs text-zinc-400">scor {c.total.toFixed(1)}</span>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-zinc-100 border-t border-zinc-100">
        {c.evidence.map((e, i) => <EvidenceRow key={i} e={e} />)}
      </ul>
      {c.gates.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-amber-800">
          {c.gates.map((g) => <li key={g}>⚠ {t(GATE, g)} — nu poate fi sugestie puternică</li>)}
        </ul>
      )}
      <button className={`${btnPrimary} mt-3 w-full md:w-auto`} onClick={onConfirm} disabled={disabled}>
        Confirmă această operă <kbd className="hidden md:inline">{n}</kbd>
      </button>
    </Card>
  );
}

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, reload } = useApi<GroupDetail>(`/review/groups/${id}`);
  const [busy, setBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);
  const [reason, setReason] = useState("titlu_diferit");

  const goNext = useCallback(async () => {
    try {
      const q = await api<Page<QueueItem>>("/review/queue?status=pending");
      const next = q.items.find((g) => String(g.group_id) !== String(id));
      router.push(next ? `/app/verificare/${next.group_id}` : "/app/verificare");
    } catch {
      router.push("/app/verificare");
    }
  }, [id, router]);

  const decide = useCallback(
    async (action: "CONFIRM" | "REJECT" | "UNSURE" | "UNDO", work_id?: number) => {
      if (busy) return;
      setBusy(true);
      setActError(null);
      try {
        await post(`/review/groups/${id}/decision`, {
          action, work_id, reason_code: action === "REJECT" ? reason : undefined,
        });
        if (action === "UNDO") await reload();
        else await goNext();
      } catch (e) {
        setActError(e instanceof Error ? e.message : "Eroare");
      } finally {
        setBusy(false);
      }
    },
    [busy, id, reason, reload, goNext],
  );

  const makeClaim = async () => {
    const work_id = (data as (GroupDetail & { confirmed_work_id?: number | null }) | null)?.confirmed_work_id;
    if (!work_id) return;
    setBusy(true);
    setActError(null);
    try {
      const c = await post<Claim>("/claims", { work_id, group_ids: [Number(id)] });
      router.push(`/app/revendicari/${c.id}`);
    } catch (e) {
      setActError(e instanceof Error ? e.message : "Eroare");
      setBusy(false);
    }
  };

  const candidates = data?.candidates.slice(0, 3) ?? [];
  const pending = data?.group.status === "pending";

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "u") decide("UNDO");
      if (!pending) return;
      if (["1", "2", "3"].includes(k) && candidates[Number(k) - 1]) decide("CONFIRM", candidates[Number(k) - 1].work.id);
      else if (k === "n") decide("REJECT");
      else if (k === "?") decide("UNSURE");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [candidates, decide, pending]);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <p className="text-sm text-zinc-500">Se încarcă…</p>;
  const g = data.group;

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href="/app/verificare" className="text-sm text-zinc-500 hover:text-zinc-800">← Coadă</Link>
        <Chip tone={statusTone(g.status)}>{t(STATUS, g.status)}</Chip>
      </div>
      {actError && <div className="mb-3"><ErrorBox>{actError}</ErrorBox></div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Din lista UCMR-ADA</h2>
          <Card className="p-4">
            <div className="text-lg font-semibold text-zinc-900">{g.title || <span className="italic text-zinc-400">fără titlu</span>}</div>
            <div className="text-sm text-zinc-600">{g.writers.join(" / ") || "fără autor"}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Chip>{g.line_count} {g.line_count === 1 ? "linie" : "linii"}</Chip>
              <Chip>{g.usage_units} utilizări</Chip>
              {g.flags.map((f) => <Chip key={f} tone="amber">{t(FLAG, f)}</Chip>)}
            </div>
            {data.lines.slice(0, 3).map((l) => (
              <dl key={l.cmo_line_id} className="mt-3 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 border-t border-zinc-100 pt-3 text-sm">
                <dt className="text-zinc-400">Listă</dt>
                <dd className="font-mono text-xs text-zinc-700">{l.source_code} · ID {l.cmo_line_id}{l.page ? ` · pag. ${l.page}` : ""}</dd>
                {SHOWN_CELLS.filter((c) => l.raw[c]).map((c) => (
                  <div key={c} className="contents">
                    <dt className="text-zinc-400">{c}</dt>
                    <dd className="break-words text-zinc-800">{l.raw[c]}</dd>
                  </div>
                ))}
              </dl>
            ))}
            {data.lines.length > 3 && <p className="mt-2 text-xs text-zinc-400">+ încă {data.lines.length - 3} linii identice</p>}
            <p className="mt-3 text-xs text-zinc-400">Valorile sunt exact cele din PDF. Lista nu conține sume și nici durata reală a piesei.</p>
          </Card>
        </section>

        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Opere din catalogul tău care seamănă</h2>
          <div className="space-y-3">
            {candidates.map((c, i) => (
              <CandidateCard key={c.work.id} c={c} n={i + 1} disabled={busy || !pending} onConfirm={() => decide("CONFIRM", c.work.id)} />
            ))}
            {candidates.length === 0 && <Card className="p-4 text-sm text-zinc-500">Niciun candidat.</Card>}
          </div>
        </section>
      </div>

      <div className="sticky bottom-16 mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white/95 p-3 backdrop-blur md:bottom-4">
        {pending ? (
          <>
            <select className={`${input} w-auto`} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motivul respingerii">
              {Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className={btnDanger} disabled={busy} onClick={() => decide("REJECT")}>Niciuna <kbd className="hidden md:inline">N</kbd></button>
            <button className={btnGhost} disabled={busy} onClick={() => decide("UNSURE")}>Nu sunt sigur <kbd className="hidden md:inline">?</kbd></button>
            <button className={`${btnGhost} ml-auto`} disabled={busy} onClick={goNext}>Sari peste</button>
          </>
        ) : (
          <>
            <span className="text-sm text-zinc-600">Decizie luată: <strong>{t(STATUS, g.status)}</strong></span>
            {g.status === "confirmed" && <button className={btnPrimary} disabled={busy} onClick={makeClaim}>Pregătește dosar</button>}
            <button className={`${btnGhost} ml-auto`} disabled={busy} onClick={() => decide("UNDO")}>Anulează decizia <kbd className="hidden md:inline">U</kbd></button>
          </>
        )}
      </div>

      {data.decisions.length > 0 && (
        <Card className="mt-5 p-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Istoric decizii</h2>
          <ul className="space-y-1 text-sm text-zinc-700">
            {data.decisions.map((d) => (
              <li key={d.id}>
                <span className="font-mono text-xs text-zinc-400">{new Date(d.ts).toLocaleString("ro-RO")}</span>{" "}
                <strong>{t(ACTION, d.action)}</strong> de {d.actor}{d.reason_code ? ` — ${t(REASON, d.reason_code)}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
