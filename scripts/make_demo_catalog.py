"""Build a DEMO catalogue from a parsed UCMR-ADA list.

There is no real publisher catalogue yet. This takes a deterministic sample
of lines from one public list and writes them as catalogue works, so the
pipeline can be shown end to end. The result is circular by construction
(the catalogue comes from the list it is then matched against) and proves
nothing about real recoverable works. Every row says so in `nota`.

Writer names are copied as printed in the list, whole, into
writer_last_name: the list does not say which token is the surname and this
script does not guess. No shares, ISWC or IPI are written - none are known.
"""

import argparse
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from regasit.catalog.io import COLUMNS  # noqa: E402
from regasit.normalize.line import normalize_line  # noqa: E402
from regasit.normalize.text import fold  # noqa: E402

SKIP_FLAGS = {"writers_run_together", "author_equals_performer", "title_placeholder",
              "no_title", "no_writers", "title_from_bracket"}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("list_csv")
    ap.add_argument("out_csv")
    ap.add_argument("--denylist", default="data/demo_catalog/denylist.txt")
    ap.add_argument("--every", type=int, default=4, help="take every n-th eligible title")
    ap.add_argument("--max", type=int, default=40)
    args = ap.parse_args()

    deny = [fold(l) for l in Path(args.denylist).read_text(encoding="utf-8").splitlines()
            if l.strip() and not l.startswith("#")]
    code = Path(args.list_csv).stem
    with open(args.list_csv, encoding="utf-8", newline="") as fh:
        rows = [{k: " ".join(v.split()) for k, v in r.items()} for r in csv.DictReader(fh)]

    seen, eligible = set(), []
    for r in rows:
        l = normalize_line(r)
        text = fold(" ".join(r.values()))
        if l.flags & SKIP_FLAGS or l.title.core in seen:
            continue
        if any(d in text for d in deny) or any(len(w.split()) > 4 for w in l.writers):
            continue
        seen.add(l.title.core)
        eligible.append((r, l))
    chosen = eligible[::args.every][:args.max]

    nota = f"DEMO - derivat din lista publica UCMR-ADA {code}; nu este un catalog real"
    with open(args.out_csv, "w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=COLUMNS)
        w.writeheader()
        for n, (r, l) in enumerate(chosen, start=1):
            for i, writer in enumerate(l.writers):
                w.writerow({
                    "work_no": f"DEMO{n:04d}",
                    "title": r["Titlu piesa"] if i == 0 else "",
                    "writer_last_name": writer.title(),
                    "performers": "|".join(p.title() for p in l.performers) if i == 0 else "",
                    "nota": nota,
                })
    print(f"{len(chosen)} demo works from {len(eligible)} eligible titles in {code} -> {args.out_csv}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
