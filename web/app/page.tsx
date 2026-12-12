import Link from "next/link";

const STEPS = [
  { n: "1", title: "Încarci catalogul", text: "Operele tale și autorii lor, dintr-un fișier CSV sau adăugate de mână." },
  { n: "2", title: "Încarci listele UCMR-ADA", text: "PDF-urile publice „Neidentificate”. Aplicația le citește rând cu rând și verifică fiecare fișier." },
  { n: "3", title: "Vezi ce seamănă", text: "Pentru fiecare linie primești operele din catalog care se potrivesc, cu dovada pe fiecare câmp." },
  { n: "4", title: "Tu decizi", text: "Confirmi sau respingi. Abia apoi se pregătește dosarul de revendicare, pe care îl depui tu." },
];

const WHO = [
  { title: "Edituri muzicale", text: "Un catalog mare, mulți autori, puțini oameni. Căutarea în liste o face aplicația, decizia rămâne la voi." },
  { title: "Autori", text: "Compozitori și textieri care vor să vadă singuri dacă operele lor apar în liste." },
  { title: "Manageri", text: "Un singur cont pentru mai mulți autori, cu catalogul fiecăruia separat." },
];

const RULES = [
  "Nicio revendicare nu este depusă automat. Niciodată.",
  "Fiecare potrivire este confirmată de un om.",
  "Potrivirea doar după numele interpretului este refuzată.",
  "Nu afișăm sume: listele publice UCMR-ADA nu conțin bani.",
];

export default function Landing() {
  return (
    <div className="bg-white">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-600 text-sm text-white">R</span>
          Regăsit
        </div>
        <Link href="/login" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50">Intră în cont</Link>
      </header>

      <section className="mx-auto max-w-5xl px-5 pb-16 pt-10 md:pt-20">
        <p className="text-sm font-medium text-emerald-700">Pentru edituri, autori și manageri</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-zinc-900 md:text-6xl">
          Operele tale pot fi în listele de „neidentificate” ale UCMR-ADA.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-zinc-600">
          UCMR-ADA publică liste cu piese folosite pentru care nu a putut stabili cui să plătească. Regăsit compară
          aceste liste cu catalogul tău și îți arată, cu dovezi, unde apar operele tale.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="rounded-lg bg-emerald-600 px-5 py-3 text-sm font-medium text-white hover:bg-emerald-700">Deschide aplicația</Link>
          <a href="#cum" className="rounded-lg border border-zinc-300 px-5 py-3 text-sm font-medium hover:bg-zinc-50">Cum funcționează</a>
        </div>
      </section>

      <section id="cum" className="border-y border-zinc-200 bg-zinc-50">
        <div className="mx-auto max-w-5xl px-5 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Cum funcționează</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-xl border border-zinc-200 bg-white p-5">
                <div className="grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-sm font-semibold text-white">{s.n}</div>
                <h3 className="mt-3 font-medium text-zinc-900">{s.title}</h3>
                <p className="mt-1 text-sm text-zinc-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-14">
        <h2 className="text-2xl font-semibold tracking-tight">Pentru cine este</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {WHO.map((w) => (
            <div key={w.title} className="rounded-xl border border-zinc-200 p-5">
              <h3 className="font-medium text-zinc-900">{w.title}</h3>
              <p className="mt-1 text-sm text-zinc-600">{w.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-zinc-200 bg-zinc-900 text-white">
        <div className="mx-auto max-w-5xl px-5 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Ce nu face, intenționat</h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {RULES.map((r) => (
              <li key={r} className="rounded-xl border border-white/15 px-5 py-4 text-sm text-zinc-200">{r}</li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="mx-auto max-w-5xl px-5 py-8 text-sm text-zinc-500">
        Regăsit — proiect al echipei Nimbus Nova. Nu este afiliat cu UCMR-ADA.
      </footer>
    </div>
  );
}
