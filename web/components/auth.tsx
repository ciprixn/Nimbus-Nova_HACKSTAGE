import Link from "next/link";
import type { ReactNode } from "react";
import { LegalLinks } from "./legal";
import { Brand } from "./ui";
import { RecordArt } from "./record";
import { ThemeToggle } from "./theme-toggle";
export function AuthShell({
  title,
  sub,
  children,
  wide,
}: {
  title: string;
  sub: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="auth-page">
      <header>
        <Link href="/">
          <Brand />
        </Link>
        <div className="flex items-center gap-5">
          <Link href="/">Înapoi la site ↗</Link>
          <ThemeToggle />
        </div>
      </header>
      <main>
        <div className="auth-art">
          <RecordArt slide={wide ? 1 : 2} />
          <p>
            {wide ? "Primul tău" : "Înapoi în"} <em>catalog.</em>
          </p>
        </div>
        <div className="auth-form">
          <div style={{ maxWidth: wide ? 490 : 390 }}>
            <h1>{title}</h1>
            <p>{sub}</p>
            {children}
          </div>
        </div>
      </main>
      <footer>
        <LegalLinks />
      </footer>
    </div>
  );
}
