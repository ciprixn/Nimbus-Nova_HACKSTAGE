# Publishing Intelligence & Royalty Recovery

Echipa **Nimbus Nova** — HACKSTAGE 2026 (Global Records Group), provocarea "Tools for Artists & Talents".

Unealtă web care compară listele de opere neidentificate ale organismelor de gestiune colectivă cu catalogul unui publisher, oferă scoruri de încredere, trimite cazurile incerte la verificare umană și pregătește dosare de revendicare. **Nimic nu se depune automat.**

## Structură
- `backend/` — Python 3.11, FastAPI, pandas, SQLite/SQLAlchemy
- `frontend/` — Next.js, TypeScript, Tailwind
- `data/` — date locale (nu se comit fișiere reale; vezi `.gitignore`), `catalog.template.csv` = șablon cu rânduri fictive
- `docs/prompt-faza-1.md` — specificația Fazei 1

## Reguli
- Tot codul aplicației se scrie doar în timpul celor 24h de hackathon.
- Fără date inventate; fără sume în lei în UI; fără depunere automată de revendicări.

## Rulare locală
```bash
# 1. Date: pune fișierele UCMR-ADA în data/raw/ și copiază data/catalog.template.csv -> data/catalog.csv (șterge rândurile EXEMPLU FICTIV)
# 2. Backend
cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cd .. && PYTHONPATH=backend python -m app.ingest && PYTHONPATH=backend python -m app.matching
PYTHONPATH=backend uvicorn app.main:app --reload --port 8000
# 3. Frontend (alt terminal)
cd frontend && npm install && npm run dev      # http://localhost:3000
# Teste
cd backend && PYTHONPATH=. pytest -q
```
Rulează comenzile backend din rădăcina repo-ului (baza de date: `data/regasit.db`).
**Atenție:** parserul de fișiere (CSV/TSV/XLSX/HTML) a fost scris fără acces la fișierele brute UCMR-ADA; verifică-l pe un fișier real.
