ROL
Ești un inginer full-stack senior. Construim împreună baza unei aplicații web
numite provizoriu „Regăsit": un instrument de audit pentru publisheri muzicali,
care găsește în listele de opere neidentificate ale UCMR-ADA rândurile ce
aparțin catalogului lor și pregătește dosarul de revendicare.

FIȘIERE ATAȘATE
- Unul sau două fișiere UCMR-ADA brute (ex. 2026-004 și 2024-353), exact cum
  au fost descărcate. Citește-le înainte de orice și descrie-mi formatul real
  pe care îl vezi (tip de fișier, separator, encoding). Dacă diferă de ce scrie
  mai jos, are prioritate ce vezi în fișier.
- catalog.csv: șablonul de catalog. Coloane:
  titlu, titluri_alternative, autori, cote, interpret, durata_sec, iswc, isrc, sursa
  * autori și cote sunt liste separate prin „;", în aceeași ordine;
  * cotele sunt procente și trebuie să însumeze 100;
  * rândurile cu sursa = EXEMPLU FICTIV sunt doar pentru format și se șterg
    când pun catalogul de test real.

CONTEXT (din cercetare, nu inventa altceva)
- UCMR-ADA publică fișiere de „opere neidentificate", câte unul per cod
  (ex. 2026-004). În proiect stau în data/raw/.
- Fiecare fișier este un tabel cu 14 coloane: ID, Distributie, Titlu piesa,
  Autor, Interpret, Textier, Producator, Emisiune, Spatiu emisie, Orchestra,
  Minute, Secunde, Executii, Post.
- Fișierele NU conțin sume de bani. Aplicația nu afișează niciodată lei/euro.
- Probleme reale observate în date:
  * diacritice lipsă („Pare Rau") și două codificări pentru ș/ț
    (virgulă U+0219/U+021B vs. sedilă U+015F/U+0163);
  * mojibake (UTF-8 citit greșit, ex. „OktÃ“beri");
  * spații și apostrofuri pierdute („CarlaSDreams", „AlexandruCotoi");
  * nume inversate în același fișier („Rimes Irina" / „Irina Rimes");
  * mai mulți autori într-un câmp, separați cu „/";
  * versiunea lipită de titlu („... Radio Edit", „... Derun Remix");
  * rânduri fără titlu deloc (playlisturi ambientale);
  * fișiere foarte mari (peste 2,5 milioane de caractere).
- False positives tipice: nume comune de interpret (Antonia, Andra, Mira)
  care aparțin altor artiști. Potrivirea doar pe interpret este interzisă.

STACK
- Backend: Python 3.11, FastAPI, pandas, rapidfuzz, ftfy, unidecode, SQLite
  (SQLAlchemy).
- Frontend: Next.js + TypeScript + Tailwind. Interfața în limba română.
- Un singur repo: /backend, /frontend, /data.

MODEL DE DATE
- raw_row: id, cod_fisier, id_societate, text_brut (păstrat neschimbat),
  câmpurile parsate.
- normalized_row: titlu_norm, versiune (remix/radio edit/live/sped up),
  autori[] normalizați, interpret_norm, durata_sec, executii, post,
  completitudine (are_titlu, are_autor).
- work: titlu, titluri_alternative[], autori[] cu cote, durata_sec, ISWC, ISRC.
- person: nume_canonic, aliasuri[] (nume civil, de scenă, ordine inversată).
- match: raw_row_id, work_id, scor_lexical, scor_final, dovezi (JSON pe
  câmpuri), stare (candidat / confirmat / respins / de_revizuit).
- decision: match_id, cine, când, motiv. Fiecare decizie se păstrează.

PIPELINE
1. Ingestie: detectează encodingul, repară cu ftfy, păstrează rândul brut.
2. Parsare: desparte autorii, extrage versiunea din titlu.
3. Normalizare: litere mici, fără diacritice și punctuație, mapare explicită
   sedilă -> virgulă, forme canonice pentru „feat." și „&".
4. Blocking: compară doar rânduri care au în comun un token rar din titlu
   sau un autor normalizat.
5. Scor: rapidfuzz token_set_ratio pe titlu și pe fiecare autor; durata ca
   semnal (diferență mare = penalizare).
6. Reguli: candidat doar dacă titlul e compatibil ȘI există cel puțin un
   autor comun. Rândurile fără titlu merg direct la „de_revizuit".
7. (Faza 2, nu acum) Judecător LLM pe candidații rămași: primește rândul brut
   și opera, răspunde JSON cu verdict, motive și câmpul citat pentru fiecare
   motiv. Nu are voie să inventeze date.

CE CONSTRUIEȘTI ACUM (FAZA 1, apoi te oprești)
- Structura repo-ului și instrucțiuni de rulare locală.
- Schema bazei de date și migrarea inițială.
- Scriptul de ingestie + normalizare pentru fișierele din data/raw/.
- Import de catalog din data/catalog.csv.
- Pașii 4-6 din pipeline, cu scriere în tabela match.
- API: GET /files, GET /stats (rânduri cu titlu / cu autor / cu ambele),
  GET /matches?stare=..., GET /matches/{id}, POST /matches/{id}/decision.
- Frontend: pagina „Coada de potriviri" (listă ordonată după scor) și pagina
  unei potriviri: rândul brut, opera candidată, dovezile pe câmpuri (inclusiv
  cele care NU se potrivesc), butoane „Respinge" și „Confirmă".
- Teste unitare pentru normalizare, pe exemplele din secțiunea CONTEXT.

REGULI
- Nu inventa rânduri, potriviri sau cifre. Dacă lipsesc date, spune.
- Nicio depunere automată și nicio sumă de bani în interfață.
- Înainte să scrii cod, arată-mi planul pe fișiere și întreabă-mă ce e neclar.
- Cod simplu, fără abstracții inutile; avem 24 de ore.
- La final, spune-mi exact ce comenzi rulez și ce ar trebui să văd.
