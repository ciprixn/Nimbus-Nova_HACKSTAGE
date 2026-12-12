"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post, setAuthor, setToken } from "@/lib/api";
import { btnPrimary, ErrorBox, input } from "@/components/ui";

const TYPES = [
  { id: "publisher", title: "Editură", text: "Administrezi un catalog cu mai mulți autori." },
  { id: "author", title: "Autor", text: "Compozitor sau textier, pentru operele tale." },
  { id: "manager", title: "Manager", text: "Lucrezi pentru mai mulți autori." },
] as const;

export default function RegisterPage() {
  const router = useRouter();
  const [type, setType] = useState<(typeof TYPES)[number]["id"]>("author");
  const [f, setF] = useState({ name: "", account_name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await post<{ token: string }>("/auth/register", {
        ...f, account_type: type, account_name: type === "author" ? f.account_name || f.name : f.account_name,
      });
      setAuthor(null);
      setToken(res.token);
      router.replace("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Eroare");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-8">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-600 text-sm text-white">R</span>
          Regăsit
        </Link>
        <h1 className="text-xl font-semibold">Cont nou</h1>
        <div className="grid gap-2 sm:grid-cols-3">
          {TYPES.map((x) => (
            <button type="button" key={x.id} onClick={() => setType(x.id)}
              className={`rounded-xl border p-3 text-left ${type === x.id ? "border-emerald-600 bg-emerald-50" : "border-zinc-200 hover:bg-zinc-50"}`}>
              <div className="text-sm font-semibold text-zinc-900">{x.title}</div>
              <div className="mt-0.5 text-xs text-zinc-500">{x.text}</div>
            </button>
          ))}
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <label className="block text-sm font-medium text-zinc-700">Numele tău
          <input className={`${input} mt-1`} required value={f.name} onChange={set("name")} autoComplete="name" />
        </label>
        {type !== "author" && (
          <label className="block text-sm font-medium text-zinc-700">{type === "publisher" ? "Numele editurii" : "Numele firmei / agenției"}
            <input className={`${input} mt-1`} required value={f.account_name} onChange={set("account_name")} />
          </label>
        )}
        <label className="block text-sm font-medium text-zinc-700">E-mail
          <input className={`${input} mt-1`} type="email" required value={f.email} onChange={set("email")} autoComplete="email" />
        </label>
        <label className="block text-sm font-medium text-zinc-700">Parolă (minimum 8 caractere)
          <input className={`${input} mt-1`} type="password" minLength={8} required value={f.password} onChange={set("password")} autoComplete="new-password" />
        </label>
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Se creează…" : "Creează contul"}</button>
        <p className="text-center text-sm text-zinc-500">Ai deja cont? <Link className="font-medium text-emerald-700" href="/login">Intră</Link></p>
      </form>
    </div>
  );
}
