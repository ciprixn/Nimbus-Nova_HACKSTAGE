"use client";
import Support from "@/components/support";
import { useState } from "react";
import { deleteAccount, download } from "@/lib/api";
import { btnDanger, btnGhost, Card, ErrorBox, PageTitle } from "@/components/ui";
import { useMe } from "../layout";

const ROLE: Record<string, string> = { admin: "administrator", reviewer: "verificator", viewer: "doar citire" };

export default function AccountPage() {
  const me = useMe();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const home = me.home_account ?? me.account;
  const isAdmin = me.user.role === "admin";

  async function exportData() {
    setBusy("export");
    setError(null);
    try {
      await download("/me/export", "regasit_export.json");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Descărcarea a eșuat.");
    } finally {
      setBusy(null);
    }
  }

  async function erase() {
    setBusy("delete");
    setError(null);
    try {
      await deleteAccount();
      window.location.assign("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ștergerea a eșuat.");
      setBusy(null);
    }
  }

  return (
    <>
      <PageTitle title="Contul meu" sub="Datele tale și ce poți face cu ele." />
      <div className="max-w-2xl space-y-5">
        {error && <ErrorBox>{error}</ErrorBox>}

        <Card className="p-5">
          <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-sm">
            <dt className="text-zinc-500">Nume</dt><dd className="text-zinc-900">{me.user.name}</dd>
            <dt className="text-zinc-500">E-mail</dt><dd className="break-all text-zinc-900">{me.user.email}</dd>
            <dt className="text-zinc-500">Rol</dt><dd className="text-zinc-900">{ROLE[me.user.role] ?? me.user.role}</dd>
            <dt className="text-zinc-500">Cont</dt><dd className="text-zinc-900">{home.name}</dd>
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="font-display text-lg text-zinc-900">O copie a datelor tale</h2>
          <p className="mt-1 text-sm leading-relaxed text-zinc-600">Un fișier JSON cu tot ce păstrăm despre contul tău: utilizatori, catalog, liste, decizii și dosare.</p>
          <button type="button" onClick={exportData} disabled={busy !== null} className={`${btnGhost} mt-4`}>
            {busy === "export" ? "Se pregătește…" : "Descarcă datele mele"}
          </button>
        </Card>

        <Support />

        <Card className="border-rose-200 p-5">
          <h2 className="font-display text-lg text-zinc-900">Șterge contul</h2>
          <p className="mt-1 text-sm leading-relaxed text-zinc-600">
            {isAdmin
              ? "Îți ștergem utilizatorul. Dacă ești singurul administrator, se șterge tot contul: catalogul, listele și fișierele PDF încărcate, deciziile și dosarele, iar la un cont de manager și autorii pe care îi reprezinți. Dacă mai există un administrator, contul rămâne, iar numele și e-mailul tău dispar din evidențe."
              : "Îți ștergem utilizatorul. Contul din care faci parte rămâne, iar numele și e-mailul tău dispar din evidențe."}
            {" "}Ștergerea nu poate fi anulată.
          </p>
          <label className="mt-4 flex items-start gap-2.5 text-sm text-zinc-800">
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
            Am înțeles că datele nu mai pot fi recuperate.
          </label>
          <button type="button" onClick={erase} disabled={!sure || busy !== null} className={`${btnDanger} mt-4 disabled:cursor-not-allowed disabled:opacity-50`}>
            {busy === "delete" ? "Se șterge…" : "Șterge contul definitiv"}
          </button>
        </Card>
      </div>
    </>
  );
}
