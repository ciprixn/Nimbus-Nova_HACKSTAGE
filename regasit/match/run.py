"""Command line: match one UCMR-ADA list against a catalogue CSV.

    python -m regasit.match.run LIST.pdf|LIST.csv CATALOG.csv [--json out.json]
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter
from pathlib import Path

from ..catalog.io import load_catalog
from ..normalize.line import normalize_line
from ..normalize.names import build_lexicon
from .engine import BAND_STRONG, THRESHOLDS_CALIBRATED, match_groups
from .usage import group_lines


def load_rows(path: str) -> list[dict[str, str]]:
    if path.lower().endswith(".pdf"):
        from ..ingest.ucmr_pdf import parse_ucmr_pdf
        parsed = parse_ucmr_pdf(path)
        if not parsed.ok:
            failed = [c.name for c in parsed.validate() if c.blocking and not c.ok]
            raise SystemExit(f"list failed validation, not imported: {failed}")
        return parsed.rows
    with open(path, encoding="utf-8", newline="") as fh:
        return [{k: " ".join(v.split()) for k, v in r.items()} for r in csv.DictReader(fh)]


def run(list_path: str, catalog_path: str):
    catalog = load_catalog(catalog_path)
    lexicon = build_lexicon(catalog.writer_names())
    lines = [normalize_line(r, lexicon) for r in load_rows(list_path)]
    groups, insufficient = group_lines(lines)
    results = match_groups(groups, catalog)
    return catalog, lines, groups, insufficient, results


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("list")
    ap.add_argument("catalog")
    ap.add_argument("--json")
    args = ap.parse_args(argv)
    catalog, lines, groups, insufficient, results = run(args.list, args.catalog)

    with_cand = [r for r in results if r.candidates]
    bands = Counter(r.candidates[0].band for r in with_cand)
    if catalog.is_demo:
        print("*** DATE DEMONSTRATIVE: catalog demo, rezultatele sunt doar ilustrative ***")
    if not THRESHOLDS_CALIBRATED:
        print("*** praguri necalibrate ***")
    print(f"catalog: {len(catalog.works)} lucrari, {len(catalog.warnings)} avertismente")
    print(f"lista: {len(lines)} linii -> {len(groups)} grupuri; "
          f"{len(insufficient)} linii cu date insuficiente (fara titlu si fara autor)")
    print(f"grupuri cu cel putin un candidat: {len(with_cand)} "
          f"(sugestie puternica {bands[BAND_STRONG]}, de verificat {bands['REVIEW']})")
    print(f"perechi refuzate pentru ca se potrivea doar interpretul/casa: "
          f"{sum(r.performer_only for r in results)}")
    print("Nicio potrivire nu este confirmata: fiecare necesita decizia unui om.")
    for r in sorted(with_cand, key=lambda r: -r.candidates[0].total)[:10]:
        c = r.candidates[0]
        ev = ", ".join(f"{e.field}:{e.level}" for e in c.evidence if e.field != "duration")
        print(f"  {c.total:5.1f} {c.band:6} {r.group.title_core!r} -> {c.work.work_no} "
              f"{c.work.title.core!r} [{ev}] gates={c.gates} linii={len(r.group.lines)}")

    if args.json:
        out = [{
            "line_ids": r.group.line_ids,
            "title": r.group.title_core,
            "writers": list(r.group.writers),
            "usage_units": r.group.usage_units,
            "flags": sorted(r.group.flags),
            "candidates": [{
                "work_no": c.work.work_no, "total": c.total, "band": c.band, "gates": c.gates,
                "evidence": [e.__dict__ for e in c.evidence],
            } for c in r.candidates],
        } for r in with_cand]
        Path(args.json).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
