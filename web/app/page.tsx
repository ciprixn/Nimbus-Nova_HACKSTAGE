import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { Brand, btnGhost, btnPrimary } from "@/components/ui";
import { CountUp, Reveal } from "@/components/motion";
import { LegalLinks } from "@/components/legal";
import { LandingMotion } from "@/components/landing-motion";
import ScrollReveal from "@/components/reactbits/ScrollReveal";
import SplitText from "@/components/reactbits/SplitText";
import { MotionHint, MotionToggle, PaletteToggle, ThemeToggle } from "@/components/theme-toggle";
import { Vinyl } from "@/components/vinyl";
import { Waves } from "@/components/fx/waves";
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

function Heading({ n, title, lead }: { n: number; title: ReactNode; lead?: string }) {
  return (
    <div className="max-w-4xl">
      <span className="font-display inline-grid h-10 min-w-10 place-items-center rounded-full bg-primary px-3 text-base text-on-primary">{n}</span>
      <h2 data-split className="font-display mt-6 text-3xl leading-[1.1] text-zinc-900 md:text-[3.4rem]">{title}</h2>
      {lead && <p className="mt-5 max-w-2xl text-lg text-zinc-600">{lead}</p>}
    </div>
  );
}

function Star() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="mx-5 h-[0.55em] w-[0.55em] shrink-0 md:mx-8" fill="currentColor">
      <path d="M12 0l2.6 8.1L22.4 5l-4.6 7 4.6 7-7.8-3.1L12 24l-2.6-8.1L1.6 19l4.6-7-4.6-7 7.8 3.1z" />
    </svg>
  );
}

