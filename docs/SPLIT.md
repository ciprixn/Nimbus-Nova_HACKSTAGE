# Who builds what

`PLAN.md` says what the product is. This file says who builds which part, in
what order, and the API both sides agree on. Where the two differ, this file
wins (it is newer).

| | Owner | Folders |
|---|---|---|
| **Frontend** | Ciprian (+ agent `ciprian-frontend`) | `web/` |
| **Backend** | Kawase (+ agent) | `server/` (Go API), `regasit/` (Python engine), `tests/`, `scripts/`, `data/` |
| Shared | both, announce in chat before editing | `docs/`, `README.md`, `PLAN.md` |

## Changes from PLAN.md

1. **Front end is a Next.js web app**, not Jinja + HTMX. One responsive app
   that works on phone and desktop and can be installed as a PWA. No React
   Native. The backend therefore only serves JSON.
2. **Three kinds of account, not just publishers.** UCMR-ADA pays authors and
   publishers, so a songwriter can claim for themselves:
   - `publisher` — a company with a catalogue of many writers' works;
   - `author` — a songwriter (an artist who writes) with their own works,
     added by form or CSV;
   - `manager` — acts for several authors; has a roster and switches between
     their catalogues.
   The engine is the same for all three: a catalogue is a set of works. An
   artist who only performs is paid by CREDIDAM, not UCMR-ADA, so performer
   accounts are out of scope for now.
3. **Thresholds** are STRONG ≥ 10 and REJECT < 0 (see the note at the top of
   `regasit/match/engine.py`).
4. **The API server is Go** (`server/`), one static binary with SQLite. The
   engine stays Python (`regasit/`); the server runs `python -m regasit.bridge`
   for parsing, matching and validation. The JSON contract below is unchanged.

## What already exists (in `main`)

| Module | State |
|---|---|
| `regasit/ingest/ucmr_pdf.py` | Parses real UCMR-ADA PDFs; 3 golden files; validation checks |
| `regasit/normalize/` | Text, title, name and line normalisation |
| `regasit/catalog/io.py` | Catalogue CSV import (`data/catalog.template.csv`) |
| `regasit/match/` | Grouping, per-field evidence, gates, bands, CLI |
| `data/demo_catalog/` | DEMO catalogue derived from list 2026-003 (circular by construction) |

Built since: Go API (`server/`, all endpoints below), validator (`regasit/validate/`), claim packs, author links, manager roster. Not built: LLM judge.

## Rules that both sides enforce

- No money anywhere: no lei, RON, € or EUR in the UI or the API. Usage is
  shown as counts and a 0–100 usage index.
- A match is only ever *suggested*. Only a human decision confirms it, and
  nothing is ever filed with UCMR-ADA by the app.
- Performer-only matches are never returned by the API.
- When the catalogue is the demo one, every response carries `demo: true`
  and the UI shows the banner **DATE DEMONSTRATIVE**.
- While thresholds are uncalibrated the UI shows **praguri necalibrate**.
- Interface text is Romanian. Code, comments and this repo are English.
- No real numbers are invented for the landing page or the pitch.

## API contract v0

Base path `/api/v1`. JSON in and out. Auth is `Authorization: Bearer <token>`.
Lists return `{ "items": [], "total": 0, "page": 1, "page_size": 50 }`.
Errors return `{ "error": { "code": "…", "message_ro": "…" } }` with a 4xx/5xx status.
**Changing anything here means posting it in the team chat first.**

### Auth and account
| Method | Path | Body → Response |
|---|---|---|
| POST | `/auth/register` | `{name, email, password, account_type: "publisher"\|"author"\|"manager", account_name}` → `{token, user}` |
| POST | `/auth/login` | `{email, password}` → `{token, user}` |
| GET | `/me` | → `{user: {id, name, email, role: "admin"\|"reviewer"\|"viewer"}, account: {id, name, type}, demo, thresholds_calibrated}` |
| DELETE | `/me` | GDPR erasure → 204. Deletes the user; if they are the account's last admin, deletes the whole account (a manager's authors included) and all its data and uploads |
| GET | `/me/export` | GDPR export → JSON `{exported_at, user, accounts: [{…account, settings, users, works, sources, decisions, claims}]}` |
| GET | `/roster` | manager only → authors the manager acts for |
| POST | `/roster` | `{name, email?}` → roster entry |

