# Music-works entity matching (CMO usage rows → publisher catalog): techniques, architecture, security/GDPR — research notes as of 2026-12-12

Labelling convention used throughout:
- **CONFIRMED** = read on a primary source (vendor docs, PyPI, paper abstract, official standard) during this session.
- **REPORTED** = from a secondary source, a search-result summary, or a vendor's self-description; not verified against the primary source.
- **NOT FOUND** = searched, no reliable source found.
- **[MEMORY]** = recalled from training knowledge (cutoff mid-2026), not re-verified in this session. The report writer should treat these as unverified.

---

## Q1. PDF table extraction at scale (pdfplumber vs PyMuPDF find_tables vs Camelot vs tabula-py vs pdftotext -layout vs Docling/unstructured; speed, accuracy, licences)

### Takeaway
No single tool wins on every axis. For CMO "unidentified works" PDFs (long, machine-generated, mostly born-digital tables with repeated headers), the practical choice is **pdfplumber (MIT)** as the default, with the table settings tuned per CMO layout and pages processed in a streaming/parallel way. Add **Camelot lattice (MIT)** for ruled tables when accuracy matters, and use **tablers (MIT, Rust)** when raw speed on ruled tables matters. **PyMuPDF is the fastest general extractor but is AGPL-3.0 / commercial dual-licensed**, which matters for a closed-source SaaS. ML converters (Docling, unstructured) are too slow for files with several hundred thousand rows and are overkill for born-digital tables.

### Cited Findings
- CONFIRMED — Camelot's comparison page (tools verified 2026-05-21/25) benchmarks ruled tables on the ICDAR-2013 set (67 born-digital PDFs):

  | Configuration | F1 | Row accuracy | Column accuracy | Time |
  | --- | --- | --- | --- | --- |
  | Camelot lattice, combined engine | 0.778 | 0.762 | 0.829 | 101 s |
  | Camelot lattice, vector engine | 0.766 | — | — | 13 s |
  | tablers 0.7.3 | 0.750 | 0.657 | 0.741 | 1.5 s |

  tablers is ~67× faster than Camelot combined, but it **does not support borderless tables**. The page gives **no numbers for unruled tables**. It describes Tabula's stream auto-detection as generally stronger than Camelot stream, with Camelot's network/hybrid flavours closing much of that gap. It calls PyMuPDF's table strategy "geometry-only". — [Camelot: How it compares](https://camelot-py.readthedocs.io/en/latest/user/comparison.html)
