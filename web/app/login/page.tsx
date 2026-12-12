"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post, setToken, setAuthor, type User } from "@/lib/api";
import { btnPrimary, ErrorBox, input } from "@/components/ui";
import { AuthShell } from "@/components/auth";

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
      const res = await post<{ token: string; user: User }>("/auth/login", { email, password });
      if (res.user.is_superuser) {
        sessionStorage.setItem("regasit_platform", res.token);
        router.replace("/admin");
        return;
      }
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
    <AuthShell title="Bine ai revenit" sub="Intră ca să vezi ce s-a găsit în liste.">
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox>{error}</ErrorBox>}
        <label className="block text-sm font-medium text-zinc-700">
          E-mail
          <input className={`${input} mt-1.5`} type="email" name="email" autoComplete="username" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm font-medium text-zinc-700">
          Parolă
          <input className={`${input} mt-1.5`} type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className={`${btnPrimary} w-full py-3`} disabled={busy}>{busy ? "Se verifică…" : "Intră în cont"}</button>
        <p className="text-center text-sm text-zinc-500">Nu ai cont? <Link className="font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4 hover:text-primary" href="/inregistrare">Creează unul</Link></p>
      </form>
    </AuthShell>
  );
}
