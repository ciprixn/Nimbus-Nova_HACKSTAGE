import Link from "next/link";
import { notFound } from "next/navigation";
import { localPreview } from "@/lib/preview";
import { sections } from "../admin/data";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/ui";
import { MotionToggle } from "@/components/theme-toggle";

export default function Demo() {
  if (!localPreview) notFound();
  const tabs = ["Utilizatori", "Liste", "Rulări", "Jurnal", "Setări"];
  const groups: [string, [string, string][]][] = [
    [
      "Site",
      [
        ["Pagina principală", "/"],
        ["Intră în cont", "/login"],
        ["Înregistrare", "/inregistrare"],
        ["Termeni", "/termeni"],
        ["Confidențialitate", "/confidentialitate"],
      ],
    ],
    [
      "Spațiul de lucru",
      [
        ["Panou editură", "/app"],
        ["Catalog", "/app/catalog"],
        ["Liste UCMR-ADA", "/app/surse"],
        ["Validare", "/app/validare"],
        ["Potriviri", "/app/verificare"],
        ["Comparație", "/app/verificare/" + process.env.STUDIO_MATCH],
        ["Dosare", "/app/revendicari"],
        ["Detalii dosar", "/app/revendicari/" + process.env.STUDIO_CLAIM],
        ["Cont și suport", "/app/cont"],
        ["Mai mult", "/app/mai-mult"],
      ],
    ],
    [
      "Roluri și echipă",
      [
        ["Panou autor", "/app?as=autor"],
        ["Panou manager", "/app?as=manager"],
        ["Autorii mei", "/app/artisti?as=manager"],
        ["Confirmare autor", "/c/" + process.env.STUDIO_CONFIRM],
        ...tabs.map((t): [string, string] => [
          "Echipă · " + t,
          "/app/echipa?tab=" + encodeURIComponent(t),
        ]),
      ],
    ],
    [
      "Administrare",
      Object.entries(sections).map(([v, name]) => [name, "/admin?s=" + v]),
    ],
  ];
  return (
    <main className="demo-index">
      <header>
        <Link href="/">
          <Brand />
        </Link>
        <MotionToggle />
      </header>
      <h1>
        Toate paginile<span>.</span>
      </h1>
      <p>
        Demo local · Intri direct în fiecare rol. Datele demonstrative se refac la fiecare pornire a demo-ului.
      </p>
      <div>
        {groups.map(([group, links]) => (
          <section key={group}>
            <h2>{group}</h2>
            {links.map(([name, href]) => (
              <a
                key={name}
                href={
                  href.startsWith("/app") && !href.includes("as=")
                    ? href + (href.includes("?") ? "&" : "?") + "as=editura"
                    : href
                }
              >
                {name}
                <ArrowUpRight size={16} />
              </a>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
