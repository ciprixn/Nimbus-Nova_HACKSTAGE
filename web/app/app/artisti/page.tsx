"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getAuthor, post, setAuthor, type Page, type RosterEntry } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { btnGhost, btnPrimary, Card, Chip, Empty, ErrorBox, input, PageTitle } from "@/components/ui";

export default function RosterPage() {
  const router = useRouter();
  const { data, error, reload } = useApi<Page<RosterEntry>>("/roster");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const current = getAuthor();

  const pick = (a: { id: number; name: string } | null) => {
    setAuthor(a);
    window.location.assign("/app");
  };

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await post("/roster", { name, email: email || null });
      setName("");
      setEmail("");
      await reload();
      router.refresh();
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Eroare");
    }
  }

  return (
    <>
      <PageTitle title="Autorii mei" sub="Fiecare autor are catalogul, listele și deciziile lui, separate. Alege pentru cine lucrezi acum." />
      {error && <ErrorBox>{error}</ErrorBox>}
      {err && <ErrorBox>{err}</ErrorBox>}
      {data && data.items.length === 0 && <Empty>Niciun autor adăugat încă.</Empty>}
      <div className="artist-grid stagger grid gap-3 md:grid-cols-2">
        {data?.items.map((a) => (
          <Card key={a.id} className="flex items-center justify-between gap-3 p-4">
            <div>
              <div className="font-medium text-zinc-900">{a.name}</div>
              <div className="text-sm text-zinc-500">{a.email || "fără e-mail"}</div>
            </div>
            {current?.id === a.id ? (
              <div className="flex items-center gap-2">
                <Chip tone="green">activ</Chip>
                <button className={btnGhost} onClick={() => pick(null)}>Ieși</button>
              </div>
            ) : (
              <button className={btnPrimary} onClick={() => pick({ id: a.id, name: a.name })}>Lucrează pentru</button>
            )}
          </Card>
        ))}
      </div>
      <Card className="mt-5 p-4">
        <h2 className="mb-3 text-sm font-semibold text-zinc-800">Adaugă un autor</h2>
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input className={`${input} max-w-xs`} placeholder="Nume" required value={name} onChange={(e) => setName(e.target.value)} />
          <input className={`${input} max-w-xs`} placeholder="E-mail (opțional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className={btnPrimary}>Adaugă</button>
        </form>
      </Card>
    </>
  );
}
