"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { post, setAuthor, setToken } from "@/lib/api";
import { btnPrimary, ErrorBox, input } from "@/components/ui";
import { AuthShell } from "@/components/auth";

const TYPES = [
  { id: "publisher", title: "Editură", text: "Administrezi un catalog cu mai mulți autori." },
  { id: "author", title: "Autor", text: "Compozitor sau textier, pentru operele tale." },
  { id: "manager", title: "Manager", text: "Lucrezi pentru mai mulți autori." },
] as const;

export default function RegisterPage(){return <Suspense><RegisterForm/></Suspense>}
function RegisterForm() {
  const initial=useSearchParams().get("tip")
  const router = useRouter();
  const [type, setType] = useState<(typeof TYPES)[number]["id"]>(initial==="publisher"||initial==="manager"?initial:"author");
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
    <AuthShell wide title="Cont nou" sub="Alege cum folosești Repertus.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {TYPES.map((x) => (
            <button type="button" key={x.id} aria-pressed={type === x.id} onClick={() => setType(x.id)}
              className={`btn rounded-xl border p-3 text-left transition ${type === x.id ? "border-primary bg-zinc-100" : "border-zinc-200 hover:bg-zinc-50"}`}>
              <div className="text-sm font-semibold text-zinc-900">{x.title}</div>
              <div className="mt-0.5 text-xs text-zinc-500">{x.text}</div>
            </button>
          ))}
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <label className="block text-sm font-medium text-zinc-700">Numele tău
          <input className={`${input} mt-1`} name="name" required value={f.name} onChange={set("name")} autoComplete="name" />
        </label>
        {type !== "author" && (
          <label className="block text-sm font-medium text-zinc-700">{type === "publisher" ? "Numele editurii" : "Numele firmei / agenției"}
            <input className={`${input} mt-1`} name="organization" autoComplete="organization" required value={f.account_name} onChange={set("account_name")} />
          </label>
        )}
        <label className="block text-sm font-medium text-zinc-700">E-mail
          <input className={`${input} mt-1`} type="email" name="email" spellCheck={false} required value={f.email} onChange={set("email")} autoComplete="email" />
        </label>
        <label className="block text-sm font-medium text-zinc-700">Parolă (minimum 8 caractere)
          <input className={`${input} mt-1`} type="password" name="new-password" minLength={8} required value={f.password} onChange={set("password")} autoComplete="new-password" />
        </label>
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Se creează…" : "Creează contul"}</button>
        <p className="text-xs leading-relaxed text-zinc-500">Creând contul, accepți <Link className="underline underline-offset-4 hover:text-zinc-900" href="/termeni">Termenii</Link> și confirmi că ai citit pagina de <Link className="underline underline-offset-4 hover:text-zinc-900" href="/confidentialitate">Confidențialitate</Link>. Păstrăm doar numele, e-mailul și numele contului.</p>
        <p className="text-center text-sm text-zinc-500">Ai deja cont? <Link className="font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4 hover:text-primary" href="/login">Intră</Link></p>
      </form>
    </AuthShell>
  );
}
