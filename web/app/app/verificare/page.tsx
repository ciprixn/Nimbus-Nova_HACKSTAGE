"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { Page, QueueItem } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { BAND, FLAG, KIND, STATUS, t } from "@/lib/ro";
import { bandTone, Chip, Empty, ErrorBox, PageTitle, Pill, Skeleton, statusTone } from "@/components/ui";

const STATUSES = ["pending", "confirmed", "rejected", "unsure"] as const;
const BANDS = ["STRONG", "REVIEW"] as const;
const nf = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 });

function Queue() {
  const router = useRouter();
  const sp = useSearchParams();
  const status = sp.get("status") ?? "pending";
  const band = sp.get("band") ?? "";
  const qs = new URLSearchParams({ status });
  if (band) qs.set("band", band);
  const { data, error, loading } = useApi<Page<QueueItem>>(`/review/queue?${qs}`);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(sp);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/app/verificare?${next}`, { scroll: false });
  };

  return (
    <>
      <PageTitle title="Potriviri" sub="Compară titlurile și autorii cu datele din catalog. Deschide o sugestie pentru a lua o decizie." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Stare" className="flex flex-wrap gap-2">
          {STATUSES.map((s) => <Pill key={s} on={status === s} onClick={() => set("status", s)}>{t(STATUS, s)}</Pill>)}
        </div>
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-zinc-300 sm:block" />
        <div role="group" aria-label="Încredere" className="flex flex-wrap gap-2">
          <Pill on={!band} onClick={() => set("band", "")}>Toate</Pill>
          {BANDS.map((b) => <Pill key={b} on={band === b} onClick={() => set("band", b)}>{t(BAND, b)}</Pill>)}
        </div>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}
      {loading && !data && <Skeleton />}
      {!loading && data && data.items.length === 0 && (
        <Empty>
          {status === "pending"
            ? <>Nimic în așteptare. Încarcă o listă și rulează potrivirea din <Link href="/app" className="font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4">Panou</Link>.</>
            : "Nicio potrivire cu această stare."}
        </Empty>
      )}

      {data && data.items.length > 0 && (
        <ul className="queue-sheet stagger overflow-hidden rounded-xl border border-zinc-200">
          {data.items.map((g) => (
            <li key={g.group_id} className="border-b border-zinc-200 last:border-b-0" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 84px" }}>
              <Link href={`/app/verificare/${g.group_id}`} className="row-link grid gap-x-6 gap-y-2 px-4 py-4 md:grid-cols-[1.1fr_1.1fr_auto] md:items-center md:px-5">
                <div className="min-w-0 queue-title">
                  <div className="truncate font-medium text-zinc-900">{g.title || <span className="text-zinc-500">fără titlu</span>}</div>
                  <div className="truncate text-sm text-zinc-500">{g.writers.join(" / ") || "fără autor"}</div>
                </div>
                <div className="min-w-0 text-sm">
                  {g.top ? (
                    <>
                      <div className="truncate text-zinc-800"><span className="text-zinc-500">seamănă cu </span>{g.top.title}</div>
                      <div className="truncate font-mono text-xs tabular-nums text-zinc-500">
                        scor {nf.format(g.top.total)} · {g.source_codes.join(", ")} · {t(KIND, g.kind)} · {g.line_count} {g.line_count === 1 ? "linie" : "linii"}
                      </div>
                    </>
                  ) : <span className="text-zinc-500">niciun candidat</span>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                  {g.flags.map((f) => <Chip key={f} tone="amber">{t(FLAG, f)}</Chip>)}
                  {g.top && <Chip tone={bandTone(g.top.band)}>{t(BAND, g.top.band)}</Chip>}
                  {status !== g.status && <Chip tone={statusTone(g.status)}>{t(STATUS, g.status)}</Chip>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.items.length && (
        <p className="mt-3 text-sm tabular-nums text-zinc-500">Se afișează {data.items.length} din {data.total}.</p>
      )}
    </>
  );
}

export default function QueuePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Queue />
    </Suspense>
  );
}
