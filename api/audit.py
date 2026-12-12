"""Append-only, hash-chained decision log.

hash = sha256(prev_hash + canonical JSON of the event). The chain runs over
the whole table in id order, so editing or deleting any row breaks every
hash after it."""

from __future__ import annotations

import hashlib
import json
import threading
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from .models import DecisionEvent

GENESIS = "0" * 64
_lock = threading.Lock()
FIELDS = ("account_id", "group_id", "action", "work_id", "actor", "ts", "reason_code", "note")


def _digest(prev: str, ev: dict) -> str:
    body = json.dumps({k: ev[k] for k in FIELDS}, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256((prev + body).encode()).hexdigest()


def append(db: Session, **ev) -> DecisionEvent:
    with _lock:
        last = db.query(DecisionEvent).order_by(DecisionEvent.id.desc()).first()
        prev = last.hash if last else GENESIS
        ev["ts"] = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
        row = DecisionEvent(**ev, prev_hash=prev, hash=_digest(prev, ev))
        db.add(row)
        db.commit()
        return row


def verify(db: Session) -> dict:
    prev, checked = GENESIS, 0
    for row in db.query(DecisionEvent).order_by(DecisionEvent.id).yield_per(500):
        ev = {k: getattr(row, k) for k in FIELDS}
        if row.prev_hash != prev or row.hash != _digest(prev, ev):
            return {"ok": False, "checked": checked, "first_broken_id": row.id}
        prev = row.hash
        checked += 1
    return {"ok": True, "checked": checked, "first_broken_id": None}


def replay(events: list[DecisionEvent]) -> tuple[str, int | None]:
    """Current (status, confirmed work) from a group's events. UNDO pops the
    latest decision still in effect."""
    stack: list[DecisionEvent] = []
    for e in events:
        if e.action == "UNDO":
            if stack:
                stack.pop()
        else:
            stack.append(e)
    if not stack:
        return "pending", None
    top = stack[-1]
    status = {"CONFIRM": "confirmed", "REJECT": "rejected", "UNSURE": "unsure"}[top.action]
    return status, top.work_id if top.action == "CONFIRM" else None


def event_out(e: DecisionEvent) -> dict:
    return {"id": e.id, "group_id": e.group_id, "action": e.action, "work_id": e.work_id, "actor": e.actor,
            "ts": e.ts, "reason_code": e.reason_code, "note": e.note,
            "prev_hash": e.prev_hash, "hash": e.hash}
