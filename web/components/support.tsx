"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { btnPrimary, Card, ErrorBox, input } from "@/components/ui";
type Ticket = {
  id: number;
  subject: string;
  message: string;
  answer: string;
  status: "open" | "closed" | "answered";
};
export default function Support() {
  const { data, error, reload } = useApi<{ items: Ticket[] }>("/support");
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  return (
    <Card className="space-y-3 p-5 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg text-zinc-900">Suport</h2>
        <button onClick={reload}>Reîncarcă</button>
      </div>
      {(err || error) && <ErrorBox>{err || error}</ErrorBox>}
      {data?.items.map((t) => (
        <details
          key={t.id}
          className="rounded-lg border border-zinc-200 p-3 break-words"
        >
          <summary>
            #{t.id} · {t.subject} ·{" "}
            {
              { open: "Deschis", closed: "Închis", answered: "Cu răspuns" }[
                t.status
              ]
            }
          </summary>
          <p className="mt-2 whitespace-pre-wrap">{t.message}</p>
          {t.answer && (
            <p className="mt-3 whitespace-pre-wrap">
              <b>Răspunsul echipei</b>
              <br />
              {t.answer}
            </p>
          )}
        </details>
      ))}
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          setBusy(true);
          setErr("");
          try {
            await post("/support", Object.fromEntries(new FormData(f)));
            f.reset();
            await reload();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block">
          Subiect
          <input name="subject" required maxLength={100} className={input} />
        </label>
        <label className="block">
          Ce problemă ai întâmpinat?
          <textarea
            name="message"
            rows={3}
            className={input}
            required
            maxLength={3000}
            placeholder="Nu include parole sau date bancare."
          />
        </label>
        <button className={btnPrimary} disabled={busy}>
          Trimite tichet
        </button>
      </form>
    </Card>
  );
}
