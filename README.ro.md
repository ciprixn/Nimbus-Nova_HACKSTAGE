<p align="center"><a href="README.md" lang="en">English</a> &nbsp;·&nbsp; <strong>Română</strong></p>

<h1 align="center">
  <a href="https://repertus.nimbusnova.cc/"><img src="docs/assets/repertus.svg" width="100%" alt="Repertus — Muzica ta, regăsită. Un proiect Nimbus Nova pentru HACKSTAGE 2026"></a>
</h1>

<p align="center">
  <a href="https://repertus.nimbusnova.cc/"><img src="docs/assets/live.ro.svg" alt="Deschide Repertus" height="42"></a>
  <a href="#demo-local"><img src="docs/assets/play.ro.svg" alt="Pornește demo-ul" height="42"></a>
  <a href="#pentru-dezvoltatori"><img src="docs/assets/code.ro.svg" alt="Pentru dezvoltatori" height="42"></a>
</p>

**Repertus îi ajută pe autori, editori muzicali și manageri să își găsească piesele în listele publice de opere neidentificate ale UCMR-ADA.** Îți imporți catalogul, compari potrivirile propuse cu rândurile din PDF-urile originale și pregătești dosarul de revendicare pentru fiecare operă confirmată.

Un proiect [Nimbus Nova](https://nimbusnova.cc/#projects) pentru **HACKSTAGE 2026**, cu interfață în limba română.

Urmărește echipa Nimbus Nova pe [Instagram @nimbusnova5](https://www.instagram.com/nimbusnova5/) și [TikTok @nimbusnova0](https://www.tiktok.com/@nimbusnova0).

## Trailer

Într-un minut, vezi cum găsești piesa „Stai Treaz” în listele a două festivaluri și cum pregătești cererea de revendicare.

https://github.com/user-attachments/assets/7637db72-d7a5-4103-9a13-196b4f50bf31

<sub>Muzică oferită de NoCopyrightSounds · <a href="https://ncs.io/Royalty">Egzod, Maestro Chives, Neoni – Royalty [NCS Release]</a></sub>

## De unde începi

| Unde intri | Ce poți face |
| --- | --- |
| **[Aplicația online · repertus.nimbusnova.cc](https://repertus.nimbusnova.cc/)** | [Creează un cont](https://repertus.nimbusnova.cc/inregistrare) sau [intră în cont](https://repertus.nimbusnova.cc/login) ca să lucrezi cu propriul catalog. |
| **[Demo local](#demo-local)** | Explorează 40 de ecrane în patru roluri, cu date de exemplu și autentificare automată. |
| **[Publicarea aplicației](#publicarea-aplicației)** | Verifică [versiunea API-ului în producție](https://repertus.nimbusnova.cc/api/v1/health) sau urmărește [rulările din GitHub Actions](https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE/actions/workflows/deploy.yml). |

## O piesă, două festivaluri

Cele trei PDF-uri din demo conțin **2.006 rânduri**. Piesa **„Stai Treaz”, interpretată de Cojo**, apare atât în [lista Neversea, pagina 3](data/samples/ucmr-ada/2026-003.pdf#page=3), cât și în [lista Untold, pagina 10](data/samples/ucmr-ada/2026-004.pdf#page=10).

Repertus grupează cele două utilizări și îți arată, una lângă alta, informațiile din liste și cele din catalog. În acest exemplu coincid titlul și numele autorului. Numele interpretului susține potrivirea, dar singur nu e suficient pentru identificarea operei.

[![Repertus compară titlul, autorul și interpretul piesei „Stai Treaz” din listele UCMR-ADA cu datele din catalog.](docs/assets/review.png)](docs/assets/review.png)

Poți confirma potrivirea, o poți respinge sau poți alege „Nu sunt sigur”. După confirmare, Repertus pregătește o arhivă ZIP cu **cererea de revendicare în format Word**, **rândurile din liste în format CSV** și **instrucțiunile de depunere**. Opțional, îi poți trimite autorului un link pentru a verifica cererea înainte de semnare.

> [!IMPORTANT]
> Repertus pregătește documentele. Tu verifici datele, semnezi și depui cererea. Indicele de utilizare nu estimează sumele care ți se cuvin.

## Demo local

Ai nevoie de **Python 3.11+** (recomandăm 3.12), **Go** cu descărcarea automată a [versiunii necesare](server/go.mod) activată și **Node.js 22+** cu npm.

```sh
git clone https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE.git
cd Nimbus-Nova_HACKSTAGE
python3 scripts/demo.py
```

Pe Windows, înlocuiește ultima comandă cu `py -3.12 scripts/demo.py`. La prima pornire, scriptul descarcă dependențele. Dacă ai instalat `uv`, scriptul îl folosește pentru a configura Python 3.12.

**Deschide [localhost:3186/demo](http://localhost:3186/demo)** după ce pornește Next.js. Alege un ecran și vei intra automat în rolul corespunzător. Apasă **Demo** ca să revii la meniu. Nu ai nevoie de cont, fișier cu parole sau cheie API externă.

### Cum verifici o potrivire

1. Deschide [panoul editurii](http://localhost:3186/app?as=editura). Explorează [catalogul cu 40 de opere](http://localhost:3186/app/catalog?as=editura) și [cele trei PDF-uri procesate](http://localhost:3186/app/surse?as=editura).
2. În [Potriviri](http://localhost:3186/app/verificare?as=editura), deschide **Stai Treaz**. Extinde grupul ca să vezi și al doilea rând. Compară titlul și autorul, apoi apasă **Confirmă această operă**.
3. Revino la [potrivirile confirmate](http://localhost:3186/app/verificare?status=confirmed&as=editura), redeschide piesa și apasă **Pregătește dosar**. Descarcă arhiva ZIP și caută în `linii.csv` rândurile celor două festivaluri.

| Alte ecrane | Ce poți încerca |
| --- | --- |
| [Autor](http://localhost:3186/app?as=autor) | Consultă catalogul personal. Din [meniul demo](http://localhost:3186/demo), alege **Confirmare autor** ca să vezi ce primește autorul. |
| [Manager](http://localhost:3186/app/artisti?as=manager) | Intră în spațiul de lucru al unui artist pe care îl reprezinți. |
| [Dosare](http://localhost:3186/app/revendicari?as=editura) | Deschide dosarul deja pregătit și parcurge lista de verificări fără să confirmi o piesă nouă. |
| [Administrarea platformei](http://localhost:3186/admin) | Consultă sesiunile, cererile de asistență, istoricul rulărilor și jurnalul de audit. În registrul de venituri vezi operațiunile introduse manual. |

<details>
<summary><strong>Ce se întâmplă cu datele din demo</strong></summary>

[Scriptul de pornire](scripts/demo.py) pornește aplicația web pe portul `3186` și API-ul pe `8186`. Ambele sunt accesibile doar de pe calculatorul tău. Scriptul creează o bază de date SQLite temporară, generează parole separate pentru administrator și utilizatori, importă PDF-urile și caută potriviri. Confirmă o operă de exemplu ca să ai deja un dosar de explorat.

Folosește doar date de exemplu și păstrează demo-ul pe calculatorul tău. **Ctrl+C** oprește ambele servicii. La fiecare pornire, datele se refac de la zero. În producție, meniul demo și autentificarea automată sunt dezactivate.

[Catalogul demonstrativ](data/demo_catalog/catalog_demo.csv) provine dintr-una dintre listele analizate. De aceea, rezultatele din demo nu pot măsura precizia identificării. Pragurile de evaluare nu sunt încă calibrate.

</details>

## Cum funcționează identificarea

| Etapă | Ce face Repertus |
| --- | --- |
| **Import** | Citește cataloage Excel sau CSV și listele *Neidentificate* publicate de UCMR-ADA în format PDF. Poți porni de la [modelul de catalog](data/catalog.template.csv). |
| **Reconstrucție** | Reface tabelele după conturul celulelor din PDF, validează rândurile și grupează utilizările repetate. Păstrează referințele la sursă. |
| **Comparație** | Aduce numele și titlurile la o formă comună, caută opere candidate și evaluează separat fiecare indiciu. Pentru titlurile scurte sau frecvente, datele despre autor au o importanță mai mare. |
| **Verificare** | Explică fiecare sugestie și înregistrează deciziile și anulările într-un jurnal separat pentru fiecare cont. Înregistrările sunt legate între ele prin valori hash. |
| **Export** | Pregătește documentele pentru operele confirmate, împreună cu rândurile justificative și instrucțiunile de depunere. |

## Pentru dezvoltatori

[Interfața Next.js și TypeScript](web/) apelează [API-ul scris în Go](server/) la `/api/v1`. Serverul păstrează datele conturilor și deciziile în SQLite și apelează [motorul de identificare în Python](regasit/) prin `python -m regasit.bridge`. Pentru compatibilitate, pachetul, comenzile, conturile locale și variabilele de mediu păstrează numele inițial `regasit`.

Pentru o bază de date persistentă și autentificare obișnuită, oprește demo-ul și deschide două terminale în directorul principal al proiectului.

**Terminalul 1 · Motorul Python și API-ul Go**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -e ".[dev]"
cd server
go run ./cmd/regasit seed
go run ./cmd/regasit
```

**Terminalul 2 · Aplicația web**

```sh
cd web
npm ci
npm run dev
```

Deschide [localhost:3000](http://localhost:3000) și verifică [starea API-ului pe portul 8000](http://localhost:8000/api/v1/health). Pe Windows, interpretorul Python din mediul virtual se află la `.venv\Scripts\python.exe`.

<details>
<summary><strong>Conturi locale și configurare</strong></summary>

| Rol | Adresa de e-mail a contului local |
| --- | --- |
| Editură | `editura@regasit.local` |
| Autor | `autor@regasit.local` |
| Manager | `manager@regasit.local` |
| Administratorul platformei | `admin@regasit.local` |

În configurația implicită, comanda `seed` afișează parola locală. Dacă setezi `REGASIT_SEED_PASSWORD`, alege o parolă diferită pentru `REGASIT_ADMIN_PASSWORD` înainte de a crea conturile. Nu refolosi parolele de dezvoltare pe un server public.

</details>

### Teste și verificări

După instalarea dependențelor de dezvoltare, rulează comenzile din directorul principal al proiectului.

```sh
.venv/bin/python -m pytest -q
(cd server && go vet ./... && go test ./...)
(cd web && npm run lint && npm run build)
```

Pentru a verifica separat extragerea datelor din PDF, exportă lista Untold în format CSV.

```sh
.venv/bin/python -m regasit.ingest.ucmr_pdf data/samples/ucmr-ada/2026-004.pdf --csv out.csv
```

## Publicarea aplicației

**[repertus.nimbusnova.cc](https://repertus.nimbusnova.cc/)** găzduiește aplicația web și API-ul pe același domeniu. [Adresa inițială Regăsit](https://regasit.nimbusnova.cc/) rămâne activă pentru linkurile existente.

[GitHub Actions](.github/workflows/deploy.yml) rulează testele Python, `go vet` și testele Go, verifică interfața cu ESLint și construiește versiunea de producție. Dacă verificările trec pe ramura `main`, pornește [publicarea pe VPS](deploy/deploy.sh) și verifică versiunea instalată prin [API](https://repertus.nimbusnova.cc/api/v1/health). Pentru un pull request rulează doar verificările.

## Documentație

[Contractul API și responsabilitățile echipei](docs/SPLIT.md) · [Planul proiectului](PLAN.md) · [Date de exemplu](data/samples/) · [Cercetare](docs/research/) · [Prototipuri](research/prototypes/) · [Licența MIT](LICENSE)
