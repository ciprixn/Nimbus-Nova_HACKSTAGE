from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .. import audit
from ..db import get_db
from ..deps import ApiError, Scope, can_write, page_params, scope
from ..jobs import pool, run_match
from ..models import DecisionEvent, Group, Line, Run, Source, Work
from ..serializers import iso, queue_item, work_out

router = APIRouter(tags=["review"])

REASONS = {"titlu_diferit", "alt_autor", "versiune_cover", "date_insuficiente", "altul"}


def run_out(r: Run) -> dict:
    return {"id": r.id, "status": r.status, "started_at": iso(r.started_at), "finished_at": iso(r.finished_at),
            "groups": r.groups, "candidates": r.candidates, "stats": r.stats or {}, "error": r.error,
            "started_by": r.started_by}


@router.post("/runs")
def start_run(s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    busy = db.query(Run).filter(Run.account_id == s.account_id, Run.status == "running").first()
    if busy:
        return run_out(busy)
    if not db.query(Work.id).filter(Work.account_id == s.account_id).first():
        raise ApiError(409, "empty_catalog", "Catalogul este gol. Importă lucrările înainte de potrivire.")
    if not db.query(Source.id).filter(Source.account_id == s.account_id, Source.status == "parsed").first():
        raise ApiError(409, "no_sources", "Nu există nicio listă procesată.")
    r = Run(account_id=s.account_id, started_by=s.actor)
    db.add(r)
    db.commit()
    pool.submit(run_match, r.id)
    return run_out(r)


@router.get("/runs")
def list_runs(s: Scope = Depends(scope), db: Session = Depends(get_db)):
    items = db.query(Run).filter(Run.account_id == s.account_id).order_by(Run.id.desc()).limit(50).all()
    return {"items": [run_out(r) for r in items], "total": len(items), "page": 1, "page_size": 50}


@router.get("/runs/{run_id}")
def get_run(run_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db)):
    r = db.get(Run, run_id)
    if not r or r.account_id != s.account_id:
        raise ApiError(404, "not_found", "Rularea nu a fost găsită.")
    return run_out(r)


def _works(db: Session, groups: list[Group]) -> dict[int, Work]:
    ids = {c["work_id"] for g in groups for c in g.candidates[:1]}
    return {w.id: w for w in db.query(Work).filter(Work.id.in_(ids or [-1]))}


@router.get("/review/queue")
def queue(
    band: Literal["STRONG", "REVIEW"] | None = None,
    status: Literal["pending", "confirmed", "rejected", "unsure"] | None = None,
    source_id: int | None = None,
    q: str = Query(""),
    s: Scope = Depends(scope), db: Session = Depends(get_db), pp=Depends(page_params),
):
    query = db.query(Group).filter(Group.account_id == s.account_id, Group.active.is_(True),
                                   Group.top_band.isnot(None))
    if band:
        query = query.filter(Group.top_band == band)
    if status:
        query = query.filter(Group.status == status)
    if q.strip():
        query = query.filter(Group.title.ilike(f"%{q.strip()}%"))
    query = query.order_by(Group.top_total.desc(), Group.usage_units.desc(), Group.id)
    page, size = pp
    if source_id is not None:   # JSON membership: filter in Python
        rows = [g for g in query.all() if source_id in (g.source_ids or [])]
        total, rows = len(rows), rows[(page - 1) * size: page * size]
    else:
        total = query.count()
        rows = query.offset((page - 1) * size).limit(size).all()
    works = _works(db, rows)
    return {"items": [queue_item(g, works) for g in rows], "total": total, "page": page, "page_size": size}


def _group(db: Session, s: Scope, group_id: int) -> Group:
    g = db.get(Group, group_id)
    if not g or g.account_id != s.account_id:
        raise ApiError(404, "not_found", "Grupul nu a fost găsit.")
    return g


def group_detail(db: Session, g: Group) -> dict:
    works = {w.id: w for w in db.query(Work).filter(Work.id.in_([c["work_id"] for c in g.candidates] or [-1]))}
    lines = db.query(Line).filter(Line.id.in_(g.line_ids or [-1])).order_by(Line.id).all()
    codes = {src.id: src.code for src in db.query(Source).filter(Source.id.in_({l.source_id for l in lines} or [-1]))}
    events = db.query(DecisionEvent).filter(DecisionEvent.group_id == g.id).order_by(DecisionEvent.id).all()
    return {
        "group": queue_item(g, works),
        "lines": [{"cmo_line_id": l.cmo_line_id, "source_code": codes.get(l.source_id, ""), "page": l.page,
                   "raw": l.raw, "flags": l.flags} for l in lines],
        "candidates": [{**{k: c[k] for k in ("total", "band", "gates", "evidence")},
                        "work": work_out(works[c["work_id"]])} for c in g.candidates if c["work_id"] in works],
        "decisions": [{k: v for k, v in audit.event_out(e).items() if k not in ("prev_hash", "hash")}
                      for e in events],
        "confirmed_work_id": g.confirmed_work_id,
        "performer_only_refused": g.performer_only,
    }


@router.get("/review/groups/{group_id}")
def get_group(group_id: int, s: Scope = Depends(scope), db: Session = Depends(get_db)):
    return group_detail(db, _group(db, s, group_id))


class DecisionIn(BaseModel):
    action: Literal["CONFIRM", "REJECT", "UNSURE", "UNDO"]
    work_id: int | None = None
    reason_code: str | None = None
    note: str | None = None


@router.post("/review/groups/{group_id}/decision")
def decide(group_id: int, body: DecisionIn, s: Scope = Depends(can_write), db: Session = Depends(get_db)):
    g = _group(db, s, group_id)
    if body.action == "CONFIRM":
        if body.work_id is None:
            raise ApiError(422, "work_required", "Alege lucrarea pe care o confirmi.")
        w = db.get(Work, body.work_id)
        if not w or w.account_id != s.account_id:
            raise ApiError(404, "not_found", "Lucrarea nu a fost găsită în catalog.")
    elif body.work_id is not None and body.action != "REJECT":
        body.work_id = None
    if body.reason_code and body.reason_code not in REASONS:
        raise ApiError(422, "bad_reason", "Motiv necunoscut.")
    events = db.query(DecisionEvent).filter(DecisionEvent.group_id == g.id).order_by(DecisionEvent.id).all()
    if body.action == "UNDO" and audit.replay(events)[0] == "pending":
        raise ApiError(409, "nothing_to_undo", "Nu există nicio decizie de anulat.")
    ev = audit.append(db, account_id=s.account_id, group_id=g.id, action=body.action, work_id=body.work_id,
                      actor=s.actor, reason_code=body.reason_code, note=body.note)
    g.status, g.confirmed_work_id = audit.replay(events + [ev])
    db.commit()
    out = {k: v for k, v in audit.event_out(ev).items() if k not in ("prev_hash", "hash")}
    return {**out, "group_status": g.status}
