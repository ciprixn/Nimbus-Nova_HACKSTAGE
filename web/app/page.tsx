import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Brand, btnGhost, btnPrimary } from "@/components/ui";
import { CountUp, Reveal } from "@/components/motion";
import { LegalLinks } from "@/components/legal";
import { LandingMotion } from "@/components/landing-motion";
import ScrollReveal from "@/components/reactbits/ScrollReveal";
import SplitText from "@/components/reactbits/SplitText";
import { ThemeToggle } from "@/components/theme-toggle";
import { LedgerDemo } from "@/components/ledger-demo";

const STEPS = [
  { title: "Încarci catalogul", text: "Operele tale și autorii lor, dintr-un fișier CSV sau adăugate de mână." },
  { title: "Încarci listele UCMR-ADA", text: "PDF-urile publice „Neidentificate”. Fiecare fișier este citit rând cu rând și verificat înainte de import." },
  { title: "Vezi ce seamănă", text: "Pentru fiecare linie primești operele din catalog care se potrivesc, cu dovada pe fiecare câmp." },
  { title: "Tu decizi", text: "Confirmi sau respingi. Abia apoi se pregătește dosarul de revendicare, pe care îl semnezi și îl depui tu." },
];
const WHO = [
  { title: "Edituri muzicale", text: "Catalog mare, mulți autori, puțini oameni. Căutarea o face aplicația, decizia rămâne la voi." },
  { title: "Autori", text: "Compozitori și textieri care vor să vadă singuri dacă operele lor apar în liste." },
  { title: "Manageri", text: "Un singur cont pentru mai mulți autori, cu datele fiecăruia ținute separat." },
];
const RULES = [
  ["Nu depune nimic automat", "Aplicația pregătește documentele. Le semnezi și le depui tu."],
  ["Un om confirmă fiecare potrivire", "Scorul este o sugestie, niciodată o decizie."],
  ["Refuză potrivirea doar pe interpret", "Numele interpretului nu spune cine a scris piesa."],
  ["Nu afișează sume", "Listele publice UCMR-ADA nu conțin bani, așa că nu inventăm cifre."],
];
const STATS: [number, string][] = [[3, "liste publice citite"], [2006, "rânduri extrase"], [14, "coloane păstrate exact"], [0, "diferențe la verificare"]];

function Section({ id, n, title, children }: { id?: string; n: string; title: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-20 border-t border-zinc-200 px-5 py-20 md:py-28">
      <div className="grid gap-6 md:grid-cols-[10rem_1fr]">
        <div className="label pt-3">№ {n}</div>
        <h2 data-split className="font-display max-w-3xl text-4xl leading-[1.04] text-zinc-900 md:text-6xl">{title}</h2>
      </div>
      <div className="mt-12 md:mt-16">{children}</div>
    </section>
  );
}

