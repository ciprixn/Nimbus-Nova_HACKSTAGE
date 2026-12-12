from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from regasit.match.engine import THRESHOLDS_CALIBRATED

from ..db import get_db
from ..deps import ApiError, Scope, check_password, current_user, hash_password, is_demo, make_token, scope
from ..models import Account, User
from ..serializers import account_out, user_out

router = APIRouter(tags=["auth"])


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=200)
    account_type: Literal["publisher", "author", "manager"]
    account_name: str = Field(min_length=1, max_length=200)


class LoginIn(BaseModel):
    email: str
    password: str


class RosterIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: str | None = None


@router.post("/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    if "@" not in email:
        raise ApiError(422, "invalid_email", "Adresa de e-mail nu este validă.")
    if db.query(User).filter(User.email == email).first():
        raise ApiError(409, "email_taken", "Există deja un cont cu această adresă de e-mail.")
    acc = Account(name=body.account_name.strip(), type=body.account_type)
    db.add(acc)
    db.flush()
    user = User(account_id=acc.id, name=body.name.strip(), email=email,
                password_hash=hash_password(body.password), role="admin")
    db.add(user)
    db.commit()
    return {"token": make_token(user), "user": user_out(user)}


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.strip().lower()).first()
    if not user or not check_password(body.password, user.password_hash):
        raise ApiError(401, "bad_credentials", "E-mail sau parolă greșită.")
    if not user.active:
        raise ApiError(403, "inactive", "Contul este dezactivat.")
    return {"token": make_token(user), "user": user_out(user)}


@router.get("/me")
def me(s: Scope = Depends(scope), db: Session = Depends(get_db)):
    return {
        "user": {**user_out(s.user), "is_superuser": s.user.is_superuser},
        "account": account_out(s.account),
        "home_account": account_out(s.user.account),
        "demo": is_demo(db, s.account_id),
        "thresholds_calibrated": THRESHOLDS_CALIBRATED,
    }


def _manager(user: User) -> Account:
    if user.account.type != "manager":
        raise ApiError(403, "not_manager", "Doar conturile de manager au listă de artiști.")
    return user.account


@router.get("/roster")
def roster(user: User = Depends(current_user), db: Session = Depends(get_db)):
    mgr = _manager(user)
    items = db.query(Account).filter(Account.parent_id == mgr.id).order_by(Account.name).all()
    out = [{**account_out(a), "email": a.email} for a in items]
    return {"items": out, "total": len(out), "page": 1, "page_size": len(out) or 50}


@router.post("/roster")
def roster_add(body: RosterIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    mgr = _manager(user)
    if user.role == "viewer":
        raise ApiError(403, "forbidden", "Contul tău are doar drept de vizualizare.")
    a = Account(name=body.name.strip(), type="author", parent_id=mgr.id, email=body.email)
    db.add(a)
    db.commit()
    return {**account_out(a), "email": a.email}
