"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { post, send, type AdminUser, type AuditEvent, type Page, type Run, type Settings, type Source } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { ACTION, ROLE, SOURCE_STATUS, t } from "@/lib/ro";
import { btnPrimary, Card, Chip, ErrorBox, input, PageTitle } from "@/components/ui";
import { useMe } from "../layout";

const TABS = ["Utilizatori", "Liste", "Rulări", "Jurnal", "Setări"] as const;

function Users({ onError }: { onError: (m: string) => void }) {
  const { data, reload } = useApi<Page<AdminUser>>("/admin/users");
  const [f, setF] = useState({ name: "", email: "", password: "", role: "reviewer" });
  const act = async (fn: () => Promise<unknown>) => {
    try { await fn(); await reload(); } catch (e) { onError(e instanceof Error ? e.message : "Eroare"); }
  };
  return (
    <>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500">
            <tr><th className="px-4 py-2">Nume</th><th>E-mail</th><th>Cont</th><th>Rol</th><th className="pr-4 text-right">Stare</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {data?.items.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2 font-medium text-zinc-900">{u.name}{u.is_superuser && <span className="ml-2"><Chip tone="blue">super</Chip></span>}</td>
                <td className="text-zinc-600">{u.email}</td>
                <td className="text-zinc-600">{u.account}</td>
                <td>
                  <select aria-label={`Rolul lui ${u.name}`} className="rounded-md border border-zinc-300 bg-zinc-50 px-2 py-1 text-sm text-zinc-900" value={u.role}
                    onChange={(e) => act(() => send("PATCH", `/admin/users/${u.id}`, { role: e.target.value }))}>
                    {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
                <td className="pr-4 text-right">
                  <button className="text-sm font-medium text-zinc-600 underline-offset-2 hover:underline"
                    onClick={() => act(() => send("PATCH", `/admin/users/${u.id}`, { active: !u.active }))}>
                    {u.active ? "Activ · dezactivează" : "Inactiv · activează"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="mt-4 p-4">
        <h3 className="mb-3 text-sm font-semibold text-zinc-800">Adaugă un coleg</h3>
        <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1.3fr_1fr_auto_auto]" onSubmit={(e) => { e.preventDefault(); act(async () => { await post("/admin/users", f); setF({ name: "", email: "", password: "", role: "reviewer" }); }); }}>
          <input className={input} name="name" aria-label="Nume" autoComplete="off" placeholder="Nume…" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className={input} name="email" aria-label="E-mail" autoComplete="off" spellCheck={false} placeholder="E-mail…" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <input className={input} name="new-password" aria-label="Parolă inițială" placeholder="Parolă inițială…" type="password" minLength={8} required autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <select name="role" aria-label="Rol" className={input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className={btnPrimary}>Adaugă</button>
        </form>
      </Card>
    </>
  );
}

function Sources() {
  const { data } = useApi<Page<Source & { failed_checks: { name: string; detail?: string }[] }>>("/admin/sources");
  return (
    <div className="space-y-2">
      {data?.items.map((s) => (
        <Card key={s.id} className="p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium text-zinc-900">{s.code || s.filename} <span className="font-normal text-zinc-500">· {s.rows ?? "–"} rânduri · {s.uploaded_by}</span></div>
            <Chip tone={s.status === "parsed" ? "green" : s.status === "parsing" ? "blue" : "red"}>{t(SOURCE_STATUS, s.status)}</Chip>
          </div>
          <div className="mt-1 break-all font-mono text-xs text-zinc-400">sha256 {s.sha256}</div>
          {s.failed_checks.length > 0 && <div className="mt-1 text-xs text-amber-700">Verificări cu probleme: {s.failed_checks.map((c) => c.name).join(", ")}</div>}
        </Card>
      ))}
    </div>
  );
}

function Runs() {
  const { data } = useApi<Page<Run>>("/admin/runs");
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="border-b border-zinc-200 text-xs text-zinc-500">
          <tr><th className="px-4 py-2">#</th><th>Pornită</th><th>De cine</th><th>Grupuri</th><th>Candidați</th><th>Stare</th></tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {data?.items.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2 font-mono text-xs">{r.id}</td>
              <td>{new Date(r.started_at).toLocaleString("ro-RO")}</td>
              <td className="text-zinc-600">{r.started_by}</td>
              <td className="tabular-nums">{r.groups}</td>
              <td className="tabular-nums">{r.candidates}</td>
              <td><Chip tone={r.status === "done" ? "green" : r.status === "running" ? "blue" : "red"}>{r.status}</Chip></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Audit() {
  const { data } = useApi<Page<AuditEvent>>("/admin/audit");
  const { data: v } = useApi<{ ok: boolean; checked: number }>("/admin/audit/verify");
  return (
    <>
      {v && (
        <div className={`mb-3 rounded-lg border px-4 py-3 text-sm ${v.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          {v.ok ? `Jurnal intact: ${v.checked} înregistrări verificate, lanțul de semnături este complet.` : "Jurnalul a fost modificat: lanțul de semnături nu se mai potrivește."}
        </div>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500">
            <tr><th className="px-4 py-2">Când</th><th>Cine</th><th>Decizie</th><th>Grup</th><th>Operă</th><th className="pr-4">Semnătură</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {data?.items.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2 text-xs text-zinc-600">{new Date(e.ts).toLocaleString("ro-RO")}</td>
                <td className="text-zinc-700">{e.actor}</td>
                <td>{t(ACTION, e.action)}</td>
                <td className="font-mono text-xs">{e.group_id}</td>
                <td className="font-mono text-xs">{e.work_id ?? "–"}</td>
                <td className="pr-4 font-mono text-xs text-zinc-400">{e.hash.slice(0, 12)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.items.length === 0 && <p className="p-4 text-sm text-zinc-500">Nicio decizie înregistrată încă.</p>}
      </Card>
    </>
  );
}

function SettingsTab({ onError }: { onError: (m: string) => void }) {
  const { data, reload } = useApi<Settings>("/admin/settings");
  const [strong, setStrong] = useState<string>("");
  const [review, setReview] = useState<string>("");
  const [saved, setSaved] = useState(false);
  if (!data) return null;
  const save = async (body: Partial<Settings>) => {
    try { await send("PUT", "/admin/settings", body); setSaved(true); await reload(); } catch (e) { onError(e instanceof Error ? e.message : "Eroare"); }
  };
  return (
    <Card className="max-w-xl space-y-4 p-4 text-sm">
      {!data.thresholds_calibrated && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
          Praguri necalibrate: valorile de mai jos sunt de pornire, nu au fost măsurate pe date etichetate.
        </div>
      )}
      <label className="block font-medium text-zinc-700">Prag „sugestie puternică” (scor minim)
        <input className={`${input} mt-1`} type="number" step="0.5" placeholder={String(data.strong_min)} value={strong} onChange={(e) => setStrong(e.target.value)} />
      </label>
      <label className="block font-medium text-zinc-700">Prag „de verificat” (scor minim)
        <input className={`${input} mt-1`} type="number" step="0.5" placeholder={String(data.review_min)} value={review} onChange={(e) => setReview(e.target.value)} />
      </label>
      <label className="flex items-center gap-3 text-zinc-800">
        <input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={data.llm_enabled} onChange={(e) => save({ llm_enabled: e.target.checked })} />
        Folosește un model AI pentru explicații (trimite date către un serviciu extern)
      </label>
      <div className="flex items-center gap-3">
        <button className={btnPrimary} onClick={() => save({ ...(strong ? { strong_min: Number(strong) } : {}), ...(review ? { review_min: Number(review) } : {}) })}>Salvează pragurile</button>
        {saved && <span className="text-emerald-700">Salvat. Se aplică la următoarea rulare.</span>}
      </div>
    </Card>
  );
}

function Admin() {
  const me = useMe();
  const router = useRouter();
  const sp = useSearchParams();
  const tab = TABS.find((x) => x === sp.get("tab")) ?? "Utilizatori";
  const setTab = (x: (typeof TABS)[number]) => router.replace(`/app/echipa?tab=${encodeURIComponent(x)}`, { scroll: false });
  const [err, setErr] = useState<string | null>(null);
  if (me && me.user.role !== "admin" && !me.user.is_superuser) return <ErrorBox>Doar administratorii pot vedea această pagină.</ErrorBox>;
  return (
    <>
      <PageTitle title="Echipă și setări" sub="Utilizatori, liste încărcate, rulări, jurnalul deciziilor și praguri." />
      <div role="tablist" aria-label="Secțiuni" className="team-tabs mb-4 flex gap-1 overflow-x-auto border-b border-zinc-200">
        {TABS.map((x) => (
          <button type="button" role="tab" aria-selected={tab === x} key={x} onClick={() => { setTab(x); setErr(null); }}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${tab === x ? "border-primary text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800"}`}>
            {x}
          </button>
        ))}
      </div>
      {err && <div className="mb-3"><ErrorBox>{err}</ErrorBox></div>}
      {tab === "Utilizatori" && <Users onError={setErr} />}
      {tab === "Liste" && <Sources />}
      {tab === "Rulări" && <Runs />}
      {tab === "Jurnal" && <Audit />}
      {tab === "Setări" && <SettingsTab onError={setErr} />}
    </>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <Admin />
    </Suspense>
  );
}