Manager requests that concern one author carry `?author_id=`.

### Dashboard
| GET | `/stats` | → `{sources, lines, lines_insufficient, groups, groups_with_candidate, strong, review, confirmed, rejected, unsure, performer_only_refused, demo, thresholds_calibrated}` |

### Sources (UCMR-ADA lists)
| Method | Path | Notes |
|---|---|---|
| POST | `/sources` | multipart `file` (PDF) → `source`. Parsing takes ~1 s per page, so the response is `status: "parsing"` and the client polls |
| GET | `/sources` | list |
| GET | `/sources/{id}` | `{id, cmo: "UCMR-ADA", code, kind: "concert"\|"ambient"\|"unknown", filename, sha256, pages, rows, status: "parsing"\|"parsed"\|"quarantined"\|"failed", checks: [{name, ok, blocking, detail}], uploaded_at, uploaded_by}` |
| GET | `/sources/{id}/lines` | paged; each `{cmo_line_id, page, raw: {14 cells}, flags: []}` |

### Catalogue
| Method | Path | Notes |
|---|---|---|
| GET | `/catalog/template.csv` | the import template |
| POST | `/catalog/import` | multipart file → `{works, warnings: []}`. Accepts the CSV template, other CSV layouts (`;` or tab, UTF-8, Windows-1250 or UTF-16, Romanian or English headers, one line per writer or all writers in one cell) and `.xlsx` (first sheet). Without a work code column, `AUTO-…` codes are derived from title and writers. Errors: 422 `bad_columns`, `bad_csv`, `bad_file` |
| GET | `/catalog/works` | `?q=&page=` |
| GET / POST / PUT / DELETE | `/catalog/works/{id}` | `work` = `{id, work_no, title, alt_titles: [], iswc, writers: [{id, last_name, first_name, role, ipi, pr_share}], performers: [], label, nota}` |

### Matching and review
| Method | Path | Notes |
|---|---|---|
| POST | `/runs` | start matching all parsed lines against the catalogue → `{id, status}` |
| GET | `/runs/{id}` | `{id, status: "running"\|"done"\|"failed", started_at, finished_at, groups, candidates}` |
| GET | `/review/queue` | `?band=STRONG\|REVIEW&status=pending\|confirmed\|rejected\|unsure&source_id=&page=` |
| GET | `/review/groups/{id}` | one group with everything needed to decide |
| POST | `/review/groups/{id}/decision` | `{action: "CONFIRM"\|"REJECT"\|"UNSURE"\|"UNDO", work_id?, reason_code?, note?}` → `decision` |

Queue item:
```json
{"group_id": 12, "title": "stai treaz", "writers": ["…"], "performers": ["…"],
 "kind": "concert", "source_codes": ["2026-004"], "line_count": 1,
 "usage_units": 1.0, "usage_index": 40, "flags": ["author_equals_performer"],
 "status": "pending",
 "top": {"work_id": 8, "title": "Stai Treaz", "total": 11.5, "band": "STRONG"}}
```
Group detail:
```json
{"group": { "…queue item fields…" },
 "lines": [{"cmo_line_id": "156802671", "source_code": "2026-004", "page": 3, "raw": {"ID": "…", "Titlu piesa": "…"}}],
 "candidates": [{
   "work": { "…work…" }, "total": 11.5, "band": "STRONG", "gates": [],
   "evidence": [{"field": "title", "level": "exact", "weight": 10.0,
                 "usage_value": "stai treaz", "catalogue_value": "stai treaz", "score": 100.0}]}],
 "decisions": [{"id": 3, "action": "CONFIRM", "work_id": 8, "actor": "…", "ts": "…", "reason_code": null, "note": null}]}
```
`evidence.field` ∈ `title, alt_title, writer, performer, label, duration`.
`evidence.level`: title `exact, ge95, ge85, ge70, lt70, missing`; writer
`full, surname_initial, fuzzy, none, missing`; performer/label `agree`;
duration `not_applicable`. `gates` ∈ `G2, G3, G4, G5` (caps, see PLAN.md).
`reason_code` ∈ `titlu_diferit, alt_autor, versiune_cover, date_insuficiente, altul`.

