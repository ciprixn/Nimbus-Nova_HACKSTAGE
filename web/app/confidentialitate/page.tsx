import type { Metadata } from "next";
import { Contact, LegalShell, Section } from "@/components/legal";

export const metadata: Metadata = { title: "Confidențialitate · Regăsit" };

export default function Privacy() {
  return (
    <LegalShell
      title="Confidențialitate"
      lead="Ce date ajung în Regăsit, de ce, unde stau și cum ceri să fie șterse. Pe scurt: păstrăm doar ce e nevoie ca aplicația să funcționeze și nu trimitem nimic altcuiva."
    >
      <Section n="01" title="Cine răspunde de date">
        <p>
          Regăsit este un <strong>prototip</strong> realizat de echipa Nimbus Nova la HACKSTAGE 2026. Nu este un serviciu comercial și nu are
          o firmă în spate. Nu este afiliat cu UCMR-ADA.
        </p>
        <p>Pentru orice întrebare despre datele tale, scrie la: <Contact />.</p>
      </Section>

      <Section n="02" title="Ce date păstrăm">
        <ul>
          <li><strong>Contul tău:</strong> numele, adresa de e-mail, numele editurii sau al contului și rolul. Parola este păstrată doar sub formă de amprentă criptografică (bcrypt), nu în clar.</li>
          <li><strong>Catalogul pe care îl încarci:</strong> titlurile operelor, numele autorilor, cotele și codurile lor (IPI, ISWC, ISRC), dacă le completezi.</li>
          <li><strong>Listele încărcate:</strong> PDF-urile publice „Neidentificate” de la UCMR-ADA și rândurile citite din ele.</li>
          <li><strong>Deciziile tale:</strong> ce potrivire ai confirmat sau respins, cine și când. Jurnalul acesta nu poate fi rescris, ca orice decizie să poată fi verificată ulterior.</li>
          <li><strong>Dosarele de revendicare</strong> pregătite din potrivirile confirmate.</li>
          <li><strong>Suport și acces:</strong> tichetele trimise și răspunsurile, sesiunile de autentificare și istoricul operațiunilor administrative. Tichetele se șterg odată cu utilizatorul.</li>
          <li><strong>Răspunsul unui autor</strong> la linkul de confirmare: răspunsul ales, comentariul (dacă scrie unul) și momentul. Autorul nu își face cont.</li>
        </ul>
        <p>Nu cerem și nu păstrăm date bancare, acte de identitate sau CNP. Aplicația nu înregistrează adresa IP.</p>
        <p>Serverul ține un jurnal tehnic al cererilor: metoda, calea, codul de răspuns și durata, fără adresa IP și fără conținutul cererii. În consola tehnică se păstrează aproximativ ultimele 10.000 de cereri, cu identificatorii și linkurile de confirmare mascate.</p>
      </Section>

      <Section n="03" title="De ce le folosim">
        <p>
          Doar ca să compare listele cu catalogul tău, să îți arate potrivirile, să țină evidența deciziilor și să pregătească dosarul pe care îl
          depui tu. Nu facem profiluri, nu trimitem reclame și nu vindem date.
        </p>
        <p>
          Numele autorilor din catalog ajung în aplicație pentru că le încarcă editura sau managerul care îi reprezintă. Dacă ești autor și
          apari într-un catalog, poți cere oricând să vezi sau să ștergi ce se păstrează despre tine.
        </p>
      </Section>

      <Section n="04" title="Cine mai vede datele">
        <p>
          Utilizatorii din contul tău au acces potrivit rolului lor. Pentru operare și suport, administratorul platformei poate consulta conturile, cataloagele, starea procesărilor, deciziile și tichetele trimise. Un manager vede datele autorilor pe care îi reprezintă. Un autor care primește un link de
          confirmare vede doar titlul operei, autorii și cotele ei.
        </p>
        <p>
          Datele <strong>nu sunt trimise către niciun serviciu extern</strong>: nici către servicii de analiză, nici către rețele de reclame,
          nici către servicii de inteligență artificială. Potrivirea se face pe serverul aplicației.
        </p>
      </Section>

      <Section n="05" title="Cookie-uri și stocare în browser">
        <p>
          Regăsit <strong>nu folosește cookie-uri</strong> și nu are niciun instrument de urmărire, de aceea nu vezi un banner de consimțământ.
          Fonturile sunt servite de pe serverul aplicației, nu de la terți.
        </p>
        <p>În stocarea locală a browserului tău păstrăm doar ce e nevoie pentru funcționare:</p>
        <ul>
          <li><code>regasit_token</code>: cheia care te ține conectat. Dispare când ieși din cont.</li>
          <li><code>regasit_platform</code> se păstrează separat în fila consolei de administrare. Sesiunea expiră după 8 ore.</li>
          <li><code>regasit_author</code>: autorul pentru care lucrezi acum, dacă ești manager.</li>
          <li><code>regasit_theme</code>, <code>regasit_palette</code> și <code>regasit_motion</code>: doar dacă schimbi tema, culorile sau animațiile, ca alegerea să rămână la următoarea vizită.</li>
        </ul>
      </Section>

      <Section n="06" title="Cât timp le păstrăm">
        <p>
          Cât timp există contul. Un link de confirmare pentru autor expiră după 14 zile și poate fi folosit o singură dată. Fiind un prototip,
          baza de date poate fi ștearsă cu totul în orice moment, fără anunț: nu păstra aici singura copie a catalogului tău.
        </p>
      </Section>

      <Section n="07" title="Cum ceri ștergerea sau o copie">
        <p>
          Ai dreptul să vezi datele tale, să le corectezi, să primești o copie și să ceri ștergerea lor. Din pagina „Contul meu” poți descărca
          o copie a datelor și poți șterge contul singur, pe loc. Pentru orice altceva, scrie la <Contact /> de pe adresa de e-mail a contului.
        </p>
        <p>
          Dacă ești autor și ai răspuns la un link de confirmare, poți cere ștergerea răspunsului fie editurii care ți l-a trimis, fie nouă.
        </p>
        <p>
          Dacă ești nemulțumit de felul în care îți sunt folosite datele, poți face plângere la Autoritatea Națională de Supraveghere a
          Prelucrării Datelor cu Caracter Personal (ANSPDCP).
        </p>
      </Section>

      <Section n="08" title="Minori">
        <p>Regăsit este făcut pentru oameni care lucrează cu drepturi de autor. Nu este destinat persoanelor sub 16 ani.</p>
      </Section>
    </LegalShell>
  );
}
