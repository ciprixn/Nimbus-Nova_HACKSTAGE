# nimbus nova cu diamante

Regăsit — Nimbus Nova @ HACKSTAGE

Starting over from a researched plan. Nothing is implemented yet.

- [docs/SPLIT.md](docs/SPLIT.md) — who builds what (frontend: Ciprian, backend: Kawase) and the API contract. Read this first.
- [PLAN.md](PLAN.md) — the full implementation plan (product, data, matching pipeline, validator, API, UI, milestones, risks, demo script).
- [docs/research/](docs/research/) — the five sets of research notes behind the plan, with sources and verification labels.
- [research/prototypes/](research/prototypes/) — throwaway scripts from the research (UCMR-ADA PDF table reconstruction, check-digit verification). Not production code.
- [data/samples/](data/samples/) — real public files used as parser test fixtures: three UCMR-ADA "Neidentificate" PDFs with their reconstructed CSVs, one CREDIDAM XLSX, two UCMR-ADA notices.

## Parser UCMR-ADA

```
python -m venv .venv
.venv/Scripts/python -m pip install -e .[dev]
.venv/Scripts/python -m regasit.ingest.ucmr_pdf data/samples/ucmr-ada/2026-004.pdf --csv out.csv
.venv/Scripts/python -m pytest -q
```

The parser rebuilds the table from the drawn cell borders (see `regasit/ingest/ucmr_pdf.py`). A file must pass its validation checks before it is imported.

## Backend (API)

Go API server in `server/` + Python engine in `regasit/`.

```bash
uv venv -p 3.12 .venv && uv pip install -p .venv -e ".[dev]"   # engine (Windows: .venv\Scripts\python.exe is found too)
cd server
go run ./cmd/regasit seed      # demo users, password "regasit-demo"
go run ./cmd/regasit           # http://127.0.0.1:8000/api/v1
go test ./...                  # API end-to-end
cd .. && .venv/bin/python -m pytest -q   # engine
```

Contract: `docs/SPLIT.md`. Env: `REGASIT_ADDR` (default `127.0.0.1:8000`),
`REGASIT_DATA` (db + uploads, default `var/`), `REGASIT_DB`, `REGASIT_SECRET`,
`REGASIT_PYTHON` (default `.venv` python, else `python3`), `REGASIT_ROOT`
(repo root, auto-detected), `REGASIT_CORS` (comma list, default
`http://localhost:3000`), `REGASIT_PUBLIC_URL` (base for author links).
Linux build for the VPS: `cd server && GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o regasit ./cmd/regasit`.
