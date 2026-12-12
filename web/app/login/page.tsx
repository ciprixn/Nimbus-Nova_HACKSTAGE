"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post, setToken } from "@/lib/api";
import { btnPrimary, ErrorBox, input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await post<{ token: string }>("/auth/login", { email, password });
      setToken(res.token);
      router.replace("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Eroare");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-200 bg-white p-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-600 text-sm text-white">R</span>
          Regăsit
        </Link>
        <h1 className="text-xl font-semibold">Intră în cont</h1>
        {error && <ErrorBox>{error}</ErrorBox>}
        <label className="block text-sm font-medium text-zinc-700">
          E-mail
          <input className={`${input} mt-1`} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm font-medium text-zinc-700">
          Parolă
          <input className={`${input} mt-1`} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Se verifică…" : "Intră"}</button>
        <p className="text-center text-sm text-zinc-500">Nu ai cont? <Link className="font-medium text-emerald-700" href="/inregistrare">Creează unul</Link></p>
      </form>
    </div>
  );
}
