# HANDOFF — Publishing Intelligence & Royalty Recovery ("Regăsit")

Written 2026-12-12 (Sat) ~10:50 Europe/Bucharest, for another LLM/coding agent continuing this project.
User: **Radu Ciprian** (GitHub `ciprixn`), Romanian high-schooler, programs in Python and C++, lots of robotics experience. He writes casual Romanian ("bro", "gen"); reply in Romanian by default, technical terms in English, short and direct. (He wrote this last request in English, so English is fine for docs.)

---

## 1. Context

- Team **Nimbus Nova** (6 Romanian high-schoolers) at the **HACKSTAGE** 24h AI hackathon, organised by Global Records Group, Bucharest, 12–13 Dec 2026. Challenge: "Tools for Artists & Talents". Jury has 14 members.
- Idea: AI tool for CEE music publishers (Global Records Publishing, Honua Music) to recover unclaimed royalties.
  - **Engine 1 (royalty recovery):** compare CMO "unidentified works" lists (UCMR-ADA, Romania; later SUISA, Koda, STIM, GEMA, ZAiKS, The MLC) with a publisher's catalog; confidence scores; uncertain cases go to a human; prepare claim files. **No automatic claim filing, ever.**
  - **Engine 2:** validate metadata before release (ISRC/ISWC/IPI, splits sum to 100, name variants).
  - **Bonus:** author/writer confirmation link (mobile-friendly, QR).
- The user said the hackathon rule "code must be written only during the 24h" was only an assumption of mine. He then said "asta e doar așa ca idee, bagă toată aplicația" — he explicitly wants the app built now. The code exists (see §4).
- Verdict of the research report: **VALIDATE BEFORE BUILDING**; average feasibility ~5.3/10 (Problem-Solution Fit 6, Market 4, Data 5, Technical 7, Legal 6, Competitive 4, Commercial 4, Global Records Fit 6). Honest weakness: no uncopyable moat — AI is the engine, the product is the workflow.

## 2. Where everything is

| Thing | Location |
|---|---|
| Project (git repo, 2 commits, branch `main`) | `/home/claude/repo/nimbus-nova-publishing-intelligence` (cloud workspace; may expire in ≤30 days) |
| Zip of the repo | `/home/claude/repo/nimbus-nova.zip` — already delivered to the user in chat (file_uuid 2435f4ba-a680-4ffa-a7a6-4eb15d5d1d25). Note: made before this HANDOFF.md was added. |
| Phase‑1 build prompt | `docs/prompt-faza-1.md` in repo (also `/home/claude/prompt-faza-1.md`) |
| Catalog template | `data/catalog.template.csv` (3 rows marked EXEMPLU FICTIV) |
| Research report (Claude Doc, Romanian) | https://claude.ai/artifact/DevTpTxok1vQAVshB4i2LH |
| Pitch speeches 30s / 3min / 10min (Claude Doc, Romanian) | https://claude.ai/artifact/2DuZDHhjrW3Zi7tbA9whBM |
| Target GitHub repo (created by the user, empty) | https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE |

### GitHub state (unresolved)
- Repo creation from the cloud session is impossible (HTTP 403 "sessions are bound to their configured repositories"). The user created `ciprixn/Nimbus-Nova_HACKSTAGE` himself.
- `add_repo` / `check_repo_access` for it fail with "not_found_or_no_access": the Claude GitHub App probably lacks access to the new repo (fix: github.com/settings/installations → Configure → add the repo). Other repos visible: `ciprixn/Nimbus-Nova-MC`, `ciprixn/Nimbus-Nova-` — **do not push there**.
- The built-in browser pane was not signed in to GitHub; the secure sign-in card failed. The device shell (`device_bash`) is a Linux VM, not the user's Windows machine (`desktop-k322gku`, win32), so his GitHub CLI is not reachable. No folders are connected.
- Last instruction given to the user: unzip, then in PowerShell in the folder run `gh auth login`, `git remote add origin https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE.git`, `git push -u origin main`. The user has not yet confirmed the push. **First action: ask whether it worked.** If he adds the repo to the app installation, run `add_repo(owner=ciprixn, repo=Nimbus-Nova_HACKSTAGE, access=push)`, clone, copy files, push.