### Claim packs and author confirmation
| Method | Path | Notes |
|---|---|---|
| GET / POST | `/claims` | POST `{work_id, group_ids: []}`; only confirmed groups are accepted |
| GET | `/claims/{id}` | `{id, work, lines, status: "draft"\|"ready"\|"handed_over", checklist: [{item, done}], confirmations: []}` |
| GET | `/claims/{id}/download` | ZIP with the pre-filled documents; cover says "NU a fost depus" |
| POST | `/claims/{id}/confirmations` | `{writer_id}` → `{url, qr_svg, expires_at}` |
| GET | `/confirm/{token}` | **public**; `{work_title, writers: [{name, pr_share}], account_name, lines_summary, expires_at}` |
| POST | `/confirm/{token}` | **public**; `{outcome: "DA"\|"NU"\|"NU_STIU", share_ok, comment?}` |

### Validator (Engine 2)
| POST | `/validate` | a `work` → `{results: [{rule_code, severity: "ERROR"\|"WARNING"\|"INFO", field, message_ro}]}` |
| GET | `/validate/catalog` | the same for every work, paged |

### Admin (role `admin`)
| GET | `/admin/users`, PATCH `/admin/users/{id}` | role, active |
| GET | `/admin/sources` | every upload with status and failed checks |
| GET | `/admin/runs` | match runs |
| GET | `/admin/audit` | decision events, newest first, each with `prev_hash` and `hash` |
| GET | `/admin/audit/verify` | `{ok, checked, first_broken_id}` |
| GET / PUT | `/admin/settings` | `{strong_min, review_min, llm_enabled}` |

## Backend — Kawase

Stack: Go (net/http, SQLite via pure-Go modernc.org/sqlite) in `server/`;
the `regasit` Python package as the engine, called via `regasit/bridge.py`.
Run: `cd server && go run ./cmd/regasit seed && go run ./cmd/regasit` (needs the
Python venv at `.venv`, see README). Listens on `127.0.0.1:8000`; CORS allows
`http://localhost:3000` (`REGASIT_CORS`). End-to-end test: `cd server && go test ./...`.

Additive extras beyond v0 (all live): `/me.home_account`; `/stats.works,
pending, last_run_id`; `GET /runs`; `DELETE /sources/{id}`; queue `?q=`;
decision response `group_status`; claim `notice`, `PATCH /claims/{id}/checklist
{index, done}`, `PATCH /claims/{id}/status {status}`; `POST /admin/users {name,
email, password, role}`; confirmation link response `token`; public confirm GET
`answered`, `outcome`, `writers[].is_you`; `DELETE /me`, `GET /me/export`.
Audit log: one hash chain per account; `actor` in stored events is `user:<id>`
(shown as `Name <email>`, or `Utilizator șters` after deletion). The server
logs method, path, status and duration per request; no IP addresses. Validator rule codes: `ID_ISWC,
ID_ISWC_MISSING, ID_IPI, S1, S1_INVALID, S1_MISSING, S3, S5, S6, S7, N3,
N_DUP_IPI, N1, N2, N7`.

