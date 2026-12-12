# Romanian CMO data sources and claim procedures for unclaimed music royalties (as of 12 Dec 2026)

Labels: **CONFIRMED** = seen first-hand in this session (file bytes parsed locally, or primary-source page or scan read directly). **CONFIRMED (via fetch summary)** = primary-source page fetched in this session, but read through a summarising fetch tool, so the wording may be paraphrased or the list may be incomplete. **REPORTED** = secondary source or memory, not checked this session. **NOT FOUND** = searched for and not located.

Local artefacts produced in this session (all are data; nothing from the files was executed):
- Sample PDFs: `data/samples/ucmr-ada/` (2024-353.pdf, 2026-003.pdf, 2026-004.pdf, plus the .hdr response-header dumps).
- Reconstructed CSVs, per-glyph geometry TSVs and pdftotext outputs: `data/samples/ucmr-ada-csv/`.
- Stdlib-only parser prototypes: `research/prototypes/pdfgeom.py` (content stream to glyph x/y and cell-border lines) and `tools/rows.py` (cell borders to rows and columns to CSV).
- CREDIDAM sample: `data/samples/credidam/Iun-2026-RADIO.xlsx`.
- UCMR-ADA public-notice scans (JPEG pulled out of the PDFs): `data/samples/notices/n2025_1.jpg` and `n2024_1.jpg`.

## (a) What UCMR-ADA publishes about unidentified works, and what a parser must handle

### Takeaway
UCMR-ADA publishes about 1,400 per-distribution "Neidentificate YYYY-NNN" lists. Each is a **text-based PDF made by wkhtmltopdf from an HTML table**, not a spreadsheet and not a scan. Every file has the same 14 columns. Cells are vertically centred and word-wrapped, and some rows split across pages, so `pdftotext -layout` scrambles the rows. The reliable method is to rebuild the table from coordinates, using the drawn cell borders. The public lists show **no money amounts**. The data is uppercase/Title-Case ASCII with diacritics removed. How meaning maps to columns **varies by distribution type**, and ambient/background-music files often have **no title at all**.

### Cited Findings

