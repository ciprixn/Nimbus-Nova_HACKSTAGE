"""Dashboard stats, validator and admin endpoints.

Admin scope: an account admin sees their own account (and a manager's
authors); a superuser sees everything."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from regasit.match.engine import THRESHOLDS_CALIBRATED
from regasit.validate.rules import validate_catalog, validate_work

from .. import audit
from ..db import get_db
from ..deps import ApiError, Scope, is_demo, page_params, paged, require_admin, scope
from ..models import Account, DecisionEvent, Group, Line, Run, Source, User, Work
from ..serializers import source_out, user_out, work_out
from .catalog import WorkIn
from .review import run_out

router = APIRouter()


@router.get("/stats", tags=["dashboard"])
def stats(s: Scope = Depends(scope), db: Session = Depends(get_db)):
    aid = s.account_id
    src_ids = [i for (i,) in db.query(Source.id).filter(Source.account_id == aid, Source.status == "parsed")]
    lines = db.query(func.count(Line.id)).filter(Line.source_id.in_(src_ids or [-1])).scalar() or 0
    last = db.query(Run).filter(Run.account_id == aid, Run.status == "done").order_by(Run.id.desc()).first()
    g = db.query(Group).filter(Group.account_id == aid, Group.active.is_(True))
    by_status = dict(g.with_entities(Group.status, func.count()).filter(Group.top_band.isnot(None))
                     .group_by(Group.status).all())
    by_band = dict(g.with_entities(Group.top_band, func.count()).filter(Group.top_band.isnot(None))
                   .group_by(Group.top_band).all())
    st = (last.stats if last else {}) or {}
    return {
        "sources": db.query(func.count(Source.id)).filter(Source.account_id == aid).scalar(),
        "works": db.query(func.count(Work.id)).filter(Work.account_id == aid).scalar(),
        "lines": lines,
        "lines_insufficient": st.get("lines_insufficient", 0),
        "groups": g.count(),
        "groups_with_candidate": sum(by_band.values()),
        "strong": by_band.get("STRONG", 0),
        "review": by_band.get("REVIEW", 0),
        "pending": by_status.get("pending", 0),
        "confirmed": by_status.get("confirmed", 0),
        "rejected": by_status.get("rejected", 0),
        "unsure": by_status.get("unsure", 0),
        "performer_only_refused": st.get("performer_only_refused", 0),
        "last_run_id": last.id if last else None,
        "demo": is_demo(db, aid),
        "thresholds_calibrated": THRESHOLDS_CALIBRATED,
    }


# -- validator -----------------------------------------------------------------

@router.post("/validate", tags=["validate"])
def validate(body: WorkIn, s: Scope = Depends(scope)):
    work = body.model_dump()
    work["writers"] = [{**w, "id": i} for i, w in enumerate(work["writers"])]
    return {"results": validate_work(work)}


@router.get("/validate/catalog", tags=["validate"])
def validate_all(s: Scope = Depends(scope), db: Session = Depends(get_db), pp=Depends(page_params)):
    works = db.query(Work).filter(Work.account_id == s.account_id).order_by(Work.work_no).all()
    results = validate_catalog([work_out(w) for w in works])
    page, size = pp
    return {"items": results[(page - 1) * size: page * size], "total": len(results), "page": page, "page_size": size}


# -- admin ---------------------------------------------------------------------

def _account_ids(db: Session, user: User) -> list[int] | None:
    """None = everything (superuser)."""
    if user.is_superuser:
        return None
    ids = [user.account_id]
    ids += [i for (i,) in db.query(Account.id).filter(Account.parent_id == user.account_id)]
    return ids


def _limit(q, col, ids):
    return q if ids is None else q.filter(col.in_(ids))


@router.get("/admin/users", tags=["admin"])
def admin_users(user: User = Depends(require_admin), db: Session = Depends(get_db), pp=Depends(page_params)):
    q = _limit(db.query(User), User.account_id, _account_ids(db, user)).order_by(User.id)
    return paged(q, *pp, lambda u: {**user_out(u), "account": u.account.name, "account_type": u.account.type,
                                    "is_superuser": u.is_superuser})


class UserPatch(BaseModel):
    role: Literal["admin", "reviewer", "viewer"] | None = None
    active: bool | None = None


@router.patch("/admin/users/{user_id}", tags=["admin"])
def admin_patch_user(user_id: int, body: UserPatch, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    ids = _account_ids(db, user)
    if not target or (ids is not None and target.account_id not in ids):
        raise ApiError(404, "not_found", "Utilizatorul nu a fost găsit.")
    if target.id == user.id and (body.active is False or (body.role and body.role != "admin")):
        raise ApiError(409, "self_lockout", "Nu îți poți retrage propriile drepturi de administrator.")
    if body.role:
        target.role = body.role
    if body.active is not None:
        target.active = body.active
    db.commit()
    return user_out(target)


class NewUser(BaseModel):
    name: str = Field(min_length=1)
    email: str
    password: str = Field(min_length=8)
    role: Literal["admin", "reviewer", "viewer"] = "reviewer"


@router.post("/admin/users", tags=["admin"])
def admin_add_user(body: NewUser, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    from ..deps import hash_password
    email = body.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise ApiError(409, "email_taken", "Există deja un cont cu această adresă de e-mail.")
    u = User(account_id=user.account_id, name=body.name, email=email,
             password_hash=hash_password(body.password), role=body.role)
    db.add(u)
    db.commit()
    return user_out(u)


@router.get("/admin/sources", tags=["admin"])
def admin_sources(user: User = Depends(require_admin), db: Session = Depends(get_db), pp=Depends(page_params)):
    q = _limit(db.query(Source), Source.account_id, _account_ids(db, user)).order_by(Source.id.desc())
    return paged(q, *pp, lambda s: {**source_out(s), "account_id": s.account_id,
                                    "failed_checks": [c for c in (s.checks or []) if not c.get("ok")]})


@router.get("/admin/runs", tags=["admin"])
def admin_runs(user: User = Depends(require_admin), db: Session = Depends(get_db), pp=Depends(page_params)):
    q = _limit(db.query(Run), Run.account_id, _account_ids(db, user)).order_by(Run.id.desc())
    return paged(q, *pp, lambda r: {**run_out(r), "account_id": r.account_id})


@router.get("/admin/audit", tags=["admin"])
def admin_audit(user: User = Depends(require_admin), db: Session = Depends(get_db), pp=Depends(page_params)):
    q = _limit(db.query(DecisionEvent), DecisionEvent.account_id, _account_ids(db, user)).order_by(DecisionEvent.id.desc())
    return paged(q, *pp, audit.event_out)


@router.get("/admin/audit/verify", tags=["admin"])
def admin_audit_verify(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return audit.verify(db)


class SettingsIn(BaseModel):
    strong_min: float | None = None
    review_min: float | None = None
    llm_enabled: bool | None = None


def _settings(a: Account) -> dict:
    return {"strong_min": a.strong_min, "review_min": a.review_min, "llm_enabled": a.llm_enabled,
            "thresholds_calibrated": THRESHOLDS_CALIBRATED}


@router.get("/admin/settings", tags=["admin"])
def get_settings(user: User = Depends(require_admin)):
    return _settings(user.account)


@router.put("/admin/settings", tags=["admin"])
def put_settings(body: SettingsIn, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    a = db.get(Account, user.account_id)
    strong = body.strong_min if body.strong_min is not None else a.strong_min
    review = body.review_min if body.review_min is not None else a.review_min
    if review > strong:
        raise ApiError(422, "bad_thresholds", "Pragul de verificare trebuie să fie sub pragul de sugestie puternică.")
    a.strong_min, a.review_min = strong, review
    if body.llm_enabled is not None:
        a.llm_enabled = body.llm_enabled
    db.commit()
    return _settings(a)
