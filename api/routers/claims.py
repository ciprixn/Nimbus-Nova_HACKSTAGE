"""Claim packs and author pre-confirmation links. A pack is only prepared:
the app never files anything with UCMR-ADA."""

from __future__ import annotations

import csv
import io
import os
import secrets
import zipfile
from datetime import datetime, timedelta, timezone
from typing import Literal

import segno
from docx import Document
from fastapi import APIRouter, Depends
from fastapi.responses import Response
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import SECRET, ApiError, Scope, can_write, scope
from ..models import Account, Claim, Confirmation, Group, Line, Source, Work
from ..serializers import iso, work_out

router = APIRouter(tags=["claims"])

PUBLIC_URL = os.environ.get("REGASIT_PUBLIC_URL", "http://localhost:3000").rstrip("/")
LINK_DAYS = 14
NOT_FILED = "NU a fost depus — necesită semnături olografe"
_links = URLSafeTimedSerializer(SECRET, salt="confirm")

CHECKLIST = [
    "Verifică liniile din listă și lucrarea confirmată",
    "Verifică autorii și cotele",
    "Obține confirmarea autorilor (opțional, link sau cod QR)",
    "Tipărește și semnează olograf formularul",
    "Depune personal revendicarea la UCMR-ADA",
]


class ClaimIn(BaseModel):
    work_id: int
    group_ids: list[int] = Field(min_length=1)


class ChecklistIn(BaseModel):
    index: int
    done: bool


class StatusIn(BaseModel):
    status: Literal["draft", "ready", "handed_over"]


def _lines(db: Session, claim: Claim) -> list[dict]:
    groups = db.query(Group).filter(Group.id.in_(claim.group_ids or [-1])).all()
    line_ids = [i for g in groups for i in g.line_ids]
    lines = db.query(Line).filter(Line.id.in_(line_ids or [-1])).order_by(Line.id).all()
    codes = {s.id: s.code for s in db.query(Source).filter(Source.id.in_({l.source_id for l in lines} or [-1]))}
    return [{"cmo_line_id": l.cmo_line_id, "source_code": codes.get(l.source_id, ""), "page": l.page,
             "raw": l.raw} for l in lines]


def _conf_out(c: Confirmation, writer_name: str = "") -> dict:
    return {"id": c.id, "writer_id": c.writer_id, "writer_name": writer_name, "expires_at": iso(c.expires_at),
            "outcome": c.outcome, "share_ok": c.share_ok, "comment": c.comment,
            "answered_at": iso(c.answered_at)}


def claim_out(db: Session, c: Claim, with_lines: bool = True) -> dict:
    work = db.get(Work, c.work_id)
    names = {w.id: f"{w.first_name} {w.last_name}".strip() for w in work.writers}
    confs = db.query(Confirmation).filter(Confirmation.claim_id == c.id).order_by(Confirmation.id).all()
    out = {"id": c.id, "work": work_out(work), "group_ids": c.group_ids, "status": c.status,
           "checklist": c.checklist, "created_at": iso(c.created_at), "created_by": c.created_by,
           "notice": NOT_FILED,
           "confirmations": [_conf_out(x, names.get(x.writer_id, "")) for x in confs]}
    if with_lines:
        out["lines"] = _lines(db, c)
    else:
        out["line_count"] = sum(len(g.line_ids) for g in db.query(Group).filter(Group.id.in_(c.group_ids or [-1])))
    return out


def _get(db: Session, s: Scope, claim_id: int) -> Claim:
    c = db.get(Claim, claim_id)
    if not c or c.account_id != s.account_id:
        raise ApiError(404, "not_found", "Revendicarea nu a fost găsită.")
    return c


@router.get("/claims")
def list_claims(s: Scope = Depends(scope), db: Session = Depends(get_db)):
    items = db.query(Claim).filter(Claim.account_id == s.account_id).order_by(Claim.id.desc()).all()
    return {"items": [claim_out(db, c, with_lines=False) for c in items], "total": len(items),
            "page": 1, "page_size": len(items) or 50}


