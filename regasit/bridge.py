"""JSON bridge between the Go API server and the Python engine.

    python -m regasit.bridge parse FILE            -> parsed list as JSON
    python -m regasit.bridge match   < request.json -> groups as JSON
    python -m regasit.bridge validate < works.json  -> validator results

Output goes to stdout as one JSON document; errors exit non-zero with
{"error": "..."} on stdout.
"""

from __future__ import annotations

import bisect
import csv
import json
import sys
from collections import Counter

from .catalog.io import Catalog, Work, Writer
from .match.engine import BAND_REJECT, BAND_REVIEW, BAND_STRONG, WorkIndex, score_pair
from .match.usage import group_lines
from .normalize.line import detect_kind, normalize_line
from .normalize.names import build_lexicon, name_key
from .normalize.text import clean, parse_title


def _out(obj) -> None:
    json.dump(obj, sys.stdout, ensure_ascii=False, separators=(",", ":"))
    sys.stdout.write("\n")


def cmd_parse(path: str) -> dict:
    if path.lower().endswith(".csv"):
        from .ingest.ucmr_pdf import EXPECTED_HEADER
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
        pages, row_pages, code = 0, [0] * len(rows), ""
    else:
        from .ingest.ucmr_pdf import parse_ucmr_pdf
        p = parse_ucmr_pdf(path)
        rows, pages, row_pages, code = p.rows, p.pages, p.row_pages, p.code
        checks = [c.__dict__ for c in p.validate()]
    ok = all(c["ok"] for c in checks if c["blocking"])
    kinds = Counter(detect_kind(r) for r in rows)
    return {
        "ok": ok, "code": code, "pages": pages, "checks": checks,
        "kind": kinds.most_common(1)[0][0] if kinds else "unknown",
        "lines": [{"raw": r, "page": pg, "flags": sorted(normalize_line(r).flags)}
                  for r, pg in zip(rows, row_pages)] if ok else [],
    }


def _band(total: float, gates: list[str], strong_min: float, review_min: float) -> str:
    if "G1" in gates:
        return BAND_REJECT
    band = BAND_STRONG if total >= strong_min else BAND_REVIEW if total >= review_min else BAND_REJECT
    if band == BAND_STRONG and any(g in gates for g in ("G2", "G3", "G4", "G5")):
        band = BAND_REVIEW
    return band


def cmd_match(req: dict) -> dict:
    """req = {strong_min, review_min, works: [api work], lines: [{id, raw}]}"""
    works = [Work(
        work_no=str(w["id"]),
        title=parse_title(w["title"]),
        alt_titles=[parse_title(t) for t in w.get("alt_titles") or []],
        iswc=w.get("iswc", ""),
        writers=[Writer(last_name=x["last_name"], first_name=x.get("first_name", ""), role=x.get("role", ""),
                        ipi=x.get("ipi", ""), pr_share=x.get("pr_share")) for x in w.get("writers") or []],
        performers=[name_key(p) for p in w.get("performers") or []],
        label=clean(w.get("label", "")),
        nota=w.get("nota", ""),
    ) for w in req["works"]]
    lexicon = build_lexicon(Catalog(works=works, warnings=[], is_demo=False).writer_names())
    norm = []
    for l in req["lines"]:
        n = normalize_line(l["raw"], lexicon)
        norm.append(n.__class__(**{**n.__dict__, "line_id": str(l["id"])}))
    groups, insufficient = group_lines(norm)
    smin, rmin = float(req.get("strong_min", 10)), float(req.get("review_min", 0))

    index = WorkIndex(works)     # only the works that could pass gate G1 or count as performer-only
    out, performer_only_total = [], 0
    for g in groups:
        cands, performer_only = [], 0
        for w in (works[i] for i in index.candidates(g)):
            c = score_pair(g, w, common_titles=index.common_titles)
            band = _band(c.total, c.gates, smin, rmin)
            if band == BAND_REJECT:
                if "G1" in c.gates and any(e.field in ("performer", "label") for e in c.evidence):
                    performer_only += 1
                continue
            cands.append({"work_id": int(w.work_no), "total": round(c.total, 2), "band": band,
                          "gates": [x for x in c.gates if x != "G1"],
                          "evidence": [{"field": e.field, "level": e.level, "weight": e.weight,
                                        "usage_value": e.usage_value, "catalogue_value": e.catalogue_value,
                                        "score": e.score} for e in c.evidence]})
        cands.sort(key=lambda c: -c["total"])
        performer_only_total += performer_only
        out.append({"title": g.title_core, "writers": list(g.writers), "performers": list(g.performers),
                    "kind": g.kind, "line_ids": [int(i) for i in g.line_ids],
                    "usage_units": g.usage_units, "flags": sorted(g.flags),
                    "candidates": cands[:5], "performer_only": performer_only})
    units = sorted(g["usage_units"] for g in out)
    for g in out:
        g["usage_index"] = round(100 * bisect.bisect_right(units, g["usage_units"]) / len(units)) if units else 0
    return {"groups": out, "lines": len(norm), "lines_insufficient": len(insufficient),
            "performer_only_refused": performer_only_total}


def cmd_validate(req: dict) -> dict:
    from .validate.rules import validate_catalog, validate_work
    if isinstance(req, list):
        return {"results": validate_catalog(req)}
    return {"results": validate_work(req)}


def main(argv: list[str]) -> int:
    try:
        if argv[:1] == ["parse"] and len(argv) == 2:
            _out(cmd_parse(argv[1]))
        elif argv[:1] == ["match"]:
            _out(cmd_match(json.load(sys.stdin)))
        elif argv[:1] == ["validate"]:
            _out(cmd_validate(json.load(sys.stdin)))
        else:
            _out({"error": "usage: parse FILE | match | validate"})
            return 2
    except Exception as e:  # reported to the Go side
        _out({"error": f"{type(e).__name__}: {e}"})
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