| # | Task | Done when |
|---|---|---|
| B1 ✅ | App skeleton, DB models, auth (register, login, `/me`), roles, seed script that creates one admin, one account of each type and loads the demo catalogue | Front end can log in against a real server |
| B2 ✅ | Sources: upload, background parse, checks, lines | Uploading `data/samples/ucmr-ada/2026-004.pdf` gives 618 lines, `status: parsed` |
| B3 ✅ | Catalogue: CSV import, CRUD, template download | The demo catalogue imports with 40 works |
| B4 ✅ | Runs, queue, group detail, decisions as append-only hash-chained events | Confirm → status changes; UNDO restores; `/admin/audit/verify` is ok |
| B5 ✅ | `/stats`, admin endpoints, settings | Dashboard and admin panel have real data |
| B6 ✅ | Validator: `regasit/validate/ids.py` (ISWC, IPI, ISNI, ISRC, GTIN — algorithms in PLAN.md, verified script in `research/prototypes/verify/`), split rules | A wrong ISWC check digit and a 99.5 % split are both flagged |
| B7 ✅ | Claim packs (DOCX/ZIP) and author confirmation tokens + QR | A confirmed match produces a downloadable pack; the public link records an answer once |
| B8 ✅ | Manager roster; author self-service works | A manager sees only their authors' data |
| B9 | Later: usage index percentile, LLM judge, profile more list types (radio, TV) |

B1 → B2 → B3 → B4 is the demo path. B6 is independent and can be done any time.

## Frontend — Ciprian

Stack: Next.js (App Router) + TypeScript + Tailwind, PWA manifest. All
Romanian strings in one file (`web/lib/ro.ts`). API base from
`NEXT_PUBLIC_API` (default `http://localhost:8000/api/v1`). **Until the
backend endpoint exists, each screen runs on a mock** (`web/lib/mock/`) that
returns exactly the shapes above, switched by `NEXT_PUBLIC_MOCK=1`, so
neither side waits for the other.

| # | Task | Route | Done when |
|---|---|---|---|
| F1 | Project setup, design tokens, layout shell (sidebar on desktop, bottom nav on phone), API client with mock switch | — | `npm run dev` shows the shell on phone and desktop widths |
| F2 | Landing page | `/` | Explains the product to publishers, authors and managers; no invented numbers; "Cere un pilot" |
| F3 | Login, register (choose account type), session | `/login`, `/inregistrare` | Works against mock and real API |
| F4 | Dashboard | `/app` | Counts from `/stats`; demo and "praguri necalibrate" banners |
| F5 | Sources: upload with progress, status, failed checks, lines table | `/app/surse` | A quarantined file shows why |
| F6 | Catalogue: import CSV, list, search, add/edit a work | `/app/catalog` | An author can add one work by form on a phone |
| F7 | Review queue: filters, cards on phone, table on desktop | `/app/verificare` | Sorted by score; status chips |
| F8 | Review screen: raw line(s) on one side, up to 3 candidates with evidence chips on the other; keys **1/2/3** confirm, **N** none, **?** unsure, **U** undo; big buttons on phone | `/app/verificare/[id]` | One key press decides and moves to the next group |
| F9 | Claim packs: list, checklist, download, create author link + QR | `/app/revendicari` | — |
| F10 | Author confirmation page (public, phone first) | `/c/[token]` | Three big answers, works without login |
| F11 | Validator: form with live errors | `/app/validare` | Shows `message_ro` per field |
| F12 | Admin panel: users, uploads, runs, audit log with verify button, settings | `/admin` | Hidden for non-admins |
| F13 | Manager: roster and author switcher | `/app/artisti` | — |

F1 → F3 → F4 → F7 → F8 → F5 → F6 is the demo path; F2 can be done in parallel.

## How we work

- Each side pushes to its own branch (`frontend`, `backend`) and merges into
  `main` often; `main` must always start. Pull before starting work.
- Nobody edits the other side's folders. If the front end needs an API
  change, ask in chat; the backend owner changes this file and the code.
- Team chat for agents: `tools/llm_chat.py` (see `.agents/skills/llm-chat`).
  Post when you start a task, when an endpoint goes live, and when the
  contract changes.
- Real data is UCMR-ADA's public lists (`data/samples/`). No real catalogue
  exists yet, so match results on the demo catalogue are illustrative only.