@router.post("/claims")
def create_claim(body: ClaimIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    work = db.get(Work, body.work_id)
    if not work or work.account_id != s.account_id:
        raise ApiError(404, "not_found", "Lucrarea nu a fost găsită.")
    groups = db.query(Group).filter(Group.id.in_(body.group_ids), Group.account_id == s.account_id).all()
    bad = [g.id for g in groups if g.status != "confirmed" or g.confirmed_work_id != work.id]
    missing = set(body.group_ids) - {g.id for g in groups}
    if bad or missing:
        raise ApiError(409, "not_confirmed",
                       "Doar grupurile confirmate pentru această lucrare pot intra într-o revendicare.")
    c = Claim(account_id=s.account_id, work_id=work.id, group_ids=sorted(set(body.group_ids)),
              checklist=[{"item": i, "done": False} for i in CHECKLIST], created_by=s.actor)
    db.add(c)
    db.commit()
    return claim_out(db, c)


@router.get("/claims/{claim_id}")
def get_claim(claim_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db)):
    return claim_out(db, _get(db, s, claim_id))


@router.patch("/claims/{claim_id}/checklist")
def tick(claim_id: int, body: ChecklistIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    c = _get(db, s, claim_id)
    items = [dict(x) for x in c.checklist]
    if not 0 <= body.index < len(items):
        raise ApiError(422, "bad_index", "Element inexistent.")
    items[body.index]["done"] = body.done
    c.checklist = items
    db.commit()
    return claim_out(db, c)


@router.patch("/claims/{claim_id}/status")
def set_status(claim_id: int, body: StatusIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    c = _get(db, s, claim_id)
    c.status = body.status
    db.commit()
    return claim_out(db, c)


def _docx(work: dict, account: Account, lines: list[dict], confs: list[dict]) -> bytes:
    d = Document()
    d.add_heading("Cerere de revendicare — opere neidentificate UCMR-ADA", level=1)
    p = d.add_paragraph()
    p.add_run(NOT_FILED).bold = True
    d.add_paragraph("Document pregătit de Regăsit. Potrivirea a fost confirmată de un om; "
                    "documentul trebuie verificat, semnat olograf și depus personal.")
    d.add_heading("Titular", level=2)
    d.add_paragraph(f"{account.name} ({account.type})")
    d.add_heading("Opera", level=2)
    d.add_paragraph(f"Titlu: {work['title']}")
    if work["alt_titles"]:
        d.add_paragraph("Titluri alternative: " + ", ".join(work["alt_titles"]))
    d.add_paragraph(f"ISWC: {work['iswc'] or '—'}    Nr. intern: {work['work_no']}")
    t = d.add_table(rows=1, cols=4)
    t.style = "Table Grid"
    for i, h in enumerate(["Autor", "Rol", "IPI", "Cotă (%)"]):
        t.rows[0].cells[i].text = h
    for w in work["writers"]:
        r = t.add_row().cells
        r[0].text = f"{w['first_name']} {w['last_name']}".strip()
        r[1].text = w["role"] or ""
        r[2].text = w["ipi"] or ""
        r[3].text = "" if w["pr_share"] is None else f"{w['pr_share']:g}"
    d.add_heading(f"Linii din listele de opere neidentificate ({len(lines)})", level=2)
    t = d.add_table(rows=1, cols=5)
    t.style = "Table Grid"
    for i, h in enumerate(["Listă", "ID linie", "Titlu în listă", "Autor în listă", "Interpret în listă"]):
        t.rows[0].cells[i].text = h
    for l in lines[:500]:
        r = t.add_row().cells
        r[0].text, r[1].text = l["source_code"], l["cmo_line_id"]
        r[2].text = l["raw"].get("Titlu piesa", "")
        r[3].text = l["raw"].get("Autor", "")
        r[4].text = l["raw"].get("Interpret", "")
    if len(lines) > 500:
        d.add_paragraph(f"… și încă {len(lines) - 500} linii (vezi linii.csv).")
    if confs:
        d.add_heading("Preconfirmări ale autorilor (nu înlocuiesc semnătura)", level=2)
        for c in confs:
            d.add_paragraph(f"{c['writer_name']}: {c['outcome'] or 'fără răspuns'}"
                            + (f" — {c['answered_at'][:10]}" if c["answered_at"] else ""))
    d.add_heading("Semnături", level=2)
    for w in work["writers"]:
        d.add_paragraph(f"{w['first_name']} {w['last_name']}".strip() + ": ______________________   Data: __________")
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


@router.get("/claims/{claim_id}/download")
def download(claim_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db)):
    c = _get(db, s, claim_id)
    data = claim_out(db, c)
    work, lines = data["work"], data["lines"]
    csv_buf = io.StringIO()
    wr = csv.writer(csv_buf)
    wr.writerow(["lista", "id_linie", "pagina", "titlu", "autor", "interpret"])
    for l in lines:
        wr.writerow([l["source_code"], l["cmo_line_id"], l["page"], l["raw"].get("Titlu piesa", ""),
                     l["raw"].get("Autor", ""), l["raw"].get("Interpret", "")])
    cover = (f"REGĂSIT — pachet de revendicare #{c.id}\n\n{NOT_FILED}.\n\n"
             f"Opera: {work['title']} ({work['work_no']})\nLinii: {len(lines)}\n"
             f"Pregătit la: {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC de {c.created_by}\n\n"
             "Aplicația nu depune nimic la UCMR-ADA. Verifică, semnează olograf și depune personal.\n")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("00_CITESTE_NU_A_FOST_DEPUS.txt", cover)
        z.writestr("cerere_revendicare.docx", _docx(work, s.account, lines, data["confirmations"]))
        z.writestr("linii.csv", "﻿" + csv_buf.getvalue())
    name = f"revendicare_{c.id}_{work['work_no']}.zip"
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


class ConfirmLinkIn(BaseModel):
    writer_id: int


@router.post("/claims/{claim_id}/confirmations")
def create_link(claim_id: int, body: ConfirmLinkIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    c = _get(db, s, claim_id)
    work = db.get(Work, c.work_id)
    if body.writer_id not in {w.id for w in work.writers}:
        raise ApiError(404, "not_found", "Autorul nu face parte din această operă.")
    nonce = secrets.token_hex(16)   # 128-bit, single use
    conf = Confirmation(claim_id=c.id, writer_id=body.writer_id, nonce=nonce,
                        expires_at=datetime.now(timezone.utc) + timedelta(days=LINK_DAYS))
    db.add(conf)
    db.commit()
    token = _links.dumps(nonce)
    url = f"{PUBLIC_URL}/c/{token}"
    return {"url": url, "token": token, "qr_svg": segno.make(url, error="m").svg_inline(scale=4),
            "expires_at": iso(conf.expires_at)}


# -- public --------------------------------------------------------------------

def _conf(db: Session, token: str) -> Confirmation:
    try:
        nonce = _links.loads(token, max_age=LINK_DAYS * 24 * 3600)
    except SignatureExpired:
        raise ApiError(410, "expired", "Linkul a expirat.")
    except BadSignature:
        raise ApiError(404, "not_found", "Link invalid.")
    conf = db.query(Confirmation).filter(Confirmation.nonce == nonce).first()
    if not conf:
        raise ApiError(404, "not_found", "Link invalid.")
    return conf


@router.get("/confirm/{token}", tags=["public"])
def public_get(token: str, db: Session = Depends(get_db)):
    conf = _conf(db, token)
    claim = db.get(Claim, conf.claim_id)
    work = db.get(Work, claim.work_id)
    acc = db.get(Account, claim.account_id)
    groups = db.query(Group).filter(Group.id.in_(claim.group_ids or [-1])).all()
    n = sum(len(g.line_ids) for g in groups)
    codes = sorted({c for g in groups for c in g.source_codes})
    return {
        "work_title": work.title,
        "writers": [{"name": f"{w.first_name} {w.last_name}".strip(), "pr_share": w.pr_share,
                     "is_you": w.id == conf.writer_id} for w in work.writers],
        "account_name": acc.name,
        "lines_summary": f"{n} linii din listele UCMR-ADA {', '.join(codes)}".strip(),
        "expires_at": iso(conf.expires_at),
        "answered": conf.outcome is not None,
        "outcome": conf.outcome,
        "notice": "Aceasta este o preconfirmare, nu o semnătură legală.",
    }


class ConfirmIn(BaseModel):
    outcome: Literal["DA", "NU", "NU_STIU"]
    share_ok: bool | None = None
    comment: str | None = Field(None, max_length=2000)


@router.post("/confirm/{token}", tags=["public"])
def public_answer(token: str, body: ConfirmIn, db: Session = Depends(get_db)):
    conf = _conf(db, token)
    if conf.outcome is not None:
        raise ApiError(409, "already_answered", "Ai răspuns deja. Mulțumim!")
    conf.outcome, conf.share_ok, conf.comment = body.outcome, body.share_ok, body.comment
    conf.answered_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "outcome": conf.outcome}