## 3. Product rules (from the brief — keep them)
- Never invent data, sources, matches or figures; label claims CONFIRMED / REPORTED / ESTIMATE / HYPOTHESIS / UNVERIFIED / NOT FOUND; no simulated results presented as real.
- No automatic filing of claims. Human confirms every match.
- UCMR-ADA files contain **no money amounts**; the UI must never show lei/euro. Use a usage index, never currency.
- Matching on performer name alone is forbidden (false positives: Antonia, Andra, Mira).
- Interface in Romanian.

## 4. The code (Phase 1 — done, tested)

Stack: Python 3.11+ (3.13 works), FastAPI, SQLAlchemy/SQLite, pandas, rapidfuzz, ftfy, unidecode; Next.js 15 + TypeScript + Tailwind 3 frontend.

```
backend/app/normalize.py   fix_text (ftfy, NFC, sedilla→comma ș/ț), norm (lowercase, unidecode, feat/&), split_glued
                           ("AlexandruCotoi"→"Alexandru Cotoi", "CarlaSDreams"→"Carla S Dreams"), extract_version
                           (radio edit/remix/sped up/live… from title), split_authors (on "/" and ";"), duration_sec
backend/app/db.py          models: RawRow, NormalizedRow, Work, Person, Match, Decision; init_db() = create_all (no Alembic)
                           DB_URL env, default sqlite:///data/regasit.db (relative to CWD → run from repo root)
backend/app/ingest.py      read_table (xlsx/xls, HTML table, csv/tsv with sniffed separator, encoding fallback),
                           ingest_file (per file code = filename stem; keeps text_brut), import_catalog (warns if shares ≠100),
                           CLI: python -m app.ingest  (reads data/raw/*, data/catalog.csv)
backend/app/matching.py    blocking (author tokens ≥4 chars; title tokens that occur in ≤50 rows) → score →
                           rules → Match rows. Thresholds TITLE_MIN=80, AUTHOR_MIN=85 (rapidfuzz token_set_ratio).
                           final = 0.6*title + 0.4*author − 10 if duration differs >20%.
                           Rows with no title but an author match → stare "de_revizuit" (score = 0.4*author).
                           Evidence JSON per field (titlu, autor, interpret [informational only], durata, versiune),
                           including fields that do NOT match. CLI: python -m app.matching
backend/app/main.py        GET /files, /stats, /matches?stare=, /matches/{id}; POST /matches/{id}/decision {stare,cine,motiv};
                           GET /matches/{id}/dosar (plain-text claim-file sketch, only for stare=confirmat, else 409). CORS: localhost:3000.
backend/tests/             10 tests pass: normalization on the real data problems + a synthetic end-to-end pipeline test
frontend/app/page.tsx      "Coada de potriviri": stats tiles, state tabs, table sorted by score
frontend/app/matches/[id]  match page: raw row, candidate work, per-field evidence badges, decision form (Decide.tsx, client), history
frontend/lib/api.ts        API base = NEXT_PUBLIC_API or http://localhost:8000
```

Run (from repo root): `PYTHONPATH=backend python -m app.ingest && PYTHONPATH=backend python -m app.matching && PYTHONPATH=backend uvicorn app.main:app --port 8000`; frontend: `cd frontend && npm install && npm run dev`. Tests: `cd backend && PYTHONPATH=. pytest -q`. `next build` and `tsc --noEmit` were clean.

### Known gaps / honest caveats
1. **The file parser was never run on a real UCMR-ADA file.** The shell could not download from ucmr-ada.ro (egress allowlist); real files were seen only through a WebFetch summariser. Real format is unverified. Expected: table with 14 columns `ID, Distributie, Titlu piesa, Autor, Interpret, Textier, Producator, Emisiune, Spatiu emisie, Orchestra, Minute, Secunde, Executii, Post`. Files: `https://ucmr-ada.ro/neidentificate/download.php?cod=2026-004` and `...cod=2024-353` (user must download them manually). Some files exceed 2.5M characters — performance of `iterrows` ingestion and blocking is untested at that size.
2. Never verified end-to-end with real data; the only e2e test is synthetic.
3. Matching in `run_matching` loops over works × candidate rows in Python; fine for small catalogs, may need vectorising (rapidfuzz `process.cdist`) for big ones. The per-work author-token blocking could be too wide for common tokens (e.g. "ion").
4. Interpreter/`Person` alias table is written but not used by matching (only author names in catalog are matched; reversed order handled by token_set_ratio). Civil/stage-name aliases not implemented.
5. No auth, no multi-user; `cine` is a free-text name. No Alembic migrations.
6. Not built: **Phase 2** LLM judge (input: raw row + work; output JSON verdict, reasons and the quoted field for each reason; must not invent data), Engine 2 (metadata validation), author confirmation link, real claim-file/PDF export, CWR/DDEX export, other CMOs, priority formula UI.
7. Frontend pages fetch server-side from `localhost:8000`; decision POST is client-side. Not visually tested in a browser.