**File format (all CONFIRMED by local byte-level inspection of 2024-353.pdf, 2026-003.pdf and 2026-004.pdf, downloaded from https://ucmr-ada.ro/neidentificate/download.php?cod=...)**
- HTTP response: `Content-Type: application/pdf`, `content-disposition: attachment; filename=2026-004.pdf`, `X-Powered-By: PHP/8.2.35`, `Server: openresty`, chunked transfer, so there is no Content-Length (seen in dl_2024-353.hdr and dl_2026-004.hdr). — [UCMR-ADA download.php?cod=2026-004](https://ucmr-ada.ro/neidentificate/download.php?cod=2026-004)
- Magic bytes are `%PDF-1.4`. Metadata: `/Creator (wkhtmltopdf 0.12.6)`, `/Producer (Qt 5.15.3)`, empty `/Title`. A4 landscape page (`MediaBox [0 0 842 595]`). No image XObjects, so these are **not scans** and the text can be extracted. Fonts are DejaVuSerif and DejaVuSerif-Bold (Type0, `Identity-H`, with a ToUnicode CMap in `bfrange`-array form). — local inspection of the downloaded files
- Quirk: the ToUnicode CMap maps the **space glyph to U+0009 (TAB)**, so extracted text has tabs between words. Normalise `\t` to a space. — local inspection
- PDF CreationDate appears to be when the file was rendered, not when the list was published: 2024-353 = 2024-10-12, 2026-004 = 2026-03-01, 2026-003 = 2026-05-29 (2026-003 sits under "Februarie 2026" on the index page). Do not use it as the publication date. — local inspection
- Sizes and counts:

| file | bytes | pages | data rows | ID range | Post (source) | Distributie text |
|---|---|---|---|---|---|---|
| 2024-353 | 977,592 | 29 | 1,127 | 143160950–143162668 (not contiguous) | "Penny Ambiental" (all rows) | empty in every row |
| 2026-003 | 291,067 | 13 | 261 | 159193411–159193671 (contiguous) | "Neversea" | "2026-003 Spectacole - Neversea 2025" |
| 2026-004 | 664,716 | 29 | 618 | 156802547–156803164 (contiguous) | "Untold" | "2026-004 Spectacole - Untold 2025" |

  — local parse

- Page layout: the title line is `Neidentificate <cod>` (e.g. "Neidentificate 2026-004"). The header row appears **on page 1 only**; it is not repeated on later pages. — local parse
- **Exact column headers, in order (the same 14 in all three files):** `ID | Distributie | Titlu piesa | Autor | Interpret | Textier | Producator | Emisiune | Spatiu emisie | Orchestra | Minute | Secunde | Executii | Post`. This matches the expected list exactly. — local parse
- Geometry: the 14 columns have equal widths of about 59.3 pt. Column x-boundaries in PDF points: 5.2, 64.5, 123.9, 183.2, 242.5, 301.9, 361.2, 421.1, 480.5, 539.8, 599.1, 658.5, 717.8, 777.2, 836.5. These are identical in all three files. Every cell has its own drawn border, made of thin filled polygons about 0.77 pt thick, in grey 0.83 and dark 0.17 colours. — local parse
- **Why naive extraction fails:** this is an HTML `<td>` table with default `vertical-align: middle`. A one-line cell (e.g. the ID) is drawn at the vertical centre of a row whose height is set by its tallest wrapped cell. `pdftotext -layout` therefore puts the IDs on consecutive lines while multi-line cells drift across neighbouring rows, so the output is badly misaligned. `pdftotext -raw` comes out **column-major** (all IDs of a page first, then each whole column), because Qt draws each column in turn. Neither mode gives usable rows. — local comparison of -layout, -raw and coordinate output
- **Rows split at page breaks:** wkhtmltopdf splits tall rows across pages. In 2026-004 there were 14 page-boundary fragments with no ID cell (2026-003: 7; 2024-353: 4). The ID belongs to whichever part holds the vertical centre. The working fix joins a fragment at the bottom of a page to the first row of the next page, and a fragment at the top of a page to the last row of the previous page. After this, every 2026-004 row has a Distributie of exactly "2026-004 / Spectacole - Untold / 2025", and the ID count equals the ID range (618 = 156803164 − 156802547 + 1), so no rows were lost. — local parse
- **In-cell line breaks are word-wrap only, not field separators.** Example: Autor "Albert Alexandru ⏎ Constantin" is one name. Join wrapped lines with a space before splitting into names. — local parse

**10 verbatim sample rows per file** (after coordinate reconstruction; ⏎ marks a visual wrap inside a cell; empty columns left out) — CONFIRMED, local parse

2024-353 (ambient / "Penny Ambiental"):
1. ID=143162623 | Autor=Various Artists | Minute=0 | Secunde=35 | Post=Penny Ambiental
2. ID=143162622 | Interpret=Dei | Minute=0 | Secunde=42 | Post=Penny Ambiental
3. ID=143162620 | Autor=Sonichouse | Interpret=Sonichouse | Minute=0 | Secunde=384 | Post=Penny Ambiental
4. ID=143162641 | Interpret=Sb55 | Minute=0 | Secunde=26 | Post=Penny Ambiental
5. ID=143162490 | Autor=Cleopatra Stratan | Interpret=Cleopatra Stratan | Minute=0 | Secunde=200 | Post=Penny Ambiental
6. ID=143162008 | Interpret=Cos | Minute=0 | Secunde=1058 | Post=Penny Ambiental
7. ID=143162599 | Autor=Jack Fronczek | Interpret=Jack F | Emisiune=Sunset Surfing ⏎ (instrumental) | Minute=0 | Secunde=67 | Post=Penny Ambiental
8. ID=143162436 | Autor=George Strezov / ⏎ Aleksandar Kostov / ⏎ Kiril Georgiev / Jane ⏎ Imc | Interpret=George S | Emisiune=Living On The Edge ⏎ (instrumental) | Minute=0 | Secunde=72 | Post=Penny Ambiental
9. ID=143162366 | Autor=John Groves | Interpret=Groove Connection | Textier=John Grove / Peter ⏎ Best | Minute=0 | Secunde=1975 | Post=Penny Ambiental
10. ID=143161753 | Autor=Sob Audio Imaging / ⏎ Klaas Berings | Interpret=Sb33 | Emisiune=Pro Jingle Singing ⏎ Claim 2017 (7) | Minute=0 | Secunde=39 | Post=Penny Ambiental

2026-003 (concert, Neversea 2025):
1. ID=159193411 | Distributie=2026-003 ⏎ Spectacole - ⏎ Neversea 2025 | Titlu piesa=Nbn4l | Autor=Chris Falcone ⏎ Albert Alexandru ⏎ Constantin ⏎ Cojocaru Andra ⏎ Stefania | Interpret=Albert Nbn | Producator=6 2716358 Records ⏎ Dk | Emisiune=The Ark Stage | Spatiu emisie=Iulie 2025 | Minute=2 | Secunde=0 | Executii=1 | Post=Neversea
2. ID=159193412 | … | Titlu piesa=Indian | Autor=Cst Albert ⏎ Alexandru ⏎ Constantin | Interpret=Albert Nbn | Producator=14 Albert Nbn | Emisiune=The Ark Stage | Spatiu emisie=Iulie 2025 | 2 | 0 | 1 | Neversea
3. ID=159193413 | … | Titlu piesa=H Aint L | Autor=Albert Alexandru ⏎ Constantin | Interpret=Albert Nbn | Producator=10 Albert Nbn | …
4. ID=159193414 | … | Titlu piesa=Ragusit | Autor=Albert Alexandru ⏎ Constantin | Interpret=Albert Nbn | Producator=9 Albert Nbn | …
5. ID=159193483 | … | Titlu piesa=Pjanoo | Autor=Liah & Tbr | Interpret=Dezko | Producator=7 Beat Dealer ⏎ (kontor) | Emisiune=Main Stage | …
6. ID=159193447 | … | Titlu piesa=The Big Easy | Autor=Claptone | Interpret=Claptone | Producator=20 Golden | Emisiune=Main Stage | …
7. ID=159193545 | … | Titlu piesa=Praf | Autor=Bvcovia Marko ⏎ Glass Alberto Grasu | Interpret=Marko Glass Ft ⏎ Bvcovia | Producator=1 Yoyoyo Music | Emisiune=The Ark Stage | …
8. ID=159193475 | … | Titlu piesa=Creep | Autor=Deborah De Luca | Interpret=Deborah De Luca | Producator=10 Monstercat | Emisiune=Temple Stage | …
9. ID=159193668 | … | Titlu piesa=Ole | Autor=Sebastian Capatina | Interpret=Yny Sebi | Producator=Big Up Music | Emisiune=The Ark Stage | …
10. ID=159193645 | … | Titlu piesa=Tokyo Clap Your ⏎ Hands | Autor=Missy Elliott Ft ⏎ Ciara & Fatman ⏎ Scoop | Interpret=Tujamo | Producator=5 Atlantic (warner ⏎ Music) | Emisiune=Main Stage | …

(In all 2026-003 rows: Spatiu emisie=Iulie 2025, Minute=2, Secunde=0, Executii=1, Post=Neversea.)

2026-004 (concert, Untold 2025; every row has Distributie=2026-004 ⏎ Spectacole - Untold ⏎ 2025, Minute=2, Secunde=0, Executii=1, Post=Untold):
1. ID=156802547 | Titlu piesa=Deep Low | Autor=Sama (us) & Serve ⏎ Cold | Interpret=Adriatique | Producator=10 Tszr | Emisiune=10 Deep Low | Orchestra=Galaxy Stage
2. ID=156802548 | Titlu piesa=Id [make You Feel] | Autor=Id | Interpret=Adriatique | Producator=9 (nespecificata) | Emisiune=9 Id [make You ⏎ Feel] | Orchestra=Galaxy Stage
3. ID=156802549 | Titlu piesa=The Hieprophant | Autor=Eeleke Kleijn | Interpret=Akos | Producator=15 Sony Music ⏎ Entertainment | Emisiune=15 The Hieprophant | Orchestra=Daydreaming Stage
4. ID=156802550 | Titlu piesa=The Woman Fro | Autor=Ezikiel | Interpret=Akos | Producator=20 Chippy Record ⏎ Label | Emisiune=20 The Woman Fro | Orchestra=Daydreaming Stage
5. ID=156802688 | Titlu piesa=6 A M Funk | Autor=Karmon | Interpret=Aurik & Pelin | Producator=31 Become One | Emisiune=31 6 A M Funk | Orchestra=Retro Fantesia
6. ID=156803133 | Titlu piesa=(tujamo Vip) | Autor=Kaskade Ft Tamra ⏎ Keenan | Interpret=Tujamo | Producator=23 Btk | Emisiune=23 (tujamo Vip) | Orchestra=Main Stage
7. ID=156802615 | Titlu piesa=Farafi | Autor=Andre Rizo / Giorgio ⏎ Kampo | Interpret=Andre Rizo | Producator=6 Armproduction | Emisiune=6 Farafi | Orchestra=Time Stage
8. ID=156802812 | Titlu piesa=Simulation | Autor=Us Two & Franksy | Interpret=Green Velvet | Producator=17 Three Six Zero | Emisiune=17 Simulation | Orchestra=Galaxy Stage
9. ID=156802671 | Titlu piesa=Ocara | Autor=Mirela Borodi | Interpret=Aura Sova | Producator=5 Universal Music ⏎ Romania | Emisiune=5 Ocara | Orchestra=Main Stage
10. ID=156803058 | Titlu piesa=Yellow | Autor=Khen | Interpret=Sebastien Leger | Producator=6 Anjunadeep | Emisiune=6 Yellow | Orchestra=Daydreaming Stage

**Column usage depends on the distribution type** (CONFIRMED, local column statistics)
- Ambient file 2024-353: `Distributie`, `Titlu piesa`, `Producator`, `Spatiu emisie`, `Orchestra` and `Executii` are **empty in all 1,127 rows**. `Autor` is empty in 653 rows; its most common values are "Various Artists" (105) and "N A" (31). `Interpret` is empty in 141 rows, and most of the rest are opaque 2–4 letter codes ("Dar" 70, "Cia" 66, "Csv" 58, "Ria" 45, "Adr" 42, "Cos" 38, "Studio" 35, "Sib" 33, "Sb33" 21…). A title-like string appears only in `Emisiune`, in 30 rows (e.g. "Sunset Surfing (instrumental)", "Pro Jingle General 2017 (12)", "Erm Modbed Seasonal Summer Slow Bonfire Wav"). 653 rows have neither an author nor any title, so they cannot be matched. `Minute` is always 0 and `Secunde` holds the whole duration (range 1–14,928, median 180; 804 rows above 59). `Secunde` therefore looks like an accumulated play time, not a track length.
- Concert files (Spectacole): `Distributie` = "<cod> Spectacole - <Festival> <year>". Every row has Minute=2, Secunde=0, Executii=1, which suggests a default 2-minute duration per performance (inference). `Textier` is always empty.
  - 2026-003: `Producator` = "<setlist number> <label>" (e.g. "6 2716358 Records Dk"); 61 rows have no number prefix and 5 are empty. `Emisiune` = stage ("The Ark Stage" 153, "Main Stage" 63, "Temple Stage" 45). `Spatiu emisie` = month ("Iulie 2025"). `Orchestra` is empty.
  - 2026-004: `Producator` = "<n> <label>", or "(nespecificata)" (5 rows); 29 are empty. `Emisiune` = "<n> <title>", the title repeated with the same number prefix. `Orchestra` = stage (Alchemy 196, Daydreaming 142, Main 137, Galaxy 76, Time 39, Tramvai 19, "Retro Fantesia" 9). `Spatiu emisie` is empty.
  - So a parser needs **per-distribution-type column mapping**. It should strip the leading `^\d+\s` setlist number from Producator and Emisiune, and treat the stage as appearing in either Emisiune or Orchestra.

**Data-quality problems seen** (CONFIRMED, local)
- **Zero non-ASCII characters in all three files.** Diacritics are removed ("Ragusit" for Răgușit, "In Lipsa Ta" for În lipsa ta, "Ole"). No mojibake, because there are no diacritics left to corrupt.
- Text is forced into Title Case: "Id [make You Feel]", "(tujamo Vip)", "Superstar/data Rec". Apostrophes are dropped: "H Aint L", "We Re Guna Fight Em Off", "Its Showtime", "Lets Just Escape", "Carla S Dreams".
- Titles are truncated or garbled: "The Woman Fro", "The Hieprophant", "2 %", and "(tujamo Vip)" with no base title. The placeholder title "Id" appears 5 times in 2026-004 and once in 2026-003, and "Id" also appears as an Autor.
- Several authors are run together with **no delimiter**: "Chris Falcone Albert Alexandru Constantin Cojocaru Andra Stefania", "Bvcovia Marko Glass Alberto Grasu", "Rome Simmi Albert Alexandru Constantin". Other rows use " / ", " & ", " Ft ", " Feat ", " Vs ". DJ and stage aliases are mixed with legal names ("Cst Albert Alexandru Constantin", "Wizthemc").
- Typos and near-duplicates: "Elliot Morris" vs "Eliot Morris"; "John Groves" vs "John Grove"; "Edward Sanda / Bianca Dragom / Bianca Dragomir". In 2024-353, Autor and Textier repeat the same multi-name string.
- Interpret is often a short code or nickname ("Jack F", "George S", "I Lepadatu", "D Andriescu").
- Autor equals Interpret in 42 rows (2026-003) and 55 rows (2026-004). This is likely the performer copied into the author field.
- **CamelCase-glued names ("AlexandruCotoi") did not appear** in these three files (regex `[a-z][A-Z]` found 0 hits). "Cha:dy" and "Sub:liminal" contain colons. Gluing may still happen in other distributions (radio/TV); this was not verified.

**Index page, codes and access**
- The list index is at https://ucmr-ada.ro/membri/opere-muzicale-neidentificate/. It groups downloads under month headings from **Iunie 2023 to Septembrie 2026**. Each entry is a "Descarcă <cod>" link to `/neidentificate/download.php?cod=YYYY-NNN`. Per the fetch tool's extraction there are **about 1,396 entries** (by heading year: 2023: 280, 2024: 396, 2025: 426, 2026: 294). The headings cluster at quarterly distribution months (Mar, Jun, Sep, Dec), with a few in other months. — CONFIRMED (via fetch summary; the count comes from a summarising tool and may be slightly off) [UCMR-ADA Opere Muzicale Neidentificate](https://ucmr-ada.ro/membri/opere-muzicale-neidentificate/)
- Code format is `YYYY-NNN`, a year plus a running distribution number (e.g. 2023-434 to 2023-451, 2026-017 to 2026-049). The year prefix can differ from the heading year (e.g. 2025-420 under Martie 2026, 2023-003 under Martie 2025). Irregular codes appear: `2024-26` (href with a trailing space), `out_2024`, `protvplu` (both under Martie 2024), and `Cablu Or` (with a trailing space and an internal space, under Septembrie 2023). — CONFIRMED (via fetch summary) [same page](https://ucmr-ada.ro/membri/opere-muzicale-neidentificate/)
- The link text does **not** name the distribution type. The type is only known after download, from the `Distributie` cell ("Spectacole - …") or the `Post` cell ("Penny Ambiental"). In ambient files the Distributie cell is empty. — CONFIRMED (fetch summary + local parse)
- `https://ucmr-ada.ro/neidentificate/` returned **HTTP 403** to both plain curl and the WebFetch tool on 12 Dec 2026. Earlier `download.php` calls (from the previous run) returned 200. I did not try browser-like user agents to get past the 403 (the attempt was blocked by policy and deliberately not pursued). — CONFIRMED [ucmr-ada.ro/neidentificate](https://ucmr-ada.ro/neidentificate/)
- robots.txt: `User-agent: *  Disallow: /wp-admin/  Allow: /wp-admin/admin-ajax.php`, plus sitemaps. The neidentificate paths are not disallowed. wp-sitemap.xml has an empty urlset. — CONFIRMED [robots.txt](https://ucmr-ada.ro/robots.txt)
- The public website offers **no search UI or API** for the lists: the public page is download links only. Search ("Îmi aparține" → "Identificare Operă Muzicală" → pick a work from your declared repertoire → "Identifică" → generate the declaration) exists only **inside the logged-in member platform**. — CONFIRMED (via fetch summary) [UCMR-ADA ghid 7](https://ucmr-ada.ro/ghid/7.html)
- **Money amounts:** none appear in the public PDFs (CONFIRMED, local). UCMR-ADA's 2020 news notice says the list of unidentified works **"and the related amounts"** is available on the member platform. — CONFIRMED (via fetch summary) [UCMR-ADA Notificare publică](https://ucmr-ada.ro/stiri/notificare-publica/)
- Member platform URLs in use: `https://membri.ucmr-ada.ro/` (in the 2024 and 2025 notices) and `https://platforma-membri.ucmr-ada.ro` (on the website pages). — CONFIRMED (scans + fetch summaries)

**Recommended extraction approach** (based on what was observed)
1. Do not use `pdftotext -layout`, `-raw` or `-table`; all of them scramble these files. Do not use stream-mode or text-alignment table detection either.
2. Use a lattice approach based on the drawn borders. With pdfplumber: `page.find_table(table_settings={"vertical_strategy":"lines","horizontal_strategy":"lines"})`, or build bands from `page.rects`/`page.lines`, then crop each cell and use `extract_text()`. PyMuPDF `page.find_tables()` with the lines strategy is an alternative. Camelot lattice would also suit, since borders exist. The stdlib prototype here (`tools/pdfgeom.py` + `tools/rows.py`) already does this: it takes ID-column cell borders as row bands, assigns each glyph to a column by the fixed x-boundaries and to a row by its band, joins page-split fragments, then rejects any row whose ID is not `^\d+$`.
3. After extraction: change TAB to space; join wrapped lines inside each cell with a space; parse the code out of `Distributie`; apply column mapping per distribution type; strip `^\d+\s` setlist prefixes; split names on `/`, `&`, `Ft`, `Feat`, `Vs`, `,`. Accept that some author strings cannot be split.
4. Validation: ID count must equal the number of unique IDs; for concert files the ID range should be contiguous; Distributie should be constant within a file; the header must equal the 14-column list exactly. Watch for header drift as a format-change alarm.
5. Keep the raw PDF and its hash. CreationDate changes when a file is re-rendered, so dedupe on content.

### Inferences
- The `ID` values (9 digits, rising by distribution) look like internal usage-line IDs. They are the natural key for a claim reference, because the member-platform identification flow picks individual unidentified lines.
- Ambient/background files (e.g. "Penny Ambiental") will produce little matchable data: about 58% of rows have no author and no title. Concert setlists (Untold, Neversea) and probably radio/TV files are where catalogue matching pays off.
- Because diacritics are removed and Title Case is forced on UCMR-ADA data, the matcher must compare in an ASCII-folded, case-insensitive, punctuation-stripped space. It should also try title-from-Emisiune, alias-to-legal-name mapping, and token-set similarity for run-together author lists.
- With about 1,400 files at roughly 0.3–1 MB each, a full crawl is around 1 GB. Rate-limit it, because the server already sends 403 to some automated clients.

### Gaps
- No radio, TV, online or cable sample was parsed (only ambient and concert). Column usage for radio/TV (e.g. whether `Emisiune` holds the programme and `Spatiu emisie` the time slot) is NOT VERIFIED. Download 2–3 more codes from Martie/Iunie 2026 to check.
- The exact meaning of the odd codes (`out_2024`, `protvplu`, `Cablu Or`) is NOT FOUND. They are probably abroad ("out"), ProTV Plus and cable operator distributions (inference).
- No terms of use for the lists were found. The member-platform UI (columns, amounts, export options) was not seen because it needs login.
- The index page could not be fetched with raw HTML (403), so the entry count comes from a summarising tool.

## (b) CREDIDAM (performers), UPFR (producers) and other Romanian bodies

### Takeaway
CREDIDAM publishes twice-yearly **XLSX** lists of unidentified radio and TV recordings. They are simple 4-column sheets with no performer data, and they carry mojibake. UPFR's 2026 distribution policy says unidentified phonograms are posted on its website ("Phonograms pending allocation") and on Facebook. Producers claim by declaring and fingerprinting repertoire plus a request for distribution, within 3 years of notification. The names "RESTLIST" and "myUPFR" were not found.

### Cited Findings
- CREDIDAM page "Fonograme neidentificate" (https://credidam.ro/wp/artisti-interpreti/piese-neidentificate/) lists 14 XLSX files, 7 RADIO and 7 TV. Each is labelled with a publication date, the quarters covered and the distribution month, e.g. "published 15.09.2026, Q4 2025–Q1 2026, distribution June 2026" → `/wp-content/uploads/2026/11/Iun-2026-RADIO.xlsx` and `Iun-2026-TV.xlsx`; "15.03.2026, Q2–Q3 2025, December 2025" → `dec-2025-RADIO.xlsx` / `dec-2025-TV.xlsx`. The files go back to the June 2023 distribution, plus an unlabelled TV-iunie-2021.xlsx. Publication dates are 15 March and 15 September each year. — CONFIRMED (via fetch summary) [CREDIDAM Fonograme neidentificate](https://credidam.ro/wp/artisti-interpreti/piese-neidentificate/)
- Identification follows a procedure in a .doc file, "Verificare-Prestatii-Artistice-Neidentificate-003-BUNA.doc". The page gives no claim deadline and no legal basis. — CONFIRMED (via fetch summary) [same page](https://credidam.ro/wp/artisti-interpreti/piese-neidentificate/)
- **CREDIDAM file format (CONFIRMED, local parse of Iun-2026-RADIO.xlsx, 83,433 bytes, served by LiteSpeed, Last-Modified 9 Nov 2026):** a real OOXML workbook with one sheet "Sheet1", dimension A1:D2524, so **2,523 data rows**. Headers: `TitluPiesa | ArtistP | MinDifuz | SecDifuz`. `ArtistP` is the literal string "Farainfo | Farainfo" ("fără info", i.e. no info) in **all 2,523 rows**, so there is no performer data at all. `TitluPiesa` is a filename-like mix of track number, title, artist and genre tag, e.g. "01 FA NANA LUMINA N CASA Blues", "03 NICU STOICA COLAJ JIENE 2019 Other", "ZHU Drowning A Cappella". MinDifuz is 0 and SecDifuz is total broadcast seconds (2–68,363; sum 4,023,750 s). Rows repeat per title variant. Mojibake is present: "donâ€™t", and double-encoded "donÃ¢â‚¬â„¢t". [CREDIDAM Iun-2026-RADIO.xlsx](http://credidam.ro/wp/wp-content/uploads/2026/11/Iun-2026-RADIO.xlsx)
- CREDIDAM's site also has "Procedura cereri" (http://credidam.ro/wp/?page_id=121), a performer login (cdd_admart CGI), "Declarații", "Raportarea informațiilor", "Dări de seamă" and "Situații trimestriale". New online registration is closed. — CONFIRMED (via fetch summary) [credidam.ro](https://www.credidam.ro/)
- UPFR General Distribution Policy 2026 (EN AI translation, reg. no. 4742/05.02.2026), extracted locally with pdftotext — CONFIRMED [UPFR GDP 2026 EN](https://upfr.ro/ro/wp-content/uploads/2026/05/UPFR_General_Distribution_Policy_2026_EN_AGM.pdf):
  - 3.3.4: phonograms/videograms whose rightholder "could not be determined are made available to the public through the UPFR website and on the UPFR Facebook page", and rightholders must notify UPFR.
  - 3.1.4: distributions are quarterly, with an annual settlement that re-runs the year and takes in identifications notified "under the section 'Phonograms pending allocation'".
  - 3.1.5: 1% of digital-source collections plus unclaimed quarterly amounts are held so that claims within 3 years of notification can be paid.
  - Claim conditions (section 3.2): for "lists of phonograms pending identification", a statement on own responsibility plus a request for distribution. For ads, jingles and signals, the producer must also show title documents and get a favourable opinion from UPFR's legal department. If these are missing, the amount is treated as unclaimed and kept 3 years.
  - 1.1.6 / 1.2.7: repertoire declaration (into the BDR-UPFR database, using an Excel template) and **fingerprinting** (by FTP or direct upload) are mandatory for any distribution.
  - 3.3.1: only Excel playlists following ORDA Decision 216/2011 (radio) and 133/2012 (TV) are analysed. A playlist must at least give date, time, minutes, seconds, title and artist.
  - 3.6.1: unclaimed amounts are kept up to 3 years from notification in separate accounts, then handled according to the UPFR Statute.
  - 3.6.2: notification is "within 9 months from the end of the financial year".
  - 6.1: falsely claiming from the pending-identification list is serious disciplinary misconduct.
- UPFR 2019 rules (Romanian) define unclaimed sums as those not claimed within 3 years of being posted on the UPFR website. — REPORTED (search snippet) [UPFR Modul de aplicare 2019](https://upfr.ro/ro/wp-content/uploads/2017/09/Modul-de-aplicare-a-criteriilor-de-reparti%C8%9Bie-2019.pdf)
- "RESTLIST" and "myUPFR": NOT FOUND in searches or in the 2026 policy text.

### Inferences
- The CREDIDAM lists can be matched on title only. They suit a publisher's catalogue poorly (they concern performers' rights), but they are useful as secondary evidence that a recording was used. Parsing them is easy (stdlib zipfile/openpyxl), but the parser needs a mojibake fixer (e.g. ftfy) and needs to split track number, title and genre tag out of `TitluPiesa`.
- UPFR's notification deadline (9 months after the financial year, in the UPFR policy) differs from the 3 months stated in law art. 159(4) (see section d). Both are as reported; treat the CMO policy as operational practice.

### Gaps
- UPFR's actual "Phonograms pending allocation" list (URL, format) was not located or inspected.
- CREDIDAM TV file columns are not verified (assumed to match the radio file). The CREDIDAM procedure .doc was not opened.
- ORDA registers, DACIN-SARA and Copyro were not researched in this session (I ran out of tool budget). I found no evidence that they publish unidentified-music lists.

## (c) UCMR-ADA claim procedure and required documents

### Takeaway
Members find their works on the logged-in platform, generate an "identification declaration", and file a **claim request (cerere de revendicare)** at UCMR-ADA. It must come with that declaration signed by hand, a work declaration signed by hand by all rightholders with their percentage shares, a score extract, and a CD/MP3 per work, plus any proof of use. New works can be declared online with a digital signature. The yearly public notice opens a 3-year window; for 2025 sums it runs from **17 March 2026**.

### Cited Findings
- **2025 notice** (scan read directly; registry stamp "Ieșire nr. 1590", 17-03-2026): "NOTIFICARE PUBLICA PENTRU ANUL 2025 OPERE NEREVENDICATE UCMR-ADA potrivit art. 159 alin.(2), (3) si (4) din Legea 8/1996". It covers remuneration from **January–December 2025** that was unclaimed, whose rightholders were not identified, or that was not distributed. The data is available on the website section "Opere Muzicale Neidentificate" and on the platform from the holder's account (https://membri.ucmr-ada.ro/). Verbatim: "orice revendicare de sume de la categoria neidentificate poate fi efectuata in termenul legal de prescriptie de 3 ani, termen ce curge de la 17 Martie 2026." — CONFIRMED [UCMR-ADA notice 2025 (PDF scan)](https://ucmr-ada.ro/wp-content/uploads/2026/03/notificare-publica-nerevendicate-an-2025.pdf)
- Documents required by the 2025 notice (CONFIRMED, same scan): "Cererea de revendicare" accompanied by:
  1. "Declaratia de identificare a operei muzicale generata de aplicatie semnata olograf"
  2. the work declaration (via https://ucmr-ada.ro/membri/declaratii-opere-muzicale/) "semnata olograf de toti titularii precizand si cotele procentuale" of the economic rights
  3. "extras din partitura operei muzicale pe verso"
  4. "CD-ul, mp3 aferent fiecarei opere muzicale"

  Also: submit any information or document on use of the repertoire on specific radio or TV stations or at shows, giving the programme (date) and the station. Works can be declared online "cu semnatura digitala" via https://membri.ucmr-ada.ro/.
- **2024 notice** (scan; stamp no. 329, 22.01.2025): same wording and documents, covering January–December 2024, with the window **from 01 February 2025**. — CONFIRMED [UCMR-ADA notice 2024](https://ucmr-ada.ro/wp-content/uploads/2025/01/NOTIFICARE-PUBLICA-2024-.pdf)
- Earlier notices follow the same model: 2021 (art. 159 basis; platform membri.ucmr-ada.ro; the same 4 documents), and PDFs for 2018–2023 are linked from the index page. — CONFIRMED (via fetch summary) [Notice 2021](https://ucmr-ada.ro/notificare-publica-pentru-anul-2021-potrivit-art-159-din-legea-8-1996-privind-dreptul-de-autor-si-drepturile-conexe-republicata/); [index](https://ucmr-ada.ro/membri/opere-muzicale-neidentificate/)
- Platform workflow: search → "Îmi aparține" → "Identificare Operă Muzicală" → choose the matching work from the declared repertoire → "Identifică". A counter shows how many works have been identified. Generate the declaration, **print it, sign it**, and file it at the UCMR-ADA Registratură; the Repartiție department processes it. Templates for the declaration and mandate are available via "Descarcă". — CONFIRMED (via fetch summary) [UCMR-ADA ghid 7](https://ucmr-ada.ro/ghid/7.html)
- Work declaration: online on https://platforma-membri.ucmr-ada.ro with a digital signature, or on paper forms (multi-composer 2025 form, heirs form, verso sheet, theatre and advertising-spot forms, audio-content sheet). Audio media (CD/DVD) are required. There is a procedure document (PROCEDURA-DE-DECLARARE-OPERE-MUZICALE-LA-UCMR-ADA-.docx, 2024/07). Registering a work does not guarantee payment. — CONFIRMED (via fetch summary) [UCMR-ADA Declarații opere muzicale](https://ucmr-ada.ro/membri/declaratii-opere-muzicale/)
- A separate "Invitație pentru sume neridicate" page (balances at 31.07.2026) lists **identified** holders with uncollected payments (no CNP, no bank details, or deceased without succession), in three PDFs. Contact: plati@ucmr-ada.ro. This is distinct from unidentified works. — CONFIRMED (via fetch summary) [UCMR-ADA sume neridicate](https://ucmr-ada.ro/sume-neridicate/)
- "Procedura de depunere și soluționare a cererilor" covers requests for information. It links a procedure PDF and a model request. — CONFIRMED (via fetch summary) [UCMR-ADA procedura cereri](https://ucmr-ada.ro/membri/procedura-de-depunere-si-solutionare-a-cererilor/)
- Rules for publishers (certified or legalised edition contracts) and sub-publishers (CWR catalogue submission), default durations, common fund, and internal processing time limits: **NOT FOUND**. The 2019 "Regulament general privind declararea operelor muzicale si repartitia" PDF exceeded the 10 MB fetch limit and could not be read. [Regulament 2019](https://ucmr-ada.ro/wp-content/uploads/2019/02/REGULAMENT-GENERAL-PRIVIND-DECLARAREA-OPERELOR-MUZICALE-SI-REPAR.pdf)

### Inferences
- The tool's output for UCMR-ADA should be a claim pack per work: a match report referencing the unidentified line IDs and distribution codes, a pre-filled work declaration with shares, and a checklist for score extract and audio. Signing (handwritten) and filing stay manual, and the member-platform "identification declaration" must be generated by the member inside the platform. This fits the "prepare, never auto-file" design.
- The window is per notice year: 2024 sums until about 1 Feb 2028, and 2025 sums until about 17 Mar 2029 (3 years from the stated start dates; the end dates are inferred). Older years: the 2021 and 2022 windows are likely expiring between 2025 and 2026, so prioritise them by deadline.

### Gaps
- Publisher and sub-publisher rules (contract certification, CWR), default-duration and common-fund rules, and the time UCMR-ADA takes to decide claims were not found. The Regulament PDF is too large and is probably a scan; it needs a manual download and OCR.
- Whether the claim request itself can be filed electronically (as opposed to the work declaration) is not stated. The notices imply paper documents signed "olograf".

## (d) Legal basis and deadlines; published unclaimed-sum figures

### Takeaway
Art. 159 of Legea 8/1996 (republished) requires sums that cannot be distributed to be held separately. Rightholders may claim them within **3 years from notification**. Notice must be given in writing and electronically, including on the CMO website, within 3 months of the end of the financial year. Information about the works must be published within 3 months of distribution. Distribution itself is due within 9 months (art. 169(1)(d)). No published figures for unidentified or prescribed sums were found.

### Cited Findings
- Art. 159(2): where sums due cannot be distributed because rightholders cannot be identified or located, "aceste sume se înscriu separat în conturile organismului de gestiune colectivă". — CONFIRMED (via fetch summary of the consolidated text) [Legea 8/1996, legislatie.just.ro](https://legislatie.just.ro/Public/DetaliiDocument/7816)
- Art. 159(3): claiming "se poate face în termen de 3 ani de la data notificării". — CONFIRMED (via fetch summary) [same](https://legislatie.just.ro/Public/DetaliiDocument/7816)
- Art. 159(4): notification "se face în scris și electronic", including on the website, "în termen de 3 luni de la încheierea exercițiului financiar în care au fost colectate". It must contain the title, performer or phonogram/videogram identifiers, publisher or producer, and any other useful information. — CONFIRMED (via fetch summary). Note: UPFR's 2026 policy (3.6.2) says "within 9 months from the end of the financial year", and Directive 2014/26 art. 13(3) (REPORTED, memory) ties publication to 3 months after the 9-month distribution deadline. Treat the exact Romanian wording as needing a manual check against the official text.
- Art. 159(5): within 3 months of distribution, the CMO must make information on the works available to members, other CMOs and the public on its website. Art. 159(6): the CMO must check all records it has access to. — CONFIRMED (via fetch summary)
- Art. 169(1)(d): distribute "nu mai târziu de 9 luni de la încheierea exercițiului financiar în care au fost colectate". Art. 169(1)(c): interest and compensation on these sums belong to rightholders. — CONFIRMED (via fetch summary)
- What happens after 3 years: **not stated in the art. 159 text read**. UPFR's policy sends expired sums to treatment "according to the UPFR Statute" (CONFIRMED, [UPFR GDP 2026 EN](https://upfr.ro/ro/wp-content/uploads/2026/05/UPFR_General_Distribution_Policy_2026_EN_AGM.pdf) 3.6.1). The UCMR-ADA statute-amendment proposals (2022) reportedly deal with redistribution. — REPORTED (search summary only) [Propuneri modificare statut UCMR-ADA](https://ucmr-ada.ro/wp-content/uploads/2022/09/PROPUNERI-DE-MODIFICARE-A-STATUTULUI-UCMR-ADA.pdf)
- The consolidated text shown on legislatie.just.ro is the republication in MO 489/14.06.2018, updated to Legea 69/2022 (consolidation 01.05.2022). Later amendments were not checked. — CONFIRMED (via fetch summary)
- UCMR-ADA notices cite art. 159 alin. (2), (3) and (4) and name the 3-year period a "termen legal de prescriptie". — CONFIRMED (scans)
- Directive 2014/26/EU art. 13: two EUR-Lex fetches returned empty pages, so the text could not be checked in this session. From memory (REPORTED, unverified): distribution within 9 months; information about unidentified works to members and CMOs within 3 months after that deadline, then made public if still unidentified; amounts become non-distributable after 3 years from the end of the collection year; the general assembly decides their use. [EUR-Lex 32014L0026](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32014L0026)
- Published figures for unidentified, unclaimed or prescribed sums at UCMR-ADA, CREDIDAM or UPFR: **NOT FOUND**. Searches for UCMR-ADA transparency reports returned nothing relevant. Candidate sources not opened: CREDIDAM "Dări de seamă" (http://credidam.ro/wp/?page_id=109) and UPFR "Dare de seama Anexa 1" (https://upfr.ro/ro/wp-content/uploads/2025/05/04-Dare-de-seama-Anexa-1-nr.-inreg.-2698-17.02.2025.pdf).

### Inferences
- In practice UCMR-ADA issues one notice per calendar year: 2024 sums on 22 Jan 2025 (window from 1 Feb 2025) and 2025 sums on 17 Mar 2026. The 3-year clock runs from each notice's stated date, so the tool should store a per-year deadline taken from the notice, not one fixed rule.

### Gaps
- The verbatim official text of art. 159 (all paragraphs) and of any paragraph on use of prescribed sums needs a manual read on legislatie.just.ro (use "Forma printabilă") or lege5/sintact.
- Directive art. 13 was not verified (EUR-Lex fetch failed).
- There are no figures for amounts. Annual transparency reports (required by art. 156-type provisions) should be downloaded and checked manually.
