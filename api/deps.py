"""Errors, auth tokens, password hashing and request-scoped dependencies."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets

from fastapi import Depends, Header, Query
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy.orm import Session

from .db import DATA_DIR, get_db
from .models import Account, User


class ApiError(Exception):
    def __init__(self, status: int, code: str, message_ro: str):
        self.status, self.code, self.message_ro = status, code, message_ro


def _secret() -> str:
    env = os.environ.get("REGASIT_SECRET")
    if env:
        return env
    f = DATA_DIR / "secret.key"
    if not f.exists():
        f.write_text(secrets.token_hex(32))
        f.chmod(0o600)
    return f.read_text().strip()


SECRET = _secret()
TOKEN_MAX_AGE = 14 * 24 * 3600
_tokens = URLSafeTimedSerializer(SECRET, salt="auth")


# -- passwords (scrypt, stdlib) ------------------------------------------------

def hash_password(pw: str) -> str:
    salt = os.urandom(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def check_password(pw: str, stored: str) -> bool:
    try:
        _, s, h = stored.split("$")
        got = hashlib.scrypt(pw.encode(), salt=base64.b64decode(s), n=2**14, r=8, p=1)
        return hmac.compare_digest(got, base64.b64decode(h))
    except Exception:
        return False


def make_token(user: User) -> str:
    return _tokens.dumps({"uid": user.id})


# -- dependencies --------------------------------------------------------------

def current_user(authorization: str | None = Header(None), db: Session = Depends(get_db)) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ApiError(401, "unauthorized", "Autentificare necesară.")
    try:
        data = _tokens.loads(authorization[7:].strip(), max_age=TOKEN_MAX_AGE)
    except SignatureExpired:
        raise ApiError(401, "token_expired", "Sesiunea a expirat. Autentifică-te din nou.")
    except BadSignature:
        raise ApiError(401, "unauthorized", "Autentificare necesară.")
    user = db.get(User, data.get("uid"))
    if not user or not user.active:
        raise ApiError(401, "unauthorized", "Cont inexistent sau dezactivat.")
    return user


class Scope:
    """The account a request acts on. A manager picks one of their authors
    with ?author_id=; everyone else acts on their own account."""

    def __init__(self, user: User, account: Account):
        self.user, self.account = user, account

    @property
    def account_id(self) -> int:
        return self.account.id

    @property
    def actor(self) -> str:
        return f"{self.user.name} <{self.user.email}>"


def scope(
    author_id: int | None = Query(None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> Scope:
    account = user.account
    if author_id is not None and author_id != account.id:
        child = db.get(Account, author_id)
        if not child or child.parent_id != account.id:
            raise ApiError(403, "forbidden_author", "Nu reprezinți acest autor.")
        account = child
    return Scope(user, account)


def can_write(s: Scope = Depends(scope)) -> Scope:
    if s.user.role == "viewer":
        raise ApiError(403, "forbidden", "Contul tău are doar drept de vizualizare.")
    return s


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin" and not user.is_superuser:
        raise ApiError(403, "forbidden", "Doar administratorii au acces.")
    return user


def page_params(page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=500)) -> tuple[int, int]:
    return page, page_size


def paged(query, page: int, page_size: int, ser) -> dict:
    total = query.order_by(None).count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return {"items": [ser(i) for i in items], "total": total, "page": page, "page_size": page_size}


def is_demo(db: Session, account_id: int) -> bool:
    from .models import Work
    return db.query(Work.id).filter(Work.account_id == account_id, Work.nota.ilike("%demo%")).first() is not None
