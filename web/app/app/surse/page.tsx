"use client";
import { FileText, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { upload, type Page, type Source } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { CHECK, KIND, SOURCE_STATUS, t } from "@/lib/ro";
import { btnPrimary, Card, Chip, Empty, ErrorBox, PageTitle } from "@/components/ui";

const tone = (s: Source["status"]) => (s === "parsed" ? "green" : s === "parsing" ? "blue" : "red");

export default function SourcesPage() {
  const { data, error, reload } = useApi<Page<Source>>("/sources");
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [upError, setUpError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const parsing = data?.items.some((s) => s.status === "parsing");
  useEffect(() => {
    if (!parsing) return;
    const id = setInterval(reload, 1500);
    return () => clearInterval(id);
  }, [parsing, reload]);

  // Several lists can be picked at once; they are sent one after another so one bad file does not stop the rest.
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUpError(null);
    const failed: string[] = [];
    for (let i = 0; i < files.length; i++) {
      setBusy(files.length > 1 ? `Se încarcă ${i + 1} din ${files.length}…` : "Se încarcă…");
      try {
        await upload<Source>("/sources", files[i]);
      } catch (err) {
        failed.push(`${files[i].name}: ${err instanceof Error ? err.message : "Eroare"}`);
      }
    }
    if (failed.length > 0) setUpError(failed.join(" · "));
    setBusy(null);
    if (fileRef.current) fileRef.current.value = "";
    await reload();
  }

  return (
    <>
      <PageTitle
        title="Liste UCMR-ADA"
        sub="Încarcă PDF-urile „Neidentificate” descărcate de pe ucmr-ada.ro. Poți alege mai multe fișiere odată. Fiecare fișier este verificat înainte de import."
        action={
          <>
            <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={onFile} />
            <button className={btnPrimary} disabled={busy !== null} onClick={() => fileRef.current?.click()}>
              {busy ?? "Încarcă PDF-uri"}
            </button>
          </>
        }
      />
      {error && <ErrorBox>{error}</ErrorBox>}
      {upError && <ErrorBox>{upError}</ErrorBox>}
      {data && data.items.length === 0 && <Empty>Nicio listă încărcată încă.</Empty>}

      <div className="stagger space-y-3">
        {data?.items.map((s) => (
          <Card key={s.id} className="p-4">
            <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" aria-expanded={open===s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
              <span className="source-icon"><FileText size={23}/></span>
              <div className="grow">
                <div className="font-medium text-zinc-900">Neidentificate {s.code || s.filename}</div>
                <div className="text-sm text-zinc-500">
                  {t(KIND, s.kind)} · {s.rows ?? "–"} rânduri · {s.pages ?? "–"} pagini · {new Date(s.uploaded_at).toLocaleString("ro-RO")}
                </div>
              </div>
              <Chip tone={tone(s.status)}>{t(SOURCE_STATUS, s.status)}</Chip><ChevronDown size={18} className={open===s.id?"rotate-180":""}/>
            </button>
            {s.error && <div className="mt-3"><ErrorBox>{s.error}</ErrorBox></div>}
            {open === s.id && s.checks.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-sm">
                {s.checks.map((c) => (
                  <li key={c.name} className="flex items-start gap-2">
                    <span className={c.ok ? "text-emerald-600" : c.blocking ? "text-rose-600" : "text-amber-600"}>{c.ok ? "✓" : c.blocking ? "✕" : "!"}</span>
                    <span className="text-zinc-700">{t(CHECK, c.name)}</span>
                    {c.detail && <span className="text-zinc-400">{c.detail}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
