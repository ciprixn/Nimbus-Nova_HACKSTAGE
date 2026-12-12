from __future__ import annotations

import hashlib

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from ..db import DATA_DIR, get_db
from ..deps import ApiError, Scope, can_write, page_params, paged, scope
from ..jobs import parse_source, pool
from ..models import Line, Source
from ..serializers import source_out

router = APIRouter(tags=["sources"])
MAX_BYTES = 50 * 1024 * 1024
UPLOADS = DATA_DIR / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)


@router.post("/sources")
async def upload(file: UploadFile = File(...), s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise ApiError(413, "too_large", "Fișierul depășește 50 MB.")
    name = (file.filename or "lista").rsplit("/", 1)[-1]
    is_pdf = data[:5] == b"%PDF-"
    is_csv = name.lower().endswith(".csv")
    if not (is_pdf or is_csv):
        raise ApiError(415, "unsupported", "Sunt acceptate doar liste UCMR-ADA în format PDF sau CSV.")
    sha = hashlib.sha256(data).hexdigest()
    existing = db.query(Source).filter(Source.account_id == s.account_id, Source.sha256 == sha).first()
    if existing:
        return source_out(existing)
    path = UPLOADS / f"{sha}{'.pdf' if is_pdf else '.csv'}"
    path.write_bytes(data)
    stem = name.rsplit(".", 1)[0]
    src = Source(account_id=s.account_id, filename=name, path=str(path), sha256=sha,
                 code=stem if stem[:2] == "20" else "", status="parsing", uploaded_by=s.actor)
    db.add(src)
    db.commit()
    pool.submit(parse_source, src.id)
    return source_out(src)


@router.get("/sources")
def list_sources(s: Scope = Depends(scope), db: Session = Depends(get_db), pp=Depends(page_params)):
    q = db.query(Source).filter(Source.account_id == s.account_id).order_by(Source.id.desc())
    return paged(q, *pp, source_out)


def _get(db: Session, s: Scope, source_id: int) -> Source:
    src = db.get(Source, source_id)
    if not src or src.account_id != s.account_id:
        raise ApiError(404, "not_found", "Lista nu a fost găsită.")
    return src


@router.get("/sources/{source_id}")
def get_source(source_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db)):
    return source_out(_get(db, s, source_id))


@router.delete("/sources/{source_id}")
def delete_source(source_id: int, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    src = _get(db, s, source_id)
    db.query(Line).filter(Line.source_id == src.id).delete()
    db.delete(src)
    db.commit()
    return {"ok": True}


@router.get("/sources/{source_id}/lines")
def lines(source_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db), pp=Depends(page_params)):
    src = _get(db, s, source_id)
    q = db.query(Line).filter(Line.source_id == src.id).order_by(Line.id)
    return paged(q, *pp, lambda l: {"cmo_line_id": l.cmo_line_id, "page": l.page, "raw": l.raw, "flags": l.flags})