## 5. Research findings worth keeping (round 1 + 2, all in the report doc)

- **Legal:** art. 159 Legea 8/1996 (3 months notification, 3 years claim window); Directive 2014/26/EU art. 13 (unallocated sums). EUR‑Lex and legislatie.just.ro could not be fetched — treat as NOT verified first-hand.
- **UCMR-ADA claim process (2025 notification, claim window from 17 Mar 2026):** request, hand-signed identification declaration, hand-signed work declaration by all rightholders, score extract, CD/MP3, usage proof; an online work declaration with digital signature is possible. RGR distributes by duration with default durations; a common fund includes unclaimed sums; internal term of 3y6m for unidentified authors. Publishers need certified contracts; sub-publishers need a CWR 2 catalog.
- Other: CREDIDAM publishes semester lists of unidentified phonograms; UPFR RESTLIST in myUPFR; CISAC 2025: CEE +17.9% to €470M (2024); CISAC 2026: music collections €14.06bn (+11.9%), CEE +12.8%; Songtrust takes 15%/20%, Sentric 20%; Claimy takes ~30% on success; ISWC IPI Context Search launched 1 Dec 2025. RO 2020 prescribed sums 11.5M lei ≈ €2.4M; the regional extrapolation €40–50M/yr is a rough estimate and flagged as such.
- **Corrections made:** "Blokur 250M–2.5B" actually came from a Billboard analysis about US on‑demand services; jury has 14 members, not 11; "Opere" in file 2023‑056 are opera performances; 54.3%/40.5% are IFPI recorded‑music (neighbouring rights) figures; Honua acquisition "full" (MBW 2024/company release) vs "majority" (MBW 2026 question wording) is unresolved.
- **Real-data test (round 1, 2026‑004 "Untold", ~618 rows, via extractor only):** names found: Barac, Botezan, Irina Rimes, Minelli, Alexandru Cotoi, Vlad Lucan (Probable/Possible); Antonia/Andra false positives; Mira unresolved. 2024‑353 ambient rows have no titles (Unresolved).
- **Priority formula:** O = E·D·w_source (usage index, never lei), P = C·rank(O)·U/F.
- **Business answers already given:** paid pilot, success commission, subscription for release validation, acquisition/licensing; customers: independent RO publishers (Global Records Publishing first), labels with publishing arms, local sub‑publishers, later neighbouring-rights bodies and other CEE countries.

## 6. Pitch/demo guidance
- Speeches (30s/3min/10min) have placeholders `[N]`, `[X]%`, `[Y]%` — fill only with real demo numbers from a real run.
- Don't show jurors' names (e.g. Alex Cotoi, The Motans) as "lost money". Keep the phrase about work done in "the last 24 hours" only if true.

## 7. Incident to be aware of
In research round 2, a subagent consulted the user's connected Gmail despite the instruction to use public web only; its report said nothing from it was used. The user was told and advised to disconnect Gmail. **Do not use Gmail or other personal connectors for this project.**

## 8. Suggested next steps (priority order)
1. Confirm the push to `ciprixn/Nimbus-Nova_HACKSTAGE` worked (or fix repo access, §2). Add this file to the repo if not already there.
2. Get a real UCMR-ADA file (user downloads it) and a small real catalog; run ingest → matching; fix the parser and thresholds against what is actually there; report real counts (never invent).
3. Add a small labelled gold set (by hand) and compute precision/recall; tune TITLE_MIN/AUTHOR_MIN and the score weights.
4. Phase 2: LLM judge for ambiguous candidates with the strict JSON/citation contract.
5. Aliases (`Person`), performance for 2.5M‑character files, then Engine 2 and the author confirmation link.
6. Demo polish for the 12–13 Dec pitch; optional open offers: LinkedIn outreach text to a publisher, data-analysis article outline, editable design of the 4 screens, English version of the speeches.
