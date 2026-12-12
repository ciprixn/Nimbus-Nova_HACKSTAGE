import Link from "next/link";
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
import {
  ThemeToggle,
  PaletteToggle,
  MotionToggle,
} from "@/components/theme-toggle";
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
    "Încarcă PDF-urile „Neidentificate” de la UCMR-ADA. Regăsit caută titlurile și autorii, inclusiv când lipsesc diacritice sau ordinea numelor diferă.",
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
    "Regăsit compară titlurile, variantele lor și numele autorilor. Interpretul poate susține o sugestie, însă numele lui singur nu este suficient.",
  ],
  [
    "Pot vedea cât am de încasat?",
    "Listele publice nu conțin sume. Poți vedea numărul de utilizări și un indice care te ajută să alegi ce verifici întâi.",
  ],
  [
    "Cine depune dosarul?",
    "Tu sau reprezentantul tău. Regăsit pregătește documentele după ce confirmi potrivirile. Nu le trimite automat.",
  ],
  [
    "Cât costă?",
    "Prototipul Regăsit este gratuit. Ai nevoie de un cont pentru a păstra catalogul și deciziile tale.",
  ],
];
export default function Home() {
  return (
    <div className="studio">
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
          <Link href="/login">Intră în cont</Link>
          <Link href="/inregistrare" className="pill dark">
            Creează cont <ArrowUpRight size={17} />
          </Link>
        </div>
      </header>
      <main>
        <section className="front wrap">
          <div className="copy">
            <div className="edition">
              <i /> Drepturi de autor <span /> Muzică
            </div>
            <h1>
              Muzica ta,
              <br />
              <em>regăsită.</em>
            </h1>
            <p>
              Găsește piesele tale în listele de opere neidentificate ale
              UCMR-ADA și pregătește dosarul de revendicare.
            </p>
            <div className="hero-actions">
              <Link href="/inregistrare" className="pill blue">
                Începe gratuit <ArrowRight size={19} />
              </Link>
              <a href="#proces">
                Cum funcționează <ArrowDown size={16} />
              </a>
            </div>
          </div>
          <Gallery />
        </section>
        <section className="steps wrap" id="proces">
          <div className="section-intro">
            <span className="edition">01 / Proces</span>
            <h2>
              Din catalog <em>în dosar.</em>
            </h2>
          </div>
          <div className="steps-grid">
            {steps.map(([Icon, title, desc], i) => (
              <article key={title}>
                <div>
                  <Icon size={28} />
                  <small>0{i + 1}</small>
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="proof">
          <div className="wrap">
            <div>
              <div className="edition">Exemplu demonstrativ</div>
              <h2>
                Vezi de ce
                <br />
                <em>se potrivesc.</em>
              </h2>
              <p>
                Compară rândul din listă cu opera din catalog. Tu decizi dacă
                este aceeași piesă.
              </p>
            </div>
            <div className="paper">
              <div>
                <b>Ecou</b>
                <span>RG—001</span>
              </div>
              <div>
                <span>Listă publică</span>
                <span>Catalog</span>
              </div>
              {[
                ["ECOU", "Ecou"],
                ["MARIN ALINA", "Alina Marin"],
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
        <section className="wrap audience" id="public">
          <div className="section-intro">
            <span className="edition">02 / Pentru cine</span>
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
                "/inregistrare?tip=" + ["author", "publisher", "manager"][i]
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
            <div className="edition">03 / Întrebări</div>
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
          <PaletteToggle />
          <ThemeToggle />
        </div>
        <a href="#top">Sus ↑</a>
      </footer>
    </div>
  );
}
