"""Background work: list parsing and match runs. A small thread pool is enough
for one server; jobs open their own DB session."""

from __future__ import annotations

import csv
import hashlib
import json
import logging
import traceback
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from regasit.catalog.io import Catalog
from regasit.catalog.io import Work as EWork
from regasit.catalog.io import Writer as EWriter
from regasit.match.engine import BAND_REJECT, BAND_REVIEW, BAND_STRONG, score_pair
from regasit.match.usage import group_lines
from regasit.normalize.line import detect_kind, normalize_line
from regasit.normalize.names import build_lexicon, name_key
from regasit.normalize.text import clean, parse_title

from .db import SessionLocal
from .models import Account, Group, Line, Run, Source, Work

log = logging.getLogger("regasit.jobs")
pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="regasit-job")


# -- sources -------------------------------------------------------------------

def parse_source(source_id: int) -> None:
    db = SessionLocal()
    try:
        src = db.get(Source, source_id)
        try:
            if src.path.lower().endswith(".csv"):
                rows, pages, checks, code = _read_csv(src.path)
                row_pages = [0] * len(rows)
                ok = all(c["ok"] for c in checks if c["blocking"])
            else:
                from regasit.ingest.ucmr_pdf import parse_ucmr_pdf
                parsed = parse_ucmr_pdf(src.path)
                rows, pages, row_pages, code = parsed.rows, parsed.pages, parsed.row_pages, parsed.code
                checks = [c.__dict__ for c in parsed.validate()]
                ok = parsed.ok
        except Exception as e:  # unreadable or wrong structure
            src.status, src.error = "failed", f"{type(e).__name__}: {e}"
            src.checks = [{"name": "parse", "ok": False, "blocking": True, "detail": str(e)[:300]}]
            db.commit()
            return
        src.pages, src.rows, src.checks = pages, len(rows), checks
        src.code = code or src.code
        kinds = Counter(detect_kind(r) for r in rows)
        src.kind = kinds.most_common(1)[0][0] if kinds else "unknown"
        if not ok:
            src.status = "quarantined"
            db.commit()
            return
        for r, p in zip(rows, row_pages):
            flags = sorted(normalize_line(r).flags)
            db.add(Line(source_id=src.id, cmo_line_id=r.get("ID", ""), page=p, raw=r, flags=flags))
        src.status = "parsed"
        db.commit()
    except Exception:
        log.exception("parse_source %s failed", source_id)
        db.rollback()
        src = db.get(Source, source_id)
        if src:
            src.status, src.error = "failed", traceback.format_exc(limit=2)[-500:]
            db.commit()
    finally:
        db.close()


