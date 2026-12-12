"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { Page, QueueItem } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { BAND, FLAG, KIND, STATUS, t } from "@/lib/ro";
import { bandTone, Card, Chip, Empty, ErrorBox, PageTitle, statusTone } from "@/components/ui";

const STATUSES = ["pending", "confirmed", "rejected", "unsure"] as const;
const BANDS = ["STRONG", "REVIEW"] as const;

function Queue() {
  const router = useRouter();
  const sp = useSearchParams();
  const status = sp.get("status") ?? "pending";
  const band = sp.get("band") ?? "";
  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (band) qs.set("band", band);
  const { data, error, loading } = useApi<Page<QueueItem>>(`/review/queue?${qs}`);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(sp);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/app/verificare?${next}`);
  };
  const pill = (on: boolean) =>
    `rounded-full px-3 py-1 text-sm font-medium ${on ? "bg-zinc-900 text-white" : "bg-white text-zinc-600 ring-1 ring-inset ring-zinc-200 hover:bg-zinc-50"}`;

  return (
    <>
      <PageTitle title="Coadă de verificare" sub="Linii din liste care seamănă cu o operă din catalogul tău. Tu decizi pentru fiecare." />
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button key={s} className={pill(status === s)} onClick={() => set("status", s)}>{t(STATUS, s)}</button>
        ))}
        <span className="mx-1 hidden w-px bg-zinc-200 sm:block" />
        <button className={pill(!band)} onClick={() => set("band", "")}>Toate</button>
        {BANDS.map((b) => (
          <button key={b} className={pill(band === b)} onClick={() => set("band", b)}>{t(BAND, b)}</button>
        ))}
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}
      {!loading && data && data.items.length === 0 && (
        <Empty>Nimic aici. Încarcă o listă și apasă „Rulează potrivirea” în Panou.</Empty>
      )}

      <div className="space-y-2">
        {data?.items.map((g) => (
          <Link key={g.group_id} href={`/app/verificare/${g.group_id}`}>
            <Card className="mb-2 p-4 transition hover:border-emerald-300">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-zinc-900">{g.title || <span className="italic text-zinc-400">fără titlu</span>}</div>
                  <div className="truncate text-sm text-zinc-500">{g.writers.join(" / ") || "fără autor"}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {g.top && <Chip tone={bandTone(g.top.band)}>{t(BAND, g.top.band)}</Chip>}
                  <Chip tone={statusTone(g.status)}>{t(STATUS, g.status)}</Chip>
                </div>
              </div>
              {g.top && (
                <div className="mt-2 text-sm text-zinc-700">
                  <span className="text-zinc-400">seamănă cu </span>
                  <span className="font-medium">{g.top.title}</span>
                  <span className="ml-2 font-mono text-xs text-zinc-400">scor {g.top.total.toFixed(1)}</span>
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                <span>{g.source_codes.join(", ")}</span>
                <span>· {t(KIND, g.kind)}</span>
                <span>· {g.line_count} {g.line_count === 1 ? "linie" : "linii"}</span>
                <span>· {g.usage_units} utilizări</span>
                {g.flags.map((f) => <Chip key={f} tone="amber">{t(FLAG, f)}</Chip>)}
              </div>
            </Card>
          </Link>
        ))}
      </div>
      {data && data.total > data.items.length && (
        <p className="mt-3 text-sm text-zinc-500">Se afișează {data.items.length} din {data.total}.</p>
      )}
    </>
  );
}

export default function QueuePage() {
  return (
    <Suspense>
      <Queue />
    </Suspense>
  );
}
