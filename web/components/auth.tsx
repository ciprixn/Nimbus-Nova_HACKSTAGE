import Link from "next/link";
import type { ReactNode } from "react";
import { LegalLinks } from "./legal";
import { Brand } from "./ui";
import { Waves } from "./fx/waves";

export function AuthShell({ title, sub, children, wide }: { title: string; sub: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="deep relative hidden flex-col justify-between overflow-hidden border-r border-zinc-200 p-10 lg:flex">
        <Waves center={0.5} className="absolute inset-x-0 bottom-0 h-[52%] w-full" />
        <Link href="/" className="relative"><Brand /></Link>
        <div className="relative">
          <p className="font-display text-4xl leading-[1.12] text-zinc-900">Fiecare potrivire, <em>confirmată de un om.</em></p>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-zinc-500">Regăsit compară listele publice de opere neidentificate cu catalogul tău. Nu depune nimic în locul tău și nu afișează sume pe care nimeni nu le cunoaște.</p>
        </div>
        <span className="stamp relative self-start text-xs">Regăsit</span>
      </aside>
      <main className="grid place-items-center px-5 py-10">
        <div className={`enter w-full ${wide ? "max-w-md" : "max-w-sm"}`}>
          <Link href="/" className="mb-10 inline-block lg:hidden"><Brand /></Link>
          <h1 className="font-display text-3xl leading-[1.12] text-zinc-900">{title}</h1>
          <p className="mb-7 mt-2.5 text-sm text-zinc-500">{sub}</p>
          {children}
          <p className="mt-10 text-xs text-zinc-500"><LegalLinks /></p>
        </div>
      </main>
    </div>
  );
}
