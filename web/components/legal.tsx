import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "./ui";

/** Team contact shown on the legal pages. NEXT_PUBLIC_CONTACT_EMAIL overrides it at build time. */
export const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "industries@astralisclient.com";
export const LEGAL_VERSION = "12 decembrie 2026";

export function Contact() {
  return CONTACT
    ? <a className="font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4" href={`mailto:${CONTACT}`}>{CONTACT}</a>
    : <>persoana care ți-a dat acces la Repertus (administratorul contului tău sau echipa Nimbus Nova)</>;
}

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <span className={className}>
      <Link href="/confidentialitate" className="underline-offset-4 hover:text-zinc-900 hover:underline">Confidențialitate</Link>
      <span aria-hidden> · </span>
      <Link href="/termeni" className="underline-offset-4 hover:text-zinc-900 hover:underline">Termeni</Link>
    </span>
  );
}

export function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-3 border-t border-zinc-200 py-9 md:grid-cols-[7rem_1fr]">
      <p className="label pt-1.5">№ {n}</p>
      <div>
        <h2 className="font-display text-2xl leading-tight text-zinc-900">{title}</h2>
        <div className="mt-4 max-w-2xl space-y-3 leading-relaxed text-zinc-700 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-zinc-900 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{children}</div>
      </div>
    </section>
  );
}

export function LegalShell({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="policy">
      <a href="#continut" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-on-primary">Sari la conținut</a>
      <header className="border-b border-zinc-200">
        <div className="mx-auto flex h-20 max-w-5xl items-center justify-between px-5">
          <Link href="/" aria-label="Repertus, prima pagină"><Brand size={24} /></Link>
          <LegalLinks className="text-sm text-zinc-500" />
        </div>
      </header>
      <main id="continut" className="mx-auto max-w-5xl px-5 pb-20 pt-14">
        <p className="label">Versiunea din {LEGAL_VERSION}</p>
        <h1 className="font-display mt-5 text-4xl leading-[1.12] text-zinc-900 md:text-5xl">{title}</h1>
        <p className="mb-12 mt-6 max-w-2xl text-lg leading-relaxed text-zinc-600">{lead}</p>
        {children}
      </main>
    </div>
  );
}
