<p align="center"><strong>English</strong> &nbsp;·&nbsp; <a href="README.ro.md" lang="ro">Română</a></p>

<h1 align="center">
  <a href="https://repertus.nimbusnova.cc/"><img src="docs/assets/repertus.svg" width="100%" alt="Repertus — Muzica ta, regăsită. Built by Nimbus Nova for HACKSTAGE 2026"></a>
</h1>

<p align="center">
  <a href="https://repertus.nimbusnova.cc/"><img src="docs/assets/live.svg" alt="Open Repertus" height="42"></a>
  <a href="#local-demo"><img src="docs/assets/play.svg" alt="Run local demo" height="42"></a>
  <a href="#developer-setup"><img src="docs/assets/code.svg" alt="Developer setup" height="42"></a>
</p>

**Repertus helps songwriters, publishers and managers find their music in UCMR-ADA’s public lists of unidentified works.** Import your catalogue, compare suggested matches against the original PDF rows and prepare a claim for the works you confirm.

Built by [Nimbus Nova](https://nimbusnova.cc/#projects) for **HACKSTAGE 2026**. The interface is in Romanian.

Follow Nimbus Nova on [Instagram @nimbusnova5](https://www.instagram.com/nimbusnova5/) and [TikTok @nimbusnova0](https://www.tiktok.com/@nimbusnova0).

## Demo trailer

Follow “Stai Treaz” from two festival lists to a draft claim in **1:02**.

https://github.com/user-attachments/assets/7637db72-d7a5-4103-9a13-196b4f50bf31

<sub>Music provided by NoCopyrightSounds · <a href="https://ncs.io/Royalty">Egzod, Maestro Chives, Neoni – Royalty [NCS Release]</a></sub>

## Get started

| Where to start | What you can do |
| --- | --- |
| **[Live app · repertus.nimbusnova.cc](https://repertus.nimbusnova.cc/)** | [Create an account](https://repertus.nimbusnova.cc/inregistrare) or [sign in](https://repertus.nimbusnova.cc/login) to work with your own catalogue. |
| **[Local demo](#local-demo)** | Explore 40 screens across four roles with sample data and automatic sign-in. |
| **[Deployment](#deployment)** | Check the [live API version](https://repertus.nimbusnova.cc/api/v1/health) or follow the [build and deploy runs](https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE/actions/workflows/deploy.yml). |

## One song, two festivals

The three sample PDFs contain **2,006 rows**. One song, **“Stai Treaz” by Cojo**, appears in both the [Neversea list, page 3](data/samples/ucmr-ada/2026-003.pdf#page=3) and the [Untold list, page 10](data/samples/ucmr-ada/2026-004.pdf#page=10).

Repertus groups the two uses and puts the source beside the catalogue entry. Here, the title and writer match. The performer adds context, but a performer’s name alone can’t establish a match.

[![Repertus compares the two source rows for Stai Treaz with the catalogue, showing title, writer and performer evidence alongside the review controls.](docs/assets/review.png)](docs/assets/review.png)

A reviewer can confirm the work, reject the suggestion or leave it uncertain. For a confirmed work, Repertus builds a ZIP with a **Word claim form**, **source rows in CSV** and **filing instructions**. An optional author link lets the writer review the claim before signing.

> [!IMPORTANT]
> Repertus prepares the paperwork. You verify the details, sign and submit it yourself. The usage index does not estimate royalties.

## Local demo

Install **Python 3.11+** (3.12 recommended), **Go** with toolchain downloads enabled for [the required version](server/go.mod), and **Node.js 22+** with npm.

```sh
git clone https://github.com/ciprixn/Nimbus-Nova_HACKSTAGE.git
cd Nimbus-Nova_HACKSTAGE
python3 scripts/demo.py
```

On Windows, use `py -3.12 scripts/demo.py` for the last command. The first run downloads dependencies. If installed, `uv` sets up Python 3.12.

**Open [localhost:3186/demo](http://localhost:3186/demo)** when Next.js is ready. Choose any screen to enter the corresponding role. Use **Demo** to return to the menu. No account, credentials file or external API key is required.

### Try the review workflow

1. Open the [publisher dashboard](http://localhost:3186/app?as=editura). Explore the [40-work catalogue](http://localhost:3186/app/catalog?as=editura) and [three processed PDFs](http://localhost:3186/app/surse?as=editura).
2. In [Potriviri](http://localhost:3186/app/verificare?as=editura), open **Stai Treaz**. Expand the second source row and compare the title and writer. Choose **Confirmă această operă**.
3. Return to [confirmed matches](http://localhost:3186/app/verificare?status=confirmed&as=editura), reopen the song and select **Pregătește dosar**. Download the ZIP and check both festival entries in `linii.csv`.

| Explore another view | What to try |
| --- | --- |
| [Author](http://localhost:3186/app?as=autor) | Review a personal catalogue. Open **Confirmare autor** from the [demo menu](http://localhost:3186/demo) to see the author’s side of a claim. |
| [Manager](http://localhost:3186/app/artisti?as=manager) | Open a represented artist’s workspace. |
| [Claim packs](http://localhost:3186/app/revendicari?as=editura) | Inspect a prebuilt draft and its checklist without making a decision first. |
| [Platform admin](http://localhost:3186/admin) | Inspect sessions, support tickets, matching runs, audit history and the manual revenue ledger. |

<details>
<summary><strong>How the demo handles data</strong></summary>

The [launcher](scripts/demo.py) starts the web app on port `3186` and the API on `8186`, both on loopback. It creates a temporary SQLite database, generates separate admin and user passwords, imports the PDFs, runs matching and confirms one sample work to populate the claim screens.

Use sample material only and keep the demo on your own computer. **Ctrl+C** stops both services. Each launch starts fresh. Production builds disable the demo menu and its automatic sign-in endpoint.

The [demo catalogue](data/demo_catalog/catalog_demo.csv) comes from one of the source lists. This example illustrates the workflow. It cannot measure matching accuracy, and the scoring thresholds are uncalibrated.

</details>

## How matching works

| Stage | What Repertus does |
| --- | --- |
| **Import** | Reads Excel or CSV catalogues and UCMR-ADA *Neidentificate* PDFs. Start with the [catalogue template](data/catalog.template.csv). |
| **Reconstruct** | Uses PDF cell borders to rebuild tables, validates rows and groups repeated uses while retaining their source references. |
| **Compare** | Normalizes names and titles, finds candidates and scores each piece of evidence. Short or common titles require stronger writer evidence. |
| **Review** | Shows the evidence behind each suggestion and records decisions and reversals in a separate hash chain for each account. |
| **Export** | Packages confirmed works with supporting rows and instructions for manual filing. |

## Developer setup

The [Next.js and TypeScript frontend](web/) calls the [Go API](server/) under `/api/v1`. Go stores account and review data in SQLite and calls the [Python matching engine](regasit/) through `python -m regasit.bridge`. The package, CLI, local accounts and environment variables retain the original `regasit` name for compatibility.

For a persistent database and regular sign-in, stop the demo and open two terminals at the repository root.

**Terminal 1 · Python engine and Go API**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -e ".[dev]"
cd server
go run ./cmd/regasit seed
go run ./cmd/regasit
```

**Terminal 2 · Web app**

```sh
cd web
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and check [API health on port 8000](http://localhost:8000/api/v1/health). On Windows, use `.venv\Scripts\python.exe` for the virtual environment’s interpreter.

<details>
<summary><strong>Local accounts and configuration</strong></summary>

| Role | Seeded email |
| --- | --- |
| Publisher | `editura@regasit.local` |
| Author | `autor@regasit.local` |
| Manager | `manager@regasit.local` |
| Platform admin | `admin@regasit.local` |

By default, the seed command prints the local password. If you set `REGASIT_SEED_PASSWORD`, set a distinct `REGASIT_ADMIN_PASSWORD` before seeding. Never reuse development credentials on a public server.

</details>

### Tests and checks

Run from the repository root after installing the development dependencies.

```sh
.venv/bin/python -m pytest -q
(cd server && go vet ./... && go test ./...)
(cd web && npm run lint && npm run build)
```

To inspect the PDF parser independently, export the Untold sample to CSV.

```sh
.venv/bin/python -m regasit.ingest.ucmr_pdf data/samples/ucmr-ada/2026-004.pdf --csv out.csv
```

## Deployment

**[repertus.nimbusnova.cc](https://repertus.nimbusnova.cc/)** serves the web app and API from the same origin. The [original Regăsit address](https://regasit.nimbusnova.cc/) stays available for existing links.

The [GitHub Actions workflow](.github/workflows/deploy.yml) runs Python tests, Go vet and tests, frontend linting and a production build. After checks pass on `main`, the workflow triggers the [VPS deployment](deploy/deploy.sh) and verifies the deployed commit through the [health endpoint](https://repertus.nimbusnova.cc/api/v1/health). Pull requests run checks only.

## Project notes

[API contract and team ownership](docs/SPLIT.md) · [Product plan](PLAN.md) · [Sample data](data/samples/) · [Research](docs/research/) · [Prototypes](research/prototypes/) · [MIT license](LICENSE)
