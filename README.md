# Repertus

**Nimbus Nova · HACKSTAGE** · [Open Repertus](https://repertus.nimbusnova.cc)

Repertus helps songwriters, publishers and managers find their works in UCMR-ADA’s public lists of unidentified music. It compares each usage with a catalogue, shows the evidence for each suggestion and prepares documents for human review. The interface is in Romanian.

## Run the judges’ demo

Install **Python 3.11+** (3.12 recommended), **Go** (with toolchain downloads enabled for the version in [go.mod](server/go.mod)) and **Node.js 22+ with npm**. The first run downloads dependencies. If you have `uv`, the launcher uses it to set up Python 3.12.

From a fresh checkout, run:

```sh
git clone https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE.git
cd Nimbus-Nova_HACKSTAGE
python3 scripts/demo.py
```

Already cloned? Pull the latest `main` and run the last command. On Windows use `py -3.12 scripts/demo.py`.

Open **[localhost:3186/demo](http://localhost:3186/demo)** when Next.js is ready. The page links to 40 screens and selects a local demo account automatically. No production login, credentials file or external API key is needed. Use **Demo** to return to the screen list.

| Walkthrough | What to show |
| --- | --- |
| [Landing page](http://localhost:3186/) | Explore the animated record sleeves and switch motion off or on. |
| [Publisher dashboard](http://localhost:3186/app?as=editura) | Inspect the 40-work demo catalogue and three parsed sample lists. |
| [Review queue](http://localhost:3186/app/verificare?as=editura) | Open a suggestion and compare the title, writers and source rows. |
| [Claim packs](http://localhost:3186/app/revendicari?as=editura) | Inspect the example draft, download its ZIP and try the author confirmation link from the demo index. |
| [Manager roster](http://localhost:3186/app/artisti?as=manager) | Switch between represented authors. |
| [Admin console](http://localhost:3186/admin) | Explore users, session management, logs, matching runs, support, audit checks and the manual ledger. |

The launcher binds the website to loopback on port 3186 and the API on 8186. It creates a temporary SQLite database, generates separate passwords for the admin and demo users, imports the bundled PDFs and runs the matching engine. It simulates one confirmation in that database to populate the claim screens. **Press Ctrl+C to stop. Each launch starts fresh.** Use sample material only. Keep the demo on your own computer.

The demo catalogue is derived from one of the sample lists. Its results illustrate the workflow and cannot measure matching accuracy. The no-login screen picker and session endpoint are disabled in production builds.

## How matching works

1. Import an Excel or CSV catalogue and upload UCMR-ADA *Neidentificate* PDFs.
2. Repertus reconstructs the table from cell borders, validates the extracted rows and groups repeated uses.
3. The engine normalizes names and titles, finds candidates and scores evidence field by field. A performer alone cannot establish a match. Short or common titles without strong writer evidence are capped at review.
4. A reviewer confirms, rejects or marks suggestions as uncertain. Decisions and undo events are recorded in a hash chain per account.
5. For a confirmed work, prepare a ZIP with a Word document, source rows and instructions. An optional author link provides pre-confirmation.

**Nothing is filed automatically.** The scoring thresholds are uncalibrated. The usage index is relative and does not estimate royalties. The admin ledger records manual platform entries only.

## Development

The [Next.js frontend](web/) calls a [Go HTTP API](server/) under `/api/v1`. The API uses SQLite and calls the [Python engine](regasit/) through `python -m regasit.bridge`. The internal package, command, existing account identifiers and environment variables retain the `regasit` name for compatibility.

For a persistent developer database with regular sign-in, stop the demo and use two terminals. Run these commands from the repository root.

```sh
# Terminal 1 · engine and API
python3 -m venv .venv
.venv/bin/python -m pip install -e ".[dev]"
cd server
go run ./cmd/regasit seed
go run ./cmd/regasit
```

```sh
# Terminal 2 · frontend
cd web
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The default API listens at [localhost:8000/api/v1](http://localhost:8000/api/v1/health). Use `editura@regasit.local`, `autor@regasit.local`, `manager@regasit.local` or `admin@regasit.local` with the local password reported by the seed command. If setting `REGASIT_SEED_PASSWORD`, supply a distinct `REGASIT_ADMIN_PASSWORD` before seeding. Never reuse development credentials on a public server.

### Checks

```sh
.venv/bin/python -m pytest -q
(cd server && go vet ./... && go test ./...)
(cd web && npm run lint && npm run build)
```

On Windows the environment interpreter is `.venv\Scripts\python.exe`. To inspect the parser directly, run:

```sh
.venv/bin/python -m regasit.ingest.ucmr_pdf data/samples/ucmr-ada/2026-004.pdf --csv out.csv
```

## Deployment and project notes

The [GitHub Actions workflow](.github/workflows/deploy.yml) tests pushes to `main`, runs the frontend build, triggers the [VPS deploy](deploy/deploy.sh) and checks the live commit through [the health endpoint](https://repertus.nimbusnova.cc/api/v1/health). Production uses the same origin for the web app and API. [The previous address](https://regasit.nimbusnova.cc) remains available.

- [API contract and team ownership](docs/SPLIT.md)
- [Original product plan and research assumptions](PLAN.md)
- [Sample files](data/samples/) and [demo catalogue](data/demo_catalog/)
- [Research notes](docs/research/) and [early experiments](research/prototypes/)
