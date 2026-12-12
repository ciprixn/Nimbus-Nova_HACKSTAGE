"""Create the demo users and load the demo catalogue. Safe to re-run.

    python -m scripts.seed            # passwords from REGASIT_SEED_PASSWORD or "regasit-demo"

Accounts (all share the seed password):
  admin@regasit.local      superuser, platform admin
  editura@regasit.local    publisher "Editura Demo" with the DEMO catalogue
  autor@regasit.local      author "Autor Demo"
  manager@regasit.local    manager "Management Demo" with one roster author
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api.db import ROOT, SessionLocal, init_db  # noqa: E402
from api.deps import hash_password  # noqa: E402
from api.models import Account, User  # noqa: E402
from api.routers.catalog import import_csv_text  # noqa: E402

PASSWORD = os.environ.get("REGASIT_SEED_PASSWORD", "regasit-demo")
DEMO_CSV = ROOT / "data" / "demo_catalog" / "catalog_demo.csv"


def _user(db, email, name, acc_name, acc_type, superuser=False):
    u = db.query(User).filter(User.email == email).first()
    if u:
        return u
    a = Account(name=acc_name, type=acc_type)
    db.add(a)
    db.flush()
    u = User(account_id=a.id, name=name, email=email, password_hash=hash_password(PASSWORD),
             role="admin", is_superuser=superuser)
    db.add(u)
    db.commit()
    return u


def main() -> None:
    init_db()
    db = SessionLocal()
    _user(db, "admin@regasit.local", "Administrator", "Regăsit", "publisher", superuser=True)
    pub = _user(db, "editura@regasit.local", "Editor Demo", "Editura Demo", "publisher")
    _user(db, "autor@regasit.local", "Autor Demo", "Autor Demo", "author")
    mgr = _user(db, "manager@regasit.local", "Manager Demo", "Management Demo", "manager")
    if not db.query(Account).filter(Account.parent_id == mgr.account_id).first():
        db.add(Account(name="Artist Demo", type="author", parent_id=mgr.account_id))
        db.commit()
    res = import_csv_text(db, pub.account_id, DEMO_CSV.read_text(encoding="utf-8-sig"))
    print(f"seeded; demo catalogue: {res['works']} works, {len(res['warnings'])} warnings; password={PASSWORD!r}")
    db.close()


if __name__ == "__main__":
    main()