/* Decorative poster band. The words are the product's own promises; three copies so the loop never shows a gap. */
function Marquee({ dir, outline = false }: { dir: 1 | -1; outline?: boolean }) {
  const words = ["Neidentificate", "Regăsit", "Confirmat de un om", "Fără sume inventate"];
  return (
    <div className="marquee">
      <div data-marquee={dir} className="marquee-track font-display text-5xl leading-[1.25] md:text-[5.5rem]">
        {[0, 1, 2].map((k) => (
          <span key={k} className="flex shrink-0 items-center">
            {words.map((w) => (
              <span key={w} className="flex items-center"><span className={outline ? "outline-text" : ""}>{w}</span><Star /></span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

/* Equalizer bars: height %, duration ms, start offset ms. Fixed values so server and browser render the same. */
const EQ: [number, number, number][] = Array.from({ length: 56 }, (_, i) => [34 + ((i * 37) % 67), 520 + ((i * 131) % 780), (i * 97) % 900]);

const STEP_TONE = ["deep border border-zinc-200", "blk blk-2", "blk blk-1", "blk blk-3"];
const WHO_TONE = ["bg-pop1", "bg-pop2", "bg-pop3"];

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
          <div className="mt-3 text-lg font-semibold text-zinc-900">Drumul Spre Casa</div>
          <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-y-1.5 text-sm">
            {[["Listă", "2026-004 · pag. 10"], ["Autor", "Popescu Ana"], ["Textier", "Ionescu M."], ["Interpret", "Ana P."], ["Executii", "14"]].map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-zinc-500">{k}</dt><dd className="text-zinc-800">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="p-5">
          <div className="flex items-center justify-between">
            <div className="label">Din catalogul tău</div>
            <span data-stamp className="stamp">Sugestie puternică</span>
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
    <div className="grain overflow-x-clip">
      <div aria-hidden className="curtain"><i /><i /><i>Regăsit</i></div>
      <div aria-hidden data-cursor className="cursor-dot" />
      <a href="#continut" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-on-primary">Sari la conținut</a>
      <LandingMotion />
      <div aria-hidden className="scroll-progress" />
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-bg">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="Regăsit, pagina principală"><Brand /></Link>
          <nav aria-label="Secțiuni" className="hidden gap-8 text-sm font-medium text-zinc-600 md:flex">
            <a className="hover:text-zinc-900" href="#cum">Cum funcționează</a>
            <a className="hover:text-zinc-900" href="#verificare">Verificarea</a>
            <a className="hover:text-zinc-900" href="#principii">Principii</a>
          </nav>
          <div className="flex items-center gap-1">
            <PaletteToggle />
            <ThemeToggle />
            <Link href="/login" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 sm:block">Intră</Link>
            <Link href="/inregistrare" className={`${btnPrimary} min-h-9 py-1.5`}>Creează cont</Link>
          </div>
        </div>
      </header>

      <main id="continut">
        <div className="deep relative overflow-hidden">
          <Waves className="absolute inset-x-0 bottom-0 h-[58%] w-full" />
          <section className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-44 pt-14 md:pb-60 md:pt-24 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
            <div>
              <p className="enter inline-flex items-center gap-2 rounded-full border border-zinc-300 px-3 py-1 text-sm text-zinc-700" style={{ animationDelay: "700ms" }}>
                <span aria-hidden className="h-2 w-2 rounded-full bg-pop3" />Pentru edituri, autori și manageri
              </p>
              <h1 className="font-display mt-7 text-[2.25rem] font-bold leading-[1.14] text-zinc-900 sm:text-6xl lg:text-[4rem]">
                {["Muzica", "ta", "e", "pe", "o", "listă", "de"].map((w, i) => (
                  <Fragment key={w + i}><span className="word"><span style={{ animationDelay: `${760 + i * 45}ms` }}>{w}</span></span>{" "}</Fragment>
                ))}
                <span className="word"><span style={{ animationDelay: "1075ms" }}><span data-scramble className="hl">neidentificate</span>?</span></span>
              </h1>
              <p className="enter mt-8 max-w-xl text-lg leading-relaxed text-zinc-700" style={{ animationDelay: "1120ms" }}>
                UCMR-ADA publică liste cu piese folosite pentru care nu a putut stabili cui să plătească. Regăsit le compară cu
                catalogul tău și îți arată, cu dovezi, unde apar operele tale.
              </p>
              <div className="enter mt-9 flex flex-wrap gap-3" style={{ animationDelay: "1180ms" }}>
                <span data-magnetic className="inline-block"><Link href="/inregistrare" className={`${btnPrimary} min-h-12 px-6 text-base`}>Verifică-ți catalogul</Link></span>
                <span data-magnetic className="inline-block"><Link href="/login" className={`${btnGhost} min-h-12 bg-bg px-6 text-base`}>Am deja cont</Link></span>
              </div>
              <MotionHint />
            </div>
            <div className="enter relative" style={{ animationDelay: "1240ms" }}>
              <Vinyl className="absolute -right-24 -top-24 w-72 md:-right-40 md:-top-32 md:w-[27rem]" />
              <div data-parallax className="relative"><div data-tilt><LedgerDemo /></div></div>
              <p className="relative mt-3 text-sm text-zinc-500">Exemplu ilustrativ. Titlurile și numele din animație sunt inventate.</p>
            </div>
          </section>
        </div>

        <div aria-hidden className="blk blk-1 relative z-10 -my-8 -rotate-2 scale-x-110 py-5 md:-my-12 md:py-7">
          <Marquee dir={1} />
          <Marquee dir={-1} outline />
        </div>

        <section aria-label="Rezultate măsurate" className="blk blk-2 relative overflow-hidden">
          <div aria-hidden className="eq">{EQ.map(([hgt, dur, dl], i) => <i key={i} style={{ "--h": `${hgt}%`, "--t": `${dur}ms`, "--dl": `-${dl}ms` } as CSSProperties} />)}</div>
          <dl className="relative mx-auto grid max-w-6xl grid-cols-2 gap-y-10 px-5 pb-14 pt-24 md:grid-cols-4 md:pb-20 md:pt-36">
            {STATS.map(([n, l]) => (
              <div key={l}>
                <dd className="font-display text-6xl font-bold leading-none text-zinc-900 md:text-7xl"><CountUp value={n} /></dd>
                <dt className="mt-3 text-base text-zinc-800">{l}</dt>
              </div>
            ))}
          </dl>
          <p className="relative mx-auto max-w-6xl px-5 pb-8 text-sm text-zinc-800">Măsurat în testele noastre pe trei liste publice UCMR-ADA, comparate celulă cu celulă cu o extragere independentă.</p>
        </section>

        <section aria-label="Pe scurt" className="mx-auto max-w-6xl px-5 py-24 md:py-36">
          <ScrollReveal enableBlur={false} baseOpacity={0.14} baseRotation={0} stagger={0.06}
            wordAnimationEnd="bottom 62%" textClassName="font-display max-w-5xl text-[1.7rem] font-semibold leading-[1.28] text-zinc-900 md:text-[3rem] md:leading-[1.2]">
            Listele sunt PDF-uri cu sute sau mii de rânduri. Regăsit citește fiecare rând, îl compară cu operele tale și îți arată doar ce merită privit.
          </ScrollReveal>
        </section>

        <section id="cum" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24 md:pb-32">
          <Heading n={1} title={<>De la PDF la dosar, <em>în patru pași.</em></>} />
          <ol data-stack className="mt-12 md:mt-16">
            {STEPS.map((s, i) => (
              <li key={s.title} data-stack-card className={`stack-card ${STEP_TONE[i]} mb-5 overflow-hidden rounded-3xl`} style={{ "--i": i } as CSSProperties}>
                <div className="grid min-h-[17rem] content-between gap-8 p-7 md:min-h-[21rem] md:grid-cols-[auto_1fr] md:items-end md:gap-14 md:p-12">
                  <span aria-hidden className="font-display text-7xl font-bold leading-none text-zinc-900 md:text-[10rem]">0{i + 1}</span>
                  <div>
                    <h3 className="font-display text-3xl leading-[1.12] text-zinc-900 md:text-5xl">{s.title}</h3>
                    <p className="mt-4 max-w-xl text-lg leading-relaxed text-zinc-800">{s.text}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="verificare" className="mx-auto max-w-6xl scroll-mt-20 border-t border-zinc-200 px-5 py-24 md:py-32">
          <Heading n={2} title={<>Fiecare sugestie vine <em>cu dovada ei.</em></>} />
          <div className="mt-12 grid gap-10 md:mt-16 lg:grid-cols-[1.5fr_1fr] lg:items-start">
            <Reveal><div data-tilt><ReviewFigure /></div></Reveal>
            <Reveal delay={80}>
              <ul className="space-y-7">
                {[
                  ["Vezi exact ce scrie în listă", "Valorile sunt cele din PDF, neatinse, cu lista și pagina din care provin."],
                  ["Dovadă pe fiecare câmp", "Titlu, autor, textier: fiecare are propriul verdict. Interpretul doar sprijină, nu decide."],
                  ["Decizii din tastatură", "Confirmi, respingi sau sari peste fără mouse. Orice decizie se poate anula."],
                  ["Autorul confirmă de pe telefon", "Îi trimiți un link sau un cod QR și răspunde o singură dată."],
                  ["Jurnal care nu poate fi rescris", "Fiecare decizie este legată de cea dinainte. Orice modificare ulterioară se vede."],
                ].map(([t, d], i) => (
                  <li key={t} className={`border-l-4 pl-5 ${["border-pop1", "border-pop2", "border-pop3"][i % 3]}`}>
                    <h3 className="font-display text-lg text-zinc-900">{t}</h3>
                    <p className="mt-1 leading-relaxed text-zinc-600">{d}</p>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        <section className="mx-auto max-w-6xl border-t border-zinc-200 px-5 py-24 md:py-32">
          <Heading n={3} title={<>Pentru cei care <em>scriu, editează sau reprezintă</em> muzică.</>} />
          <div className="mt-12 grid gap-5 md:mt-16 md:grid-cols-3">
            {WHO.map((w, i) => (
              <Reveal key={w.title} delay={i * 70}>
                <div className="card lift h-full overflow-hidden rounded-2xl">
                  <div aria-hidden className={`h-2.5 ${WHO_TONE[i]}`} />
                  <div className="p-7">
                    <SplitText text={w.title} tag="h3" className="font-display text-2xl text-zinc-900" splitType="chars" delay={28} duration={0.8} mask textAlign="left" rootMargin="-40px" />
                    <p className="mt-3 leading-relaxed text-zinc-600">{w.text}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="principii" className="deep scroll-mt-14">
          <div className="mx-auto max-w-6xl px-5 py-24 md:py-32">
            <Heading n={4} title={<>Ce nu face, <em>intenționat.</em></>} lead="Patru reguli pe care aplicația nu le poate încălca, oricum ai folosi-o." />
            <ol className="mt-12 border-b border-zinc-200 md:mt-16">
              {RULES.map(([t, d], i) => (
                <Reveal key={t} delay={i * 60}>
                  <li className="grid gap-x-8 gap-y-2 border-t border-zinc-200 py-7 md:grid-cols-[3.5rem_1fr_1.2fr] md:items-center">
                    <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-pop1 text-[var(--on-p1)]">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </span>
                    <h3 className="font-display text-xl text-zinc-900 md:text-2xl">{t}</h3>
                    <p className="text-zinc-600">{d}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        <div className="deep">
        <section data-iris className="blk blk-3 relative overflow-hidden">
          <Vinyl className="absolute -bottom-40 -right-36 w-80 md:-bottom-56 md:-right-28 md:w-[34rem]" />
          <p data-grab-hint className="absolute bottom-8 right-[27rem] hidden text-sm font-semibold text-zinc-900">Poți învârti discul cu mouse-ul</p>
          <div className="relative mx-auto max-w-6xl px-5 py-24 md:py-36">
            <h2 data-split className="font-display max-w-3xl text-4xl font-bold leading-[1.08] text-zinc-900 md:text-7xl">Vezi dacă operele tale sunt pe listă.</h2>
            <p className="mt-6 max-w-xl text-lg text-zinc-800">Încarci catalogul și o listă, iar în câteva minute ai prima coadă de verificat.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <span data-magnetic className="inline-block"><Link href="/inregistrare" className={`${btnPrimary} min-h-12 px-6 text-base`}>Creează cont</Link></span>
              <span data-magnetic className="inline-block"><Link href="/login" className={`${btnGhost} min-h-12 border-zinc-900 px-6 text-base`}>Intră în cont</Link></span>
            </div>
          </div>
        </section>
        </div>
      </main>

      <footer className="border-t border-zinc-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-zinc-500">
          <Brand size={22} />
          <span>Prototip al echipei Nimbus Nova, HACKSTAGE 2026. Nu este afiliat cu UCMR-ADA.</span>
          <span className="flex flex-wrap items-center gap-x-3"><MotionToggle /><LegalLinks /></span>
        </div>
      </footer>
    </div>
  );
}
