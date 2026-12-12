from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from regasit.catalog.io import COLUMNS, SHARE_TOLERANCE

from ..db import get_db
from ..deps import ApiError, Scope, can_write, page_params, paged, scope
from ..models import Work, WorkWriter
from ..serializers import work_out

router = APIRouter(tags=["catalog"])

TEMPLATE_EXAMPLE = [
    "W0001", "Exemplu titlu", "Titlu alternativ", "T-034524680-1", "Popescu", "Ion", "CA",
    "00012345678", "100", "Interpret Exemplu", "Casa de discuri", "",
]


class WriterIn(BaseModel):
    last_name: str = Field(min_length=1)
    first_name: str = ""
    role: str = ""
    ipi: str = ""
    pr_share: float | None = None


class WorkIn(BaseModel):
    work_no: str | None = None
    title: str = Field(min_length=1)
    alt_titles: list[str] = []
    iswc: str = ""
    writers: list[WriterIn] = []
    performers: list[str] = []
    label: str = ""
    nota: str = ""


@router.get("/catalog/template.csv")
def template():
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(COLUMNS)
    w.writerow(TEMPLATE_EXAMPLE)
    return Response(buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="catalog_template.csv"'})


def _multi(s: str) -> list[str]:
    return [p.strip() for p in (s or "").split("|") if p.strip()]


def import_csv_text(db: Session, account_id: int, text: str) -> dict:
    """Upsert works by work_no; a re-imported work replaces its writers."""
    reader = csv.DictReader(io.StringIO(text))
    missing = [c for c in ("work_no", "title", "writer_last_name") if c not in (reader.fieldnames or [])]
    if missing:
        raise ApiError(422, "bad_columns", f"Lipsesc coloanele: {', '.join(missing)}.")
    warnings: list[str] = []
    works: dict[str, Work] = {}
    existing = {w.work_no: w for w in db.query(Work).filter(Work.account_id == account_id)}
    for n, row in enumerate(reader, start=2):
        row = {k: (v or "").strip() for k, v in row.items() if k}
        no = row.get("work_no", "")
        if not no:
            warnings.append(f"rândul {n}: lipsește work_no, ignorat")
            continue
        work = works.get(no)
        if work is None:
            if not row.get("title"):
                warnings.append(f"rândul {n}: lucrarea {no} nu are titlu")
            work = existing.get(no) or Work(account_id=account_id, work_no=no)
            work.title = row.get("title", "")
            work.alt_titles = _multi(row.get("alt_titles", ""))
            work.iswc = row.get("iswc", "")
            work.performers = _multi(row.get("performers", ""))
            work.label = row.get("label", "")
            work.nota = row.get("nota", "")
            work.writers = []
            if work.id is None:
                db.add(work)
            works[no] = work
        if row.get("writer_last_name"):
            share = None
            if row.get("pr_share"):
                try:
                    share = float(row["pr_share"].replace(",", "."))
                except ValueError:
                    warnings.append(f"rândul {n}: pr_share {row['pr_share']!r} nu este un număr")
            work.writers.append(WorkWriter(
                last_name=row["writer_last_name"], first_name=row.get("writer_first_name", ""),
                role=row.get("writer_role", ""), ipi=row.get("writer_ipi", ""), pr_share=share))
    for work in works.values():
        if not work.writers:
            warnings.append(f"lucrarea {work.work_no}: fără autori")
        shares = [w.pr_share for w in work.writers]
        if shares and all(x is not None for x in shares):
            total = sum(shares)
            if total and abs(total - 100) > SHARE_TOLERANCE:
                warnings.append(f"lucrarea {work.work_no}: cotele autorilor totalizează {total:g}, nu 100")
    db.commit()
    return {"works": len(works), "warnings": warnings}


@router.post("/catalog/import")
async def import_csv(file: UploadFile = File(...), s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ApiError(422, "encoding", "Fișierul CSV trebuie să fie în UTF-8.")
    return import_csv_text(db, s.account_id, text)


@router.get("/catalog/works")
def list_works(q: str = Query(""), s: Scope = Depends(scope), db: Session = Depends(get_db),
               pp=Depends(page_params)):
    query = db.query(Work).filter(Work.account_id == s.account_id)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Work.title.ilike(like), Work.work_no.ilike(like), Work.iswc.ilike(like),
                                 Work.writers.any(WorkWriter.last_name.ilike(like))))
    return paged(query.order_by(Work.work_no), *pp, work_out)


def _get(db: Session, s: Scope, work_id: int) -> Work:
    w = db.get(Work, work_id)
    if not w or w.account_id != s.account_id:
        raise ApiError(404, "not_found", "Lucrarea nu a fost găsită.")
    return w


def _apply(w: Work, body: WorkIn) -> None:
    w.title = body.title.strip()
    w.alt_titles = [t.strip() for t in body.alt_titles if t.strip()]
    w.iswc = body.iswc.strip()
    w.performers = [p.strip() for p in body.performers if p.strip()]
    w.label = body.label.strip()
    w.nota = body.nota
    w.writers = [WorkWriter(**x.model_dump()) for x in body.writers]


@router.post("/catalog/works")
def create_work(body: WorkIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    no = (body.work_no or "").strip()
    if not no:
        n = db.query(Work).filter(Work.account_id == s.account_id).count() + 1
        no = f"W{n:05d}"
        while db.query(Work.id).filter(Work.account_id == s.account_id, Work.work_no == no).first():
            n += 1
            no = f"W{n:05d}"
    elif db.query(Work.id).filter(Work.account_id == s.account_id, Work.work_no == no).first():
        raise ApiError(409, "duplicate", f"Există deja o lucrare cu numărul {no}.")
    w = Work(account_id=s.account_id, work_no=no)
    _apply(w, body)
    db.add(w)
    db.commit()
    return work_out(w)


@router.get("/catalog/works/{work_id}")
def get_work(work_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db)):
    return work_out(_get(db, s, work_id))


@router.put("/catalog/works/{work_id}")
def update_work(work_id: int, body: WorkIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    w = _get(db, s, work_id)
    if body.work_no and body.work_no.strip() != w.work_no:
        if db.query(Work.id).filter(Work.account_id == s.account_id, Work.work_no == body.work_no.strip()).first():
            raise ApiError(409, "duplicate", f"Există deja o lucrare cu numărul {body.work_no}.")
        w.work_no = body.work_no.strip()
    _apply(w, body)
    db.commit()
    return work_out(w)


@router.delete("/catalog/works/{work_id}")
def delete_work(work_id: int, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    w = _get(db, s, work_id)
    db.delete(w)
    db.commit()
    return {"ok": True}
