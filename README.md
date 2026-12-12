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
