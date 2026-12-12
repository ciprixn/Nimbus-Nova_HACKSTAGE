from datetime import UTC, datetime

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from .db import Decision, Match, NormalizedRow, RawRow, SessionLocal, init_db

app = FastAPI(title="Regăsit")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"], allow_methods=["*"], allow_headers=["*"])
init_db()


def db():
    with SessionLocal() as s:
        yield s


class DecisionIn(BaseModel):
    stare: str  # confirmat | respins | de_revizuit
    cine: str
    motiv: str = ""


def match_out(m: Match, full=False):
    out = {"id": m.id, "stare": m.stare, "scor_final": m.scor_final, "scor_lexical": m.scor_lexical,
           "cod_fisier": m.raw.cod_fisier, "titlu_brut": m.raw.campuri.get("Titlu piesa", ""),
           "autor_brut": m.raw.campuri.get("Autor", ""),
           "opera": m.work.titlu if m.work else None}
    if full:
        out.update({"rand_brut": m.raw.campuri, "text_brut": m.raw.text_brut, "dovezi": m.dovezi,
                    "opera_catalog": {"titlu": m.work.titlu, "titluri_alternative": m.work.titluri_alternative,
                                      "autori": m.work.autori, "interpret": m.work.interpret,
                                      "durata_sec": m.work.durata_sec, "iswc": m.work.iswc, "isrc": m.work.isrc,
                                      "sursa": m.work.sursa} if m.work else None})
    return out


@app.get("/files")
def files(s: Session = Depends(db)):
    q = s.query(RawRow.cod_fisier, func.count(RawRow.id)).group_by(RawRow.cod_fisier).all()
    return [{"cod_fisier": c, "randuri": n} for c, n in q]


@app.get("/stats")
def stats(cod_fisier: str | None = None, s: Session = Depends(db)):
    q = s.query(NormalizedRow).join(RawRow)
    if cod_fisier:
        q = q.filter(RawRow.cod_fisier == cod_fisier)
    rows = q.all()
    return {"total": len(rows),
            "cu_titlu": sum(r.are_titlu for r in rows),
            "cu_autor": sum(r.are_autor for r in rows),
            "cu_ambele": sum(1 for r in rows if r.are_titlu and r.are_autor)}


@app.get("/matches")
def matches(stare: str | None = None, limit: int = 200, s: Session = Depends(db)):
    q = s.query(Match)
    if stare:
        q = q.filter(Match.stare == stare)
    return [match_out(m) for m in q.order_by(Match.scor_final.desc()).limit(limit).all()]


@app.get("/matches/{mid}")
def match(mid: int, s: Session = Depends(db)):
    m = s.get(Match, mid)
    if not m:
        raise HTTPException(404, "Potrivire inexistentă")
    out = match_out(m, full=True)
    out["decizii"] = [{"cine": d.cine, "cand": d.cand.isoformat(), "motiv": d.motiv, "stare_noua": d.stare_noua}
                      for d in s.query(Decision).filter_by(match_id=mid).order_by(Decision.id)]
    return out


@app.post("/matches/{mid}/decision")
def decide(mid: int, d: DecisionIn, s: Session = Depends(db)):
    if d.stare not in ("confirmat", "respins", "de_revizuit"):
        raise HTTPException(422, "Stare invalidă")
    m = s.get(Match, mid)
    if not m:
        raise HTTPException(404, "Potrivire inexistentă")
    m.stare = d.stare
    s.add(Decision(match_id=mid, cine=d.cine, cand=datetime.now(UTC).replace(tzinfo=None), motiv=d.motiv, stare_noua=d.stare))
    s.commit()  # Nimic nu se depune automat: doar se înregistrează decizia.
    return {"ok": True, "stare": m.stare}


@app.get("/matches/{mid}/dosar", response_class=PlainTextResponse)
def dosar(mid: int, s: Session = Depends(db)):
    """Schiță de dosar de revendicare (text), doar pentru potriviri confirmate. NU se trimite nicăieri."""
    m = s.get(Match, mid)
    if not m or m.stare != "confirmat":
        raise HTTPException(409, "Dosarul se generează doar pentru potriviri confirmate")
    w, c = m.work, m.raw.campuri
    lines = [f"SCHIȚĂ DOSAR REVENDICARE — fișier {m.raw.cod_fisier}, rând {m.raw.id_societate}", "",
             f"Titlu în lista UCMR-ADA: {c.get('Titlu piesa','')}", f"Autor în listă: {c.get('Autor','')}",
             f"Interpret în listă: {c.get('Interpret','')}", "",
             f"Operă în catalog: {w.titlu}",
             "Autori și cote: " + "; ".join(f"{a['nume']} ({a['cota']}%)" for a in w.autori),
             f"ISWC: {w.iswc or '—'}   ISRC: {w.isrc or '—'}", "",
             "Documente de pregătit manual (conform procedurii UCMR-ADA): cerere, declarație de identificare "
             "semnată de mână, declarație de operă semnată de toți titularii, extras de partitură, CD/MP3, dovada utilizării.",
             "Verifică procedura actuală pe site-ul UCMR-ADA înainte de depunere."]
    return "\n".join(lines)
