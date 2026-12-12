"use client";
import Link from "next/link";
import { LegalLinks } from "@/components/legal";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, PageTitle } from "@/components/ui";
import { extraNav, useMe } from "../layout";

export default function MorePage() {
  const me = useMe();
  if (!me) return null;
  return (
    <>
      <PageTitle title="Bibliotecă și setări" />
      <div className="stagger space-y-2">
        {extraNav(me).map((n) => (
          <Link key={n.href} href={n.href}>
            <Card className="mb-2 flex items-center justify-between p-4 font-medium text-zinc-900">
              {n.label}
              <span className="text-zinc-400">›</span>
            </Card>
          </Link>
        ))}
      </div>
      <Link href="/app/cont">
        <Card className="mt-2 flex items-center justify-between p-4 font-medium text-zinc-900">
          Contul meu
          <span className="text-zinc-400">›</span>
        </Card>
      </Link>
      <p className="mt-6 text-sm text-zinc-500">
        {me.user.name} · {me.user.email}
      </p>
      <p className="mt-3 flex items-center gap-3 text-sm text-zinc-500">
        <LegalLinks />
        <ThemeToggle />
      </p>
    </>
  );
}