/* A static, faithful miniature of the review screen. Names are invented. */
function ReviewFigure() {
  const ev: [string, string, string, boolean][] = [
    ["Titlu", "identic", "„drumul spre casa” · „Drumul spre casă”", true],
    ["Autor", "nume complet", "„popescu ana” · „Ana Popescu”", true],
    ["Textier", "nume de familie", "„ionescu m” · „Mihai Ionescu”", true],
    ["Interpret", "doar sprijin", "nu poate susține singur o potrivire", false],
  ];
  return (
    <figure className="card overflow-hidden rounded-xl">
      <div className="grid md:grid-cols-2">
        <div className="border-b border-zinc-200 p-5 md:border-b-0 md:border-r">
          <div className="label">Din lista UCMR-ADA</div>
          <div className="mt-3 text-lg font-semibold text-zinc-900">DRUMUL SPRE CASA</div>
          <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-y-1.5 text-sm">
            {[["Listă", "2026-004 · pag. 10"], ["Autor", "POPESCU ANA"], ["Textier", "IONESCU M."], ["Interpret", "ANA P."], ["Executii", "14"]].map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-zinc-500">{k}</dt><dd className="font-mono text-[13px] text-zinc-800">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="p-5">
          <div className="flex items-center justify-between">
            <div className="label">Din catalogul tău</div>
            <span className="stamp">Sugestie puternică</span>
          </div>
          <div className="mt-3 text-lg font-semibold text-zinc-900">Drumul spre casă</div>
          <div className="text-sm text-zinc-500">Ana Popescu, Mihai Ionescu</div>
          <ul className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200">
            {ev.map(([k, level, detail, ok]) => (
              <li key={k} className="grid grid-cols-[4.5rem_1fr] gap-x-3 py-2 text-sm">
                <span className="text-zinc-500">{k}</span>
                <span><span className={ok ? "font-medium text-emerald-700" : "text-zinc-600"}>{level}</span><span className="block text-xs text-zinc-500">{detail}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3 text-sm text-zinc-600">
        <span className="flex items-center gap-2"><kbd>1</kbd> Confirmă</span>
        <span className="flex items-center gap-2"><kbd>N</kbd> Niciuna</span>
        <span className="flex items-center gap-2"><kbd>?</kbd> Nu sunt sigur</span>
        <span className="flex items-center gap-2"><kbd>U</kbd> Anulează</span>
      </div>
      <figcaption className="sr-only">Ecranul de verificare: linia din listă în stânga, opera din catalog în dreapta, cu dovada pe fiecare câmp și tastele pentru decizie. Exemplu cu nume inventate.</figcaption>
    </figure>
  );
}

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <a href="#continut" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent">Sari la conținut</a>
      <LandingMotion />
      <div aria-hidden className="scroll-progress" />
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-bg">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="Regăsit, pagina principală"><Brand /></Link>
          <nav aria-label="Secțiuni" className="hidden gap-8 text-sm text-zinc-500 md:flex">
            <a className="hover:text-zinc-900" href="#cum">Cum funcționează</a>
            <a className="hover:text-zinc-900" href="#verificare">Verificarea</a>
            <a className="hover:text-zinc-900" href="#principii">Principii</a>
          </nav>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900">Intră</Link>
            <Link href="/inregistrare" className={`${btnPrimary} min-h-9 py-1.5`}>Creează cont</Link>
          </div>
        </div>
      </header>

      <main id="continut">
        <section className="mx-auto grid max-w-6xl items-end gap-12 px-5 pb-20 pt-16 md:pt-24 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div>
            <p className="enter label">Pentru edituri, autori și manageri</p>
            <h1 className="font-display mt-6 text-[3.4rem] leading-[0.95] text-zinc-900 sm:text-7xl lg:text-[5.6rem]">
              {["Muzica", "ta", "e", "pe", "o", "listă", "de"].map((w, i) => (
                <Fragment key={w + i}><span className="word"><span style={{ animationDelay: `${60 + i * 45}ms` }}>{w}</span></span>{" "}</Fragment>
              ))}
              <span className="word">
                <span className="relative" style={{ animationDelay: "375ms" }}>
                  <em className="text-accent">neidentificate</em>?
                  <svg aria-hidden viewBox="0 0 300 12" preserveAspectRatio="none" className="pen absolute -bottom-[0.02em] left-0 h-[0.14em] w-[92%]">
                    <path d="M2 8 C 60 2, 120 11, 180 5 S 270 4, 298 7" pathLength="1" />
                  </svg>
                </span>
              </span>
            </h1>
            <p className="enter mt-7 max-w-xl text-lg leading-relaxed text-zinc-600" style={{ animationDelay: "420ms" }}>
              UCMR-ADA publică liste cu piese folosite pentru care nu a putut stabili cui să plătească. Regăsit le compară cu
              catalogul tău și îți arată, cu dovezi, unde apar operele tale.
            </p>
            <div className="enter mt-9 flex flex-wrap gap-3" style={{ animationDelay: "480ms" }}>
              <Link href="/inregistrare" className={`${btnPrimary} min-h-12 px-6 text-base`}>Verifică-ți catalogul</Link>
              <Link href="/login" className={`${btnGhost} min-h-12 px-6 text-base`}>Am deja cont</Link>
            </div>
          </div>
          <div className="enter" style={{ animationDelay: "540ms" }}>
            <div data-parallax><LedgerDemo /></div>
            <p className="mt-3 text-xs text-zinc-500">Exemplu ilustrativ. Titlurile și numele din animație sunt inventate.</p>
          </div>
        </section>

        <section aria-label="Rezultate măsurate" className="border-y border-zinc-200">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
            {STATS.map(([n, l], i) => (
              <div key={l} className={`px-5 py-8 md:py-10 ${i % 2 ? "border-l border-zinc-200" : ""} ${i > 1 ? "max-md:border-t max-md:border-zinc-200" : ""} md:border-l md:first:border-l-0`}>
                <dd className="font-display text-6xl leading-none text-zinc-900 md:text-7xl"><CountUp value={n} /></dd>
                <dt className="mt-3 text-sm text-zinc-500">{l}</dt>
              </div>
            ))}
          </dl>
          <p className="mx-auto max-w-6xl border-t border-zinc-200 px-5 py-3 text-xs text-zinc-500">Măsurat în testele noastre pe trei liste publice UCMR-ADA, comparate celulă cu celulă cu o extragere independentă.</p>
        </section>

        <section aria-label="Pe scurt" className="mx-auto max-w-6xl px-5 py-24 md:py-36">
          <ScrollReveal enableBlur={false} baseOpacity={0.16} baseRotation={0} stagger={0.06}
            wordAnimationEnd="bottom 62%" textClassName="font-display max-w-5xl text-4xl leading-[1.12] text-zinc-900 md:text-6xl md:leading-[1.08]">
            Listele sunt PDF-uri cu sute sau mii de rânduri. Regăsit citește fiecare rând, îl compară cu operele tale și îți arată doar ce merită privit.
          </ScrollReveal>
        </section>

        <Section id="cum" n="01" title={<>De la PDF la dosar, <em>în patru pași.</em></>}>
          <ol data-steps className="relative border-b border-zinc-200">
            <li aria-hidden className="absolute inset-y-0 -left-3 w-px origin-top bg-accent md:-left-6" data-steps-line />
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 60}>
                <li className="row-link grid gap-x-6 gap-y-1 border-t border-zinc-200 py-6 md:grid-cols-[10rem_1fr_1.3fr] md:items-baseline">
                  <span className="font-mono text-sm tabular-nums text-accent">0{i + 1}</span>
                  <h3 className="text-xl font-semibold tracking-tight text-zinc-900 md:text-2xl">{s.title}</h3>
                  <p className="text-zinc-500">{s.text}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </Section>

        <Section id="verificare" n="02" title={<>Fiecare sugestie vine <em>cu dovada ei.</em></>}>
          <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:items-start">
            <Reveal><ReviewFigure /></Reveal>
            <Reveal delay={80}>
              <ul className="space-y-7">
                {[
                  ["Vezi exact ce scrie în listă", "Valorile sunt cele din PDF, neatinse, cu lista și pagina din care provin."],
                  ["Dovadă pe fiecare câmp", "Titlu, autor, textier: fiecare are propriul verdict. Interpretul doar sprijină, nu decide."],
                  ["Decizii din tastatură", "Confirmi, respingi sau sari peste fără mouse. Orice decizie se poate anula."],
                  ["Autorul confirmă de pe telefon", "Îi trimiți un link sau un cod QR și răspunde o singură dată."],
                  ["Jurnal care nu poate fi rescris", "Fiecare decizie este legată de cea dinainte. Orice modificare ulterioară se vede."],
                ].map(([t, d]) => (
                  <li key={t} className="border-l-2 border-zinc-200 pl-5">
                    <h3 className="font-semibold text-zinc-900">{t}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-500">{d}</p>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </Section>

        <Section n="03" title={<>Pentru cei care <em>scriu, editează sau reprezintă</em> muzică.</>}>
          <div className="grid border-y border-zinc-200 md:grid-cols-3">
            {WHO.map((w, i) => (
              <Reveal key={w.title} delay={i * 60} className={`py-8 md:px-8 md:first:pl-0 ${i ? "max-md:border-t md:border-l" : ""} border-zinc-200`}>
                <SplitText text={w.title} tag="h3" className="font-display text-3xl text-zinc-900" splitType="chars" delay={28} duration={0.8} mask textAlign="left" rootMargin="-40px" />
                <p className="mt-3 text-sm leading-relaxed text-zinc-500">{w.text}</p>
              </Reveal>
            ))}
          </div>
        </Section>

        <Section id="principii" n="04" title={<>Ce nu face, <em>intenționat.</em></>}>
          <ol className="border-b border-zinc-200">
            {RULES.map(([t, d], i) => (
              <Reveal key={t} delay={i * 60}>
                <li className="grid gap-x-6 gap-y-1 border-t border-zinc-200 py-6 md:grid-cols-[10rem_1fr_1.3fr] md:items-baseline">
                  <span className="font-mono text-sm tabular-nums text-zinc-500">0{i + 1}</span>
                  <h3 className="text-xl font-semibold tracking-tight text-zinc-900 md:text-2xl">{t}</h3>
                  <p className="text-zinc-500">{d}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </Section>

        <section className="border-t border-zinc-200">
          <div className="mx-auto grid max-w-6xl items-end gap-10 px-5 py-24 md:grid-cols-[1fr_auto] md:py-32">
            <Reveal>
              <h2 className="font-display max-w-3xl text-5xl leading-[1.02] text-zinc-900 md:text-7xl">Vezi dacă operele tale sunt <em className="text-accent">pe listă.</em></h2>
              <p className="mt-6 max-w-xl text-lg text-zinc-600">Încarci catalogul și o listă, iar în câteva minute ai prima coadă de verificat.</p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/inregistrare" className={`${btnPrimary} min-h-12 px-6 text-base`}>Creează cont</Link>
                <Link href="/login" className={`${btnGhost} min-h-12 px-6 text-base`}>Intră în cont</Link>
              </div>
            </Reveal>
            <span aria-hidden data-stamp className="stamp hidden text-3xl md:inline-block" style={{ padding: "14px 22px 10px", borderWidth: 3, borderRadius: 8 }}>Regăsit</span>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-zinc-500">
          <Brand size={22} />
          <span>Prototip al echipei Nimbus Nova, HACKSTAGE 2026. Nu este afiliat cu UCMR-ADA.</span>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
