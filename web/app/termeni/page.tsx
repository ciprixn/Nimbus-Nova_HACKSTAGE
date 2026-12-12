import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell, Section } from "@/components/legal";

export const metadata: Metadata = { title: "Termeni · Regăsit" };

export default function Terms() {
  return (
    <LegalShell
      title="Termeni de utilizare"
      lead="Regulile după care folosești Regăsit. Sunt scurte, pentru că aplicația face un singur lucru și nu ia nicio decizie în locul tău."
    >
      <Section n="01" title="Ce este Regăsit">
        <p>
          Un <strong>prototip</strong> realizat de echipa Nimbus Nova la HACKSTAGE 2026. Compară listele publice de opere neidentificate ale
          UCMR-ADA cu catalogul pe care îl încarci și îți arată unde par să apară operele tale. Nu este afiliat cu UCMR-ADA și nu este aprobat
          de UCMR-ADA.
        </p>
        <p>Folosirea este gratuită. Nu există plăți, abonamente sau comisioane.</p>
      </Section>

      <Section n="02" title="Ce nu face">
        <ul>
          <li><strong>Nu depune nicio revendicare.</strong> Pregătește un dosar; îl verifici, îl semnezi și îl depui tu la UCMR-ADA.</li>
          <li><strong>Nu confirmă nimic automat.</strong> Fiecare potrivire este o sugestie până când o confirmă un om.</li>
          <li><strong>Nu arată sume.</strong> Listele publice nu conțin bani, deci nici aplicația nu estimează cât ai de primit.</li>
          <li><strong>Nu oferă consultanță juridică.</strong> Pentru situații neclare, vorbește cu UCMR-ADA sau cu un jurist.</li>
        </ul>
      </Section>

      <Section n="03" title="Ce ține de tine">
        <ul>
          <li>Încarci doar cataloage pe care ai dreptul să le folosești și doar date corecte despre autori.</li>
          <li>Confirmi doar operele care sunt cu adevărat ale tale sau ale autorilor pe care îi reprezinți. Un scor mare nu este o dovadă.</li>
          <li>Verifici dosarul înainte să îl depui. Răspunderea pentru ce depui la UCMR-ADA este a ta.</li>
          <li>Păstrezi parola doar pentru tine și ne spui dacă altcineva a intrat în cont.</li>
          <li>Ai cel puțin 16 ani.</li>
        </ul>
      </Section>

      <Section n="04" title="Listele UCMR-ADA și datele demonstrative">
        <p>
          Listele „Neidentificate” sunt documente publice ale UCMR-ADA; le descarci și le încarci tu. Valorile din ele sunt afișate exact cum
          apar în PDF.
        </p>
        <p>
          Contul demonstrativ folosește un catalog construit pentru prezentare. Tot ce provine din el este marcat cu <strong>DATE
          DEMONSTRATIVE</strong> și nu reprezintă drepturile reale ale cuiva.
        </p>
      </Section>

      <Section n="05" title="Fără garanții">
        <p>
          Fiind un prototip, aplicația poate greși, poate fi indisponibilă și poate fi oprită oricând, iar datele pot fi șterse fără anunț.
          Potrivirile pot fi incomplete: faptul că o operă nu apare aici nu înseamnă că nu se află pe o listă. Pragurile de potrivire sunt
          marcate „necalibrate” până când sunt verificate pe date reale.
        </p>
      </Section>

      <Section n="06" title="Datele tale">
        <p>
          Cum sunt folosite și cum ceri ștergerea lor scrie în pagina de <Link href="/confidentialitate" className="font-medium text-zinc-900 underline decoration-primary decoration-2 underline-offset-4">Confidențialitate</Link>.
        </p>
      </Section>
    </LegalShell>
  );
}