def _read_csv(path: str):
    from regasit.ingest.ucmr_pdf import EXPECTED_HEADER
    with open(path, encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        header = reader.fieldnames or []
        rows = [{k: " ".join((v or "").split()) for k, v in r.items() if k} for r in reader]
    ids = [r.get("ID", "") for r in rows]
    checks = [
        {"name": "header", "ok": header == EXPECTED_HEADER, "blocking": True,
         "detail": "" if header == EXPECTED_HEADER else f"got {header}"},
        {"name": "has_rows", "ok": bool(rows), "blocking": True, "detail": f"{len(rows)} rows"},
        {"name": "id_unique", "ok": len(set(ids)) == len(ids), "blocking": True, "detail": ""},
    ]
    return rows, 0, checks, ""


# -- matching ------------------------------------------------------------------

def to_engine_work(w: Work) -> EWork:
    return EWork(
        work_no=str(w.id),   # engine identity = DB id
        title=parse_title(w.title),
        alt_titles=[parse_title(t) for t in (w.alt_titles or [])],
        iswc=w.iswc,
        writers=[EWriter(last_name=x.last_name, first_name=x.first_name, role=x.role,
                         ipi=x.ipi, pr_share=x.pr_share) for x in w.writers],
        performers=[name_key(p) for p in (w.performers or [])],
        label=clean(w.label),
        nota=w.nota,
    )


def band_for(total: float, gates: list[str], strong_min: float, review_min: float) -> str:
    if "G1" in gates:
        return BAND_REJECT
    band = BAND_STRONG if total >= strong_min else BAND_REVIEW if total >= review_min else BAND_REJECT
    if band == BAND_STRONG and any(g in gates for g in ("G2", "G3", "G4", "G5")):
        band = BAND_REVIEW
    return band


def group_key(title: str, writers, performers) -> str:
    return hashlib.sha256(json.dumps([title, list(writers), list(performers)]).encode()).hexdigest()


def run_match(run_id: int) -> None:
    db = SessionLocal()
    try:
        run = db.get(Run, run_id)
        acc = db.get(Account, run.account_id)
        works = db.query(Work).filter(Work.account_id == acc.id).all()
        engine_works = [to_engine_work(w) for w in works]
        catalog = Catalog(works=engine_works, warnings=[], is_demo=False)
        lexicon = build_lexicon(catalog.writer_names())

        sources = {s.id: s for s in db.query(Source).filter(
            Source.account_id == acc.id, Source.status == "parsed")}
        db_lines = db.query(Line).filter(Line.source_id.in_(list(sources) or [-1])).all()
        norm, back = [], {}
        for l in db_lines:
            n = normalize_line(l.raw, lexicon)
            # line_id must be unique across sources for the back-reference
            n = n.__class__(**{**n.__dict__, "line_id": str(l.id)})
            back[str(l.id)] = l
            norm.append(n)
        groups, insufficient = group_lines(norm)

        seen_keys = set()
        n_cand = 0
        performer_only_total = 0
        rows = []
        for g in groups:
            cands, performer_only = [], 0
            for ew in engine_works:
                c = score_pair(g, ew)
                band = band_for(c.total, c.gates, acc.strong_min, acc.review_min)
                if band == BAND_REJECT:
                    if "G1" in c.gates and any(e.field in ("performer", "label") for e in c.evidence):
                        performer_only += 1
                    continue
                cands.append({
                    "work_id": int(ew.work_no), "total": round(c.total, 2), "band": band,
                    "gates": [x for x in c.gates if x != "G1"],
                    "evidence": [{"field": e.field, "level": e.level, "weight": e.weight,
                                  "usage_value": e.usage_value, "catalogue_value": e.catalogue_value,
                                  "score": e.score} for e in c.evidence],
                })
            cands.sort(key=lambda c: -c["total"])
            cands = cands[:5]
            n_cand += len(cands)
            performer_only_total += performer_only
            rows.append((g, cands, performer_only))

        # usage index: percentile rank of usage units among this run's groups
        units = sorted(g.usage_units for g, _, _ in rows)

        def pct(u: float) -> int:
            if not units:
                return 0
            import bisect
            return round(100 * bisect.bisect_right(units, u) / len(units))

        existing = {g.key: g for g in db.query(Group).filter(Group.account_id == acc.id)}
        for g, cands, performer_only in rows:
            key = group_key(g.title_core, g.writers, g.performers)
            seen_keys.add(key)
            lines = [back[i] for i in g.line_ids]
            src_ids = sorted({l.source_id for l in lines})
            row = existing.get(key) or Group(account_id=acc.id, key=key, status="pending")
            row.run_id = run.id
            row.active = True
            row.title = g.title_core
            row.writers = list(g.writers)
            row.performers = list(g.performers)
            row.kind = g.kind
            row.source_ids = src_ids
            row.source_codes = sorted({sources[i].code for i in src_ids if sources[i].code})
            row.line_ids = [l.id for l in lines]
            row.usage_units = g.usage_units
            row.usage_index = pct(g.usage_units)
            row.flags = sorted(g.flags)
            row.candidates = cands
            row.top_total = cands[0]["total"] if cands else None
            row.top_band = cands[0]["band"] if cands else None
            row.performer_only = performer_only
            if key not in existing:
                db.add(row)
        for key, row in existing.items():
            if key not in seen_keys:
                row.active = False

        run.groups = len(rows)
        run.candidates = n_cand
        run.stats = {
            "lines": len(db_lines), "lines_insufficient": len(insufficient),
            "groups_with_candidate": sum(1 for _, c, _ in rows if c),
            "strong": sum(1 for _, c, _ in rows if c and c[0]["band"] == BAND_STRONG),
            "review": sum(1 for _, c, _ in rows if c and c[0]["band"] == BAND_REVIEW),
            "performer_only_refused": performer_only_total,
        }
        run.status = "done"
        run.finished_at = datetime.now(timezone.utc)
        db.commit()
    except Exception:
        log.exception("run_match %s failed", run_id)
        db.rollback()
        run = db.get(Run, run_id)
        run.status, run.error = "failed", traceback.format_exc(limit=3)[-800:]
        run.finished_at = datetime.now(timezone.utc)
        db.commit()
    finally:
        db.close()
