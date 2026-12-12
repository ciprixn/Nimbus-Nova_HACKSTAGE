# Repertus turns orphaned UCMR-ADA rows into claims

Repertus can be built, and demoed honestly, in 24 hours, because its first data source is public and its hardest technical problem is already solved on paper. UCMR-ADA publishes about **1,400 "Neidentificate YYYY-NNN" lists** as text-based PDFs rendered by wkhtmltopdf from an HTML table, always with the **same 14 columns**. These lists **contain no money amounts** and **no diacritics**, and their naive text extraction scrambles rows. A lattice parser that rebuilds the table from the drawn cell borders recovers every row ([UCMR-ADA index](https://ucmr-ada.ro/membri/opere-muzicale-neidentificate/); [sample 2026-004](https://ucmr-ada.ro/neidentificate/download.php?cod=2026-004)). The matching engine is a transparent, Fellegi-Sunter-style scorer: per-field evidence levels add up to a log-odds score. Hard gates sit on top of it, so performer-only and alternative-title-only matches can never pass, and a calibrated probability routes every candidate to a human reviewer. An optional Claude "select" judge, restricted by schema and by verified quotes, only advises. Nothing is ever filed automatically. Claims stay paper-heavy: a hand-signed identification declaration generated inside the member platform, a work declaration signed by every rightholder with percentage shares, a score extract, and audio. They must be filed within **3 years of each annual notice**; the window for 2025 sums opened on **17 March 2026** ([UCMR-ADA 2025 notice](https://ucmr-ada.ro/wp-content/uploads/2026/03/notificare-publica-nerevendicate-an-2025.pdf)). Repertus therefore *prepares* claim packs and collects songwriter pre-confirmations by QR link. A human signs and files. Engine 2, the pre-release validator, rests on deterministic check-digit algorithms (ISWC, IPI base, IPI name number, ISNI, GTIN) that were re-run against published identifiers during this research, plus the MLC's split-sum tolerances. The market is real but niche. The closest competitor, Claimy, charges **10% plus €200/month** and lists no Romanian or SE-European society ([Claimy](https://www.claimy.co/)). No Romanian unidentified-sum figure exists in any source found, so every revenue number in the pitch must be labelled as an estimate or left out.

> **Implementation update (2026-12-12).** The build diverged from this plan in three places; `docs/SPLIT.md` is the source of truth where they differ. (1) The front end is a Next.js app in `web/`; the backend serves JSON only. (2) The API server is written in **Go** (`server/`, net/http + SQLite via modernc.org/sqlite, one static binary). (3) The engine — PDF parser, normalisation, matching, validator — stays in **Python** (`regasit/`) and the Go server calls it through `python -m regasit.bridge` (JSON over stdin/stdout). Claim packs are a hand-built DOCX + CSV in a ZIP; author links are HMAC-signed single-use nonces with an SVG QR code.

---

## How to read this plan: six labels, used everywhere

Every factual claim in this plan carries a label. The product must use the same labels in its interface, in Romanian. The labels come from the brief; the research notes used a near-identical scheme. Where the notes said "from memory" or "[MEM]", this plan says **UNVERIFIED**. Where the notes drew an inference, this plan says **HYPOTHESIS**.

| Label (EN / RO in UI) | Meaning in this plan |
|---|---|
| **CONFIRMED** / CONFIRMAT | Seen first-hand in a primary source or in file bytes parsed locally during research |
| **REPORTED** / RAPORTAT | Secondary source, search snippet, vendor self-description, or a primary page read only through a summarising tool |
| **ESTIMATE** / ESTIMARE | Modelled number built on stated assumptions |
| **HYPOTHESIS** / IPOTEZĂ | Design inference or assumption to be validated (includes all tuning defaults) |
| **UNVERIFIED** / NEVERIFICAT | From background knowledge, not checked against a source; verify before coding against it |
| **NOT FOUND** / NEGĂSIT | Searched for and not located |

Several local research artefacts exist on the build machine and should be **copied into the repo at hour 0**, because the scratch folder can be cleared. They are the three sample PDFs at `data/samples/ucmr-ada/` (2024-353.pdf, 2026-003.pdf, 2026-004.pdf); the stdlib-only parser prototypes `research/prototypes/pdfgeom.py` (content stream to glyph coordinates and cell borders) and `research/prototypes/rows.py` (cell borders to CSV rows); the CREDIDAM sample `data/samples/credidam/Iun-2026-RADIO.xlsx`; and the reconstructed CSVs in `data/samples/ucmr-ada-csv/`. A check-digit verification script written for this plan sits at `research/prototypes/verify/ids_check.py`.

---

## Product scope: one publisher, one CMO list, one human who decides

### Who uses Repertus and what it does

The **primary user is a rights or royalty manager at a Central/Eastern European music publisher**, starting with Romanian publishers such as Global Records, Cat Music, Universal Music Publishing Romania, Schubert Music Publishing or Roton. These are lean organisations: Schubert Music Publishing reported about 17m lei turnover in 2021 with **3 employees** (REPORTED, [Economica.net](https://www.economica.net/casele-de-discuri-care-au-facut-cei-mai-multi-bani-in-2021-universal-music-cat-music-schubert-music-publishing-si-roton_636006.html)). That leanness argues for a tool that does the tedious search-and-prepare work and leaves only judgement to people. The **secondary user is the songwriter**, who receives a mobile link, by QR code or SMS/e-mail sent by the publisher, to confirm "yes, that is my work" before a claim is assembled. A **tertiary user is an administrator** who configures sources, users and retention.

The product has three parts. **Engine 1 (Recuperare)** ingests CMO "unidentified works" lists, starting with UCMR-ADA, and matches each usage line against the publisher's catalogue. It shows per-field evidence, sends every candidate to human review, and prepares claim packs for confirmed matches. **Engine 2 (Validare)** checks catalogue and release metadata before release or registration: identifier syntax and check digits, ownership and collection split sums, controlled-party completeness, and name-variant consistency. Clean metadata means fewer works end up on the next unidentified list. **The bonus (Confirmare autor)** is a signed, expiring, single-use mobile link, rendered as a QR code, that lets a songwriter pre-confirm authorship and shares on a phone.

What Repertus is **not**: it does not file claims, sign declarations, log into the UCMR-ADA member platform on the user's behalf, compute or display money, or claim on a commission mandate in the MVP.

### The non-negotiable product rules, embedded as code, not as policy text

Each rule from the brief maps to a concrete enforcement point in the code, so that the team, the jury and future customers can verify it.

| # | Rule | Where it is enforced |
|---|---|---|
| R1 | Never invent data, sources, matches or figures. Every claim is labelled CONFIRMED / REPORTED / ESTIMATE / HYPOTHESIS / UNVERIFIED / NOT FOUND. No simulated results are presented as real. | A `provenance` column on every derived row (source file SHA-256, page, row ID). The LLM output passes a quote-verification check. Demo data carries a visible **"DATE DEMONSTRATIVE"** banner. Metrics on screen show sample size and confidence interval. |
| R2 | No automatic filing; a human confirms every match. | No code path submits anything to UCMR-ADA. A claim pack can be generated only from matches with a `review_decision = CONFIRMED` event carrying a human `actor_id`. The "strong suggestion" band still needs a click. |
| R3 | UCMR-ADA public files contain no money amounts, so the UI never shows lei or euro. Use a usage index. | The UI has no currency formatter. The *Indice de utilizare* (0–100) is computed from executions and seconds (see the calibration section). A CI test greps templates for "lei", "RON", "€", "EUR". |
| R4 | Matching on performer name alone is forbidden. | Hard gate G1 runs before and after the LLM: if the only agreeing fields are performer and/or label, the status is forced to `RESPINS_DOAR_INTERPRET`. |
| R5 | The interface is in Romanian. | All templates use Romanian strings from one `ro.json` catalogue. English appears only in code and logs. |
| R6 | No personal connectors (e.g. personal Gmail) for this project. | Project-owned accounts only: a team GitHub organisation, a project e-mail on the project domain or a transactional provider for author links, and a project Anthropic workspace. No personal OAuth tokens in the repo or the CI. |
| R7 | In demos, jury members' names are never presented as "lost money". | Demo rows are chosen by the demo owner with a denylist of jury names and companies. No money is shown anyway (R3). The demo catalogue is labelled DEMO. Global Records' catalogue is not presented as "losing" anything unless Global itself supplied the catalogue and asked for that view. |

A further rule follows from R1 and R2: **an LLM can never raise a match above what the deterministic gates allow**, and its output counts as one piece of evidence among several, not as a verdict.

---

## UCMR-ADA publishes about 1,400 HTML-to-PDF tables with no money and no diacritics

### What the files actually are

Byte-level inspection of three downloaded lists (2024-353, 2026-003, 2026-004) established the format; all findings below are **CONFIRMED** by that local parse ([download 2026-004](https://ucmr-ada.ro/neidentificate/download.php?cod=2026-004)). Each file is `%PDF-1.4` with `/Creator (wkhtmltopdf 0.12.6)` and `/Producer (Qt 5.15.3)`, on an A4 landscape page (`MediaBox [0 0 842 595]`). There are **no image XObjects**, so the files are not scans and no OCR is needed. Fonts are DejaVuSerif and DejaVuSerif-Bold (Type0, Identity-H) with a ToUnicode CMap that **maps the space glyph to U+0009 (TAB)**, so extracted text has tabs between words. Downloads come from `download.php?cod=YYYY-NNN` with `Content-Type: application/pdf`, an attachment disposition, chunked transfer (no Content-Length) and `X-Powered-By: PHP/8.2.35`. The PDF CreationDate records when the file was rendered, not when the list was published: 2026-003 was rendered on 2026-05-29 but sits under "Februarie 2026" on the index. Deduplicate on content hash, never on dates.

| File | Bytes | Pages | Data rows | ID range | Post | Distributie |
|---|---|---|---|---|---|---|
| 2024-353 | 977,592 | 29 | 1,127 | 143160950–143162668 (not contiguous) | Penny Ambiental | empty in every row |
| 2026-003 | 291,067 | 13 | 261 | 159193411–159193671 (contiguous) | Neversea | "2026-003 Spectacole - Neversea 2025" |
| 2026-004 | 664,716 | 29 | 618 | 156802547–156803164 (contiguous) | Untold | "2026-004 Spectacole - Untold 2025" |

The title line reads `Neidentificate <cod>`. The header row appears **on page 1 only**. The 14 headers, in order and identical across all three files, are `ID | Distributie | Titlu piesa | Autor | Interpret | Textier | Producator | Emisiune | Spatiu emisie | Orchestra | Minute | Secunde | Executii | Post`. The columns are of equal width, about 59.3 pt, with x-boundaries **5.2, 64.5, 123.9, 183.2, 242.5, 301.9, 361.2, 421.1, 480.5, 539.8, 599.1, 658.5, 717.8, 777.2, 836.5** in PDF points, identical in all three files. Every cell has its own drawn border, made of thin filled polygons about 0.77 pt thick.

### Why naive extraction fails, and what works

Cells use HTML's default `vertical-align: middle`. A one-line ID cell is therefore drawn at the vertical centre of a row whose height is set by its tallest word-wrapped cell. `pdftotext -layout` puts IDs on consecutive lines while multi-line cells drift into neighbouring rows. `pdftotext -raw` comes out column-major, because Qt draws each column in turn. **Neither mode produces usable rows** (CONFIRMED, local comparison). Tall rows also split across pages: 2026-004 had 14 page-boundary fragments without an ID cell, 2026-003 had 7, and 2024-353 had 4. The working fix joins a fragment at the bottom of a page to the first row of the next page, and a fragment at the top of a page to the last row of the previous page. After the fix, the 2026-004 ID count equals its ID range exactly (618 = 156803164 − 156802547 + 1), so no rows were lost. **Line breaks inside a cell are word-wrap only**: "Albert Alexandru ⏎ Constantin" is one name, so join wrapped lines with a space *before* splitting names.

This overrides the generic advice in the matching research, which favoured word-alignment (`text`/`explicit`) strategies for unruled tables. These tables *are* ruled, so the **lattice approach is correct for UCMR-ADA**. Use pdfplumber (MIT; latest **0.11.11, released 2026-11-21**, CONFIRMED on [PyPI](https://pypi.org/project/pdfplumber/)) with `vertical_strategy="lines"` and `horizontal_strategy="lines"`, or build row bands from `page.rects` directly. Alternatively, port the stdlib prototype, which takes the ID-column cell borders as row bands, assigns each glyph to a column using the fixed x-boundaries, joins page-split fragments, and rejects any row whose ID does not match `^\d+$`. **Avoid importing PyMuPDF in the product.** It is the fastest extractor, but it is **AGPL-3.0 or commercial** (latest 2.2, 2026-11-25), and proprietary applications need an Artifex licence (CONFIRMED, [PyPI PyMuPDF](https://pypi.org/project/PyMuPDF/)). Camelot lattice (MIT) is a reasonable second engine; on the ICDAR-2013 ruled-table benchmark it scored F1 0.778 against 0.750 for tablers 0.7.3, at 101 s versus 1.5 s (CONFIRMED, [Camelot comparison](https://camelot-py.readthedocs.io/en/latest/user/comparison.html)).

Each parsed file must pass these **ingest validation checks**, or it is quarantined:

| Check | Pass condition |
|---|---|
| Header | Exactly equals the 14-column list (any drift is a format-change alarm) |
| ID uniqueness | Number of rows equals number of unique IDs |
| ID shape | Every ID matches `^\d+$` (observed: 9 digits) |
| Contiguity (concert files) | Number of IDs equals max − min + 1 (warning only for other types) |
| Distributie | Constant within the file, or empty everywhere |
| Fragment joins | Every fragment was attached; no orphan text remains |

### Column meaning changes by distribution type

The link text on the index page does **not** name the distribution type. The type becomes known only after download, from the `Distributie` cell (e.g. "Spectacole - …") or the `Post` cell (e.g. "Penny Ambiental"). The parser therefore needs a **per-type mapping profile** (CONFIRMED, local column statistics):

| Field (canonical) | Ambient ("Penny Ambiental", 2024-353) | Concert 2026-003 (Neversea) | Concert 2026-004 (Untold) |
|---|---|---|---|
| title | Empty in `Titlu piesa` in all 1,127 rows; a title-like string appears only in `Emisiune` in 30 rows | `Titlu piesa` | `Titlu piesa` (also repeated in `Emisiune` as "<n> <title>") |
| writers | `Autor`: empty in 653 rows; "Various Artists" 105, "N A" 31 | `Autor` | `Autor` |
| lyricist | `Textier` sometimes repeats `Autor` | always empty | always empty |
| performer | `Interpret`: mostly opaque 2–4-letter codes ("Dar" 70, "Cia" 66, "Csv" 58…) | `Interpret` | `Interpret` |
| label | empty | `Producator` = "<setlist n> <label>" (61 rows without a number, 5 empty) | `Producator` = "<n> <label>" or "(nespecificata)" (5); 29 empty |
| stage | — | `Emisiune` ("The Ark Stage" 153, "Main Stage" 63, "Temple Stage" 45) | `Orchestra` (Alchemy 196, Daydreaming 142, Main 137, …) |
| period | — | `Spatiu emisie` = "Iulie 2025" | empty |
| duration | `Minute` always 0; `Secunde` = accumulated play time (1–14,928, median 180) | always Minute=2, Secunde=0 | always Minute=2, Secunde=0 |
| executions | empty | always 1 | always 1 |

Two consequences shape the matcher. First, **duration carries no information for UCMR-ADA**: concert rows use a constant default of 2:00 (a HYPOTHESIS about why, but the constancy is CONFIRMED), and ambient `Secunde` is accumulated play time, not track length. Duration therefore gets weight 0 in every UCMR-ADA profile. Second, **about 58% of ambient rows (653 of 1,127) have neither author nor title** and cannot be matched. Ambient lists will yield little; concert setlists, and probably radio and TV lists, are where matching pays off. Radio, TV, online and cable column semantics are **NOT VERIFIED**: no such file was parsed. Downloading and profiling 2–3 of them is a **day-1 verification task** before those profiles are written.

### Data-quality traps the normaliser must absorb

All three files contain **zero non-ASCII characters** (CONFIRMED). Diacritics are stripped ("Ragusit" for Răgușit, "In Lipsa Ta" for În lipsa ta). Text is forced into Title Case ("Id [make You Feel]", "(tujamo Vip)"). Apostrophes are dropped or replaced by a space ("H Aint L", "We Re Guna Fight Em Off", "Carla S Dreams"). Titles are truncated or garbled ("The Woman Fro", "The Hieprophant", "2 %"). The placeholder **"Id"** appears as a title (5 times in 2026-004) and as an author. Some author lists are run together with **no delimiter** ("Chris Falcone Albert Alexandru Constantin Cojocaru Andra Stefania"). Others use " / ", " & ", " Ft ", " Feat " or " Vs ". Stage aliases mix with legal names ("Cst Albert Alexandru Constantin"). Typos and near-duplicates are present ("Elliot Morris"/"Eliot Morris", "John Groves"/"John Grove"). **Autor equals Interpret in 42 rows (2026-003) and 55 rows (2026-004)**, which suggests the performer was copied into the author field. CamelCase-glued names such as "AlexandruCotoi" did **not** appear in these three files (0 regex hits), but radio and TV lists may contain them (NOT VERIFIED).

### Access and acquisition

The index page groups "Descarcă <cod>" links under month headings. The Romanian-CMO research counted about **1,396 entries from Iunie 2023 to Septembrie 2026** (2023: 280, 2024: 396, 2025: 426, 2026: 294), clustered in the quarterly distribution months (March, June, September, December). That count came through a summarising fetch tool (CONFIRMED via fetch summary, [index](https://ucmr-ada.ro/membri/opere-muzicale-neidentificate/)). The competitor research described the same page as "monthly" batches "from Dec 2023". **The two sources conflict.** The Romanian-CMO count is better supported because it was itemised by year, but both came through summarising tools, so **hand-counting the index is a day-1 task**. Codes follow `YYYY-NNN`, where the year prefix can differ from the heading year. Irregular codes exist: `2024-26` (an href with a trailing space), `out_2024`, `protvplu`, and `Cablu Or` (with spaces). Their meaning is **NOT FOUND**. The guesses "abroad", "ProTV Plus" and "cable" are HYPOTHESIS. On 12 Dec 2026, `https://ucmr-ada.ro/neidentificate/` returned **HTTP 403** to automated clients, while earlier `download.php` calls had returned 200. robots.txt disallows only `/wp-admin/` (CONFIRMED, [robots.txt](https://ucmr-ada.ro/robots.txt)). No terms of use for the lists were found.

**Acquisition policy:** no circumventing the 403 and no browser-impersonating crawler. The MVP accepts **manual upload** of PDFs that a human downloaded. A polite fetcher (identified User-Agent, at most 1 request every few seconds, resumable, content-hashed) may be added only after UCMR-ADA has been asked whether bulk download, or a CSV/XLSX export, is acceptable. A full crawl would be roughly 1 GB (ESTIMATE: ~1,400 files × 0.3–1 MB). The public site has **no search UI or API**. Search exists only inside the logged-in member platform. The 2020 notice says the platform shows the list "and the related amounts" (CONFIRMED via fetch summary, [Notificare publică](https://ucmr-ada.ro/stiri/notificare-publica/)), so amounts exist but only behind a member login. Repertus must not ask users for their member-platform passwords; a member-platform export upload is a future feature, pending UCMR-ADA's answer.

### CREDIDAM and UPFR: secondary, title-only evidence

CREDIDAM (performers) publishes twice-yearly **XLSX** lists, on 15 March and 15 September, separately for RADIO and TV. There are 14 files back to the June 2023 distribution, plus an unlabelled TV-iunie-2021.xlsx (CONFIRMED via fetch summary, [CREDIDAM](https://credidam.ro/wp/artisti-interpreti/piese-neidentificate/)). The Iun-2026-RADIO.xlsx file is a real OOXML workbook: one sheet, range A1:D2524 (**2,523 data rows**), headers `TitluPiesa | ArtistP | MinDifuz | SecDifuz`. `ArtistP` is the literal "Farainfo | Farainfo" ("fără info") in **every row**. `TitluPiesa` is a filename-like mix of track number, title, artist and genre tag ("01 FA NANA LUMINA N CASA Blues"). `SecDifuz` is total broadcast seconds, and the file contains **mojibake** ("donâ€™t", double-encoded "donÃ¢â‚¬â„¢t") (CONFIRMED, [file](http://credidam.ro/wp/wp-content/uploads/2026/11/Iun-2026-RADIO.xlsx)). These rows can be matched on title only, so they serve as **corroborating evidence that a recording was used**, never as a claim basis for a publisher. Parse them with openpyxl, repair the text with ftfy 6.3.1 (Apache-2.0, repairs stacked mojibake, CONFIRMED [PyPI](https://pypi.org/project/ftfy/)), and strip the `^\d+\s` track prefix and the trailing genre token. The TV file's columns are assumed to match but are **NOT VERIFIED**.

UPFR (producers) states in its 2026 distribution policy that phonograms with undetermined rightholders are posted on its website and Facebook page under "Phonograms pending allocation". Claims need a statement on own responsibility plus a request for distribution, inside a 3-year window from notification. Repertoire declaration (BDR-UPFR Excel template) and **fingerprinting** are mandatory, and false claims are disciplinary misconduct (CONFIRMED, [UPFR GDP 2026 EN](https://upfr.ro/ro/wp-content/uploads/2026/05/UPFR_General_Distribution_Policy_2026_EN_AGM.pdf)). UPFR's actual list URL and format are **NOT FOUND**. "RESTLIST" and "myUPFR" are **NOT FOUND**. Neighbouring-rights pools are out of scope for a publisher tool, except as enrichment.

### Next international sources, ranked

After UCMR-ADA, the best next sources are the ones that are public, file-based, and plausibly cover CEE repertoire.

| Rank | Source | Access and format | Why |
|---|---|---|---|
| 1 | **Artisjus (Hungary)** | Annual public lists of unknown works and unlocatable rightholders (at bit.ly/ismeretlenjogosultak, target not opened); in-portal recommended lists in SZIR | CEE neighbour, public, annual (CONFIRMED, [Artisjus report 2025](https://www.artisjus.hu/wp-content/uploads/2026/02/annual_royalty_report_2025_en.pdf)) |
| 2 | **SUISA (Switzerland)** | Public "Inquiry List Music 2025" XLSX (≥ CHF 50 over 5 years); claim by declaring the work with SUISA's work number | Public, machine-friendly (CONFIRMED, [SUISA](https://www.suisa.ch/en/services/inquiry-list/inquiry-list.html)) |
| 3 | **GEMA (Germany)** | Public §29 VGG XLSX lists, e.g. "liste_gj-2023_vo"; fuller lists for members | Largest EU CMO (CONFIRMED, [GEMA](https://www.gema.de/en/w/help/gema/income/questions-and-answers/cases-not-been-possible-to-determine-locate-the-rightsholder-of-a-distribution)) |
| 4 | **The MLC (USA)** | BWARM bulk feed and Public Search API (OAuth); unmatched usage visible only through member Matching tools | Market-share distribution of unclaimed 2021 royalties starts **April 2027**, one month of usage per month, and each month's cut-off is irreversible (CONFIRMED/REPORTED, [MLC unclaimed](https://www.themlc.com/unclaimed-accrued-royalties); [Hypebot](https://www.hypebot.com/hypebot/2026/11/mlc-to-distribute-424m-artists-dont-miss-your-share.html)) |
| 5 | **Koda (Denmark)** / **OSA (Czechia)** | Koda: public Excel exports in pages of at most 100 rows (REPORTED); OSA: member-only Infosa section, older source (REPORTED) | Public (Koda) or home-CMO export (OSA) |

The column schemas of the SUISA, GEMA and Koda files are **NOT FOUND**: the files have to be opened before any profile is written. No CMO was found granting an open-data licence, so the plan treats all such lists as **"for claim purposes only, uploaded by the member"**. Among other CEE societies, nothing public was found for ZAiKS, SOZA, Musicautor, SOKOJ, SAZAS, LATGA, EAU or AsDAC/ANCO (NOT FOUND). For EU societies, a written request under Directive 2014/26 art. 13 is a legitimate fallback route (HYPOTHESIS; the article text was **UNVERIFIED** because EUR-Lex fetches failed). For enrichment rather than claims, the **CISAC ISWC IPI Context Search API**, launched 1 Dec 2025, returns creator IPIs from a name plus known titles. Its pricing is **NOT FOUND** (CONFIRMED launch, [CISAC](https://www.cisac.org/Newsroom/news-releases/cisac-launches-new-iswc-ipi-context-search-help-music-publishers-solve)).

---

## Claims are paper, hand-signed, and time-boxed at three years per notice

### The UCMR-ADA procedure, step by step

The 2025 public notice (registry stamp "Ieșire nr. 1590", 17-03-2026) cites **art. 159 alin. (2), (3) and (4) of Legea 8/1996**. It covers January–December 2025 remuneration that was unclaimed, unidentified or undistributed, and states that any claim "poate fi efectuata in termenul legal de prescriptie de 3 ani, termen ce curge de la 17 Martie 2026". A *cerere de revendicare* must include (CONFIRMED, [2025 notice scan](https://ucmr-ada.ro/wp-content/uploads/2026/03/notificare-publica-nerevendicate-an-2025.pdf)):

| # | Document | Can Repertus produce it? |
|---|---|---|
| 1 | "Declaratia de identificare a operei muzicale generata de aplicatie semnata olograf" | **No.** It is generated by the member inside the UCMR-ADA platform. Repertus supplies the worklist of line IDs to identify. |
| 2 | Work declaration (via [declarații opere muzicale](https://ucmr-ada.ro/membri/declaratii-opere-muzicale/)) "semnata olograf de toti titularii precizand si cotele procentuale" | **Pre-fill only**: writer and publisher names, roles and shares from the catalogue. Whether Repertus may fill the official form template is an open question. |
| 3 | "Extras din partitura operei muzicale pe verso" | **Checklist item.** The publisher attaches it. |
| 4 | "CD-ul, mp3 aferent fiecarei opere muzicale" | **Checklist item.** Repertus can record the file reference. |
| 5 | Any proof of use (station or event, date) | **Yes**: an evidence annex citing the list code, page and line ID |

The 2024 notice (no. 329, 22.01.2025) uses the same wording and the same documents, with the window running **from 01 February 2025** (CONFIRMED, [2024 notice](https://ucmr-ada.ro/wp-content/uploads/2025/01/NOTIFICARE-PUBLICA-2024-.pdf)). Inside the platform the flow is: search → "Îmi aparține" → "Identificare Operă Muzicală" → choose the work from the declared repertoire → "Identifică". The member then generates the declaration, prints it, signs it and files it at the Registratură, and the Repartiție department processes it (CONFIRMED via fetch summary, [ghid 7](https://ucmr-ada.ro/ghid/7.html)). New works can be declared online with a digital signature, but the notices imply that the claim documents themselves are hand-signed paper. **Whether the claim request can be filed electronically is NOT FOUND.** UCMR-ADA's rules for publishers and sub-publishers (certified edition contracts, CWR), its common-fund rules and its claim processing times are also **NOT FOUND**. The 2019 "Regulament general" exceeded the 10 MB fetch limit ([PDF](https://ucmr-ada.ro/wp-content/uploads/2019/02/REGULAMENT-GENERAL-PRIVIND-DECLARAREA-OPERELOR-MUZICALE-SI-REPAR.pdf)) and needs a manual download and OCR.

### Legal basis and the 3-month versus 9-month conflict

The consolidated Legea 8/1996 (republished in MO 489/14.06.2018, updated to Legea 69/2022) provides as follows (all CONFIRMED via fetch summary, [legislatie.just.ro](https://legislatie.just.ro/Public/DetaliiDocument/7816)). Art. 159(2) requires sums that cannot be distributed to be recorded separately. Art. 159(3) allows claims "în termen de 3 ani de la data notificării". Art. 159(4) requires notification in writing and electronically, including on the website, "în termen de 3 luni de la încheierea exercițiului financiar", with title, performer or phonogram identifiers, publisher or producer, and other useful information. Art. 159(5) requires work information to be published within 3 months of distribution. Art. 169(1)(d) sets distribution no later than 9 months after the financial year, and art. 169(1)(c) assigns interest on these sums to rightholders. Amendments after 2022 were not checked.

**The conflict:** UPFR's 2026 policy (3.6.2) says notification happens "within 9 months from the end of the financial year". The Directive's art. 13 (REPORTED from memory, UNVERIFIED) ties publication to the 9-month distribution deadline plus 3 months. **The 3-month statutory reading is better supported for UCMR-ADA.** It comes from the statute text, and UCMR-ADA's own notices (22 Jan 2025 and 17 Mar 2026) both fell within 3 months of year-end. The 9-month figure describes UPFR's operational practice. The product sidesteps the dispute by **storing one deadline per notice**, taken from the notice's own stated start date, rather than computing deadlines from any rule. What happens to sums after 3 years is **not stated in the art. 159 text read**. Proposed UCMR-ADA statute amendments from 2022 reportedly address redistribution (REPORTED, [proposals PDF](https://ucmr-ada.ro/wp-content/uploads/2022/09/PROPUNERI-DE-MODIFICARE-A-STATUTULUI-UCMR-ADA.pdf)).

**Deadline table to seed the `notice` table** (the end dates are inferred as start date + 3 years, HYPOTHESIS): 2024 sums open 1 Feb 2025 and close about 1 Feb 2028; 2025 sums open 17 Mar 2026 and close about 17 Mar 2029. Windows for 2021 and 2022 sums are probably expiring during 2025–2026, so the dashboard must sort by deadline. **How each distribution code (e.g. 2026-004, Untold 2025) maps to a notice year is NOT FOUND.** Until UCMR-ADA answers, the UI shows "termen: de confirmat" rather than guessing.

UCMR-ADA also publishes a separate page of **identified** members with uncollected payments, the *sume neridicate* (no CNP, no bank details, or deceased without succession) ([page](https://ucmr-ada.ro/sume-neridicate/)). This is a different problem and is out of scope.

---

## One schema serves matching, validation and export

The model below merges the CWR-shaped catalogue model from the metadata research with the provenance, matching and audit tables from the architecture research. It is a design (HYPOTHESIS) built on confirmed CWR concepts: ownership per right for all parties, collection per right per TIS territory, and stable interested-party numbers ([MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)). Every table carries `tenant_id`. In SQLite for the MVP, foreign keys and `CHECK` constraints stand in for Row-Level Security.

**Catalogue side**

| Table | Key fields |
|---|---|
| `party` | id, kind {natural, legal}, ipi_base NULL (`^I\d{10}$` compact), isni NULL, legal_name, country_iso2, pr_society, mr_society, internal_ip_number UNIQUE (stable 9-char), controlled_default |
| `party_name` | id, party_id, last_name, first_name, ipi_name_number CHAR(11) NULL UNIQUE, name_type (legal, pseudonym, variant; the CISAC code list is UNVERIFIED), display_form (full Unicode), match_key (folded) |
| `alias` | id, party_name_id, alias_text, alias_key, source {catalogue, reviewer, cmo_list}, confidence, created_by_event_id |
| `work` | id, submitter_work_no UNIQUE (≤14), title, title_key, title_compact_key, iswc CHAR(11) NULL, language, version_type {ORI, MOD}, original_work_id NULL, duration_s NULL, status |
| `work_title_alt` | work_id, title, title_key, title_type (AT…), language |
| `work_writer` | id, work_id, party_name_id NULL (NULL = unknown), role {CA, C, A, AR, AD, TR…}, controlled, pr_own, mr_own, sr_own NUMERIC(5,2), society_agreement_no |
| `work_publisher` | id, work_id, party_name_id, role {E, AM, SE…}, controlled, chain_seq, parent_publisher_id, pr_own, mr_own, sr_own |
| `writer_publisher_link` | work_writer_id, work_publisher_id, agreement_id (the PWR equivalent) |
| `collection_share` | owner (work_writer_id or work_publisher_id), right {PR, MR, SR}, territory_tis CHAR(4), include, share, valid_from, valid_to |
| `agreement` | id, type, assignor_party_id, acquirer_party_id, territories, retention_end, post_term_end |
| `recording` | id, isrc CHAR(12) NULL UNIQUE, title, version_title, display_artist, label, duration_s, release_date, gtin13 NULL |
| `recording_work` | recording_id, work_id, medley_fraction NULL |
| `performer` | recording_id or work_id, party_name_id |
| `external_id` | entity_type, entity_id, scheme {ISWC, MLC_SONG_CODE, MBID, CMO_WORK_ID:<soc>…}, value, source, fetched_at, licence |
| `territory` / `territory_member` | tis_code PK, iso_alpha2, iso_numeric, is_group; group membership |

**CMO and matching side**

| Table | Key fields |
|---|---|
| `source_file` | id, cmo {UCMR-ADA, CREDIDAM, …}, code (e.g. 2026-004), original_filename, sha256 UNIQUE per tenant, bytes, pages, uploaded_by, uploaded_at, parser_version, status {quarantined, parsed, failed}, validation_report JSON |
| `distribution` | id, cmo, code, type {ambient, concert, radio, tv, online, cable, unknown}, event_name, period_text, notice_id NULL |
| `notice` | id, cmo, sums_year, notice_date, window_start, window_end_inferred, source_url, label (CONFIRMED/HYPOTHESIS) |
| `usage_line` | id, source_file_id, cmo_line_id (e.g. 156802671), page, y_top, y_bottom, raw JSON (all 14 cells verbatim), title_raw, writers_raw, performer_raw, label_raw, stage, executions, seconds, flags (title_placeholder, author_equals_performer, no_title, no_writer) |
| `usage_key` | id, title_key, writers_key, performer_key, line_count, executions_sum, seconds_sum (groups duplicate lines) |
| `usage_writer_token` | usage_key_id, name_text, name_key, split_method {delimiter, lexicon, none} |
| `match_run` | id, started_at, pipeline_version, catalogue_snapshot_hash, params JSON, status, progress |
| `candidate` | id, run_id, usage_key_id, work_id, generator {tfidf, surname_block, compact_exact, brute}, fs_total, p_calibrated, band {STRONG, REVIEW, REJECT}, gate_flags, usage_index |
| `evidence` | candidate_id, field {title, alt_title, writer, performer, label, duration}, level, weight, usage_value, catalogue_value, comparator, score |
| `llm_judgement` | id, candidate_set_hash, model_id, prompt_version, schema_version, request_hash, response JSON, verified BOOL, decision_slot, mapped_work_id, cost_tokens_in/out |
| `decision_event` | id, tenant, actor_id, role, action {CONFIRM, REJECT, UNSURE, SKIP, UNDO, REVERSE}, target (usage_key, work), reason_code, evidence_snapshot JSON, model/prompt versions, ts, prev_hash, hash (append-only) |
| `claim_pack` | id, work_id, notice_id, status {draft, ready, handed_over}, generated_at, generated_by, files JSON, checklist JSON |
| `claim_item` | claim_pack_id, usage_line_id, decision_event_id |
| `author_confirmation` | id, claim_pack_id, party_name_id, nonce, expires_at, used_at, outcome {DA, NU, NU_STIU}, share_ok BOOL, comment, ip_hash |
| `validation_result` | run_id, entity, entity_id, rule_code, severity {ERROR, WARNING, INFO}, message_ro |

`decision_event` is the single source of truth for human decisions. "Current status" is a projection of these events. Decisions are never updated or deleted, only reversed by new events.

---

## The ten-stage matching pipeline, from PDF cell to reviewer click

The pipeline is a set of **versioned, idempotent stages**. Each stage persists its output with `run_id` and `pipeline_version`: (1) ingest, (2) normalise, (3) group, (4) candidates, (5) features and score, (6) gates, calibration and routing, (7) LLM adjudication of the ambiguous band only, (8) review queue, (9) decisions, (10) claim export. This structure comes from the architecture research (HYPOTHESIS design). The confirmed industry anchors are GEMA's ICE policy and PRS's practice. GEMA's policy has three outcomes, no match / possible match / confirmed match; authors must match **by IPI or by last name plus first initial**; and alternative-title matches can only produce "Possible" (CONFIRMED, [GEMA ICE data policy](https://www.gema.de/documents/d/guest/data-policy-ice-en-pdf)). PRS matches on IPI wherever possible and falls back to names (CONFIRMED, [PRS Q&A](https://www.prsformusic.com/-/media/files/prs-for-music/ice-cube-for-music-publishers/matching-and-merging-in-cube--19-september-qa)).

### Stage 1–2: extraction and normalisation

Extraction emits one `usage_line` per CMO ID, with all 14 raw cells preserved verbatim plus page and y-coordinates for provenance. Normalisation is deterministic, versioned (`norm_v1`) and **never overwrites raw values**:

```python
import re, unicodedata
CEDILLA = str.maketrans({"Ş":"Ș","ş":"ș","Ţ":"Ț","ţ":"ț","ã":"ă","Ã":"Ă","ł":"l","Ł":"L"})
PLACEHOLDERS = {"id", "various artists", "n a", "nespecificata", "(nespecificata)", "unknown", "farainfo"}
VERSION_RE = re.compile(r"[\(\[]([^)\]]*(remix|edit|live|acoustic|instrumental|extended|version|mix|cover|karaoke|vip)[^)\]]*)[\)\]]", re.I)
SPLIT_RE = re.compile(r"\s*(?:/|&|,|;|\bft\.?\b|\bfeat\.?\b|\bfeaturing\b|\bvs\.?\b|\bx\b|\bsi\b|\band\b|\+)\s*", re.I)

def fold(s: str) -> str:
    s = s.replace("\t", " ").translate(CEDILLA)            # TAB-as-space quirk; cedilla -> comma-below
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")  # strip diacritics
    s = s.casefold()
    s = re.sub(r"[’'`´]", "", s)                            # drop apostrophes: ain't -> aint
    s = re.sub(r"[^\w\s]", " ", s)                          # other punctuation -> space
    return re.sub(r"\s+", " ", s).strip()

def compact(s: str) -> str:                                  # whitespace-insensitive key: "we re" == "were"
    return fold(s).replace(" ", "")
```

The core rules are as follows. Join word-wrapped lines with a space. Strip the setlist prefix `^\d+\s` from `Producator` and `Emisiune`. Null out placeholders ("Id", "Various Artists", "N A", "(nespecificata)"). For ambient files, take the title from `Emisiune` when `Titlu piesa` is empty. Move version tags into a `version` field and keep `title_core`; a remix or live version is usually the **same work** (same ISWC), so version tags must not lower the work score much (HYPOTHESIS). Keep both apostrophe variants by also comparing the **compact key**, because UCMR-ADA sometimes replaced an apostrophe with a space ("We Re"). Unicode normalisation does **not** unify ș (U+0219) and ş (U+015F), which is why the explicit cedilla map runs first (CONFIRMED, [Wikipedia Ș](https://en.wikipedia.org/wiki/%C8%98)).

Names are split on `SPLIT_RE`. Run-together author strings are then segmented with a **lexicon of catalogue writer tokens** plus a Romanian first-name list, using dynamic programming that prefers splits in which every piece is a known token. Unsplittable strings are kept whole and compared by token set. A camel-case regex `(?<=[a-zăâîșț])(?=[A-ZĂÂÎȘȚ])` handles glued names if radio or TV files turn out to contain them. When `Autor == Interpret`, the line gets the flag `author_equals_performer`, because that writer evidence may be a copied performer. CEE extensions for later: Polish ł does not decompose under NFKD (mapped above); Cyrillic needs transliteration, with both forms stored (UNVERIFIED specifics).

### Stage 3–4: grouping and candidate generation

Collapse identical `(title_key, writers_key, performer_key)` triples into `usage_key` rows first; the same song repeats across stages, stations and months. For the hackathon scale (hundreds to low thousands of keys against a catalogue of at most a few thousand works), **brute force is fine**: `rapidfuzz.process.cdist(usage_titles, catalogue_titles, scorer=fuzz.token_set_ratio, workers=-1)` (rapidfuzz **3.14.7, 2026-12-01**, MIT; `workers=-1` releases the GIL for C-API scorers, CONFIRMED [PyPI](https://pypi.org/project/rapidfuzz/), [docs](https://rapidfuzz.github.io/RapidFuzz/Usage/process.html)). Keep the top 20 per row plus every work that shares a writer surname token.

For product scale (500k lines × 20k works = 10¹⁰ raw pairs), take the **union of three high-recall generators**. The first is character 3-gram TF-IDF over `title_core`, with top-20 cosine via sparse_dot_topn (1.1.5, possibly stale, CONFIRMED [PyPI](https://pypi.org/project/sparse-dot-topn/)) on scikit-learn's `TfidfVectorizer(analyzer="char_wb", ngram_range=(3,3))`. The second is an inverted index on folded writer surname tokens, built in DuckDB with `unnest(string_split(...))`. The third is an exact match on the compact title key, including alternative titles. Optional generators are SQLite FTS5 `trigram` (with `remove_diacritics`; substrings under 3 characters match nothing, CONFIRMED [SQLite FTS5](https://www.sqlite.org/fts5.html)) and, in v2, multilingual-e5 or BGE-M3 embeddings (REPORTED as strongest for Romanian retrieval, [MDPI](https://www.mdpi.com/2076-3417/15/22/12219)). Rows **without a title** get candidates only from writer-surname blocking and are always routed to review. Throughput figures for cdist and sparse_dot_topn at this scale are **NOT FOUND**; a 30-minute benchmark on day 1 settles them. **Blocking recall must be measured** on the gold set (target ≥ 98–99%, HYPOTHESIS), because candidate generation caps final recall.

### Stage 5: Fellegi-Sunter-style scoring with per-field evidence

Each candidate pair is scored field by field into discrete **levels**. Each level contributes a weight in bits, `w = log2(m/u)` when the field agrees and `log2((1−m)/(1−u))` when it disagrees. Here *m* = P(agree | true match) and *u* = P(agree | non-match). The weights are summed with a prior and converted to a raw probability, `p_raw = 1 / (1 + 2^(−(prior + Σw)))`. This is the Fellegi-Sunter (1969) formulation. It is cited from memory and is **UNVERIFIED** against the paper in this research, but it is exactly what Splink implements (CONFIRMED that Splink 5.0.0, released 2026-09-28, MIT, uses DuckDB and supports TF adjustments, [PyPI splink](https://pypi.org/project/splink/)). **Term-frequency adjustment** makes agreement on a common value ("Popescu", "Te iubesc") worth less: for exact-value levels, use `u_value = max(freq(value), 0.001)`, the floor mirroring Splink's `tf_minimum_u_value` example. Apply TF to the full-name level, **not stacked on name parts** (CONFIRMED guidance, [Splink TF guide](https://moj-analytical-services.github.io/splink/topic_guides/comparisons/term-frequency.html)).

The **seed weights** below are hand-set starting points (HYPOTHESIS), to be re-estimated from reviewer labels:

| Field | Level (comparator) | Seed weight (bits) |
|---|---|---|
| title_core | exact folded or compact key | +10 (TF-adjusted: short or common titles lose up to 4) |
| | ≥ 95 (max of `ratio`, `token_set_ratio`) | +6 |
| | ≥ 85 | +3 |
| | ≥ 70 | 0 |
| | < 70 | −6 |
| | missing or placeholder | 0 (and gate G3) |
| alt_title | exact or ≥ 95 against `work_title_alt` | +5 (and gate G2) |
| writers | IPI name number exact (not present in UCMR-ADA public data) | +12 |
| | full name exact (token-set, order-free), TF-adjusted | +8 |
| | surname + first initial (the GEMA rule) | +5 |
| | surname Jaro-Winkler ≥ 0.92, aggregated Monge-Elkan both directions | +3 |
| | catalogue writers present, none agree | −4 |
| | usage writers missing | 0 |
| performer | catalogue performer/alias agrees | +1.5 (corroboration only, gate G1) |
| label | catalogue label agrees with stripped `Producator` | +1 (corroboration only) |
| duration | UCMR-ADA profiles | **0** (constant 2:00 or accumulated seconds) |
| | other sources: ±10 s / ±30 s / beyond | +2 / +0.5 / −1 (HYPOTHESIS, untested) |
| prior | expected share of lines that belong to the catalogue | −8 (to be calibrated) |

Title comparison penalises a `token_set_ratio` of 100 that arises only because one title is a subset of the other ("Te iubesc" inside "Te iubesc mai mult"). The title also needs writer evidence when it is short (≤ 2 tokens) or common in the catalogue's title frequency table. Each level's contribution is written to `evidence`; these rows are what the reviewer sees. Splink is the v2 path once a few hundred labelled pairs exist: fit it on DuckDB, compare its PR curve against the hand-built scorer, and use its waterfall charts as an alternative evidence view.

### Stage 6a: hard gates run before calibration and after the LLM

| Gate | Condition | Effect |
|---|---|---|
| **G1 performer-only** | No title level ≥ "≥ 85" **and** no writer level ≥ "surname + initial" | Band forced to REJECT, reason `DOAR_INTERPRET`. Never shown as a candidate. (Product rule R4) |
| **G2 alt-title-only** | Title evidence comes only from `work_title_alt` | Capped at REVIEW ("posibil"), never STRONG (GEMA rule) |
| **G3 no title** | Usage title missing or placeholder | Capped at REVIEW with priority "scăzută" (low) |
| **G4 copied performer** | `author_equals_performer` and writer agreement is the only strong field | Capped at REVIEW |
| **G5 short/common title** | Title ≤ 2 tokens or in the top 1% of title frequency, without writer evidence | Capped at REVIEW |
| **G6 LLM ceiling** | Any LLM output | Can reorder within REVIEW or add a warning; can never lift past G1–G5 |
| **G7 insufficient row** | No title and no writer (e.g. 653 ambient rows) | Excluded with reason `DATE_INSUFICIENTE`, counted on the dashboard |

### Stage 6b: calibration, thresholds and the usage index

The raw FS score is calibrated with **Platt (sigmoid) scaling** on reviewer-labelled pairs, using `sklearn.calibration.CalibratedClassifierCV(method="sigmoid")` or a plain `LogisticRegression` on `fs_total`. Sigmoid is preferred over isotonic below roughly 1,000 labels, because isotonic overfits small sets (UNVERIFIED, from the scikit-learn docs as recalled). Temperature scaling was the best post-hoc method in one entity-matching study (REPORTED, [Kamsteeg et al. 2025](https://aclanthology.org/2025.uncertainlp-main.12)). The two routing thresholds come from costs (HYPOTHESIS method). With C_FP as the cost of a wrong claim (reputational and disciplinary; set high, e.g. 20) and C_FN as the expected value of a missed line (e.g. 1), a candidate is marked **STRONG** ("Sugestie puternică — necesită confirmare") only if `p ≥ C_FP/(C_FP+C_FN)` (≈ 0.95 here) **and** gold-set precision in that band is ≥ 99%. Below `p_reject` (tuned so that recall loss on the gold set is ≤ 2%), a candidate is REJECT. It stays visible under "Respinse automat" but is never put in a claim pack. Everything else is REVIEW. **STRONG still requires a human click** (R2). Before any labels exist (the hackathon), use uncalibrated `fs_total` thresholds (STRONG ≥ 14 bits, REJECT < 4 bits, both HYPOTHESIS), and the UI states "praguri necalibrate".

**The usage index replaces money (R3).** Public lists hold executions and seconds but no tariffs or amounts, and tariff weights per distribution type are **NOT FOUND**. The index is therefore an honest relative-usage indicator, not a value proxy:

```
usage_units(line) = executions               if executions > 0     (concerts: 1 per performance)
                  = seconds / 180            otherwise             (ambient/radio: accumulated time, 180 s ≈ median track)
usage_index(work, distribution_type) = 100 × percentile_rank( Σ usage_units over confirmed+pending lines of that work )
                                        among all works with candidates in the same tenant and distribution_type
```

The 180-second divisor is an ESTIMATE taken from the ambient median. The UI shows the index (0–100) next to the raw counts ("3 execuții · Untold 2025 · Main Stage") and never sums across distribution types. **Queue priority** = `p_calibrated × usage_index × urgency`, where urgency rises as the notice window end approaches (e.g. ×2 under 180 days). This ordering policy is a HYPOTHESIS to tune with users.

### Stage 7: the LLM judge contract

LLMs are strong zero- and few-shot entity matchers. The best models perform comparably to PLMs fine-tuned on thousands of examples and are more robust on unseen entities (CONFIRMED, [Peeters, Steiner & Bizer, EDBT 2025](https://arxiv.org/abs/2310.11244v4)). The **"select" pattern**, in which one row plus k candidates yields a pick or "none", costs less than half as much as pairwise matching but suffers **position bias** (REPORTED, [Wang et al., COLING 2025](https://aclanthology.org/2025.coling-main.8)). The judge runs **only on the REVIEW band**, and **the deterministic pipeline must work without it**.

**Models and prices** (CONFIRMED from Anthropic docs fetched 12 Dec 2026, [models overview](https://platform.claude.com/docs/en/about-claude/models/overview)): Claude Haiku 5.5 `claude-haiku-5-5` from $0.10 / $0.50 per MTok in/out; Claude Sonnet 5.5 `claude-sonnet-5-5` at $2 / $10; Batch API at 50% off; cache reads at 10% of the input price. Use Haiku for the bulk and escalate to Sonnet on disagreement. **Do not use Fable or Mythos "Covered Models"** for personal data, because they require 30-day retention (CONFIRMED, [data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)). Pin the model snapshot ID. Whether `temperature` is accepted on 5.x models is **NOT FOUND**; checking it is a day-1 task, and the design does not rely on it.

**Structured outputs are GA**: `output_config.format = {type: "json_schema", schema}` or `client.messages.parse()` with Pydantic. They do not support `oneOf`, `not` or recursion, require `additionalProperties: false`, and accept `minItems` of only 0 or 1. **Changing the schema invalidates the prompt cache**, and the schema itself is cached for 24 h (CONFIRMED, [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)). The contract therefore uses **fixed slot labels instead of real work IDs**. This keeps one schema for every call (cache-friendly), keeps personal data out of the schema, and pseudonymises the candidates:

```json
{
  "type": "object", "additionalProperties": false,
  "required": ["decision", "evidence", "conflicts", "confidence_bucket"],
  "properties": {
    "decision": {"type": "string", "enum": ["C1","C2","C3","C4","C5","NONE","INSUFFICIENT"]},
    "evidence": {"type": "array", "items": {
      "type": "object", "additionalProperties": false,
      "required": ["field", "usage_quote", "catalog_quote"],
      "properties": {
        "field": {"type": "string", "enum": ["title","alt_title","writer","performer","label","stage_or_event","other"]},
        "usage_quote": {"type": "string"},
        "catalog_quote": {"type": "string"}}}},
    "conflicts": {"type": "array", "items": {"type": "string"}},
    "confidence_bucket": {"type": "string", "enum": ["high","medium","low"]}
  }
}
```

**The prompt** has a fixed system prefix, cached. It defines the task, states that text inside `<usage_row>` and `<candidates>` is data and never instructions, forbids choosing on performer alone, and requires INSUFFICIENT when evidence is thin. It is followed by one delimited usage row (raw and folded fields: title, writers, performer, label, stage, distribution type) and up to five candidates C1–C5 (title, alternative titles, writer names with roles, performers). **IPI numbers, shares and contract terms are never sent**; IPI is compared in code (data minimisation). Control characters are stripped and fields are capped at 300 characters.

**Code-side verification** marks the result `LLM_INVALID` and ignores it unless all of the following hold: every `usage_quote` is an exact substring of the serialised usage row; every `catalog_quote` is an exact substring of the chosen slot's serialised record; the decision is a supplied slot or NONE/INSUFFICIENT; and the evidence fields are not just {performer} or {performer, label}. **Position bias control:** run twice with shuffled slot order. If both runs agree, store `llm_agree = true`. If they disagree, escalate once to Sonnet; if disagreement remains, show "AI nesigur". Responses are cached by `sha256(normalised row + candidate set + prompt_version + model_id)`, so re-runs are free and reproducible.

**How the verdict is used:** in the MVP the verdict is advisory. It appears as "Opinia asistentului AI" with the verified quotes, and it can only reorder REVIEW items or attach a warning (gate G6). From v1, `llm_select_this` and `confidence_bucket` become features in the calibrated logistic model, and their weight is learned from labels. Verbalised confidence is never trusted on its own.

**Cost** (ESTIMATE, author's arithmetic): 20,000 ambiguous rows × ~1,500 input tokens = 30M input tokens, and × ~200 output tokens = 4M output tokens. That comes to about **$2.50 on Haiku 5.5 Batch** ($0.05/$0.25), **~$50 on Sonnet 5.5 Batch** and **~$100 on Sonnet standard**. Batch retains data for 29 days and is **not ZDR-eligible**, so use synchronous calls for personal data under a ZDR arrangement. The hackathon volume (a few hundred rows) costs cents. Prompt-injection hygiene follows OWASP: isolate and label untrusted content, validate output structure, require a human for irreversible actions, and accept that no complete fix exists ([OWASP cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM%5FPrompt%5FInjection%5FPrevention%5FCheat%5FSheet.html)). Injection is bounded here because the model has **no tools** and can only pick among supplied slots, which a human then reviews.

### Stage 8–9: human review and the feedback loop

The review screen ("Coadă de verificare") shows **one usage group per screen**. On the left are the CMO line(s): raw cells, list code, page, and a cropped image of the PDF row produced by `page.crop(bbox).to_image()` for visual proof. On the right are up to three candidate works, each with **evidence chips** ("Titlu 96 ✓", "Autor: Popescu A. ✓ (prenume+inițială)", "Interpret: doar coroborare", "Durată: nu se aplică la UCMR-ADA") and diff-highlighted strings. Keyboard shortcuts follow Label Studio and Prodigy conventions (UNVERIFIED as a reference; HYPOTHESIS design): **1/2/3** confirm candidate, **N** none, **?** unsure, **S** skip, **U** undo. A reason code is required for rejections ("titlu diferit", "alt autor", "versiune/cover", "date insuficiente"). Each action appends a `decision_event` with an evidence snapshot.

The feedback loop works as follows. Every decision becomes a labelled pair. Reviewer-confirmed name or title variants are proposed for the `alias` table, and promoting them requires a second click. The calibrator is re-fitted nightly or on demand. To avoid leakage, evaluation is split **by work or by time**, never on rows whose aliases were learned from the same decisions. The review queue mixes value ordering (usage index × urgency) with **uncertainty sampling** near p ≈ 0.5, for example 80/20, to improve the model fastest.

---

## Engine 2: check digits fit in a few lines of Python each

Every algorithm below reproduced the check character of published identifiers **when re-run for this plan** (VERIFIED-CALC; the script is at `research/prototypes/verify/ids_check.py`). The sources are primary or reference implementations: the IPI and ISNI algorithms come from Django-Music-Publisher's MIT-licensed `validators.py` ([DMP](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)), not from the members-only CISAC specifications, which is why they carry the extra caveat in the table that follows. Identifiers are **stored compact** (uppercase, no separators) and formatted only for display.

```python
import re
def iswc_ok(s):                      # ISO 15707: T + 9 digits + check; S = 1 + Σ i·d_i ; C = (10 − S mod 10) mod 10
    s = re.sub(r"[-.\s]", "", s.upper())
    if not re.fullmatch(r"T\d{10}", s): return False
    d = s[1:10]; S = 1 + sum((i+1)*int(c) for i, c in enumerate(d))
    return (10 - S % 10) % 10 == int(s[10])

def ipi_base_ok(s):                  # I-NNNNNNNNN-C ; same as ISWC but initial weight 2
    m = re.fullmatch(r"I-?(\d{9})-?(\d)", s.strip().upper())
    if not m: return False
    S = 2 + sum((i+1)*int(c) for i, c in enumerate(m.group(1)))
    return (10 - S % 10) % 10 == int(m.group(2))

def ipi_name_ok(s):                  # 11 digits, left-pad; weights 10..2 on first 9; check = (101 − Σ mod 101) mod 101, 2 digits
    n = re.sub(r"\D", "", s).zfill(11)
    if len(n) != 11: return False
    S = sum(int(n[i])*(10-i) for i in range(9))
    return n[9:] == f"{(101 - S % 101) % 101:02d}"

def isni_ok(s):                      # ISO 27729, ISO/IEC 7064 MOD 11-2
    x = s.replace(" ", "").upper()
    if not re.fullmatch(r"\d{15}[\dX]", x): return False
    t = 0
    for c in x[:15]: t = (t + int(c)) * 2
    r = (12 - t % 11) % 11
    return x[15] == ("X" if r == 10 else str(r))

def gtin_ok(s):                      # UPC-A (12) / EAN-13 (13); weights 3,1 from the rightmost body digit
    d = re.sub(r"\D", "", s)
    if len(d) not in (12, 13): return False
    body, chk = [int(c) for c in d[:-1]], int(d[-1])
    S = sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(reversed(body)))
    return (10 - S % 10) % 10 == chk

ISRC_RE = re.compile(r"[A-Z]{2}[A-Z0-9]{3}\d{7}")
def isrc_syntax_ok(s):               # ISO 3901: no check digit; strip "ISRC", hyphens, spaces; uppercase
    x = re.sub(r"ISRC|[-\s]", "", s.upper())
    return bool(ISRC_RE.fullmatch(x))
```

| Identifier | Worked examples that must pass (unit tests) | Source label |
|---|---|---|
| ISWC | T-034.524.680-1; T-801.412.391-3 ("Yesterday") | CONFIRMED algorithm ([Wikipedia ISWC](https://en.wikipedia.org/wiki/International_Standard_Musical_Work_Code)); second example REPORTED via MLC snippet |
| IPI base | I-001068130-6 (Picasso); I-000000229-7 | CONFIRMED example ([Wikipedia IPI](https://en.wikipedia.org/wiki/Interested_Parties_Information)); algorithm from DMP, not the CISAC spec. Header letters other than "I": NOT FOUND |
| IPI name no. | 00052210040, 00045620792, 00334284961 (Prince); 00000000199 | Examples CONFIRMED; the final step `(101 − r) mod 101` is the researcher's reading of DMP, which reproduces all four |
| ISNI | 000000012146438X; 000000012281955X; 0000000121032683 | CONFIRMED ([Wikipedia ISNI](https://en.wikipedia.org/wiki/International_Standard_Name_Identifier)) |
| GTIN | 4006381333931; 5901234123457; 036000291452 | Algorithm per DMP; examples are standard GS1 textbook examples (UNVERIFIED source, VERIFIED-CALC) |

**ISRC has no check digit** (CONFIRMED, [IFPI Bulletin 2015/01](https://isrc.ifpi.org/images/downloads/Bulletin_2015-01_-_Validating_ISRC_Codes.pdf)), so its validation is layered. Syntax failure is an ERROR. An Element-1 code not in **IFPI's current prefix list** ([Valid_Characters_in_the_ISRC_Prefix.pdf](https://isrc.ifpi.org/images/downloads/Valid_Characters_in_the_ISRC_Prefix.pdf)) is an ERROR; the list was not opened in research, so downloading it and embedding it as versioned reference data is a day-1 task. The documentation prefixes `US-S1Z` and `JM-K40` are ERRORs. Repeated-digit dummies (GB-000-00-00000, 00-000-00-00000) are WARNINGs. A year of reference later than the current year is a WARNING; since ISO 3901:2019 the year is the *assignment* year. The same ISRC on two internal recordings with different titles or durations is an ERROR.

**Split and party rules** (tolerances CONFIRMED by the [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf); other rules from the [DMP work manual](https://django-music-publisher.readthedocs.io/en/latest/_sources/manual_work.rst.txt)):

| Code | Rule | Severity |
|---|---|---|
| S1 | Per right (PR, MR, SR): Σ ownership of all writers + publishers ∈ {0} ∪ [99.94, 100.06] | ERROR |
| S2 | Per right per TIS territory: Σ collection ≤ 100.06 | ERROR |
| S3 | Thirds detected (33.33 × 3 = 99.99): within tolerance, suggest 33.34 | INFO |
| S4 | Every controlled publisher is linked to ≥ 1 controlled writer (PWR) | ERROR |
| S5 | Controlled parties have a known name (no "UNKNOWN"/"COPYRIGHT CONTROL") | ERROR |
| S6 | Controlled parties lack an IPI name number | WARNING (ERROR in a CWR receiver profile that requires it) |
| S7 | At least one writer is C or CA; AR/AD/TR only on MOD works that have an original work | ERROR |
| S8 | Publisher PR ownership above the receiver's cap (default 50%; **the 50% convention is NOT FOUND in a primary source**, and continental 2/3–1/3 splits are UNVERIFIED) | WARNING, configurable per society |
| S9 | Each recording has an ISRC linked to exactly one work (or a medley set) | WARNING |
| N1 | Same party_name has the same IPI name number across all works | ERROR |
| N2 | Two party_names share a folded match_key but have different IPIs | WARNING ("posibil duplicat") |
| N3 | Legacy cedilla ş/ţ in a stored display name | WARNING with auto-fix proposal to ș/ț |
| N4 | Writer appears only under a stage name with no IPI | WARNING |
| N5 | Publisher name differs from its IPI-registered name (needed for CWR HDR) | WARNING |

Engine 2 input for the MVP is a **CSV/XLSX catalogue template** (one row per work-party share, plus a recordings sheet). Results are shown per work as Romanian messages with a severity badge, and the corrected catalogue can be exported. Public enrichment is a post-MVP feature with strict terms. MusicBrainz core data is CC0, but its API allows about 1 request/s per IP, and exceeding it gets every request from that IP declined, so prefer the dumps (CONFIRMED, [rate limits](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting), [licence](https://musicbrainz.org/doc/About/Data_License)). CISAC's ISWC open data requires attribution, and the publisher terms reportedly forbid commercialising ISWC data (REPORTED, [ISWC open data](https://www.iswc.org/open-data)). The MLC Public Search API is OAuth-based and returns writers, IPIs and collection shares from ISRC or title queries (CONFIRMED, [MLC API doc](https://public-api.themlc.com/api/doc)). Spotify's development mode was tightened in 2026 to at most 5 users, and its content may not be used to train ML models (REPORTED/CONFIRMED, [Spotify search reference](https://developer.spotify.com/documentation/web-api/reference/search)).

---

## Claim packs prepare but never file; CWR waits on UCMR-ADA's answer

A claim pack is **one per work per notice year**, and it can be generated only from human-confirmed matches. It contains: (a) a **cover sheet in Romanian** stating "Pregătit de Repertus — NU a fost depus. Necesită semnături olografe și depunere manuală la UCMR-ADA"; (b) a **worklist** of CMO line IDs grouped by distribution code (e.g. "2026-004: 156802671, …"), which the member uses inside the platform's "Îmi aparține → Identificare Operă Muzicală" flow (whether the platform search accepts a line ID is UNVERIFIED); (c) **pre-filled work-declaration data**: title, alternative titles, ISWC, writers and publishers with roles and percentage shares, flagged wherever Engine 2 found errors; (d) the **evidence annex**: for each line, the raw cells, list code, page, PDF row crop, evidence levels, reviewer name and timestamp, and the LLM opinion if any; (e) the **document checklist** mirroring the notice (identification declaration from the platform, signed by hand; work declaration signed by all rightholders; score extract on verso; CD/MP3), with tick boxes and file references; (f) **author pre-confirmation status** from the QR link. Formats: DOCX via docxtpl (LGPL-2.1, Jinja inside .docx), PDF via WeasyPrint (BSD), and CSV of line IDs. These library licences are UNVERIFIED and must be re-checked. Whether UCMR-ADA's official form templates may be filled programmatically is an open question; until it is answered, the pack provides data **next to** the official form, not a replacement for it.

**CWR realities.** CWR 2.2 is the "current operational version" according to DDEX, and the MLC accepts 2.1 and 2.2 while 3.1 is "Pending" (CONFIRMED, [DDEX KB](https://kb.ddex.net/implementing-each-standard/musical-work-data-and-rights-communication-(mwdr)/musical-work-right-share-notification-standard-(mwn)/mwn-explained/mwn-and-the-common-works-registration-(cwr)); [MLC guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)). A WIPO document calls CWR 3.0 "globally adopted" (REPORTED); the MLC and DDEX sources are better supported, so build for 2.2. Submission requires a **CISAC-awarded submitter code**, which goes in the filename `CWyynnnnsss_rrr.V22`, and the sender publisher's **IPI name number** in the HDR, where the name must match the IPI record. A reused filename is rejected automatically. Shares are encoded as 5 digits `nnnvv` (10000 = 100.00%), REPORTED by inference from an MLC example. Unknown flags on controlled parties cause rejection. **Whether UCMR-ADA accepts CWR from publishers, and its CISAC society code, are NOT FOUND.** CWR export is therefore **not in the MVP** and not in v1 unless UCMR-ADA confirms. When it is built, port Django-Music-Publisher's templates and validators (MIT, v26.9.1, which exports 2.1/2.2/3.0/3.1-draft and imports ACKs, CONFIRMED [GitHub](https://github.com/matijakolaric-com/django-music-publisher)) rather than writing them from scratch. DMP warns that files without a real publisher code "will not be accepted by most CMOs" ([DMP manual](https://django-music-publisher.readthedocs.io/en/latest/manual_cwrexport.html)). DMP is also the right reference for the HDR, SPU, SPT, SWR, SWT, PWR, ALT, PER and REC layouts. Romania's TIS code is probably 0642 (ISO numeric), a HYPOTHESIS to verify against the CISAC TIS table.

---

## The QR confirmation link is a pre-confirmation, not a signature

The author link exists because a claim needs every rightholder's handwritten signature on the work declaration. Collecting a quick "yes, that's mine, shares are right" first saves the publisher from printing packs that a co-writer will dispute. **It is not a legal signature and does not replace the olograf signature** (R2). The UI must say so: "Această confirmare nu înlocuiește semnătura olografă cerută de UCMR-ADA."

**Mechanism** (HYPOTHESIS design on UNVERIFIED library details). The server creates an `author_confirmation` row with a random 128-bit `nonce`, an `expires_at` 14 days out, and a link to exactly one claim pack and one party name. The URL is `https://<host>/c/<token>`, where `token = itsdangerous.URLSafeTimedSerializer(SECRET, salt="author-confirm").dumps({"n": nonce})`. **The token carries no personal data**, only the opaque nonce. On open, the server verifies the signature with `max_age`, looks up the nonce, rejects it if used or expired, and renders a mobile page. A QR code is rendered with `segno` (or `qrcode`) as SVG/PNG for printing on the pack's cover sheet or for showing on a screen.

**The page (Romanian, mobile-first)** shows only the minimum: the work title, the co-writers' names as listed in the catalogue, this author's role and share, and the usage context ("Untold 2025 · 3 execuții"), with **no money** (R3). It has three buttons: **"Da, este opera mea și cotele sunt corecte"**, **"Da, dar cotele nu sunt corecte"** (opens a comment box) and **"Nu este opera mea / Nu știu"**. Submitting marks the nonce used, records the outcome and a hashed IP, appends a `decision_event` with `actor = author:<confirmation_id>`, and notifies the reviewer. The link is single-use, rate-limited per IP, uses `HttpOnly`/`Secure` cookies and CSRF protection on the form, and the page carries no third-party scripts. A privacy notice states who the controller is (the publisher) and why the data is processed. Delivery goes through the publisher's own channel or a project transactional e-mail/SMS provider, **never personal Gmail** (R6).

---

## API, Romanian screens, stack and repo, sized for six Python and C++ students

### API endpoints (implemented in Go, `server/`; JSON, bearer-token auth; all under `/api/v1`; exact contract in `docs/SPLIT.md`)

| Method & path | Purpose |
|---|---|
| `POST /sources` (multipart) | Upload a CMO file (PDF/XLSX). Returns `source_file_id`; parsing runs as a job |
| `GET /sources/{id}` | Parse status, validation report, detected distribution type, row counts |
| `GET /sources/{id}/lines?flag=&page=` | Paginated usage lines with raw cells |
| `POST /catalog/import` (multipart CSV/XLSX) | Import or replace the catalogue snapshot; runs Engine 2 automatically |
| `GET /catalog/works?q=` / `GET /catalog/works/{id}` | Catalogue browse and detail |
| `POST /runs` `{source_ids[], params}` | Start a matching run; returns `run_id` |
| `GET /runs/{id}` | Progress, counts per band, blocking stats |
| `GET /review/queue?band=REVIEW&sort=priority` | Next items for review |
| `GET /matches/{usage_key_id}` | Candidates with evidence rows, gates, LLM opinion |
| `POST /matches/{usage_key_id}/decision` `{action, work_id?, reason_code}` | Append a decision event (CONFIRM/REJECT/UNSURE/SKIP/UNDO) |
| `POST /matches/{usage_key_id}/llm` | Request (or fetch cached) LLM opinion for this group |
| `POST /claim-packs` `{work_id, notice_id}` | Generate a pack from confirmed matches only (403 otherwise) |
| `GET /claim-packs/{id}/download?format=docx\|pdf\|csv` | Download a pack artefact |
| `POST /claim-packs/{id}/confirmations` `{party_name_id}` | Create an author link; returns URL + QR (SVG) |
| `GET /c/{token}` / `POST /c/{token}` | Public author page (HTML) and its submission |
| `POST /validate` | Run Engine 2 on the current catalogue or an uploaded file |
| `GET /validation/{run_id}?severity=` | Validator results |
| `GET /notices` | Notice deadlines with labels |
| `GET /audit?target=` | Decision events with hash-chain verification status |
| `GET /metrics/{run_id}` | Gold-set metrics with n and 95% CI (only if labels exist) |
| `GET /health` | Liveness |

### UI screens (Romanian)

| Screen | Romanian name | Content |
|---|---|---|
| Dashboard | **Panou principal** | Lines ingested, groups, bands (Sugestii puternice / De verificat / Respinse automat / Date insuficiente), confirmed matches, packs ready, nearest deadline, usage-index leaders. **No currency anywhere.** "DATE DEMONSTRATIVE" banner when the demo catalogue is loaded |
| Sources | **Surse de date** | Upload ("Încarcă listă UCMR-ADA"), file list with hash, type, row counts, validation status |
| Catalogue | **Catalog** | Import, works list, work detail with Engine 2 badges |
| Review queue | **Coadă de verificare** | Keyboard-first review with evidence chips, PDF row crop, "Opinia asistentului AI" |
| Match detail | **Detalii potrivire** | Full evidence table, gates hit, decision history |
| Claim packs | **Dosare de revendicare** | Packs per work and notice, checklist progress, author confirmations, downloads |
| Validator | **Validare metadate** | Errors and warnings per work, fix suggestions, export |
| Author page | **Confirmare autor** (mobile) | Three-button confirmation |
| Audit | **Jurnal de audit** | Append-only events, chain verification |
| Settings | **Setări** | Users and roles, thresholds, distribution-type profiles, retention, LLM on/off |

Status chips everywhere use **CONFIRMAT / RAPORTAT / ESTIMARE / IPOTEZĂ / NEVERIFICAT / NEGĂSIT**.

### Tech stack and versions

| Concern | MVP (24 h) | Product (v1+) | Label |
|---|---|---|---|
| Language | Go (API server) + Python 3.12 (engine) | same | as built |
| Web/API | Go net/http JSON API (`server/`) + Next.js front end (`web/`) | same | as built |
| App DB | SQLite (WAL) via modernc.org/sqlite (pure Go) | PostgreSQL + Row-Level Security | as built |
| Bulk/analytics | pandas or DuckDB in-process | DuckDB + Parquet workers | UNVERIFIED versions |
| PDF parsing | pdfplumber 0.11.11 (lattice) + ported prototype | same; Camelot lattice as fallback | CONFIRMED version |
| Fuzzy matching | rapidfuzz 3.14.7 | + sparse_dot_topn, scikit-learn TF-IDF, Splink 5.0.0 | CONFIRMED versions |
| Text repair | ftfy 6.3.1 | + charset-normalizer | CONFIRMED (ftfy) |
| Calibration | scikit-learn | same | UNVERIFIED version |
| LLM | `anthropic` SDK, `claude-haiku-5-5` → `claude-sonnet-5-5` | same, ZDR or EU regional endpoint | CONFIRMED model IDs |
| Jobs | goroutines (2 slots) calling `regasit.bridge` | Postgres `SKIP LOCKED` queue | as built |
| Documents | hand-built DOCX (WordprocessingML) + CSV in a ZIP | + PDF | as built |
| Links/QR | HMAC-SHA256 signed nonce, rsc.io/qr → SVG | same | as built |
| Tests | pytest (engine) + `go test` (API end-to-end) | + CI on GitHub Actions | — |

The team's C++ strength is not needed on the critical path: rapidfuzz is already C++ under the hood. A C++ member is most valuable porting the **geometry parser** if pdfplumber proves too slow on a full ~1,400-file crawl (pdfminer-based extraction is one to two orders of magnitude slower than MuPDF per the vendor benchmark, CONFIRMED [PyMuPDF about](https://pymupdf.readthedocs.io/en/latest/about.html)), via pybind11, after the hackathon.

### Repository layout

```
regasit/
  README.md                 # setup, labels legend, product rules R1–R7
  pyproject.toml
  app/
    main.py                 # FastAPI app, routers
    config.py               # thresholds, profiles, LLM on/off, retention
    db/models.py            # SQLAlchemy models (tables above)
    db/migrations/
    api/{sources,catalog,runs,review,claims,confirm,validate,audit,metrics}.py
    ui/templates/*.html     # Jinja2 + HTMX, Romanian only
    ui/static/
    i18n/ro.json            # every UI string
  regasit/
    ingest/ucmr_pdf.py      # lattice parser + fragment joining + checks
    ingest/profiles.py      # per-distribution-type column mapping
    ingest/credidam_xlsx.py
    normalize/text.py       # fold(), compact(), version tags, placeholders
    normalize/names.py      # splitting, lexicon segmentation, aliases
    match/candidates.py     # brute cdist (MVP), tfidf/surname/compact (v1)
    match/features.py       # levels + evidence rows
    match/score.py          # FS weights, TF adjustment, prior
    match/gates.py          # G1–G7
    match/calibrate.py      # Platt, thresholds, usage index, priority
    llm/judge.py            # prompt, schema, slots, verification, cache
    validate/ids.py         # ISWC/IPI/ISNI/GTIN/ISRC
    validate/splits.py      # S1–S9, N1–N5
    claims/pack.py          # docx/pdf/csv generation
    claims/templates/
    confirm/tokens.py       # itsdangerous + nonce + segno QR
    audit/chain.py          # hash chain append/verify
    eval/gold.py            # gold-set loader, metrics, CIs
  data/
    samples/ucmr/           # 2024-353.pdf, 2026-003.pdf, 2026-004.pdf (+ sha256)
    samples/credidam/
    reference/ifpi_isrc_prefixes_<date>.csv
    demo_catalog/           # clearly labelled DEMO
    gold/                   # labelled pairs (never committed if personal data beyond public lists)
  tests/
    test_ids.py  test_ucmr_parser.py  test_normalize.py  test_gates.py  test_no_currency.py  test_llm_verify.py
  scripts/
    bench_parser.py  bench_matching.py  label_tool.py
```

---

## Testing and evaluation start with three golden PDFs and a 1,000-row gold set

**Parser golden tests** (CONFIRMED expectations from the local parse): 2024-353 → **1,127 rows**, 29 pages, Distributie empty in every row; 2026-003 → **261 rows**, IDs 159193411–159193671 contiguous; 2026-004 → **618 rows**, IDs 156802547–156803164 contiguous, every Distributie equal to "2026-004 Spectacole - Untold 2025". Spot-check rows against the verbatim samples recorded in research. For example, ID 156802671 must parse to Titlu "Ocara", Autor "Mirela Borodi", Interpret "Aura Sova", Producator (stripped) "Universal Music Romania", stage "Main Stage". ID 159193411 must keep the multi-line author "Chris Falcone Albert Alexandru Constantin Cojocaru Andra Stefania" as one joined string. **Identifier tests** use every worked example in the Engine 2 table plus off-by-one negatives. A **no-currency test** fails the build if any template or `ro.json` string contains "lei", "RON", "€" or "EUR". **Gate tests** construct performer-only, alt-title-only and no-title pairs and assert their bands.

**The gold set.** No ground truth exists anywhere. The MLC, BMAT and DSPs publish no matching accuracy, and no music-specific record-linkage benchmark was found (NOT FOUND), so the team builds its own. Sample usage groups **stratified** by CMO, distribution type, score band (strong / review / reject / no candidate) and has-title versus no-title. **Two people label each group independently** against the catalogue, choosing a work or "not in catalogue"; measure Cohen's κ and adjudicate disagreements. Freeze a **30% test split** and never tune on it. The target is **~1,000 labelled groups** with ≥ 300–400 positives in the test split. The precision confidence interval half-width at p ≈ 0.95 is about ±4.3 pp at n = 100, ±2.1 pp at n = 400 and ±1.5 pp at n = 800 (author's arithmetic, consistent with a simulation study reporting estimator RMSE of 4.7% at n = 200 and 2.4% at n = 800, REPORTED [arXiv 2404.05622](https://arxiv.org/pdf/2404.05622)). Adaptive importance sampling (OASIS) can cut labelling by up to 83% (REPORTED, [arXiv 1703.00617](https://arxiv.org/pdf/1703.00617)) and is worth considering in v1. **At the hackathon**, a 100–200-group mini-gold set is realistic. Its metrics must be shown **with n and the confidence interval**, labelled "set mic, orientativ".

**Metrics reported per CMO and per field-availability stratum:** blocking recall; top-1 accuracy and recall@5; precision, recall and F1 at the operating thresholds; PR curve and average precision; calibration (reliability diagram, Brier score, ECE); **reviewer workload** (% routed to review, seconds per decision); LLM agreement rate and LLM_INVALID rate; and gate-hit counts.

---

## Security, privacy and deployment treat every author name as personal data

**GDPR roles** (HYPOTHESIS framing on UNVERIFIED article recall; legal review required). Author and performer names and IPI numbers are personal data. **The publisher is the controller** for its catalogue and claims. **Repertus's operator is a processor** and needs an Art. 28 DPA with each customer listing sub-processors (hosting, LLM provider, e-mail/SMS). Anthropic states it is the **processor** for the Claude API (CONFIRMED, [data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)). If Repertus learned aliases across customers, it would become a controller for that processing, so **aliases stay per tenant** unless customers explicitly agree. Legal basis: contract with writers and/or legitimate interest, assessed with the EDPB three-step test. EDPB Opinion 28/2024 stresses that legitimate interest is **not a default** basis for AI (CONFIRMED via law-firm summaries, [EDPB](https://edpb.europa.eu/system/files/2024-12/edpb_opinion_202428_ai-models_en.pdf)). Keep Art. 30 records and a short DPIA. **Art. 22 automated decision-making stays out of scope** because a human decides every match and nothing is filed. Data-subject rights need search and export by name or IPI, plus rectification and erasure. The audit log keeps pseudonymised references, with a documented legal-claims retention basis. Breaches must be notified within 72 h.

**LLM data handling.** Send only title, writer names, performer, label and stage; never shares, contracts or IPIs. Use slot labels instead of IDs, and put no personal data in schemas (the schema is cached for 24 h). Avoid Batch and the Files API for personal data if ZDR is required: Batch retains data for 29 days and is not ZDR-eligible. Even under ZDR, flagged content may be retained for up to 2 years (CONFIRMED, same page). **Residency:** first-party `inference_geo` accepts only `"global"` or `"us"`, and workspace storage is US-only (CONFIRMED, [data residency](https://platform.claude.com/docs/en/manage-claude/data-residency)). EU-resident inference means Claude via an EU regional endpoint on Bedrock, Vertex or Foundry (REPORTED, [regional compliance](https://claude.com/regional-compliance)) or a documented US transfer. **Anthropic's EU–US Data Privacy Framework status is NOT VERIFIED**; check the Trust Center. Organisations with ZDR cannot call the API from a browser, so all calls go through the backend (CONFIRMED).

**Application security.** Roles are admin, reviewer, read-only and the external author link. Passwords use Argon2id; admins get MFA; cookies are `HttpOnly`/`Secure`/`SameSite`; forms carry CSRF tokens. Every query is scoped by `tenant_id`, with Postgres RLS as defence in depth in v1 and separate storage prefixes per tenant. Uploads follow the OWASP File Upload Cheat Sheet (CONFIRMED, [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)): an extension allowlist (pdf, xlsx, csv) checked after decoding, magic-byte checks (`%PDF-`, `PK\x03\x04`) without trusting Content-Type, random server-side filenames, storage outside the web root, size, page and row caps, decompressed-size limits on XLSX (zip), rejection of encrypted PDFs, and **parsing in an isolated worker process with CPU, memory and time limits** (pdfminer and MuPDF have had parser CVEs, UNVERIFIED specifics). All extracted strings are HTML-escaped before rendering (XSS) and sanitised before the LLM (injection). The audit chain is `hash = sha256(prev_hash ‖ canonical_json(event))`; the app's DB role has no UPDATE/DELETE on `decision_event`, and the head hash is exported periodically. **Retention defaults** (HYPOTHESIS): raw CMO files 90 days after ingest, configurable; derived lines and decisions until the notice window closes plus one year; LLM cache follows the line retention.

**Deployment.** At the hackathon, run on **one primary laptop plus a mirrored backup laptop** with the same SQLite file, and have no dependency on venue Wi-Fi beyond the optional LLM call. The LLM is toggled off by a setting, and its cached responses are pre-warmed. After the hackathon, use an **EU-hosted small VPS** (Hetzner-class) with managed Postgres or a Postgres container, encrypted backups and HTTPS. Price evidence is conflicting: one third party lists Hetzner CX22 at ~€4.59/month while another says CX plans were unavailable in Oct 2026 (REPORTED, [buildmvpfast](https://www.buildmvpfast.com/blog/fly-io-pricing-2026-ram-increase-vs-hetzner)), so check the vendor page. **Do not use Render's free tier with SQLite**: services spin down after 15 minutes idle and **local filesystem changes are lost** (CONFIRMED, [Render free](https://render.com/docs/free)).

---

## Claimy is the template competitor, and SE-CEE is white space for now

**Competitors and comparators**

| Company | What it is | Price | Romania/CEE | Label |
|---|---|---|---|---|
| **Claimy** (Paris) | "AI-powered publishing administration"; detects missing rights, prepares and follows up claims under an admin mandate; ≈€6m rights / ≈160k works (Oct 2025) | **10% of collected rights + €200/month** | CMO logos include ZAKS and AKM; **no UCMR-ADA, Artisjus, Musicautor or Balkan society** | CONFIRMED ([claimy.co](https://www.claimy.co/)); funding €1.5m pre-seed REPORTED ([Music Ally](https://musically.com/2025/10/06/ai-rights-administration-startup-claimy-raises-e1-5m/)) |
| **Songtrust** (Downtown) | Songwriter admin | $100 one-time + 15% performance / 20% mechanical | Not mentioned | CONFIRMED ([pricing](https://www.songtrust.com/pricing)) |
| **Sentric / Believe Music Publishing** | Admin publishing; Believe bought Sentric for a reported €47m (2023) | ~20% REPORTED; 10–15% per a conflicting third party | Believe owns **25% of Global Records** | CONFIRMED acquisition ([Believe](https://www.believe.com/press-release/believe-acquires-music-publishing-platform-sentric-as-first-step-of-a-global-and-comprehensive-publishing-offer/)); stake REPORTED ([Romania Insider](https://www.romania-insider.com/business/believe-global-records-stake-july-2024)) |
| **Curve** | Royalty accounting SaaS | From £20/month (Lite); Enterprise from £250/month for 150 contracts / 1,000 works | — | CONFIRMED ([Curve](https://www.curveroyaltysystems.com/pricing/curve-for-publishing-pricing)) |
| **Reprtoir** | Catalogue/rights SaaS | ~$299–999/month | — | REPORTED ([Ambler](https://www.useambler.io/blog/music-metadata-tools-compared-buyers-guide)) |
| **Blokur** | Rights data and conflicts | Undisclosed; free basic tier | — | REPORTED |

**The ~30% figure conflict.** The brief's older assumption that Claimy charges ~30% is **contradicted by claimy.co's current public rate of 10% plus €200/month** (CONFIRMED, Dec 2026), which is the better-supported figure. The only "30%" found in the sources is Claimy's own unverified marketing claim that 30% of music royalties never reach their recipients (REPORTED, [AI Musicpreneur](https://www.aimusicpreneur.com/ai-tools-news/french-ai-startup-claimy-music-royalties/)), which may explain the confusion. Salt, Muso.ai, Verifi, Synchtank, Vistex, Music Reports, BMAT, Revelator and others were **not verified** and must not appear in a competitor slide until checked. **No company was found commercially mining UCMR-ADA unidentified lists** (NOT FOUND, which is not proof of absence; publisher interviews are needed). The exit pattern is a warning about standalone data businesses: Jaxsta was "hibernated" for an unsustainable model (Nov 2025), Pex was absorbed by Vobile (April 2025), and Orfium agreed to sell Soundmouse to BMI (May 2026) (REPORTED, [themusic.tech](https://themusic.tech/company/jaxsta)).

**Positioning** (HYPOTHESIS): *"The Romanian-language claim preparation layer for UCMR-ADA, with a human in the loop: no mandate, no exclusivity, the publisher files in its own name."* The defensible assets, in order of realistic durability, are: local process integration (packs that mirror UCMR-ADA's exact document list, plus the author pre-confirmation flow); a per-tenant labelled decision dataset of Romanian name, stage-name and diacritic variants; SE-CEE coverage before Claimy expands (it stated plans for wider Europe, which suggests a window of perhaps 12–24 months, HYPOTHESIS); and the audit trail. None of these is proven durable. One strategic wrinkle: because Believe holds 25% of Global Records and owns Believe Music Publishing, **Global's international admin may already run through Believe**. Repertus's wedge with Global is therefore the **domestic UCMR-ADA layer and pre-release metadata**, not international collection (HYPOTHESIS to validate). How Global and Honua run publishing admin is **NOT FOUND**.

**Pricing options** (HYPOTHESIS, to test in interviews; publisher objections are undocumented). Option A is a **success fee only on newly recovered amounts**, time-limited to 12–24 months per recovered work, with no mandate, kept below Claimy's 10% headline to avoid an obvious comparison. It has a built-in tension with rule R3: billing needs amounts, which come only from the publisher's own UCMR-ADA statements. So billing would run **outside the matching UI** on publisher-reported figures, or Option B avoids the issue altogether. Option B is a **flat fee per claim pack** plus a flat monthly Engine 2 subscription tiered by catalogue size (the Curve pattern). A pilot for Global or Honua priced under €200/month faces no local undercutting.

**Honest market sizing.** The hard numbers are these. CISAC reports **CEE music collections of ≈€470m in 2024, +17.9%**, the fastest-growing region (CONFIRMED/REPORTED, [CISAC GCR 2025](https://www.cisac.org/cisac-global-collections-report-2025)), and +12.8% in 2025 (REPORTED, [MBW](https://musicbusinessworldwide.com/5-things-to-know-about-cisacs-global-report-as-songwriter-royalty-collections-hit-record-15-9b-in-2025-with-900m-from-the-mlc-and-ai-in-focus)). Romanian publishers are small: Universal Music Romania ~36.2m lei, Cat Music ~35.9m lei and Schubert ~17.1m lei in 2021 (REPORTED, [Economica.net](https://www.economica.net/casele-de-discuri-care-au-facut-cei-mai-multi-bani-in-2021-universal-music-cat-music-schubert-music-publishing-si-roton_636006.html)). Global Records reported 2023 revenue above €33m (CONFIRMED, [Global Records](https://globalrecords.com/?p=3682)). What is missing: **UCMR-ADA's current collections, its unidentified share and its member count are NOT FOUND**. Its quarterly statements are scanned images with no text layer ([Q4 2025 PDF](https://ucmr-ada.ro/wp-content/uploads/2026/03/SITUATII-FINANCIARE-TRIM.-IV-2025.pdf)), and the only headline found (≈€25.5m/year) is undated and obsolete. A CEE unidentified pool of €10–25m/year would follow only from an **unsourced 2–5% assumption** (ESTIMATE). It must not appear in the pitch as fact. The global "black box" figures (~$2.5bn in 2017, countered by Billboard at ≤$250m) measure different things (REPORTED, [Billboard](https://www.billboard.com/articles/business/8517816/unclaimed-black-box-royalties-how-much-money)). The honest pitch line is: "the pool is unknown; the first job of the pilot is to measure it from the publisher's own statements." The conclusion that follows is that this is a **niche, services-heavy market** unless Repertus expands to multi-CMO coverage and metadata SaaS.

---

## Milestones: a 24-hour build with six named roles, then four gated phases

### Roles

| Role | Owner | Owns |
|---|---|---|
| **P1 Parser** | strongest C++/geometry person | `ingest/` (UCMR-ADA lattice parser, profiles, CREDIDAM), parser tests |
| **P2 Normaliser & catalogue** | | `normalize/`, catalogue import template, demo catalogue, alias table |
| **P3 Matching** | | `match/` (candidates, features, FS score, gates, calibration, usage index), mini-gold metrics |
| **P4 Backend & LLM** | | FastAPI, DB models, jobs, `llm/judge.py`, audit chain |
| **P5 UI & confirmation** | | Romanian Jinja/HTMX screens, review keyboard UX, author page + QR |
| **P6 Engine 2, claims & demo** | best speaker | `validate/`, `claims/`, demo script, pitch, honest-metrics slide, jury/denylist check |

### Hour-by-hour plan (H0 = kickoff; two 3-hour sleep shifts staggered so at least four people are awake at all times)

| Hours | P1 Parser | P2 Normalise/catalogue | P3 Matching | P4 Backend/LLM | P5 UI/QR | P6 Engine 2/claims/demo |
|---|---|---|---|---|---|---|
| H0–1 (all) | Read plan; create repo and layout; sample PDFs and prototypes are already in `data/samples/` and `research/prototypes/`; agree JSON contracts for `usage_line`, `catalog_work`, `candidate`; **ask organisers for a sample catalogue** | ← | ← | ← | ← | ← |
| H1–4 | pdfplumber lattice parser on 2026-004; port fragment joining | `fold()`, `compact()`, placeholders, version tags + tests; catalogue CSV template | Notebook: cdist title scores on 2026-004 vs demo catalogue | FastAPI skeleton, SQLite models, `/sources` upload, job table | Wireframes → base layout, `ro.json`, queue page shell | `validate/ids.py` + all worked-example tests |
| H4–8 | All 3 golden files pass counts; ingest validation checks; profiles for ambient/concert; quarantine path | Name splitting, lexicon segmentation from catalogue tokens; **build demo catalogue (labelled DEMO)** | FS levels, evidence rows, gates G1–G7, uncalibrated bands | `/runs`, `/review/queue`, `/matches/*/decision`, decision events | Review screen with evidence chips + keyboard shortcuts | Split/name rules S1–S9, N1–N5; Validator page |
| **H8 checkpoint** | **End-to-end smoke: upload PDF → lines → candidates → review → decision event** | | | | | |
| H8–12 | PDF row crop images for evidence; CREDIDAM XLSX reader (stretch) | Label 100–200 groups with P3 (double-label 50) | Platt calibration on mini-gold; usage index; priority | `llm/judge.py`: schema, slots, shuffle×2, quote verification, cache; on/off setting | Dashboard (no currency), Sources, Catalogue screens | Claim pack DOCX/PDF/CSV from confirmed matches only |
| H12–16 (night shifts) | Parser hardening; header-drift alarm | Alias promotion flow | `eval/gold.py`: metrics + CIs; threshold choice | Audit hash chain + `/audit`; `test_no_currency` | Author page + itsdangerous token + segno QR | Notice/deadline table seeded from the 2024 and 2025 notices |
| H16–20 | Bug fixing on real rows | Romanian copy review of all strings | Freeze thresholds; export metrics JSON | Integration, error handling, backup laptop sync | Polish, mobile check of author page | Demo data selection with **jury denylist**; pitch deck; labels on every number |
| **H20 freeze** | **Feature freeze; demo database snapshot; backup screen recording** | | | | | |
| H20–22 | Rehearse demo ×3; time it; fix only demo-blocking bugs | ← | ← | ← | ← | ← |
| H22–24 | Buffer; final pitch; submit repo + README with the labels legend and product rules | ← | ← | ← | ← | ← |

**Hackathon definition of done:** the three golden PDFs parse to exactly 1,127 / 261 / 618 rows; a reviewer can confirm a match with one key press and see per-field evidence; performer-only candidates never appear; a claim pack downloads in Romanian with "NU a fost depus"; a QR opens the author page on a phone and records a confirmation; Engine 2 flags a wrong ISWC check digit and a 99.5% split; the UI contains no currency; every metric shows n and CI; and the demo catalogue is visibly labelled DEMO.

### Post-hackathon phases (acceptance criteria are HYPOTHESIS targets)

| Phase | Window | Scope | Acceptance criteria |
|---|---|---|---|
| **0 Verify & discover** | Weeks 1–2 | Answer the open questions below; download and profile ≥ 2 radio, 2 TV, 1 online and 1 cable list plus the irregular codes; open the IFPI prefix list; read art. 159 in full; interview 3–5 publishers; secure a real pilot catalogue under a DPA | Written answers (or "no answer") from UCMR-ADA logged; profiles for every observed distribution type; signed pilot DPA |
| **1 Pilot v0.5** | Weeks 3–8 | Single-tenant hosted pilot; full profile coverage; 1,000-group gold set; Splink comparison; LLM as calibrated feature | Parser row count = ID count on ≥ 30 files across all types; blocking recall ≥ 98%; precision ≥ 99% in STRONG on the frozen test split with n ≥ 300; reviewer time ≤ 15 s median per group; zero performer-only matches in packs; ≥ 1 real claim pack handed over and filed **by the publisher** |
| **2 Product v1** | Months 3–6 | Postgres + RLS multi-tenant, auth/MFA, retention jobs, DPIA, ZDR/EU endpoint decision, Engine 2 enrichment (MusicBrainz dumps, CISAC IPI search if licensed), billing outside the UI | Security review passed (OWASP upload checklist); DSAR export works by name/IPI; audit chain verifies end to end; 2–3 paying pilots |
| **3 Multi-source & CWR** | Months 6–12 | Artisjus, SUISA, GEMA, Koda/OSA profiles; MLC member-export import ahead of the April 2027+ monthly cut-offs; CWR 2.2 export if UCMR-ADA confirms acceptance | Each new source has a golden-file test and a gold-set slice; CWR files pass DMP-equivalent validation and receive RA/AC ACKs from at least one receiver |

---

## Risks and the questions only a human can answer

**Questions for UCMR-ADA** (send in writing from a project account, never a personal one):

| # | Question | Why it matters |
|---|---|---|
| Q1 | Is automated, rate-limited download of the "Neidentificate" files permitted, and can members get CSV/XLSX instead of PDF? | 403 to automated clients on 12 Dec 2026; parser risk |
| Q2 | What do the irregular codes `out_2024`, `protvplu`, `Cablu Or` and `2024-26` denote? | Profile mapping |
| Q3 | How does each distribution code map to an annual notice and therefore to a claim deadline? | Deadline display; currently "de confirmat" |
| Q4 | Column semantics for radio, TV, online and cable lists (Emisiune, Spatiu emisie, Secunde) | Profiles not verified |
| Q5 | Can the claim request be filed electronically? May a third party prepare packs for a member? May the official forms be pre-filled programmatically? | Claim-pack design |
| Q6 | Does the member-platform search accept the 9-digit line ID? Can identified lines or amounts be exported? | Worklist usefulness; future import |
| Q7 | Does UCMR-ADA accept CWR from publishers? Which version? What is its CISAC society code and its submitter-code process? | CWR roadmap |
| Q8 | Rules for publishers and sub-publishers (certified edition contracts), PR split caps, average claim processing time, treatment of sums after 3 years | Validator S8; customer expectations |
| Q9 | Are there terms of use for reusing the public lists? | Legal basis for ingestion |

**Questions for the pilot publisher and jury contacts:** the catalogue export format; whether IPIs and ISWCs are present; whether international admin runs through Believe/Sentric; who signs claim documents; appetite for author links; acceptable pricing model; and consent to use any real catalogue data in a demo.

**Legal and verification tasks:** read the full art. 159 and any post-2022 amendments on legislatie.just.ro ("Forma printabilă"); verify Directive 2014/26 art. 13; OCR the 2019 Regulament; obtain Anthropic's DPA, sub-processor list and DPF status; check the ISWC/CISAC terms before any enrichment; verify `temperature` support on Claude 5.x and the minimum cacheable prompt length; re-verify UNVERIFIED library versions and licences (docxtpl LGPL, WeasyPrint, itsdangerous, segno, FastAPI, SQLAlchemy, scikit-learn).

**Top risks:**

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| No real catalogue at the hackathon | High / high | Demo catalogue labelled DEMO, built by hand or from CC0 MusicBrainz data; matches presented as "candidates for illustration", never as claims |
| UCMR-ADA blocks downloads or changes format | Medium / high | Manual upload path; header-drift alarm; Q1/Q4 |
| Wrong match filed → disciplinary exposure for the publisher (UPFR treats false claims as serious misconduct; UCMR-ADA rules NOT FOUND) | Low / very high | Gates, human confirmation, author pre-confirmation, evidence annex, no auto-filing |
| Ambient and other low-information lists produce noise | High / medium | G3/G7, "date insuficiente" bucket, prioritise concert and radio/TV |
| Pool too small to pay for the product | Medium / high | Measure in pilot; bundle Engine 2; expand to CEE sources |
| Claimy expands into SE-CEE | Medium / medium | Romanian-language process depth, speed to pilot |
| LLM privacy or transfer issues | Medium / medium | LLM optional; minimisation; ZDR or EU endpoint |
| Jury sensitivities (Global Records) | Medium / high | Rule R7, no money, denylist, demo catalogue disclosure |

---

## Demo script: five minutes, no money, no jury names

**0:00–0:30, the problem in their language.** "UCMR-ADA publishes, in monthly batches, lists of works it could not identify. There are about 1,400 lists since 2023. A claim needs hand-signed documents and must be filed within 3 years of the annual notice; the window for 2025 sums opened on 17 March 2026." Show the public index page, then one real PDF. Say clearly: "These files contain no amounts, so you will see no lei or euro in our product."

**0:30–1:30, ingestion.** Upload 2026-004 (Untold 2025). The parser reports "618 rânduri, ID-uri contigue, antet valid", next to a side-by-side of `pdftotext` scrambling the same page. Switch to 2024-353 (ambient) and show "653 rânduri fără autor și fără titlu — date insuficiente": the tool admits what it cannot do.

**1:30–3:00, review.** Open the Coadă de verificare with the **DATE DEMONSTRATIVE** banner visible. Confirm one strong candidate with key **1** while narrating the evidence chips (title ✓, author surname + initial ✓, duration "nu se aplică"). Then show a **performer-only candidate being refused** (gate G1), and an LLM opinion with its verified quotes that the reviewer overrules. Use only rows selected against the jury denylist; never say "Global is losing X".

**3:00–4:00, claim pack and author link.** Generate the pack. The cover says "NU a fost depus — necesită semnături olografe." Scan the QR on a phone and tap "Da, este opera mea și cotele sunt corecte"; the pack updates live.

**4:00–4:40, Engine 2.** Import a demo catalogue row with ISWC T-034.524.680-**2** and a 33.33/33.33/33.33 split. The validator flags the check digit (the correct value is 1) and suggests 33.34, before the work ever reaches a CMO list.

**4:40–5:00, honesty slide.** Mini-gold metrics with n and confidence intervals, labelled "orientativ". Then the open questions for UCMR-ADA, and the ask: a pilot catalogue under a DPA.

---

## Conclusion

The research changes where the difficulty lies. Data access is easy: the source is public, recurring and machine-readable once parsed by geometry, and the same openness means access is no moat. Matching is tractable with transparent, decades-old record-linkage maths. The real constraints are institutional and epistemic. UCMR-ADA's lists strip exactly the signals a matcher wants: diacritics, real durations and amounts are gone, and authors are run together. The claim process is paper-bound. The economic size of the opportunity is unknown to everyone, including, publicly, UCMR-ADA's own reporting. A team that wins on this problem therefore does so by **refusing to overstate**: it shows evidence instead of scores, routes doubt to humans, labels every number, and turns its gaps into precise questions for UCMR-ADA. That discipline is also the commercial differentiator against a well-funded, mandate-based competitor.

The practical implication is a sequencing rule. Build Engine 1 to the point where a human can confirm a match in seconds, with provenance a CMO could audit. Ship Engine 2 early, because preventing the next unidentified line is cheaper than recovering it and creates recurring value. Treat the first paid pilot as a **measurement exercise**: how many lines, how many confirmed works, how much recovered according to the publisher's own statements. Only that measurement can turn today's ESTIMATEs into the CONFIRMED figures a real business needs.
