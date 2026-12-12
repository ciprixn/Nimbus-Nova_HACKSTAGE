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

```bash
uv venv -p 3.12 .venv && uv pip install -p .venv -e ".[api,dev]"
.venv/bin/python -m scripts.seed          # demo users, password "regasit-demo"
.venv/bin/uvicorn api.main:app --port 8000
.venv/bin/python -m pytest -q
```

Docs at `http://localhost:8000/api/v1/docs`. Contract: `docs/SPLIT.md`.
Env: `REGASIT_DATA` (db + uploads, default `var/`), `REGASIT_DB`, `REGASIT_SECRET`,
`REGASIT_CORS` (comma list, default `http://localhost:3000`), `REGASIT_PUBLIC_URL`
(base for author confirmation links).