- CONFIRMED — Licences, per the same page: MIT for Camelot, Tabula, pdfplumber, gmft and tablers; Apache-2.0 for unstructured; **AGPL or commercial for PyMuPDF**. Versions it lists: tabula-py 2.10 / tabula-java 1.0.5, pdfplumber 0.11.5, PyMuPDF 1.24.x (`find_tables` added in 1.23), unstructured 0.16.x. — [Camelot comparison](https://camelot-py.readthedocs.io/en/latest/user/comparison.html)
- CONFIRMED — pdfplumber latest is **0.11.11 (released 2026-11-21)**, MIT. Its table strategies are `lines`, `lines_strict`, `text` (infers column boundaries from word alignment, which suits unruled tables) and `explicit` (you pass the column x-coordinates yourself, which is ideal when one CMO always uses the same layout). — [PyPI pdfplumber](https://pypi.org/project/pdfplumber/)
- CONFIRMED — PyMuPDF latest is **2.2 (released 2026-11-25)**, dual-licensed **GNU AGPL v3 or Artifex commercial**. PyPI says proprietary applications need a commercial licence. — [PyPI PyMuPDF](https://pypi.org/project/PyMuPDF/); [PyMuPDF About/Features](https://pymupdf.readthedocs.io/en/latest/about.html)
- CONFIRMED (vendor benchmark) — PyMuPDF's own benchmark on 8 PDFs / 7,031 pages: text extraction PyMuPDF 8.01 s vs PDFMiner 227.27 s. PDFMiner is the engine under pdfplumber, so expect pdfplumber to be one to two orders of magnitude slower than PyMuPDF on raw text. — [PyMuPDF About](https://pymupdf.readthedocs.io/en/latest/about.html)
- REPORTED — Third-party numbers (small samples, mixed quality):
  - 100-page financial PDF: pdfplumber 2.3 s, PyMuPDF 0.8 s, Tabula 4.1 s (including JVM start-up).
  - Average parse: PyMuPDF 34 ms vs pdfplumber 244 ms.
  - Table detection on 143 tables: PyMuPDF `find_tables` 93% vs Camelot 87% vs pdfplumber 79%, ~0.12 s/page. This write-up is promotional for PyMuPDF.
  - Row correctness in one test: pdfplumber 51.1%, Camelot lattice 0%, Camelot stream 88.9%, PyMuPDF 82.2%.

  — summarised via search of [dev.to benchmark](https://dev.to/vtempest/pdf-gec), [pdfplumber vs PyMuPDF](https://pdf.oxide.fyi/go/docs/comparison/pdfplumber-vs-pymupdf), [Medium/PyMuPDF](https://medium.com/@pymupdf/extracting-tables-from-pdfs-with-pymupdf-dafb1f7605af), [parser-bench](https://seanlikesdata.github.io/parser-bench/results/dashboard.html)
- REPORTED — Docling: about 2.45 pages/s on Apple M3 Max and 1.57 pages/s on Intel Xeon (225-page test), and 2–6 s per table for TableFormer. These come from a third-party (AlphaXiv) summary, not the paper. The Docling paper (arXiv 2501.17887) has a speed comparison against Unstructured, Marker and MinerU on 4,008 pages / 1,842 tables, but the exact throughput was not retrieved. — [Docling paper](https://arxiv.org/html/2501.17887v1); [AlphaXiv overview](https://alphaxiv.org/overview/2408.09869v5)
- [MEMORY] `pdftotext -layout` (Poppler) is a C++ CLI, very fast, and GPL-licensed. Calling it as a separate subprocess generally does not impose the GPL on your code (check with counsel). Its output is fixed-width text that you then slice by column x-positions. This works well for machine-generated reports with stable column positions.
- [MEMORY] Docling is MIT-licensed (IBM). It uses layout and TableFormer ML models, needs CPU/GPU time, and is aimed at heterogeneous documents.

### Inferences
- **Recommended extraction design.** Use a per-CMO "layout profile":
  - Detect the header row once and record each column's x-ranges.
  - For each page, extract words with coordinates (pdfplumber `extract_words`, or PyMuPDF `get_text("words")` if the AGPL is acceptable) and assign each word to a column by x-position (`explicit` strategy). This copes with unruled tables and wrapped cells; join a wrapped cell when a line has an empty key column (for example, no plays/duration value) and continues the previous row.
  - Drop repeated header rows by matching the header text signature.
  - Process pages in a `multiprocessing` pool and stream results to Parquet/DuckDB. Never hold all rows in memory.
  - Keep page number and row y-coordinate on every row as provenance, for evidence and audit.
- **Hackathon path.** pdfplumber with `vertical_strategy="text"` or `explicit` on a sample, plus an Excel/CSV fallback (many CMOs can also deliver CSV/XLSX; ask for it). Treat PDF parsing as the riskiest step and timebox it.
- **Licence risk.** If the product may be closed-source SaaS, avoid importing PyMuPDF, or budget for an Artifex licence. Use it in throwaway tooling only.
- **Scanned PDFs (no text layer).** Only then is OCR (Tesseract/Docling) needed. Check each page for a text layer first.

### Gaps
- NOT FOUND: an independent head-to-head benchmark on **long multi-page unruled tables with wrapped cells and repeated headers** (the CMO case). The team must benchmark on 3–5 real CMO PDFs: rows/s and row-level accuracy against a hand-checked sample of 200 rows.
- NOT FOUND: a primary-source Docling throughput figure for 2026 versions.

---

## Q2. Record-linkage fundamentals and tools (Fellegi-Sunter, Splink/DuckDB, TF adjustment, dedupe, recordlinkage, Zingg; when simple weighted rules win)

### Takeaway
Fellegi-Sunter (FS) scoring gives exactly what this product needs:
- **per-field evidence** (each field contributes a match weight, a log-likelihood ratio);
- **term-frequency (TF) adjustment** (agreeing on a common name like "Popescu" counts for less than agreeing on a rare one);
- a **match probability**.

Splink 5.0 (MIT, DuckDB backend) implements all of this. For a one-sided "usage row → catalog work" link with a small catalog, a hand-built FS-style scorer is fastest to ship: per-field similarity levels → log-weights with TF adjustment → logistic calibration on reviewer labels. Treat Splink as the v2 option once there are labels to validate its EM estimates. dedupe (active learning) looks slow-moving; Zingg needs Spark.

### Cited Findings
- CONFIRMED — **Splink 5.0.0, released 2026-09-28**, MIT. Default backend is DuckDB; Spark and PostgreSQL are optional (`sqlite` listed as an extra). Splink claims it links ~1M records on a laptop in about a minute, scales to 100M+ records on DuckDB/Spark, needs no training data (unsupervised EM), and supports TF adjustments and interactive diagnostic charts. — [PyPI splink](https://pypi.org/project/splink/)
- CONFIRMED — How Splink TF adjustments work:
  - Agreeing on a common value is less informative. The adjusted weight is inversely proportional to the value's term frequency.
  - TF is **off by default**. Enable it per level (`tf_adjustment_column`) or per comparison (`.configure(term_frequency_adjustments=True)`), usually on exact-match levels.
  - `tf_adjustment_weight` scales the effect (for example 0.5 on fuzzy levels).
  - `tf_minimum_u_value` (example 0.001) caps the boost from very rare values such as typos.
  - On fuzzy matches Splink uses the larger of the two term frequencies.
  - Advice: **do not stack TF on name parts**. Use a full-name level with TF, then fall back to surname or first-name levels.
  - Example: first-name agreement is about +6 by default; rare "Portia" is boosted and common "Jack" reduced.

  — [Splink TF topic guide](https://moj-analytical-services.github.io/splink/topic_guides/comparisons/term-frequency.html)
- REPORTED (search snippet of Splink's performance guide) — Runtime is driven mainly by the number of comparisons blocking produces, not by record count. Starting advice is fewer than ~10M comparisons, then scale to hundreds of millions on DuckDB on a laptop. `estimate_without_term_frequencies=True` speeds up training. — [Splink: drivers of performance](https://moj-analytical-services.github.io/splink/topic_guides/performance/drivers_of_performance.html); [Robin Linacre: fast deduplication](https://robinl.github.io/fast_deduplication/)
- CONFIRMED — **dedupe 3.0.3, released 2024-08-15**, MIT. It "takes in human training data and comes up with the best rules for your dataset" (active-learning labelling). There has been no release in the ~16 months since, which suggests low activity (inference from the release date). — [PyPI dedupe](https://pypi.org/project/dedupe/)
- REPORTED — Zingg is an ML entity-resolution tool on Apache Spark (its Python package wraps Spark) with active learning. The Python Record Linkage Toolkit (`recordlinkage`) offers indexing, comparison and classifiers, without active learning. — [data-matching-software list](https://awesome.ecosyste.ms/projects/github.com%2FJ535D165%2Fdata-matching-software)
- CONFIRMED (industry rules) — GEMA's ICE matching policy has three outcomes: **no match / possible match / confirmed match**.
  - Author information must match **by IPI, or by last name plus first initial**.
  - **A match on alternative titles can only ever produce a "Possible Match"**, never a confirmed one.
  - Intended use and genre raise the likelihood but are not required.

  — [GEMA data policy ICE (PDF)](https://www.gema.de/documents/d/guest/data-policy-ice-en-pdf)
- CONFIRMED (industry rules) — PRS for Music (ICE Cube) says matching should rely on IPI numbers wherever possible and fall back to names only when no IPI is available. — [PRS: Matching and merging in Cube Q&A](https://www.prsformusic.com/-/media/files/prs-for-music/ice-cube-for-music-publishers/matching-and-merging-in-cube--19-september-qa)
- [MEMORY] Fellegi & Sunter, "A Theory for Record Linkage", JASA 64 (1969). Each field gets m = P(agree | match) and u = P(agree | non-match), with weight log2(m/u) when the field agrees and log2((1−m)/(1−u)) when it disagrees. Weights add up (assuming the fields are independent of each other), and two thresholds split pairs into link / possible link / non-link. Robin Linacre's interactive FS explainer is on robinlinacre.com.

### Inferences
- **The problem is asymmetric.** One side is a small, clean-ish catalog (up to tens of thousands of works); the other is huge and noisy. Each usage row needs a ranked top-k of catalog works, not clustering. This is "linking" in Splink terms and "retrieval + re-ranking" in IR terms.
- **MVP scorer (hand-built FS-style).** For each candidate pair, compute discrete levels per field and add log-weights:
  - title: exact-normalised / ≥95 / ≥85 / ≥70 / else
  - writer overlap: IPI exact if present / full-name exact with TF / surname + initial / fuzzy surname / none
  - performer: as corroboration only (see the hard rule below)
  - duration: within ±5 s / ±15 s / ±30 s / mismatch / missing

  Seed the weights by hand (guesses about like FS m/u values), compute u-values for TF from catalog and usage frequencies, and **record each level's contribution as the evidence shown to the reviewer**.
- **Hard rules (encode as gates, not weights).** This mirrors GEMA:
  - (a) Performer-only agreement can never produce a candidate above "reject". Require title or writer evidence.
  - (b) Alternative-title-only matches are capped at "possible / review".
  - (c) Missing title means writer + performer + duration can at most produce "review" with low confidence.
- **Splink later.** Once there are a few hundred reviewer-labelled pairs, fit Splink on DuckDB and compare its PR curve against the hand-built scorer. Splink's built-in waterfall charts give per-field evidence for free.
- **When simple rules win.** When identifiers (ISWC/IPI/ISRC) are present, take deterministic exact joins first (high precision). When the catalog is small enough to brute-force within blocks. When labels are too few to validate EM. Use deterministic passes first, probabilistic scoring on the remainder.

### Gaps
- NOT FOUND: published accuracy numbers for Splink (or any FS tool) on music work metadata.
- NOT FOUND: current release and maintenance status of `recordlinkage` (not fetched).

---

## Q3. Candidate generation at scale (blocking, sorted neighbourhood, TF-IDF + sparse_dot_topn, FTS5 / pg_trgm, embeddings + ANN; rapidfuzz cdist; what is realistic for 500k × 20k on a laptop)

### Takeaway
500k × 20k = 10^10 raw pairs. A naive Python double loop is infeasible; even optimised C++ all-pairs is wasteful. Two steps fix it:
1. **Collapse duplicate usage rows first.** The same (title, authors, performer) repeats across stations and months, so the unique keys are typically far fewer than the rows.
2. **Use 2–3 cheap, high-recall candidate generators and union their top-k:**
   - char-3-gram TF-IDF over normalised titles with sparse top-n cosine (`sparse_dot_topn`);
   - an inverted index on writer surname tokens (normalised; that is, exact-token blocking);
   - optionally SQLite FTS5 trigram, or embeddings, for typo-heavy cases.

   Then score only those candidates with rapidfuzz `cdist` or per-pair scorers. Expect minutes, not hours, on a laptop.

### Cited Findings
- CONFIRMED — sparse_dot_topn: on an Apple M2 Pro, multiplying two 20k × 193k TF-IDF matrices while keeping the top-10 per row is up to 6× faster than the alternative using 8 cores. The 1.x rewrite uses a heap that keeps only n+1 values per row. The latest version seen was 1.1.5 (2024-10-18; possibly stale). — [PyPI sparse-dot-topn](https://pypi.org/project/sparse-dot-topn/); [Medium: yet even faster string comparison](https://medium.com/wbaa/yet-even-faster-string-comparison-d0fb2c7ae7a4); [Safety DB](https://data.safetycli.com/packages/pypi/sparse-dot-topn/)
- CONFIRMED — rapidfuzz **3.14.7 (released 2026-12-01)**, MIT. `process.cdist` with `workers=-1` uses all cores; parallelism works only for scorers using the RapidFuzz C-API, which release the GIL. Calling scorers through `cdist` is "a lot faster" than calling them directly from Python. A SIMD path for short strings (ratio / QRatio / Levenshtein / Indel / LCSseq / OSA) was added in 2.11.0. — [PyPI rapidfuzz](https://pypi.org/project/rapidfuzz/); [rapidfuzz process docs](https://rapidfuzz.github.io/RapidFuzz/Usage/process.html); [changelog](https://rapidfuzz.github.io/RapidFuzz/changelog_link.html)
- NOT FOUND — published `cdist` throughput numbers in comparisons/second. The README chart could not be read.
- CONFIRMED — SQLite FTS5 tokenizers:
  - The `trigram` tokenizer indexes every 3-character sequence, supports substring `MATCH` and indexed `LIKE`/`GLOB`, and has options `case_sensitive` and `remove_diacritics` (`remove_diacritics=1` makes "á" match "a"; indexed LIKE/GLOB is lost with that option). Substrings under 3 characters match nothing.
  - `unicode61 remove_diacritics=2` removes diacritics from all Latin characters; the default 1 has a known bug.
  - `bm25()` ranking is built in; lower is better.

  — [SQLite FTS5](https://www.sqlite.org/fts5.html)
- REPORTED — Embedding models for Romanian:
  - Guțu & Popescu (Applied Sciences 2025) found multilingual-e5-large strongest for monolingual Romanian retrieval (Qwen3-Embedding-4B best overall balance).
  - In the MELO occupation entity-linking benchmark, mE5 scored slightly above BGE-M3 in the visible tables.
  - No head-to-head on Romanian person/title names was found.

  — [MDPI Applied Sciences 15/22/12219](https://www.mdpi.com/2076-3417/15/22/12219); [MELO benchmark](https://arxiv.org/pdf/2410.08319)
- [MEMORY] Postgres `pg_trgm`: `similarity()` and the `%` operator (default threshold 0.3), with GIN/GiST trigram indexes for fast fuzzy lookup; `unaccent` extension for diacritics.
- [MEMORY] ANN libraries: FAISS (MIT), hnswlib (Apache-2.0), sqlite-vec (Apache-2.0/MIT; brute-force vector search inside SQLite), pgvector (PostgreSQL licence; HNSW and IVFFlat). For 20k catalog titles, exact brute-force cosine in numpy is already instant: a 20k × 768 float32 matrix is about 61 MB.
- [MEMORY] Sorted neighbourhood (Hernández & Stolfo 1995): sort by a key (for example normalised title) and compare within a sliding window. It is cheap but misses errors in the key's first characters. Use it only as an extra generator.

### Inferences
- **Realistic laptop budget.** The figures below are the author's arithmetic plus a [MEMORY] throughput assumption, not measured.
  - Suppose 500k rows collapse to ~100–200k unique (title, writers) keys.
  - Char-3-gram TF-IDF of 200k usage titles against 20k catalog titles (plus alternative titles), top-20 each, with sparse_dot_topn: seconds to low minutes.
  - Surname-token blocking via a dict/inverted index in Python or DuckDB: seconds.
  - Union of candidates: ≤ ~30–50 per row, so ≤ 10M pairs.
  - rapidfuzz scorers on ≤10M short-string pairs: low minutes on a multi-core laptop, assuming the C-level speed of rapidfuzz on short strings.
- **DuckDB as the join engine.** Store normalised rows and catalog in DuckDB/Parquet. Generate candidates with SQL joins on token tables (`unnest(string_split(...))`). This is also Splink's backend, which makes the later migration trivial.
- **Recall check.** Measure blocking recall on the gold set: the share of true matches that appear in the candidate union. Target ≥ 98–99%; candidate generation caps final recall.
- **Rows with no title.** Generate candidates from writer-surname blocking plus duration ±N s, ranked by writer evidence. Always send these to review; never auto-accept.
- **Embeddings are optional.** For MVP they add little beyond char n-grams on short Latin-script strings. Consider them in v2 for semantic/alias titles and transliteration, and test mE5 vs BGE-M3 on the gold set.

### Gaps
- NOT FOUND: hard numbers for rapidfuzz `cdist` pairs/second and for sparse_dot_topn at 200k × 20k on a laptop. The team should benchmark both on day 1; it takes about 30 minutes.

---

## Q4. String similarity for titles and person names; glued names; version/feat. parsing; duration tolerance; published music-metadata matching evidence

### Takeaway
Use different comparators for different fields:
- **Titles:** after normalisation, `token_set_ratio` / `token_sort_ratio` plus `ratio` on the normalised string; strip version tags into a separate field.
- **Person names:** split into tokens, compare surnames with Jaro-Winkler / Damerau-Levenshtein, and aggregate token-wise with a Monge-Elkan-style best-match average. Handle name order and initials explicitly. Prefer IPI whenever present (industry practice at GEMA and PRS).

Music-industry evidence on matching *algorithms* is thin and mostly vendor self-description. The rule-level evidence (IPI first; surname + first initial; alt-title → only "possible") is the most actionable.

### Cited Findings
- CONFIRMED — rapidfuzz `fuzz` scorers: `ratio`, `partial_ratio`, `token_sort_ratio`, `token_set_ratio`, `WRatio`, `QRatio`. The `distance` module includes metrics such as `jaro_winkler` and `hamming`. — [PyPI rapidfuzz](https://pypi.org/project/rapidfuzz/)
- [MEMORY] `rapidfuzz.distance` also includes `DamerauLevenshtein`, `OSA`, `Levenshtein`, `Indel`, `LCSseq`, `Jaro`, `JaroWinkler`, `Prefix`/`Postfix`. Verify in the current docs.
- CONFIRMED — GEMA ICE: authors match by **IPI or last name plus first initial**; matching via alternative titles gives at most "Possible Match". — [GEMA data policy](https://www.gema.de/documents/d/guest/data-policy-ice-en-pdf)
- CONFIRMED — CISAC launched the **"ISWC IPI Context Search"** on 2025-12-01. It is an API that lets publishers look up creator IPI numbers from a creator name plus one or more known work titles, which could enrich catalog rows that lack IPIs. — [CISAC news release](https://www.cisac.org/Newsroom/news-releases/cisac-launches-new-iswc-ipi-context-search-help-music-publishers-solve)
- REPORTED — ISWC registration needs at minimum a title, all composers/authors/arrangers with role codes and CAE/IPI, and a work classification. Duplicate ISWCs can exist and get linked when found. — [Wikipedia: ISWC](https://en.wikipedia.org/wiki/International_Standard_Musical_Work_Code); Luminate notes duplicate ISWCs, and duplicate creators under different IPIs, exist in the CISAC database. — [Luminate Work Dashboards](https://support.luminatedata.com/portal/en/kb/articles/work-dashboards)
- CONFIRMED — The MLC's process: DSP usage arrives monthly; The MLC tries to match recordings to registered works; leftovers go to an unmatched database exposed in a member **Matching Tool**, with results grouped by similar data (ISRC, recording artist). There is a bulk match submission process; "pending" suggestions are reassessed monthly. **No algorithm details are published.** — [MLC: What is the Matching Tool](https://help.themlc.com/en/support/what-is-the-matching-tool); [MLC bulk match submission](https://pages.themlc.com/bulk-match-submission-process)
- REPORTED — Orfium researchers (Katakis & Vikatos, 2021) used pre-trained language models to link sound recordings to compositions. They note ISRC/ISWC are often missing or inconsistent and data quality is poor. Orfium describes "state of the art algorithms and human in the loop" (WIPO 2021 talk). — [SciTePress paper](https://www.scitepress.org/Papers/2021/107139/107139.pdf); [WIPO presentation](https://Wipo.Int/edocs/mdocs/mdocs/en/wipo_webinar_roving_seminars_2021_1a/wipo_webinar_roving_seminars_2021_1a_p5.pdf)
- CONFIRMED — ftfy **6.3.1 (2024-10-26)**, Apache-2.0. It repairs mojibake, including multiple stacked layers (`'âœ”'` → `'✔'`, `'l’humanitÃ©'` → `"l'humanité"`) and stray HTML entities, and leaves correct text alone. — [PyPI ftfy](https://pypi.org/project/ftfy/)
- [MEMORY] Glued-name segmentation tools: `wordninja` splits concatenated words by dynamic programming over a word-frequency list (English by default; a custom word list can be supplied). `symspellpy` offers `word_segmentation`. Both are small, permissively licensed libraries; verify versions.
- [MEMORY] Monge-Elkan: for each token in A, take the max similarity to any token in B, then average. It is asymmetric, so use the mean of both directions. Good for multi-token names with reordering or missing middle names.

### Inferences
- **Normalisation pipeline (deterministic, versioned; store raw and normalised side by side):**
  1. Fix encoding: `ftfy.fix_text`. If bytes arrive with unknown encoding, run charset-normalizer first ([MEMORY] MIT). Also map Romanian cedilla vs comma-below variants (ş/ș, ţ/ț) to one form.
  2. NFKD, then strip combining marks (Romanian ăâîșț → aaist). Keep the diacritic version for display.
  3. Casefold; unify punctuation and quotes; collapse whitespace.
  4. Title: extract version tags into `version` (regex on `(… remix|radio edit|live|acoustic|instrumental|extended|edit|version|mix|cover|karaoke)`, bracket contents) and features into `feat_artists` (`feat.|ft.|featuring|&|x|vs.`). Keep `title_core`.
  5. Names: split on `/ , ; & și and +`. Then split glued tokens:
     - (a) a camel-case boundary regex `(?<=[a-zăâîșț])(?=[A-ZĂÂÎȘȚ])` handles "AlexandruCotoi";
     - (b) for all-lowercase glued names ("alexandrucotoi"), segment by DP over a lexicon built from catalog writer first names and surnames plus a Romanian first-name list, preferring splits where every piece is a known token.
  6. Name order: produce the token set, then compare surname-first and forename-first orderings and take the max. Initials ("A. Cotoi") match any token with that initial at reduced weight.
  7. Stage names / aliases: maintain an alias table (catalog performer and writer aliases plus reviewer-confirmed aliases from the feedback loop).
- **Comparators per field:**
  - title_core: `max(ratio, token_set_ratio)`, but penalise when token_set reaches 100 only because one title is a subset of the other (short generic titles like "Te iubesc"). Apply TF/IDF weighting on title rarity.
  - writer: Monge-Elkan over tokens with Jaro-Winkler, plus exact IPI.
  - performer: a corroborating feature only.
  - duration: absolute difference in seconds, bucketed. Radio edits typically differ from album versions, so use a broad band (for example ±10 s strong, ±30 s weak) as a modest weight and never a hard gate. The bands are an assumption to tune on the gold set.
- **Version vs work.** A remix or live version is usually the **same musical work** (same ISWC) but a different recording. A version tag should therefore not lower the work-match score much. Instrumental or "karaoke" might affect lyricist shares; flag it for the reviewer.

### Gaps
- NOT FOUND: any public, quantitative description of The MLC's, BMAT's, Spotify's or Deezer's matching algorithms or accuracy. There are only workflow descriptions and vendor claims.
- NOT FOUND: an ISMIR paper specifically on work-level metadata record linkage (title + writers). The closest is Orfium's 2021 recording-to-composition paper.
- NOT FOUND: an empirical study of duration tolerance between radio-reported durations and catalog durations.

---

## Q5. LLM-as-judge for entity matching (published results, prompt patterns, structured outputs, cost control, caching, determinism, hallucination and prompt-injection guards, calibration; current Claude API capabilities)

### Takeaway
LLMs are strong zero/few-shot entity matchers (Peeters, Steiner & Bizer, EDBT 2025). The most cost-effective pattern is **"select"**: give the LLM one usage row plus its top-k candidate works and ask it to pick one or "none". This beats pairwise yes/no on cost (Wang et al., COLING 2025), but suffers position bias, so shuffle candidate order. Use the LLM **only on the ambiguous band**, with a JSON schema enforced by Claude structured outputs (GA), quoted evidence that the code verifies against the input, and no tools/actions. Treat its output as one more feature that is calibrated on labels, never as ground truth.

### Cited Findings
- CONFIRMED — Peeters, Steiner, Bizer, "Entity Matching using Large Language Models", **EDBT 2025** (arXiv 2310.11244 v4, 2024-10-18):
  - The best LLMs need zero or few training examples to perform comparably to PLMs (RoBERTa/Ditto) fine-tuned on thousands of examples.
  - LLM matchers are more robust on unseen entities.
  - "There is no single best prompt"; tune prompts per model and dataset.
  - GPT-4 can generate structured explanations and help analyse error causes.

  — [arXiv abs v4](https://arxiv.org/abs/2310.11244v4)
- REPORTED (from search snippets of v1/v2) — GPT-4 zero-shot F1, e.g. WDC 89.61, Abt-Buy 95.78, DBLP-ACM 98.41. On unseen WDC Products entities, GPT-4 beat the best PLM by 40–68% F1. v4 adds GPT-4o / 4o-mini and Llama fine-tuning; fine-tuning reduced generalisation for Llama. — [arXiv 2310.11244](https://arxiv.org/pdf/2310.11244)
- REPORTED — Wang et al., "Match, Compare, or Select?" (**COLING 2025**, 8 ER datasets, 10 LLMs):
  - The **selecting** strategy is the most cost-effective; it costs less than half of pairwise matching.
  - Multi-record strategies suffer LLM **position bias**.
  - Their compound ComEM framework improves F1 by up to 4.01% over selecting alone while reducing cost.

  — [ACL Anthology 2025.coling-main.8](https://aclanthology.org/2025.coling-main.8); [arXiv 2405.16884](https://arxiv.org/html/2405.16884v3)
- REPORTED — Kamsteeg et al. (UncertaiNLP 2025): RoBERTa-based entity matching shows mild overconfidence (ECE 0.0043–0.0552). Temperature scaling reduced ECE by up to 23.83%. This is not about verbalised LLM confidence. — [ACL Anthology 2025.uncertainlp-main.12](https://aclanthology.org/2025.uncertainlp-main.12)
- CONFIRMED — Current Claude models (Anthropic docs, fetched 2026-12-12):

  | Model | API ID | Price (input / output per MTok) |
  | --- | --- | --- |
  | Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 |
  | Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 / $10 |
  | Claude Haiku 5.5 | `claude-haiku-5-5` | from $0.10 / $0.50 |
  | Claude Fable 5.2 | `claude-fable-5-2` | $8 / $40 |

  - All four have a 1M-token context and 128K max output.
  - **Batch API is 50% off.** Prompt-cache reads cost 10% of base input (5% on Opus 5.5 / Sonnet 5.5).
  - Every model ID is a pinned snapshot. Retirement dates are no sooner than Sept–Nov 2027.

  — [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview)
- CONFIRMED — **Structured outputs are generally available**: `output_config.format = {type: "json_schema", schema: …}`, with SDK helpers `client.messages.parse()` (Pydantic / Zod).
  - Constrained decoding means always-valid JSON that complies with the schema (no retry loop for malformed JSON).
  - Unsupported: recursive schemas, `oneOf`, `not`. Objects must set `additionalProperties: false`. `minItems` accepts only 0 or 1. Limited string `format`s.
  - Compiled grammars are cached for 24 h. **Changing `output_config.format` invalidates the prompt cache.**
  - ZDR status is "qualified": only the schema is cached, for up to 24 h.

  — [Structured outputs docs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- CONFIRMED — Message Batches API:
  - Limits: 100,000 requests or 256 MB per batch; most batches finish in under 1 h; batches expire after 24 h; results are kept for 29 days.
  - The docs recommend a 1-hour cache duration for shared batch context.
  - Haiku 5.5 batch price is $0.05 / $0.25 per MTok for prompts up to 100k tokens.
  - **Batch is NOT ZDR-eligible (29-day retention).**

  — [Batch processing docs](https://platform.claude.com/docs/en/build-with-claude/batch-processing); [API & data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- REPORTED/CONFIRMED (OWASP) — The LLM prompt-injection guidance is:
  - Isolate and label untrusted content inside the prompt.
  - Validate outputs against a defined structure.
  - Require human confirmation before privileged or irreversible actions.
  - No complete fix exists.

  — [OWASP LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM%5FPrompt%5FInjection%5FPrevention%5FCheat%5FSheet.html)

### Inferences
- **Judge design ("select" pattern):**
  - **Input:** one usage row (raw and normalised fields), plus up to k = 5 candidate works, each with ID, titles, alternative titles, writers with roles and IPI, performers, durations. Shuffle candidate order per call (or run two orders and require agreement) to reduce position bias.
  - **Output schema:** `{decision: enum[candidate_ids… , "none", "insufficient_evidence"], evidence: [{field: enum, usage_quote: string, catalog_quote: string}], conflicts: [string], confidence_bucket: enum["high","medium","low"]}`.
  - **No-fabrication guard (in code):**
    - every `usage_quote` must be an exact substring of the serialised usage row;
    - every `catalog_quote` must be an exact substring of the chosen candidate's serialised record;
    - the decision must be one of the supplied IDs.

    Otherwise mark the output "LLM_INVALID" and send it to the human.
  - **Hard rules applied after the LLM:** reject if the evidence fields are only {performer}; alt-title-only means at most "possible".
- **Prompt-injection hygiene:**
  - Data rows are untrusted text. Wrap them in clearly delimited data blocks and tell the model that text inside is data.
  - The LLM has **no tools** and its output can only select among IDs we supplied. Injection can therefore at worst flip a decision that a human still reviews (no auto-filing), which bounds the impact.
  - Strip control characters and cap field lengths.
- **Cost estimate (author's arithmetic, assumptions stated):** 20,000 ambiguous rows × ~1,500 input tokens (row + 5 candidates + instructions) = 30M input tokens; ~200 output tokens each = 4M output tokens.

  | Option | Cost |
  | --- | --- |
  | Haiku 5.5 batch ($0.05 / $0.25) | ≈ $1.50 + $1.00 ≈ **$2.50** |
  | Sonnet 5.5 standard ($2 / $10) | ≈ $60 + $40 ≈ **$100** |
  | Sonnet 5.5 batch | ≈ **$50** |

  Prompt caching of the fixed instruction prefix cuts input further. The trade-off: Batch is cheaper but is **not ZDR-eligible**, so for strict privacy use synchronous calls under a ZDR arrangement.
- **Calibration of LLM output.** Do not trust verbalised confidence. Feed the LLM decision and confidence bucket in as features to the final calibrated classifier (Q6), or calibrate per bucket using the empirical precision measured on the gold set.
- **Determinism.**
  - Pin the model snapshot ID.
  - Store prompt template version, schema version, model ID, and the full request/response hash in the audit log.
  - Cache responses keyed by a hash of (normalised input, candidate set, prompt version, model) so re-runs are reproducible and free.
- **Model choice.** Start with Haiku 5.5 for the bulk ambiguous band; escalate disagreements (two shuffled orders disagree) to Sonnet 5.5. **Avoid "Covered Models" (Fable / Mythos) for personal data: they require 30-day retention.**

### Gaps
- NOT FOUND (not checked): whether `temperature` / sampling controls are accepted on current 5.x models with adaptive thinking, and what determinism guarantees exist. Verify in the docs before relying on temperature=0.
- NOT FOUND (not checked): the minimum cacheable prompt length for prompt caching on 5.x models.
- NOT FOUND: published LLM entity-matching results on music metadata or on Romanian/CEE-language data.
- NOT FOUND: a 2025–2026 study on verbalised-confidence calibration of LLM matchers.

---

## Q6. Evaluation methodology (gold set, P/R/F1 at thresholds, PR curves, calibration, cost-based thresholds, active learning; gold-set size)

### Takeaway
Build a stratified gold set of **~500–1,000 labelled usage rows** (each with its correct catalog work or "not in catalog"), sampled across score bands and CMOs, plus a held-out test split. This gives roughly ±2–4 percentage-point uncertainty on precision/recall. Calibrate scores with Platt or isotonic regression on reviewer labels. Then pick **two thresholds** (auto-suggest/accept-for-review-priority vs reject) from explicit costs: a false claim is costly and legally risky; a missed claim costs royalties.

### Cited Findings
- REPORTED — Entity-centric ER evaluation study (arXiv 2404.05622), with cluster-size-proportional sampling:
  - Estimator RMSE is about 4.7% at n = 200, 3.5% at n = 400, and 2.4% at n = 800.
  - Confidence-interval coverage is poor at n = 200, at least 90% from n ≥ 400, and roughly nominal at n = 800.

  — [arXiv 2404.05622](https://arxiv.org/pdf/2404.05622)
- REPORTED — PatentsView lessons: commonly used ER performance estimators can be biased. Estimators must account for the sampling design. — [arXiv 2210.01230](https://arxiv.org/pdf/2210.01230)
- REPORTED — OASIS adaptive importance sampling for ER evaluation cut labelling needs by up to 83% without losing estimate accuracy (matches are rare relative to non-matches). — [arXiv 1703.00617](https://arxiv.org/pdf/1703.00617)
- REPORTED — Temperature scaling was the best post-hoc calibration among those tested for an EM classifier (ECE reduced up to 23.83%). — [Kamsteeg et al. 2025](https://aclanthology.org/2025.uncertainlp-main.12)
- [MEMORY] scikit-learn `CalibratedClassifierCV(method="sigmoid"|"isotonic")`. The sklearn docs warn that isotonic calibration can overfit with small calibration sets (roughly under ~1,000 samples) and recommend sigmoid/Platt in that case. `sklearn.metrics.precision_recall_curve`, `average_precision_score`, `brier_score_loss`, `calibration_curve`.

### Inferences
- **Gold-set construction:**
  - Sample usage rows stratified by CMO, by score band (high / medium / low / no candidate), and by "has title / missing title".
  - Two people label each row independently. Measure agreement (Cohen's κ) and adjudicate disagreements.
  - Record the label "not in catalog" explicitly; the important negatives are rows whose best candidate is wrong.
  - Freeze a test split (for example 30%) and never tune on it.
- **Size arithmetic (author's, Wilson/normal approximation).** For a precision of ~0.95 measured on n predicted matches, the 95% CI half-width is about 1.96·√(0.95·0.05/n): roughly ±4.3 pp at n = 100, ±2.1 pp at n = 400, ±1.5 pp at n = 800. This is consistent with the simulation study above. **Minimum meaningful size: ~300–400 positives for the test split; ~1,000 labelled rows overall.**
- **Metrics to report:**
  - top-1 accuracy and recall@k (k = 1, 5) for candidate ranking;
  - blocking recall;
  - precision/recall/F1 at the operating thresholds;
  - PR curve and average precision;
  - calibration (reliability diagram, Brier score, ECE);
  - reviewer workload, i.e. the % of rows routed to review;
  - all of the above **per CMO and per field-availability stratum** (for example missing title).
- **Thresholds from costs.** Let C_FP be the cost of a wrong claim (reputational and legal; set high) and C_FN the expected lost royalty of a missed match. With calibrated probability p, auto-mark "high-confidence suggestion" only where p ≥ C_FP / (C_FP + C_FN) and the gold-set precision in that band is ≥ the target (for example 99%). Reject below a threshold where recall loss is acceptable; everything else goes to review. **Even "high-confidence" items are still confirmed by a human before filing (product rule).**
- **Active learning and feedback:**
  - Every reviewer decision becomes a labelled pair. Periodically refit the calibrator / Splink m-values.
  - Prioritise the review queue by expected value: royalty value (plays × rate) × uncertainty. Uncertainty sampling near p ≈ 0.5 helps the model most; value-weighting helps the business most. Mix the two.
  - Promote confirmed aliases (stage names, glued names, alternative titles) into lookup tables.
- **Leakage warning.** Do not evaluate on rows whose aliases were learned from the same reviewer decisions. Split by work or by time.

### Gaps
- NOT FOUND: published gold-set sizes or accuracy targets used by CMOs or publishers for work matching.

---

## Q7. Architecture for MVP → product (framework, DB, jobs, encoding, frontend, review UX, audit log, claim-pack generation, signed links + QR, cheap deployment)

### Takeaway
Keep the stack the team already knows but restructure it:
- **FastAPI + Postgres (or SQLite for the 24-h demo) for app state; DuckDB + Parquet for bulk ingest and candidate generation.**
- A simple job runner (a DB-backed job table or RQ) for matching runs.
- A review UI with keyboard shortcuts and per-field evidence.
- An append-only decision/audit log.
- docxtpl/WeasyPrint for claim packs; `itsdangerous`-style signed, expiring tokens for author confirmation links.

For hackathon speed, a server-rendered (Jinja2 + HTMX) or Streamlit review screen is faster than Next.js. Next.js can come later. Deployment: a cheap always-on VPS (Hetzner-class) or Render paid. Note that Render free loses local files on spin-down, so it cannot host SQLite.

### Cited Findings
- CONFIRMED (Render docs/articles) — Render free tier:
  - Web services spin down after **15 min** without inbound traffic; spin-up takes ~1 min.
  - 750 free instance hours per workspace per month.
  - **Local filesystem changes are lost on spin-down.**
  - Free Postgres has a 1 GB limit and a 30-day expiration (some third parties cite other figures).
  - Paid instances start at about $7/month (third-party figure).

  — [Render: do apps sleep?](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts); [Render free docs](https://render.com/docs/free)
- REPORTED — Fly.io has no real free tier for new customers (trial only); a reported RAM price increase was $5 → $6/GB-month. Railway Hobby is ~$5/month including $5 usage; trial availability was unsettled in Nov 2026 and a card is reportedly required. Hetzner CX22 was listed at ~€4.59/month ex-VAT, with one source saying CX plans were marked unavailable in Oct 2026. These are secondary sources and conflict; check vendor pages. — [buildmvpfast Fly/Hetzner 2026](https://www.buildmvpfast.com/blog/fly-io-pricing-2026-ram-increase-vs-hetzner); [sota.io comparison](https://sota.io/blog/railway-vs-render-vs-fly-pricing-2026); [devtoolpicks](https://devtoolpicks.com/blog/railway-alternatives-priced)
- CONFIRMED — Organisations with Anthropic ZDR cannot call the API from a browser (CORS rejected). Calls must go through your back end. — [API & data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- [MEMORY — verify versions] Libraries:
  - FastAPI (MIT), Django (BSD; built-in auth, admin, migrations; strong for roles).
  - SQLAlchemy 2.x + Alembic. DuckDB (MIT; in-process OLAP, reads Parquet/CSV fast; single writer).
  - Job runners: RQ (BSD, Redis), Arq (MIT, asyncio, Redis), Dramatiq (LGPL), Celery (BSD; heaviest), or a Postgres-backed queue using `SELECT … FOR UPDATE SKIP LOCKED` (no Redis).
  - charset-normalizer (MIT).
  - docxtpl (LGPL-2.1, Jinja2 inside .docx), WeasyPrint (BSD, HTML/CSS → PDF), ReportLab (BSD open-source edition).
  - itsdangerous (BSD; `URLSafeTimedSerializer` for signed expiring tokens); `qrcode` / `segno` for QR.
  - Streamlit (Apache-2.0). HTMX (BSD-2).
  - Label Studio (Apache-2.0) and Prodigy (commercial) as review-UX references: keyboard-first accept/reject, a single task per screen, pre-annotations shown as suggestions.

### Inferences
- **24-hour demo architecture:**
  - Single repo; one FastAPI app.
  - Data: SQLite (app state: users, runs, candidates, decisions) plus DuckDB/Parquet (ingested usage rows and candidate tables).
  - Matching runs in a background thread or a `multiprocessing` job writing progress to a `jobs` table.
  - Jinja2 + HTMX review page: left side usage row, right side top-3 candidates.
  - Per-field evidence chips (title 92 ✓, writer IPI ✓, duration Δ4 s ✓, performer only ✗) with diff-highlighted strings.
  - Keyboard shortcuts: 1/2/3 to pick a candidate, N = none, S = skip, U = undo.
  - Export of confirmed matches to CSV.
  - Streamlit is an acceptable alternative if the team prefers pure Python. Next.js only if a frontend dev is already fluent.
- **Product architecture (v1+):**
  - Postgres as the system of record, with tenant_id on every row and Row-Level Security.
  - DuckDB workers for heavy matching.
  - Redis + RQ/Arq, or a Postgres queue.
  - Object storage for uploads (private bucket; files referenced by random IDs).
  - FastAPI back end, plus Next.js or HTMX front end.
  - Django is worth considering if the team wants batteries-included auth, roles and admin; FastAPI needs an auth library and admin built by hand.
- **Pipeline as versioned stages** (each idempotent, each output persisted with `run_id` + `pipeline_version`):
  1. ingest: raw file → raw rows with provenance (file hash, page, line);
  2. normalise;
  3. group (dedupe usage keys);
  4. candidates;
  5. features / score;
  6. calibrate / route;
  7. LLM adjudication (ambiguous band only);
  8. review queue;
  9. decisions;
  10. claim export.
- **Audit log:**
  - An append-only `decision_events` table (event_id, tenant, actor, role, action, target, before/after, evidence snapshot, model/prompt versions, timestamp).
  - Hash-chain each event (`hash = sha256(prev_hash || event_json)`) for tamper evidence, and periodically export or anchor the head hash.
  - Current state is a projection of events (lightweight event sourcing). Never UPDATE or DELETE decisions; add reversal events.
- **Claim pack:**
  - docxtpl template for editable DOCX; WeasyPrint for PDF from the same HTML/Jinja data.
  - Include usage evidence (CMO file, page, row), catalog work data (ISWC, writers, shares), reviewer and confirmation timestamps.
  - Generated only after human approval; filing remains manual.
- **Author confirmation link:**
  - Signed, expiring, single-use token: itsdangerous timed serializer plus a DB nonce marked used.
  - Encoded in a QR code.
  - The page shows only the minimum data needed for that author's works.
  - No login, but rate-limited; the token carries no personal data (opaque ID only).

### Gaps
- Library versions/licences above marked [MEMORY] were not re-verified this session.
- NOT FOUND: verified current (Dec 2026) Hetzner, Fly.io and Railway prices from vendor pages.

---

## Q8. Security & privacy (GDPR roles, legal basis, DPA, retention, data-subject rights; sending data to an LLM API; auth/roles; multi-tenant isolation; audit integrity; OWASP file upload)

### Takeaway
Most data handled is personal data: author/performer names, IPI numbers (identifiers of natural persons), and contract/share data.
- The **publisher is the controller** for its catalog and claims. The tool provider is a **processor** and needs an Art. 28 DPA with each publisher customer.
- Anthropic acts as **processor (sub-processor)** for API traffic.
- First-party Claude API inference can be pinned only to "us" or "global" (no EU option), and workspace storage is US-only. EU-resident inference therefore means using Claude via a cloud provider's EU regional endpoints, or accepting a US transfer under appropriate safeguards.
- ZDR is available by contract, but Batch is not ZDR-eligible.
- Minimise what is sent to the LLM.

### Cited Findings
- CONFIRMED — Anthropic states it is the **data processor** for the Claude API, Claude Platform on AWS, Claude on Google Cloud (Anthropic-managed) and Microsoft Foundry. On Bedrock and Google-managed Vertex, the cloud provider is the processor. — [API & data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- CONFIRMED — Anthropic retention commitments:
  - Retained data is never used for training without express permission.
  - Prompts and outputs are not retained by default, except for "Covered Models" (Fable 5.x / Mythos 5.x), which require **30-day retention**.
  - Legacy ZDR is arranged via sales, per organisation.
  - Batch API: 29-day retention, **not ZDR-eligible**. Files API: retained until deleted.
  - Prompt caching is ZDR-eligible.
  - Structured outputs are ZDR "qualified" (the schema is cached 24 h, so do not put personal data in schemas).
  - Even under ZDR, flagged content may be retained **up to 2 years**, or where law requires.

  — [API & data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- CONFIRMED — Data residency:
  - `inference_geo` accepts only `"global"` (default) or `"us"`; US-only costs 1.1×.
  - Workspace geo (storage at rest) is **"us" only** and cannot be changed after creation.
  - It is supported on Claude 4.6+ models and on the Batch API.
  - On Bedrock and Google-managed Vertex, the region is set by the endpoint instead.

  — [Data residency docs](https://platform.claude.com/docs/en/manage-claude/data-residency)
- REPORTED — Anthropic's regional-compliance page says European customers can choose country-specific deployments via AWS Bedrock, GCP Vertex and Microsoft Foundry. — [claude.com/regional-compliance](https://claude.com/regional-compliance)
- CONFIRMED (via law-firm summaries of the primary document) — **EDPB Opinion 28/2024**, adopted 2024-12-17:
  - Legitimate interest requires a three-step test: a legitimate interest exists, the processing is necessary for it (including data minimisation), and the balancing test does not favour data subjects' rights.
  - Legitimate interest is **not a default** legal basis for AI.
  - AI models trained on personal data are not automatically anonymous.

  — [EDPB Opinion 28/2024 (PDF)](https://edpb.europa.eu/system/files/2024-12/edpb_opinion_202428_ai-models_en.pdf); [CMS summary](https://cms.law/en/int/legal-updates/edpb-opinion-28-2024-key-takeaways-on-processing-personal-data-in-the-context-of-ai-models)
- CONFIRMED — OWASP File Upload Cheat Sheet, key controls:
  - Allowlist extensions and validate after decoding the filename.
  - Do not trust Content-Type; check file signatures, but not as the only control.
  - Generate random server-side filenames; prevent path traversal.
  - **Run PDFs through CDR (content disarm and reconstruction)**; AV/sandbox scanning.
  - Size limits, including on decompressed size; avoid ZIPs.
  - Store outside the webroot or on a separate host; least privilege; nothing executable.
  - Authentication and authorisation plus CSRF protection on upload.

  — [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [MEMORY — verify] Relevant GDPR articles:
  - Art. 5 (principles: minimisation, storage limitation, integrity)
  - Art. 6(1)(b)/(f) (contract / legitimate interest; claiming royalties for contracted writers is plausibly contract-based or legitimate interest)
  - Art. 13/14 (transparency, including data not obtained from the data subject, as with CMO lists)
  - Art. 15–22 (access, rectification, erasure, restriction, objection)
  - Art. 25 (privacy by design)
  - Art. 28 (processor contracts and sub-processor approval)
  - Art. 30 (records of processing)
  - Art. 32 (security)
  - Art. 33/34 (breach notification within 72 h to the supervisory authority)
  - Art. 35 (DPIA, if large-scale or novel technology such as AI)
  - Chapter V (transfers; EU-US Data Privacy Framework adequacy decision of July 2023, or SCCs)

  Whether Anthropic is DPF-certified was **not verified** in this session.

### Inferences
- **GDPR checklist for the product:**
  1. Role mapping. Publisher = controller (catalog, claims). Tool operator = processor; sign an Art. 28 DPA listing sub-processors (hosting, LLM provider, email). If the tool operator decides purposes itself (for example cross-customer alias learning), it becomes a controller for that processing. Avoid this, or document it, and keep tenant data separated.
  2. Legal basis documented by the publisher: contract with its writers, and/or legitimate interest for processing CMO usage data. Do a legitimate-interest assessment using the EDPB three-step test.
  3. Records of processing (Art. 30) and a short DPIA covering AI-assisted matching. Note there is no automated decision with legal effect: a human always decides and nothing is filed automatically, which also keeps Art. 22 out of scope.
  4. Data minimisation for the LLM:
     - send only the fields needed (title, writer names, performer, duration);
     - **do not send shares, contract terms or IPI numbers unless needed** (IPI can be compared deterministically in code instead);
     - pseudonymise candidate IDs.
  5. LLM provider configuration:
     - Request ZDR. Avoid Batch and the Files API for personal data under ZDR, or document their 29-day retention.
     - Avoid Covered Models.
     - Set a workspace default `inference_geo`, or use an EU regional endpoint on Bedrock/Vertex if EU residency is required.
     - Never put personal data in JSON schemas.
  6. Retention: raw CMO files deleted after N days post-ingest (configurable per tenant); derived rows kept for the claim period; audit log retained longer (justify it); LLM response cache follows the same retention.
  7. Data-subject rights: be able to search and export by person name or IPI, and to rectify or erase. Erasure versus the audit log: keep the audit log with pseudonymised actor/subject references, or document a legal-claims retention basis.
  8. Breach procedure and 72-hour notification path. Encryption at rest and in transit. Backups encrypted.
- **Auth and roles:**
  - Roles: admin (tenant settings, users), reviewer (decide matches), read-only (view and export). Optionally an "author" external role limited to the signed-link page.
  - Use an established auth library or provider: Django auth, FastAPI-Users or Authlib, or a hosted IdP.
  - Argon2id password hashing; MFA for admins; session cookies `HttpOnly`, `Secure`, `SameSite`; CSRF tokens for form posts.
- **Multi-tenant isolation:**
  - tenant_id on every table; Postgres Row-Level Security policies keyed on a session variable as defence in depth.
  - Separate object-storage prefixes per tenant.
  - Per-tenant LLM caches; never use cross-tenant data in candidate generation or alias tables without explicit agreement.
- **Audit-trail integrity:** append-only table (revoke UPDATE/DELETE from the app DB role), hash chain, periodic signed export.
- **Upload pipeline:** apply the OWASP checklist above, plus:
  - parse PDFs in an isolated worker process with CPU/memory/time limits (pdfminer and MuPDF have had parsing CVEs; keep them patched [MEMORY]);
  - cap pages and rows;
  - reject encrypted PDFs or ask for an unlocked copy;
  - sanitise all extracted strings before rendering (XSS) and before sending to the LLM (prompt injection, Q5).

### Gaps
- NOT FOUND: EDPB/DPA guidance specific to sending personal data to third-party LLM APIs as a processor (the Opinion 28/2024 summaries found focus on model training and deployment).
- NOT VERIFIED: Anthropic's DPF certification status, its standard DPA terms, and its sub-processor list. Obtain these from Anthropic's Trust Center / legal pages.
- NOT FOUND: CEE-specific (Romanian ANSPDCP) guidance on CMO or publisher data processing.
