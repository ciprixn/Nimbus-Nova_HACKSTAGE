import { Groove, LandingEffects } from "@/components/kinetic";
import Link from "next/link";
import { localPreview } from "@/lib/preview";
import {
  ArrowDown,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Check,
  Disc3,
  ScanLine,
  FileCheck2,
} from "lucide-react";
import { Brand } from "@/components/ui";
import { LegalLinks } from "@/components/legal";
import { Gallery } from "@/components/record";
import { ThemeToggle, MotionToggle } from "@/components/theme-toggle";
import "./studio.css";

const steps = [
  [
    Disc3,
    "Adaugă operele",
    "Importă un fișier Excel sau CSV cu titlurile, autorii și variantele de nume din catalog.",
  ],
  [
    ScanLine,
    "Compară listele",
    "Încarcă PDF-urile „Neidentificate” de la UCMR-ADA. Repertus caută titlurile și autorii, inclusiv când lipsesc diacritice sau ordinea numelor diferă.",
  ],
  [
    FileCheck2,
    "Confirmă și exportă",
    "Verifică fiecare sugestie. Pentru operele confirmate, descarcă dosarul, semnează-l și depune-l la UCMR-ADA.",
  ],
] as const;
const faq = [
  [
    "Ce înseamnă „operă neidentificată”?",
    "O utilizare apare în listele publice, dar nu a fost încă asociată unei opere din repertoriu. Poți verifica dacă este una dintre piesele tale.",
  ],
  [
    "Cum sunt alese sugestiile?",
    "Repertus compară titlurile, variantele lor și numele autorilor. Interpretul poate susține o sugestie, însă numele lui singur nu este suficient.",
  ],
  [
    "Pot vedea cât am de încasat?",
    "Listele publice nu conțin sume. Poți vedea numărul de utilizări și un indice care te ajută să alegi ce verifici întâi.",
  ],
  [
    "Cine depune dosarul?",
    "Tu sau reprezentantul tău. Repertus pregătește documentele după ce confirmi potrivirile. Nu le trimite automat.",
  ],
  [
    "Cât costă?",
    "Prototipul Repertus este gratuit. Ai nevoie de un cont pentru a păstra catalogul și deciziile tale.",
  ],
];
export default function Home() {
  return (
    <div className="studio" id="top">
      <LandingEffects />
      <div aria-hidden className="read-head" />
      <header className="studio-nav wrap">
        <Link href="/">
          <Brand />
        </Link>
        <nav>
          <a href="#proces">Cum funcționează</a>
          <a href="#public">Pentru cine</a>
          <a href="#intrebari">Întrebări</a>
        </nav>
        <div>
          <ThemeToggle />
          <Link href={localPreview ? "/app" : "/login"}>
            {localPreview ? "Vezi panoul" : "Intră în cont"}
          </Link>
          <Link
            href={localPreview ? "/demo" : "/inregistrare"}
            className="pill dark"
          >
            {localPreview ? "Toate paginile" : "Creează cont"}{" "}
            <ArrowUpRight size={17} />
          </Link>
        </div>
      </header>
      <main>
        <section className="front wrap">
          <div className="copy">
            <h1 aria-label="Muzica ta, regăsită.">
              {["Muzica ta,", "regăsită."].map((line, i) => (
                <span aria-hidden key={line} className="title-line">
                  {Array.from(line, (letter, j) => (
                    <span
                      key={j}
                      style={{ animationDelay: 100 + i * 170 + j * 37 + "ms" }}
                    >
                      {letter === " " ? " " : letter}
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p>
              Găsește piesele tale în listele de opere neidentificate ale
              UCMR-ADA și pregătește dosarul de revendicare.
            </p>
            <div className="hero-actions">
              <Link
                href={localPreview ? "/app" : "/inregistrare"}
                className="pill blue"
              >
                {localPreview ? "Deschide demo" : "Începe gratuit"}{" "}
                <ArrowRight size={19} />
              </Link>
              <a href="#proces">
                Cum funcționează <ArrowDown size={16} />
              </a>
            </div>
          </div>
          <Gallery />
        </section>
        <Groove />
        <section className="steps wrap" id="proces">
          <div className="section-intro">
            <h2>
              Din catalog <em>în dosar.</em>
            </h2>
          </div>
          <div className="steps-grid">
            {steps.map(([Icon, title, desc], i) => (
              <article key={title}>
                <div>
                  <div className="process-icon">
                    <Icon size={29} />
                    {i === 0 ? (
                      <span aria-hidden>
                        {Array.from({ length: 7 }, (_, k) => (
                          <i
                            key={k}
                            style={{ animationDelay: -k * 0.19 + "s" }}
                          />
                        ))}
                      </span>
                    ) : i === 1 ? (
                      <b className="scan-line" aria-hidden />
                    ) : (
                      <b className="seal" aria-hidden />
                    )}
                  </div>
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="proof">
          <div className="orbit" aria-hidden>
            {Array.from({ length: 24 }, (_, i) => (
              <i
                key={i}
                style={{
                  transform:
                    "rotate(" + 7.5 * i + "deg) translateZ(" + i * 1.6 + "px)",
                }}
              />
            ))}
          </div>
          <div className="wrap">
            <div>
              <h2>
                Vezi de ce
                <br />
                <em>se potrivesc.</em>
              </h2>
              <p>
                În acest exemplu, compari rândul din listă cu opera din catalog.
                Tu decizi dacă este aceeași piesă.
              </p>
            </div>
            <div className="paper">
              <div>
                <b>Ecou</b>
                <span>Exemplu</span>
              </div>
              <div>
                <span>Listă publică</span>
                <span>Catalog</span>
              </div>
              {[
                ["Ecou", "Ecou"],
                ["Marin Alina", "Alina Marin"],
              ].map(([a, b]) => (
                <div key={a}>
                  <span>{a}</span>
                  <span>
                    <Check size={17} />
                    {b}
                  </span>
                </div>
              ))}
              <div>
                <strong>De verificat</strong>
                <small>2 câmpuri concordante</small>
              </div>
            </div>
          </div>
        </section>
        <div className="spool" aria-hidden>
          <div>
            {[0, 1].map((n) => (
              <div key={n}>
                {["Compozitori", "Textieri", "Edituri", "Manageri"].map(
                  (word) => (
                    <span key={word}>
                      {word}
                      <Disc3 />
                    </span>
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
        <section className="wrap audience" id="public">
          <div className="section-intro">
            <h2>
              Cine își caută <em>muzica?</em>
            </h2>
          </div>
          {[
            [
              "Autori",
              "Urmărește piesele pe care le-ai compus sau pentru care ai scris versurile.",
            ],
            [
              "Edituri",
              "Verifică un catalog întreg și împarte deciziile cu echipa ta.",
            ],
            [
              "Manageri",
              "Treci de la un autor la altul păstrând cataloagele și dosarele separate.",
            ],
          ].map(([t, d], i) => (
            <Link
              key={t}
              href={
                localPreview
                  ? "/app?as=" + ["autor", "editura", "manager"][i]
                  : "/inregistrare?tip=" + ["author", "publisher", "manager"][i]
              }
            >
              <h3>{t}</h3>
              <p>{d}</p>
              <ArrowUpRight />
            </Link>
          ))}
        </section>
        <section id="intrebari" className="wrap faq">
          <div>
            <h2>
              Înainte să <em>începi.</em>
            </h2>
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={19} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <LegalLinks />
        <div>
          <MotionToggle />

          <ThemeToggle />
        </div>
        <a href="#top">Sus ↑</a>
      </footer>
    </div>
  );
}
