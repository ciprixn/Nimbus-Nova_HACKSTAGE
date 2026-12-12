# Music metadata standards, identifier validation rules and public lookup APIs (implementation-grade notes, as of 12 Dec 2026)

Labels: **CONFIRMED** = primary/authoritative source seen in this session; **REPORTED** = secondary source, or a primary source seen only through a search snippet; **NOT FOUND** = searched, no reliable source; **[MEM]** = from the researcher's background knowledge, not verified this session (treat as a hypothesis to verify before coding).
"VERIFIED-CALC" means the algorithm was run locally in Python against a published example identifier and reproduced its check character. (Script: `research/prototypes/verify/ids.py`.)

---

## Q1. Identifiers: exact formats, regexes, check-digit algorithms, worked examples

### Takeaway
ISWC, IPI base, IPI name number, ISNI and EAN/UPC all have deterministic check characters. Each algorithm below reproduced the check character of at least two published real identifiers. ISRC has **no** check digit: validation means syntax, plus a whitelist of IFPI-allocated Element-1 codes, plus heuristics for dummy codes and implausible years. Store every identifier in a canonical compact form (no separators, uppercase) and format it only for display.

### Cited Findings

**ISWC (ISO 15707)**
- Structure: prefix "T", 9-digit work identifier, 1 check digit. Displayed as `T-123.456.789-C`. The separators are "for easy reading only", and "no other separators are allowed". Numbers are issued sequentially and encode nothing (no territory, author or publisher). CONFIRMED (secondary but standard; consistent with the DMP implementation) — [Wikipedia ISWC](https://en.wikipedia.org/wiki/International_Standard_Musical_Work_Code)
- Algorithm: S = 1 + Σ(i × dᵢ) for i = 1..9 (dᵢ = the 9 work digits, left to right). C = (10 − (S mod 10)) mod 10. Worked example: T-034.524.680 gives S = 1+0+6+12+20+10+24+42+64+0 = 179, so C = (10−9) mod 10 = 1, and the code is **T-034.524.680-1**. CONFIRMED — [Wikipedia ISWC](https://en.wikipedia.org/wiki/International_Standard_Musical_Work_Code). VERIFIED-CALC.
- Second real example: "Yesterday" = **T-801.412.391-3** (MLC). VERIFIED-CALC (check digit 3 reproduced) — [MLC search summary of "Know your identifiers"](https://blog.themlc.com/resources/know-your-identifiers) (REPORTED via search snippet)
- Django-Music-Publisher (DMP, MIT) stores the ISWC compact as `^T\d{10}$` and uses the same algorithm (`check_iswc_digit`, weight = 1). CONFIRMED — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)
- Recommended regexes:
  - input (lenient): `^T[-.\s]?(\d{3})[.\s]?(\d{3})[.\s]?(\d{3})[-.\s]?(\d)$`
  - canonical storage: `^T\d{10}$`

**IPI Base Number**
- Pattern `H-NNNNNNNNN-C`: header letter, 9 digits, check digit. Example (Pablo Picasso): **I-001068130-6**. CONFIRMED — [Wikipedia IPI](https://en.wikipedia.org/wiki/Interested_Parties_Information)
- Algorithm (DMP): strip non-digits, total = **2** + Σ(i × dᵢ) for i = 1..9, C = (10 − total mod 10) mod 10. This is the ISWC algorithm with an initial weight of 2 instead of 1. DMP regex `I-\d{9}-\d` is unanchored at the end, so add `$`. CONFIRMED (code description) — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)
  - VERIFIED-CALC: I-001068130-6 gives S = 2 + (0·1+0·2+1·3+0·4+6·5+8·6+1·7+3·8+0·9) = 2+3+30+48+7+24 = 114, so C = (10−4) mod 10 = 6 ✓. I-000000229-7 [MEM example] also validates.
  - Caveat: the header letter is usually "I". DMP only accepts "I-". Whether other header letters exist in practice is NOT FOUND.

**IPI Name Number**
- 11 numeric digits. One party (an IPI base) can have several name numbers, one per name form or pseudonym. Example, Prince: 00045620792 ("Nelson Prince Rogers"), 00052210040 ("Prince"), 00334284961 ("Nelson Prince R"). CONFIRMED — [Wikipedia IPI](https://en.wikipedia.org/wiki/Interested_Parties_Information)
- Algorithm (DMP `check_ipi_digit`): left-pad to 11 digits. The last 2 digits are the check value. Take the first 9 digits and weight them 10, 9, …, 2 (weight = 10 − i for 0-based i). Sum them, reduce the sum mod 101, and the check value is (101 − sum mod 101) mod 101, written as 2 digits. CONFIRMED (code description) — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py). The exact final step (101 − r) mod 101 is my reading of "derived from the result, with 0 mapping to 0". It reproduces every example below.
  - VERIFIED-CALC worked example **00052210040**: first 9 digits are 0,0,0,5,2,2,1,0,0 with weights 10..2, so sum = 5·7 + 2·6 + 2·5 + 1·4 = 35+12+10+4 = 61. Then (101 − 61) mod 101 = 40, which matches the check value "40" ✓.
  - Also ✓: 00045620792 (sum 110, so 110 mod 101 = 9 and 101−9 = 92), 00334284961 (check 61), and DMP's placeholder 00000000199 (sum 2, check 99).
  - A real CWR implication: DMP's CWR 2.1 HDR writes the sender ID as the IPI name number right-justified to 11 digits with the first 2 characters dropped (9 characters). CONFIRMED — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)
- Third-party guidance conflicts on length. FUGA says IPI name numbers "typically run 6–11 digits", meaning they are often displayed without leading zeros. Normalise by left-padding to 11. REPORTED — [FUGA help (via search)](https://support.fuga.com/hc/en-us/articles/42667654114324-Publishing-Identifiers-in-the-FUGA-Interface)
- Recommended regex (after stripping spaces and dots, then zfill(11)): `^\d{11}$` plus the mod-101 check.

**ISRC (ISO 3901:2019)**
- 12 characters, uppercase A–Z and 0–9 only. CONFIRMED — [IFPI Bulletin 2015/01 rev.3 "Validating an ISRC"](https://isrc.ifpi.org/images/downloads/Bulletin_2015-01_-_Validating_ISRC_Codes.pdf)

  | Element | Positions | Allowed characters |
  |---|---|---|
  | Element 1 (agency/"country" code) | 1–2 | A–Z |
  | Element 2 (registrant) | 3–5 | A–Z, 0–9 |
  | Element 3 (year of reference) | 6–7 | 0–9 |
  | Element 4 (designation code) | 8–12 | 0–9 |

- Lowercase letters "should be interpreted as uppercase". Presentation form is `ISRC CC-XXX-YY-NNNNN`, but the prefix "ISRC", spaces and hyphens are never part of the 12 characters and "should be stripped out" before or during data entry. Beware of O/0 and I/1. CONFIRMED — same bulletin
- **There is no check digit.** CONFIRMED (structure has none) — same bulletin; DMP uses `^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$` with no checksum — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)
- **Element 1 must come from the IFPI whitelist.** Codes are drawn from ISO 3166-1 alpha-2, but not all ISO codes are used, and some ISO "reserved" codes are allocated because of demand. Only the codes in IFPI's list ([Valid_Characters_in_the_ISRC_Prefix.pdf](https://isrc.ifpi.org/images/downloads/Valid_Characters_in_the_ISRC_Prefix.pdf)) are valid. "Codes that may have been created unofficially … are not valid ISRCs". No ISO code is available for user-defined use. Validity checks "should be based on the most recent version". CONFIRMED — [Bulletin 2015/01](https://isrc.ifpi.org/images/downloads/Bulletin_2015-01_-_Validating_ISRC_Codes.pdf)
- Non-ISO allocations announced in withdrawn bulletins that remain valid cover: Fiji and Luxembourg (2010), USA (2010), Liechtenstein (2011), "CP & DG" (2012), UK (2012), Tonga (2013), TuneCore (2013), France (2013), Brazil (2014). CONFIRMED (the list of bulletins; the actual two-letter codes are in the PDF annex, which I did not open) — same bulletin
- US extra agency codes: US, then QM, then **QZ** (2015), then **QT** (Bulletin 2024/01). Prefixes previously allocated under US/QM/QZ remain valid. REPORTED (bulletin titles and snippets) — [Bulletin 2024/01](https://isrc.ifpi.org/images/downloads/Bulletin_2024-01_Agency_Code_for_ISRC_in_the_United_States.pdf)
- **Always invalid:** prefixes reserved for documentation, e.g. `US-S1Z` and `JM-K40`. **Probably invalid:** dummy patterns such as GB-000-00-00000, GB-111-11-11111, 00-000-00-00000, and an implausible year of reference (e.g. "35" on a techno track). Since ISO 3901:2019 the year of reference is the year the ISRC was **assigned**, not the year of recording. One recording must never share an ISRC with a different recording. CONFIRMED — [Bulletin 2015/01](https://isrc.ifpi.org/images/downloads/Bulletin_2015-01_-_Validating_ISRC_Codes.pdf)
- The ISRC Handbook is now in its 4th edition (2021). REPORTED — [IFPI ISRC handbook](https://ifpi.org/isrc_handbook)
- Recommended validation:
  1. Normalise: uppercase, strip "ISRC", hyphens and spaces.
  2. Check `^[A-Z]{2}[A-Z0-9]{3}\d{7}$`.
  3. Check Element 1 against the downloaded IFPI list (refresh periodically). Unknown code = ERROR.
  4. Prefix in the illustrative blacklist = ERROR.
  5. Repeated-digit dummy patterns = WARNING.
  6. Year of reference later than the current year = WARNING. Note that YY is ambiguous across centuries.
  7. Same ISRC on two internal recordings with different durations or titles = ERROR.

**ISNI (ISO 27729)**
- 16 characters: 15 digits plus a check character (0–9 or X). Displayed in 4 blocks of 4. Check character per ISO/IEC 7064 MOD 11-2. Example **000000012146438X**. URI forms: `https://isni.org/isni/000000012146438X` (current) and `https://isni.org/000000012146438X`. CONFIRMED — [Wikipedia ISNI](https://en.wikipedia.org/wiki/International_Standard_Name_Identifier)
- Algorithm (DMP `check_isni_digit`): t = 0; for each of the first 15 digits, t = (t + d) × 2; r = (12 − t mod 11) mod 11; r = 10 means "X". Regex `^[0-9]{15}[0-9X]$`. CONFIRMED (code description) — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py). ISO 7064 itself is paywalled — [ISO 7064 preview](https://webstore.ansi.org/preview-pages/ISO/preview_ISO+IEC+7064-2003.pdf)
  - VERIFIED-CALC: 000000012146438X ✓ (X); 000000012281955X ✓ (python-stdnum docstring example, REPORTED — [python-stdnum isni.py](https://sources.debian.org/src/python-stdnum/2.1-3/stdnum/isni.py)); 0000000121032683 ✓ [MEM example].
- Wikidata property P213 stores ISNI as 4 blocks separated by spaces, and the first block is 0000. REPORTED — [Wikidata P213](https://www.wikidata.org/wiki/Property:P213)

**UPC / EAN (GTIN-12 / GTIN-13)**
- DMP accepts only 13 digits. Check: weight the first 12 digits alternately 3, 1, starting from the **rightmost** digit with weight 3; check = (10 − sum mod 10) mod 10. CONFIRMED (code description) — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)
  - VERIFIED-CALC: 4006381333931 ✓, 5901234123457 ✓, UPC-A 036000291452 ✓ (same rule applied to 12 digits). These are [MEM] standard GS1 textbook examples.
  - Recommendation: accept 12 (UPC-A) or 13 (EAN-13) digits and store as GTIN-13 by left-padding with "0". The same right-anchored weighting validates both.
- DDEX/DMP also validate **DPID** (DDEX Party ID): `PADPIDA\d{10}[0-9A-Z]`, ISO 7064 MOD 37-36 check. CONFIRMED (code description) — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)

**Territory codes: ISO 3166 vs CISAC TIS**
- CWR territory fields use **CISAC TIS numeric codes**, written 4 digits wide. Single countries use ISO 3166-1 numeric (e.g. **840 = USA**, written `0840` in the SPT record). Groupings use 2xxx codes: **2136 = World**, 2101 = America, 2102 = American Continent, 2104 = APEC, 2126 = NAFTA, 2129 = North America. CONFIRMED — [The MLC CWR User Guide (May 2024)](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf); DMP SPT/SWT templates hard-code `I2136` — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)
- DSP APIs use ISO 3166-1 **alpha-2** (e.g. Spotify `market`). CONFIRMED — [Spotify search reference](https://developer.spotify.com/documentation/web-api/reference/search)

### Inferences
- Romania's TIS code is most likely 642 (its ISO 3166 numeric code), written `0642`. This rests on the observed pattern TIS country = ISO numeric. Verify against the CISAC TIS table (members portal) before hard-coding. Other CEE codes follow the same pattern [MEM: BG 100, HU 348, PL 616, CZ 203, SK 703, HR 191, RS 688, SI 705, MD 498].
- Keep a `territory` table with columns `tis_code`, `iso_alpha2`, `iso_numeric`, `is_group`, plus a group-membership table, so that the system can map between DSP (alpha-2) and CWR/CMO (TIS) representations.
- Suggested validator severity levels: ERROR for a failed checksum or syntax, or an ISRC prefix that is not allocated; WARNING for heuristics (dummy ISRC, implausible year, IPI number that looks unpadded).

### Gaps
- I did not open the actual current IFPI Element-1 list ([Valid_Characters_in_the_ISRC_Prefix.pdf](https://isrc.ifpi.org/images/downloads/Valid_Characters_in_the_ISRC_Prefix.pdf)), so I cannot list the two-letter codes (e.g. which code replaced "UK" vs "GB", or which code TuneCore and Brazil use). Download it and embed it as versioned reference data.
- The official CISAC IPI specification (check-digit definition, header letters other than "I", name types PA/PP/DF/MO/ST/HR) was not accessible, because CISAC documents are behind the members portal. The IPI algorithm above rests on DMP code plus four verified real examples, not on the CISAC spec.
- The official CISAC TIS code table was NOT FOUND publicly.

---

## Q2. CWR (Common Works Registration): versions, file naming, record types, shares, senders, acceptance, tooling

### Takeaway
Build the CWR exporter for **CWR 2.2** (fixed-width, `.V22`), keep a 2.1 fallback, and treat 3.0/3.1 (the new structure; 3.1 is still "pending" at the MLC) as roadmap. Submission requires a **CISAC-issued submitter code**, which goes in the file name, and an **IPI name number** for the sender publisher in HDR. Ownership shares per right must total 100% (±0.06%) or 0%. Collection shares per right per territory must be ≤ 100%. Whether UCMR-ADA accepts CWR was NOT FOUND in public sources; this must be confirmed directly with UCMR-ADA.

### Cited Findings

**Versions and acceptance**
- The MLC accepts CWR **2.1 (all revisions)** and **2.2**. **3.1 is "Pending"**, and submitters must contact the MLC before using it. CONFIRMED — [MLC CWR User Guide May 2024](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- The DDEX knowledge base says CWR's "current operational version" is 2.2. CONFIRMED — [DDEX KB: MWN and CWR](https://kb.ddex.net/implementing-each-standard/musical-work-data-and-rights-communication-(mwdr)/musical-work-right-share-notification-standard-(mwn)/mwn-explained/mwn-and-the-common-works-registration-(cwr))
- GEMA asks registrants to use version 2.2 for CWR work declarations, and positions CWR for publishers with high registration volumes. REPORTED (search snippet) — [GEMA CWR page](https://www.gema.de/en/music-creators/repertoire/registration/work-declarations-in-the-cwr-format)
- A WIPO CWS document describes "CWR v3.0" as an XML protocol "globally adopted" by CMOs and publishers. This conflicts with the MLC and DDEX view that 2.2 is the operational version, so treat 3.0 as specified but not universally deployed. REPORTED — [WIPO CWS/9/4 annex](https://www.wipo.int/edocs/mdocs/cws/en/cws_9/cws_9_4-annex1.docx)
- DMP exports CWR 2.1 (NWR/REV), 2.2 (NWR/REV), 3.0 (work registration; ISWC request "EDI") and "3.1 DRAFT" (work registration). Its advice: "Consult with the receiver which version they can process. If they can process multiple versions, choose the highest." CONFIRMED — [DMP CWR export manual](https://django-music-publisher.readthedocs.io/en/latest/manual_cwrexport.html)
- The CISAC CWR specs and user manuals sit behind the CISAC members portal (`members.cisac.org/CisacPortal/documentPack20.do?method=detail&id=16`). CONFIRMED (link given in the MLC guide) — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)

**File naming (CISAC convention)**
- Pattern `CWyynnnnsss_rrr.Vxx`. CONFIRMED (MLC guide's description of the CISAC convention):
  - `CW` = CWR file
  - `yy` = year of generation
  - `nnnn` = sequence number (year + sequence must be unique)
  - `sss` = CISAC-registered submitter code, "awarded by CISAC"
  - `rrr` = recipient society code (`000` = multiple societies; the MLC also accepts `034`, its vendor's society code)
  - `.V21` / `.V22` = version
  - Example: `CW210001TST_000.V21`.
  - A re-used file name is automatically rejected. — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- DMP: if `PUBLISHER_CODE` is not set, `000` is used, and such files "will not be accepted by most CMOs". The manual warns "Do NOT use an arbitrary CWR delivery code". CONFIRMED — [DMP CWR export manual](https://django-music-publisher.readthedocs.io/en/latest/manual_cwrexport.html)
- The MLC limits files to 10,000 transactions/works. Delivery is by FTP (`ftp-rh.themlc.com`), picked up daily at 14:00 Central. Files under 5,000 works are loaded the same night; 5,000–10,000 are loaded at the weekend. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)

**Who can submit / sender identification**
- HDR **Sender Type**: `PB` = publisher, `SO` = society. **Sender ID**: for a publisher, the organisation name plus its **IPI name number**, and the name "must match the IPI Name Number as listed in the IPI database". For a society, the CISAC society code. Sender type, ID and submitter code must be established **before** delivery. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- MLC example HDR: `HDRPB123456789TEST MUSIC PUBLISHING                    01.102021081302084420210813`. Layout: HDR + PB + 9-char sender ID + 45-char name + EDI version `01.10` + creation date `YYYYMMDD` + time `HHMMSS` + transmission date. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf); identical layout in [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)
  - DMP 2.1 HDR: `HDRPB{ipi_name_number rjust 11, chars 3–11}{name ljust 45}01.10{Ymd}{His}{Ymd}` + 15 spaces.
  - DMP "HDR_8" (2.1 revision 8): no sender type, full 11-digit IPI.
  - DMP 2.2 HDR appends `2.2` + revision `002` + software name (30) + software version (30).
  - CONFIRMED (code description) — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)
- GRH (2.1): `GRH` + transaction type (`NWR`/`REV`, ljust 3) + group ID `00001` + version `02.10` (2.2: `02.20`) + batch request `0000000000` + 2 spaces. GRT: `GRT00001{transaction_count rjust 8}{record_count rjust 8}` + … TRL: `TRL00001{transaction_count rjust 8}{record_count rjust 8}`. CONFIRMED (code description) — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)

**Record types (CWR 2.x)**
- MLC-confirmed record roles:
  - SPU = submitting/controlled publisher; SWR = controlled writer; OPU = other/non-controlled publisher; OWR = non-controlled writer.
  - SPT = publisher collection/territory record under SPU.
  - In 2.2, OPT/OWT carry optional non-controlled collection splits.
  - NPN/NAT/NWN = non-Latin-script records.
  - REC = recording, carrying ISRC; PER = performer.
  - NWR = new work registration; REV = revision.
  - CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- DMP 2.1 field layouts (fixed width, CRLF line ends). CONFIRMED (code description) — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py):
  - **Work header** (NWR/REV): record type + transaction seq (8) + record seq `00000000` + title (60) + language (2) + submitter work no. (14) + ISWC (11, compact `T##########`) + copyright date `00000000` + … + `UNC` (distribution category) + duration `HHMMSS`
  - **SPU**: `SPU` + tx seq (8) + rec seq (8) + chain seq (2) + interested-party no. (9) + name (45) + unknown flag (1) + role (2, default `E `; `AM` administrator, `SE` sub-publisher) + tax ID `000000000` + IPI name no. (11) + submitter agreement no. (14) + PR society (3) + PR share + MR society + MR share + SR society + SR share + special agreements ind. + first-recording refusal `N` + … + IPI base (13) + ISAC (14) + society-assigned agreement no. (14) + agreement type (2) + USA licence ind. (1)
  - **SPT**: `SPT` + tx seq + rec seq + IP no. (9) + 6 spaces + PR coll share + MR coll share + SR coll share + inclusion/exclusion `I` + TIS (4) + shares-change `N` + sequence `001`
  - **SWR**: `SWR` + seqs + IP no. (9) + last name (45) + first name (30) + unknown flag + writer designation (2: `CA` composer/author, `C`, `A`, `AR`, `AD`, `TR`, …) + tax ID + IPI name (11) + PR soc/share + MR soc/share + SR soc/share + … + IPI base (13)
  - **SWT**: `SWT` + seqs + IP no. (9) + PR/MR/SR collection shares + `I2136N001`
  - **PWR**: `PWR` + seqs + publisher IP no. (9) + publisher name (45) + submitter agreement no. (14) + society-assigned agreement no. (14) + writer IP no. (9). This links a controlled writer to the original publisher.
  - **ALT**: `ALT` + seqs + alternate title (60) + title type (2, e.g. `AT`) + language (2)
  - **PER**: `PER` + seqs + last name (45) + first name (30) + IPI name/base
  - **REC**: `REC` + seqs + release date (8) + … + duration `HHMMSS` + … + ISRC (12). CWR 2.2 adds recording title, version title, display artist, record label, ISRC validity (20) and the submitter's recording identifier (14).
  - **ORN**: `ORN` + seqs + intended purpose (e.g. `LIB`) + production title (60) + CD identifier (15) + cut number (4) + library (60) + …
- CWR 3.0 record set per DMP: HDR, GRH, WRK, SPU, SPT, SWR, SWT, OWT, PWR, OPU, OPT, OWR, ALT, OWK, PER, REC, ORN, XRF, ISR, WRI, GRT, TRL, MAN. CWR 3.1 overrides HDR (version `3.1000`), GRH (`GRHWRK0000103.100000000000`) and a populated MAN record. In 3.x the work header is `WRK`, not NWR/REV. CONFIRMED (code description) — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)
- Other CWR 2.x record types not seen in a source this session [MEM]: EWT (entire work title for excerpts), VER (original work title for versions), COM (component), INS/IND (instrumentation), ARI (additional related info), XRF (2.2, work cross-reference), ISW (ISWC notification), EXC (existing work in conflict), ACK, MSG. Verify against the CISAC 2.2 manual.

**How shares are expressed**
- Each SPU/SWR/OPU/OWR carries three society+share pairs: **PR** (performing), **MR** (mechanical), **SR** (synchronisation). In DMP a missing share defaults to 0. CONFIRMED — [DMP cwr_templates.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py)
- Share field encoding: 5 digits, `nnnvv` (3 integer + 2 implied decimals), so `10000` = 100.00% and `05000` = 50.00%. REPORTED: inferred from the MLC SPT example `SPT…05000 10000 … I0840Y001`, where `10000` is highlighted as the 100% mechanical claim for territory 0840. The DMP `cwrshare` filter implementation was not visible. — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- **Ownership vs collection.** CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
  - Ownership (SPU/SWR/OPU/OWR records) must be provided "for all parties on a given work, regardless of whether they are controlled or non-controlled".
  - "The total ownership shares for all writers and publishers for each right must total either 100% plus or minus 0.06% or 0%."
  - Collection: "The actual share that gets registered … is the collection/territory transaction" (SPT under SPU). SPT can hang under an original-publisher SPU (role `E`) or a sub-publisher/administrator SPU (`SE`/`AM`). "The total of collection shares cannot exceed 100% for a given right for a territory" (±0.06%).
- Unknown non-controlled parties: use the unknown flag or names such as `UNKNOWN PUBLISHER`, `UNKNOWN WRITER`, `INCONNU EDITEUR`, `INCONNU COMPOSITEUR AUTEUR`, `COPYRIGHT CONTROL`. Unknown flags on **controlled** SPU/SWR cause rejection. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- Interested-party numbers (the submitter's internal IDs) must be stable across all files. IPI name numbers are "strongly encouraged". REVs are used mainly for controlled-share changes and matched on the Submitter Work #. CONFIRMED — same
- **Publisher PR ownership-share ceiling of 50%** (the convention that writers keep at least half of the performing right, so publisher PR ownership ≤ 50.00 while MR/SR can reach 100): **NOT FOUND** in a primary source this session [MEM]. Treat it as a configurable, society-specific rule.

**Acknowledgements (ACK)**
- MLC 1st ACK (≈2 business days): RA (accepted into processing), RJ (rejected, technical), NP (no participation: no acceptable territory), AC (accepted with changes, carries the MLC song code). 2nd ACK: AC, CO (conflict with an existing registration), RJ. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- DMP can import CWR ACK files. REPORTED — [DMP ACK import manual](https://django-music-publisher.readthedocs.io/en/latest/manual_ackimport.html); [CWR-DataApi ACK docs](https://cwr-dataapi.readthedocs.io/en/latest/cwr_standard/acknowledgement_file.html)

**UCMR-ADA and CEE**
- Whether UCMR-ADA (Romania) accepts CWR from publishers, its CISAC society code, and its declaration procedure: **NOT FOUND**. Three searches in English and Romanian found nothing on ucmr-ada.ro. — [Songtrust society DB](https://www.songtrust.com/collection-society-database/romania) (no detail retrieved)
- Romanian law (Legea 8/1996) recognises publishers as rightsholders for rights transferred to them by contract. REPORTED (search summary) — [Legea 8/1996](https://legislatie.just.ro/Public/DetaliiDocument/221527)

**Open-source CWR tooling**
- **Django-Music-Publisher (DMP)**: MIT licence; version 26.9.1 "Michaelmas" on Django 5.2; 1,513 commits, 98 stars, 61 forks; build badge passing; GitHub topics `cwr`, `cwr2`, `cwr3`. It exports CWR 2.1/2.2/3.0/3.1-draft, imports ACKs, and validates ISWC/IPI/ISNI/ISRC/EAN/DPID. The 26.x version number suggests active 2026 maintenance. CONFIRMED — [GitHub DMP](https://github.com/matijakolaric-com/django-music-publisher); [validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)
- **CWR-DataApi (WESO)**: a Python parser/model for CWR with docs on readthedocs. The record-layout page now returns 404, and a field-default diff is visible. Maintenance looks stale (REPORTED). Licence not verified (MIT [MEM]). — [cwr-dataapi docs](https://cwr-dataapi.readthedocs.io/en/latest/cwr_standard/documents.html)
- **CWR-JSON** (readme.io): a JSON rendering of CWR shares with per-right society codes. REPORTED — [cwr-json docs](https://cwr-json.readme.io/docs/interested-parties)
- **APORIA Works Registration**: a GitHub project (2016–2018) for CWR generation. REPORTED — [GitHub aporia-records](https://github.com/aporia-records/APORIA-Works-Registration)
- A "cwr-validator" project: NOT FOUND in this session.

### Inferences
- The exporter should ship with per-receiver profiles: version, recipient code, accepted TIS codes, whether OPT/OWT are allowed, unknown-name tokens, and the publisher PR cap. The MLC rules show that receivers differ, e.g. the MLC uses only mechanical shares and only US-relevant TIS codes.
- Implement validation with the MLC's tolerance: ownership per right ∈ {0} ∪ [99.94, 100.06], and collection per right per territory ≤ 100.06.
- DMP is the best reference implementation to read: MIT licence, active, covers 2.1–3.1. If the product is commercial, port its templates and validators rather than depending on it, keeping the MIT notice.

### Gaps
- The official CISAC CWR 2.2 / 3.0 / 3.1 user manuals (exact field positions, validation-rule catalogue, error codes) are members-only and not retrieved. Every field position above comes from DMP or MLC, not from CISAC.
- PRS/ICE CWR Q&A: the URL returned 404, so ICE-specific rules were not captured.
- No public list of which CEE CMOs (UCMR-ADA, ARTISJUS, ZAiKS, OSA, SOZA, ZAMP, SOKOJ, MUSICAUTOR, HDS-ZAMP, AGEDI/ADA) accept CWR was found.

---

## Q3. DDEX and other formats: what a small publisher needs; CISAC CRD; catalogue templates

### Takeaway
For a small CEE publisher, **CWR 2.2** (registration out, ACK in) and the CMOs' own **CRD / CSV / XLS distribution statements** (in) are the practical core. DDEX **MWN** is aimed mainly at North-American licensing workflows. DDEX **ERN** matters only for checking label and distributor recording metadata. **DSR** is DSP-to-licensor sales reporting, received indirectly through CMOs or hubs.

### Cited Findings
- DDEX's musical-works family (MWDR) consists of **MWN** (Musical Work Right Share Notification, current version 1.3), **MWL** (US Musical Work Licensing choreography), **LoD** (US Letters of Direction) and **BWARM** (bulk work and recording metadata). CONFIRMED — [DDEX KB](https://kb.ddex.net/implementing-each-standard/musical-work-data-and-rights-communication-(mwdr)/musical-work-right-share-notification-standard-(mwn)/mwn-explained/mwn-and-the-common-works-registration-(cwr))
- MWN "was originally designed to support a different set of use cases to CWR", in particular licensing in territories without central licensing (US/Canada). MWN 1.3 added features so it can be used "to register musical works with CMOs", and has a "richer conflict notification and resolution mechanism than is available in CWR". CONFIRMED — same
- A gap analysis cited by DDEX lists what CWR (even v3.0) lacks: licensing, Letters of Direction, UGC policies, audio for fingerprinting, lyrics, print rights, UseTypes. CONFIRMED — same
- The MLC offers a **bulk recording-metadata upload template** on request, as an alternative to REV transactions for adding recordings. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- ERN, DSR, CDM, RIN, MEAD scope [MEM, not verified this session]:
  - ERN = release delivery from labels/distributors to DSPs.
  - DSR = sales/usage reports from DSPs.
  - CDM = claim detail messages between DSPs/CMOs and rightsholders.
  - RIN = studio recording information.
  - MEAD = media enrichment (descriptive metadata).

### Inferences
- MVP: CWR 2.2 export + ACK import; ingest CMO distribution and unidentified-works lists as CSV/XLSX (layouts vary by CMO); optionally parse DDEX ERN supplied by distributors to pull ISRC/UPC/title/artist for pre-release validation. Defer MWN, CDM and DSR.

### Gaps
- **CISAC CRD** (Common Royalty Distribution) and the F-series distribution formats: NOT FOUND (members-only, not searched in depth for budget reasons).
- CMO unidentified/unclaimed-works list formats (UCMR-ADA, PRS "unclaimed works" CSV, GEMA, etc.): NOT FOUND.
- The MLC's catalogue spreadsheet (bulk work registration) template columns: NOT FOUND (available on request / via the portal).
- ERN/DSR/CDM/RIN/MEAD definitions were not verified against ddex.net this session.

---

## Q4. Split rules and conventions; typical errors causing unmatched royalties

### Takeaway
Model **ownership** (who owns what share of each right: PR/MR/SR) separately from **collection** (who collects which share in which territory, via agreements and sub-publishing). Validate both per right. Most unmatched royalties trace back to missing or unlinked identifiers (ISRC↔ISWC), wrong or missing IPIs, inconsistent splits across registrations, and duplicate or conflicting claims. The best-documented primary rule set is the MLC's.

### Cited Findings
- Ownership must be declared for every party, controlled or not. Ownership per right totals 100% (±0.06%) or 0%. Collection per right per territory ≤ 100% (±0.06%). Controlled parties cannot be "unknown". CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- Sub-publishing and administration: the collection claim (SPT) can sit under the original publisher (`E`) or under a sub-publisher/administrator (`SE`/`AM`). The MLC uses only the SPT mechanical share for its claim. CWR "currently only accommodates … registrations that cover all mechanical usage types", so partial (e.g. digital-only) claims need prior contact with the MLC. CONFIRMED — same
- PRS/ICE: ICE checks the agreements in the "Agreement Group" to the SPU publisher to determine chain of title, so sub-publishing networks must be known to ICE. REPORTED (search snippet; source URL now 404) — [PRS CWR & claims Q&A](https://www.prsformusic.com/-/media/files/prs-for-music/ice-cube-for-music-publishers/cwr-and-claims-qa)
- DMP model:
  - "The sum of relative shares in a work must be 100%."
  - Each writer can transfer part of their share to a publisher under their own agreement.
  - At least one writer must be controlled.
  - The same writer may appear twice (controlled + uncontrolled) for co-publishing.
  - Controlled writers need a role, and at least one writer must be composer (C) or composer/author (CA).
  - Arranger/adaptor/translator roles are valid only on modifications, which need at least an original composer plus the modification role.
  - Public-domain originals get share 0.
  - Some societies require a society-assigned agreement number for controlled writers.
  - CONFIRMED — [DMP work manual](https://django-music-publisher.readthedocs.io/en/latest/_sources/manual_work.rst.txt)
- Documented causes of unmatched royalties: missing or wrong ISRC, unregistered ISWC, wrong or missing IPI, incorrect ownership splits, conflicting publishing claims, publisher changes not propagated, splits corrected in one place but not everywhere, duplicate or reused ISRCs, and recordings not linked to compositions (so the MLC cannot match streams to works). REPORTED (industry blogs and vendors; the strongest primary source is the UK IPO report) — [UK Gov music streaming metadata report](https://www.gov.uk/government/publications/music-streaming-metadata-report-and-project-update/executive-summary-music-streaming-metadata-report); [Water & Music](https://www.waterandmusic.com/understanding-music-rights-data-the-challenges-of-delivering-timely-royalty-payments-to-artists/); [Hypebot on duplicate data](https://www.hypebot.com/hypebot/2025/07/why-duplicate-data-is-costing-musicians-and-the-music-industry-millions.html)
- MLC "CO" (conflict) ACKs reflect overlapping claims against existing registrations, which are resolved through overclaim proceedings. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- Performing-right convention (writer share ≥ 50% of PR, publisher ≤ 50%), e.g. a single-writer work with PR 50/50 and MR 0/100 writer/publisher: **NOT FOUND** in a primary source [MEM]. It varies by society (e.g. some continental CMOs use 2/3–1/3 or 8/12–4/12 PR splits [MEM]).

### Inferences
- Validator rules to implement:
  1. For each right ∈ {PR, MR, SR}: Σ ownership(all writers + publishers) ∈ {0} ∪ [99.94, 100.06].
  2. For each right and each TIS territory: Σ collection ≤ 100.06.
  3. Every controlled publisher has an agreement linking it to at least one controlled writer (the PWR equivalent).
  4. No controlled party has an "unknown" name or a missing IPI (WARNING for IPI if the receiver allows it).
  5. Publisher PR ownership ≤ a configurable society cap (default 50%) — WARNING.
  6. Modification works need an original-work reference plus an arranger/adaptor/translator role.
  7. Each work's recordings carry an ISRC. Each ISRC links to exactly one work (or to a medley set).
  8. The same writer has the same IPI name number across all works. Flag name/IPI mismatches.
- Typical errors to detect pre-release: splits summing to 99.99 because of thirds (33.33×3), so allow the ±0.06 tolerance and suggest 33.34; the writer listed under a stage name without an IPI; the publisher name not matching its IPI record; an ISRC missing on the work's REC.

### Gaps
- A primary CISAC/society document on standard PR/MR writer–publisher split conventions per CEE country (UCMR-ADA's statute split, e.g. whether the publisher share is capped at 1/3 or 50%) was NOT FOUND.
- A quantitative breakdown of causes of unmatched royalties from a primary CMO source was NOT FOUND.

---

## Q5. Public lookup sources for enrichment and validation

### Takeaway
For commercial enrichment, the safest sources are **MusicBrainz core data** (CC0; API limited to ~1 req/s per IP, so prefer self-hosting or the data dumps for volume), the **CISAC ISWC open-data files** (licence, attribution required), and **Wikidata** (CC0). The **MLC Public Search API** (OAuth; ISRC→song code→writers/publishers/shares) needs enrolment. Spotify and Apple are workable for ISRC→track lookups, but their terms are restrictive and Spotify's development mode was tightened in 2026. Discogs, Deezer, Genius and Musixmatch are secondary, with unverified or restrictive terms.

### Cited Findings

**MusicBrainz** (works, ISWC, ISRC, recordings)
- Rate limit: ~**1 request/second average per source IP**. If you exceed it, **all** requests from that IP get 503 until the rate falls (at 4 req/s, 100% are declined). Global limit ~300 req/s. A meaningful User-Agent is required, formatted `AppName/version ( contact-url-or-email )`; generic UAs ("Java", "Python-urllib", blank) are throttled. No cron bursts or polling. "May change at any time." CONFIRMED — [MusicBrainz rate limiting](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)
- Licence: **core data CC0**; supplementary data CC BY-NC-SA 3.0; Live Data Feed replication packets CC BY-NC-SA 3.0 (non-commercial). MetaBrainz may license data commercially. Which entities are "core" is defined on the Database page, not this one. CONFIRMED — [MusicBrainz data licence](https://musicbrainz.org/doc/About/Data_License)
- Endpoints [MEM, standard WS/2]:
  - `https://musicbrainz.org/ws/2/isrc/{ISRC}?inc=work-rels&fmt=json`
  - `/ws/2/iswc/{ISWC}`
  - `/ws/2/work?query=...`
  - `/ws/2/recording/{mbid}?inc=isrcs+work-rels`

**ISWC Network / CISAC**
- **ISWC open data**: two downloadable files, (1) Preferred ISWCs and (2) Preferred ISWCs with archived/merged history. Licence is non-exclusive, non-transferable and limited, to identify preferred and archived/merged ISWCs. Derivative datasets are allowed with the attribution "based on data owned by CISAC". Redistribution is allowed only if recipients are told the terms. The licence terminates automatically on breach (return and destroy within 30 days). Provided as-is, under French law, and CISAC can change terms or discontinue at any time. Commercial use is not explicitly addressed. No API. CONFIRMED — [ISWC open data licence](https://www.iswc.org/open-data)
- **Publisher terms for "ISWC Related Services" (Sept 2025)**: publishers "cannot commercialize in any way ISWC Data, in particular the Preferred ISWC", and may not mirror the service content on non-CISAC servers. REPORTED (search snippet) — [ISWC T&C for publishers PDF](https://www.iswc.org/sites/iswc/files/files/2025-09/Terms%20%26%20Conditions%20ISWC%20Related%20service%20by%20publishers.pdf)
- **ISWC IPI Context Search**: an API launched **1 Dec 2025** to help publishers identify creator IPI numbers. It complements SUISA's IPI "Pocket Edition". Pricing and access details are at iswc.org/creators-publishers (not retrieved). CONFIRMED — [CISAC press release](https://www.cisac.org/Newsroom/news-releases/cisac-launches-new-iswc-ipi-context-search-help-music-publishers-solve)
- The iswcnet.cisac.org public search UI: terms, API and rate limits NOT FOUND.

**The MLC**
- **Public Search API**: OpenAPI 3.0.3 at `https://public-api.themlc.com/`. CONFIRMED — [MLC Public API doc](https://public-api.themlc.com/api/doc)
  - `POST /oauth/token` takes username/password or refreshToken and returns a JWT accessToken and refreshToken.
  - `POST /search/songcode` takes title and writers[] (first and last name, IPI) and returns iswc, mlcSongCode, writers.
  - `POST /search/recordings` takes title, artist, isrc and returns id, isrc, mlcsongCode, title, artist, labels.
  - `GET /work/id/{id}` and `POST /works` (array of mlcsongCode) return the work with primaryTitle, iswc, akas, writers (IPI, role, chainId), publishers (publisherIpiNumber, mlcPublisherNumber, roleCode, **collectionShare**, administrators, parentPublishers).
  - Rate limits are not specified.
  - Terms: [musical works database terms of use](https://themlc.com/musical-works-database-terms-use); contact bulk.data@themlc.com.
- Access is through the MLC **Data Access Hub**: Public Search API and **Bulk Data Access** subscription. The MLC says its works data "can therefore be copied and incorporated into other industry databases". REPORTED (search snippets) — [MLC bulk database feed](https://themlc.com/bulk-database-feed); [MLC blog](https://blog.themlc.com/resources/will-the-mlcs-musical-works-data-be-available-to-connect-to-industry-databases)
- A third party reports that the public API has no ISWC lookup path (you must go via ISRC or song code). This is consistent with the endpoint list above. REPORTED — [Apify actor](https://apify.com/yungstentech/mlc-works-resolver.md)

**IFPI ISRC Search** (isrcsearch.ifpi.org, built by SoundExchange)
- Public search UI. No published API, no published limits on automated queries, and its own terms of use were not retrieved. IFPI's ISRC assignment service checks against it (one credit per match). Contact isrc@ifpi.org. REPORTED — [IFPI ISRC terms](https://isrc.ifpi.org/terms-of-use); [The Music Network](https://themusicnetwork.com/news/ifpi-and-soundexchange-launch-searchable-database-for-worlds-recordings)

**Spotify Web API**
- `GET https://api.spotify.com/v1/search?q=isrc:{ISRC}&type=track` (OAuth 2.0). `isrc:` works only with type=track and `upc:` only with type=album. `limit` is now **1–10 (default 5)** and offset + limit ≤ 1000. `market` is ISO alpha-2. The page states Spotify content may not be used to train ML/AI models. Several fields are marked deprecated on the page (available_markets, label, publisher…). CONFIRMED — [Spotify search reference](https://developer.spotify.com/documentation/web-api/reference/search)
- `external_ids` (ISRC/UPC) was removed in Feb 2026 and **restored** in March 2026. CONFIRMED by search of the primary changelogs (REPORTED-level detail) — [Spotify changelog March 2026](https://developer.spotify.com/documentation/web-api/references/changes/march-2026); [Feb 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
- **Development Mode (from 11 Feb 2026, existing apps from 9 Mar 2026)**: Premium required, one Client ID per developer, at most 5 authorised users, and a reduced endpoint set (endpoint changes for existing apps were postponed). **Extended Quota Mode** apps are unaffected. Since July 2026, quotas are counted per developer account. REPORTED — [Spotify blog 6 Feb 2026](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security); [Spotify changelog July 2026](https://developer.spotify.com/documentation/web-api/references/changes/july-2026)

**Apple Music API**
- `GET https://api.music.apple.com/v1/catalog/{storefront}/songs?filter[isrc]={ISRC}` ("Get Multiple Catalog Songs by ISRC"). Requires a signed developer token (JWT, Apple Developer Program) sent as `Authorization: Bearer`. Exceeding the undisclosed per-token limit returns 429. Some ISRCs return nothing, so fall back to search. REPORTED (Apple docs titles and forum snippets) — [Apple songs API](https://developer.apple.com/documentation/applemusicapi/songs-api.md); [Apple developer tokens](https://developer.apple.com/documentation/applemusicapi/generating-developer-tokens.md); [Apple forum on rate limits](https://developer.apple.com/forums/thread/699396)

**Deezer**
- `GET https://api.deezer.com/track/isrc:{ISRC}` [MEM]. No auth for catalogue reads [MEM]. Quota: third parties claim "50 requests / 5 seconds", which conflicts with another claim of "50/minute". The official FAQ confirms a query quota exists but no figure was retrieved. Terms are not retrieved. REPORTED/conflicting — [Deezer developer FAQ](https://support.deezer.com/hc/en-gb/articles/360011538897-Deezer-FAQs-For-Developers); [Deezer guidelines](https://developers.deezer.com/guidelines)

**Discogs**
- Limits: 60 req/min authenticated, 25 req/min unauthenticated, per source IP, moving 60-second window. Header `X-Discogs-Ratelimit-Remaining`. A descriptive User-Agent is required. Auth by token, key+secret, or OAuth 1.0a. REPORTED (third-party summaries; developers page returned 403) — [apis.io Discogs](https://apis.io/rate-limits/discogs/discogs-rate-limits/); [Discogs API Terms](https://support.discogs.com/hc/en-us/articles/360009334593)
- Barcode search: `/database/search?barcode=` [MEM]. Discogs data is release-centric and has no ISWC.

**Wikidata** (CC0 [MEM])
- Properties: **P213 = ISNI**, **P1827 = ISWC**, **P1243 = ISRC**. CONFIRMED/REPORTED — [P1827](https://www.wikidata.org/wiki/Property:P1827); [P213](https://www.wikidata.org/wiki/Property:P213); [WikiProject Music](https://www.wikidata.org/wiki/Wikidata:WikiProject_Music)
- IPI name number property (possibly P1828): NOT CONFIRMED.
- SPARQL endpoint `https://query.wikidata.org/sparql` [MEM].

**ISNI**
- Public SRU 1.1 search API: `https://isni.oclc.org/sru/?query=pica.nw+%3D+"name"&operation=searchRetrieve&recordSchema=isni-b` [MEM for exact params]. The member endpoint (`isni-m.oclc.org`) needs credentials. Documented in "ISNI SRU Search API: Guidelines and Examples" (2014, v3). Terms of use NOT FOUND. REPORTED — [ISNI SRU guidelines (Lyrasis mirror)](https://wiki.duraspace.org/download/attachments/87465693/ISNI%20SRU%20search%20API%20guidelines.pdf?api=v2); [Lyrasis wiki](https://wiki.lyrasis.org/x/sTpsBQ)

**Genius / Musixmatch**
- Genius: the song schema includes `writer_artists` (songwriter credits). The API does not serve lyric text. Licence is per the Genius API terms (genius.com/static/terms). REPORTED — [apis.io Genius Songs API](https://apis.io/apis/genius/genius-songs-api/)
- Musixmatch: pricing, songwriter-credit endpoints and terms were not retrieved from official pages. NOT FOUND.

### Inferences
- Recommended enrichment order for ISRC→work: (1) the internal catalogue; (2) MLC Public API (ISRC → mlcSongCode → writers/publishers/IPIs/ISWC); (3) MusicBrainz ISRC → recording → work (ISWC), from a local mirror or dumps (CC0 core); (4) CISAC preferred-ISWC file to resolve merged or archived ISWCs; (5) Spotify or Apple only to confirm the ISRC↔title/artist/UPC of a release.
- Do not store or redistribute Spotify/Apple metadata beyond caching for validation. Check each provider's developer terms before productising; they were not fully read in this session.
- The CISAC publisher terms ("cannot commercialize … ISWC Data") suggest ISWC data obtained through CISAC services should be used only internally to validate the publisher's own catalogue, not resold or exposed as a lookup feature to third parties. This needs legal review.
- Throttling defaults: MusicBrainz 1 req/s per IP with jitter; Discogs ≤ 1 req/s; Deezer ≤ 10 req/s; Apple/Spotify exponential backoff on 429 honouring `Retry-After` [MEM].

### Gaps
- The terms and rate limits for iswcnet.cisac.org, IFPI ISRC Search, Deezer, Musixmatch and Genius were not retrieved from primary pages.
- The Spotify Developer Terms (commercial use, storage, attribution) and the Apple Music API licence were not read in full.
- The MLC Public API's eligibility and enrolment cost were not retrieved.
- Pricing and access for the ISWC IPI Context Search API were not retrieved.

---

## Q6. Name handling: Romanian/CEE diacritics, transliteration, stage vs legal names, IPI name variants

### Takeaway
Unicode normalisation (NFC/NFD) does **not** unify Romanian comma-below ș/ț with legacy cedilla ş/ţ. Map them explicitly. Store names in full Unicode for display and CWR non-Latin records, and match on a separate folded key (cedilla→comma mapping, NFKD, strip marks, uppercase). Model IPI name numbers per name (legal name, pseudonym, variants) under one party/IPI base, because one person legitimately has several IPI name numbers.

### Cited Findings
- U+0219 ș (comma below) and U+015F ş (cedilla) are distinct characters: they decompose canonically to combining comma below and combining cedilla respectively. Much legacy Romanian data uses U+015F because Windows-1250 and Mac Romanian code pages lacked the comma forms. Search and sort treat the two as unrelated. CONFIRMED — [Unicode mailing list 2002](https://unicode.org/mail-arch/unicode-ml/y2002-m02/0426.html); [Wikipedia Ș](https://en.wikipedia.org/wiki/%C8%98); [Kaplan blog](https://archives.miloush.net/michkap/archive/2007/01/26/1535060.html)
- Correct Romanian letters: U+0218/U+0219 (Ș/ș) and U+021A/U+021B (Ț/ț), in Latin Extended-B "Additions for Romanian". Legacy forms: U+015E/U+015F (Ş/ş) and U+0162/U+0163 (Ţ/ţ). CONFIRMED — [Wikipedia Ș](https://en.wikipedia.org/wiki/%C8%98); [elon.io](https://elon.io/grammar/romanian/spelling/s-t-comma)
- One entity can have several IPI name numbers, one per name form. Example: Prince has 3 (legal variants and the stage name). CONFIRMED — [Wikipedia IPI](https://en.wikipedia.org/wiki/Interested_Parties_Information)
- For CWR, the publisher name in HDR must match the name registered against the IPI name number. CWR accepts non-Latin records (NPN/NAT/NWN) alongside the Latin ones. CONFIRMED — [MLC CWR guide](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf)
- DMP validates titles and names with character-class regexes applied to **uppercased** input (`RE_TITLE`, `RE_NAME`), because CWR 2.x fixed-width fields are restricted to an uppercase ASCII-like set. CONFIRMED (code description) — [DMP validators.py](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/validators.py)

### Inferences
- Match-key pipeline:
  1. Map cedilla forms to comma forms (Ş→Ș, ş→ș, Ţ→Ț, ţ→ț). Also map ã→ă: legacy text sometimes uses tilde-a for ă [MEM].
  2. NFKD.
  3. Strip combining marks (Mn), so that ă→a, â→a, î→i, ș→s, ț→t.
  4. Uppercase, collapse whitespace, strip punctuation.
  5. Optionally tokenise and sort tokens, to handle "LASTNAME FIRSTNAME" vs "Firstname Lastname".
  - Use this key for fuzzy matching against CMO unidentified lists, which are typically uppercase ASCII. Keep the original Unicode for display and output.
- CWR 2.x output: transliterate to the CWR character set (uppercase, diacritics stripped) in SWR/SPU/title fields, and optionally emit the diacritic form in the non-Latin records where the receiver supports them.
- Party model: `party` (IPI base, legal name, type: natural or legal) → `party_name` (one row per IPI name number with name_type, e.g. legal/patronymic or pseudonym/stage name [MEM: CISAC name types PA = patronym, PP = pseudonym, HR = holding, DF = different spelling, MO = modification, ST = standardised]) → `alias` (non-IPI variants seen in CMO lists, with source and confidence).
- Other CEE characters needing care: Polish ł does not decompose under NFKD, so map it explicitly ł→l (Ł→L); Czech/Slovak ř, ě, ů decompose normally; Hungarian ő/ű decompose to o/u; Serbian/Bulgarian/Macedonian/Ukrainian Cyrillic needs transliteration (e.g. ISO 9 or national standards) [MEM]. Store both Cyrillic and Latin forms.

### Gaps
- A CISAC or CMO-published best-practice document on name normalisation and transliteration for CWR/IPI matching was NOT FOUND.
- The official CWR allowed-character table (which characters are legal in 2.1/2.2 fields) was not retrieved (CISAC members-only). DMP's regex is the proxy.
- The IPI name-type code list (PA/PP/DF/MO/ST/HR) was not verified this session.

---

## Q7. Recommended minimal internal data model (works, recordings, parties, shares, agreements)

### Takeaway
A normalised model that mirrors CWR's split between **ownership** (SPU/SWR/OPU/OWR) and **collection per territory** (SPT/SWT), plus agreements (PWR / society agreement numbers), lets one dataset drive both the pre-release validator and the CWR or claim-file exporter. The model below is an inference that synthesises the confirmed rules above.

### Cited Findings
- Required concepts from the confirmed sources:
  - ownership for all parties per right PR/MR/SR, with controlled vs non-controlled ([MLC](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf))
  - collection per right per TIS territory, under original-publisher / sub-publisher / administrator roles E/SE/AM ([MLC](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf))
  - stable submitter interested-party numbers ([MLC](https://themlc.com/hubfs/CWR%20User%20Guide_May%202024_FINAL.pdf))
  - society-assigned agreement numbers, writer roles, the modification/original-work link, and alternate titles with type codes ([DMP work manual](https://django-music-publisher.readthedocs.io/en/latest/_sources/manual_work.rst.txt); [DMP templates](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py))
  - REC with ISRC, display artist, label, duration and release date ([DMP templates](https://raw.githubusercontent.com/matijakolaric-com/django-music-publisher/master/music_publisher/cwr_templates.py))
  - MLC song code and ISWC as external IDs ([MLC API](https://public-api.themlc.com/api/doc))

### Inferences
Proposed minimal schema (PostgreSQL-style; `pk` = surrogate key):
- **party**(pk, kind ∈ {natural, legal}, ipi_base NULL `^I-\d{9}-\d$`, isni NULL, legal_name, country_iso2, pro_society_tis/cisac_code, mr_society_code, sr_society_code, internal_ip_number UNIQUE (stable 9-char CWR IP#), is_controlled_default)
- **party_name**(pk, party_fk, name_last, name_first, ipi_name_number CHAR(11) NULL UNIQUE, name_type, is_primary, script, display_form, match_key)
- **work**(pk, submitter_work_no UNIQUE (≤14 chars), title, title_match_key, iswc CHAR(11) NULL, language_iso639_1, version_type ∈ {ORI, MOD}, original_work_fk NULL, duration, copyright_date, mlc_song_code NULL, status)
- **work_title_alt**(work_fk, title, title_type (CWR ALT code, e.g. AT/TE/FT), language)
- **work_writer**(pk, work_fk, party_name_fk NULL (NULL = unknown), role ∈ {CA, C, A, AR, AD, TR, SA, SR …}, controlled BOOL, pr_own, mr_own, sr_own NUMERIC(5,2), society_agreement_no NULL)
- **work_publisher**(pk, work_fk, party_name_fk, role ∈ {E, AM, SE, PA …}, controlled BOOL, chain_seq, parent_publisher_fk NULL (for SE/AM chains), pr_own, mr_own, sr_own NUMERIC(5,2))
- **writer_publisher_link** (PWR)(work_writer_fk, work_publisher_fk, agreement_fk)
- **collection_share**(pk, work_publisher_fk OR work_writer_fk, right ∈ {PR, MR, SR}, territory_tis CHAR(4), include BOOL, share NUMERIC(5,2), valid_from, valid_to)
- **agreement**(pk, type (e.g. OS original-specific, OG original-general, PS/PG sub-publishing [MEM]), assignor_party_fk, acquirer_party_fk, territories (TIS list), retention_end, post_term_collection_end, society_agreement_numbers JSON, pr/mr/sr shares assigned)
- **recording**(pk, isrc CHAR(12) UNIQUE NULL, title, version_title, display_artist, label, duration, release_date, upc_gtin13 NULL, source)
- **recording_work**(recording_fk, work_fk, medley_fraction NULL)
- **performer**(recording_fk or work_fk, party_name_fk)
- **external_id**(entity_type, entity_fk, scheme ∈ {ISWC, MLC_SONG_CODE, MBID, CMO_WORK_ID:<society>, SPOTIFY_ID, APPLE_ID, DEEZER_ID}, value, source, fetched_at, licence)
- **registration**(work_fk, receiver_society, cwr_version, file_name, transaction_seq, sent_at, ack_status ∈ {RA, RJ, AC, CO, NP}, society_work_id, messages)
- **territory**(tis_code CHAR(4) PK, iso_alpha2 NULL, iso_numeric NULL, name, is_group) + **territory_member**(group_tis, member_tis)
- **validation_result**(entity, rule_code, severity, message, run_id)

Key validator rules from the above:
1. Identifier checksums: ISWC, IPI base, IPI name, ISNI, GTIN.
2. ISRC syntax + IFPI prefix whitelist.
3. Ownership per right sums to 0 or 100 ± 0.06.
4. Collection per right per territory ≤ 100 ± 0.06.
5. Each controlled publisher is linked to a controlled writer.
6. Controlled parties have a known name and an IPI.
7. MOD works have an original work and a modification role.
8. Every recording has an ISRC linked to the work.
9. Name/IPI consistency across works.
10. Receiver-profile rules: accepted TIS codes, publisher PR cap, CWR version.

### Gaps
- The CISAC agreement-type code list (CWR AGR record: OS, OG, PS, PG) and the full writer-designation and title-type code tables were not verified this session; take them from the CISAC CWR lookup tables (members portal) or from DMP's source.
