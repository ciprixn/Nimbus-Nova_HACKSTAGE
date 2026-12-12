"""Model -> contract JSON."""

from __future__ import annotations

from .models import Account, Group, Source, User, Work


def iso(dt) -> str | None:
    return dt.isoformat() if dt else None


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "active": u.active,
            "account_id": u.account_id}


def account_out(a: Account) -> dict:
    return {"id": a.id, "name": a.name, "type": a.type}


def source_out(s: Source) -> dict:
    return {"id": s.id, "cmo": s.cmo, "code": s.code, "kind": s.kind, "filename": s.filename,
            "sha256": s.sha256, "pages": s.pages, "rows": s.rows, "status": s.status,
            "checks": s.checks or [], "error": s.error, "uploaded_at": iso(s.uploaded_at),
            "uploaded_by": s.uploaded_by}


def work_out(w: Work) -> dict:
    return {
        "id": w.id, "work_no": w.work_no, "title": w.title, "alt_titles": w.alt_titles or [],
        "iswc": w.iswc, "performers": w.performers or [], "label": w.label, "nota": w.nota,
        "writers": [{"id": x.id, "last_name": x.last_name, "first_name": x.first_name,
                     "role": x.role, "ipi": x.ipi, "pr_share": x.pr_share} for x in w.writers],
    }


def queue_item(g: Group, works_by_id: dict[int, Work]) -> dict:
    top = None
    if g.candidates:
        c = g.candidates[0]
        w = works_by_id.get(c["work_id"])
        top = {"work_id": c["work_id"], "title": w.title if w else "", "total": c["total"], "band": c["band"]}
    return {
        "group_id": g.id, "title": g.title, "writers": g.writers, "performers": g.performers,
        "kind": g.kind, "source_codes": g.source_codes, "line_count": len(g.line_ids),
        "usage_units": round(g.usage_units, 2), "usage_index": g.usage_index, "flags": g.flags,
        "status": g.status, "top": top,
    }
