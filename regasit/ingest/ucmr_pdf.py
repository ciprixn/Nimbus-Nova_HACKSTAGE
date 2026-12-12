"""Parser for UCMR-ADA "Neidentificate" lists.

The lists are PDFs rendered by wkhtmltopdf from an HTML table. Every cell has
its own drawn border, cells are vertically centred and word-wrapped, and tall
rows split across pages, so plain text extraction scrambles the rows. This
module rebuilds the table from geometry instead:

* the horizontal borders of the ID column give one vertical band per row;
* the x-positions of the cell borders give the column boundaries;
* every word is put in the band and column where it starts;
* a row fragment without an ID at a page edge is joined to its other half.

Nothing is guessed: a file that does not pass `validate()` must be quarantined
by the caller, not silently imported.
"""

from __future__ import annotations

import csv
import hashlib
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber

EXPECTED_HEADER = [
    "ID", "Distributie", "Titlu piesa", "Autor", "Interpret", "Textier",
    "Producator", "Emisiune", "Spatiu emisie", "Orchestra", "Minute",
    "Secunde", "Executii", "Post",
]

_ID_RE = re.compile(r"\d+")
_BORDER_MAX_THICKNESS = 1.5   # pt; borders are ~0.6 pt filled polygons
_CELL_MAX_WIDTH = 70.0        # pt; columns are ~59.3 pt wide
_LINE_TOLERANCE = 1.5         # pt; chars closer than this vertically share a line
_WORD_GAP = 1.5               # pt; a wider horizontal gap starts a new word


class UcmrParseError(ValueError):
    """The PDF does not have the structure this parser understands."""


@dataclass
class Check:
    name: str
    ok: bool
    blocking: bool
    detail: str = ""


@dataclass
class ParsedList:
    path: str
    sha256: str
    title: str                      # e.g. "Neidentificate 2026-004"
    code: str                       # e.g. "2026-004" ("" if the title has none)
    pages: int
    header: list[str]
    rows: list[dict[str, str]]      # one dict per data row, keyed by header
    row_pages: list[int]            # 1-based page where each row's ID was found
    fragments_joined: int = 0
    orphan_text: list[str] = field(default_factory=list)

    def validate(self) -> list[Check]:
        return _validate(self)

    @property
    def ok(self) -> bool:
        return all(c.ok for c in self.validate() if c.blocking)


def _cluster(values: list[float], tol: float) -> list[float]:
    """Collapse values closer than `tol` into their mean, sorted ascending."""
    out: list[list[float]] = []
    for v in sorted(values):
        if out and v - out[-1][-1] <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return [sum(g) / len(g) for g in out]


def _horizontal_borders(page) -> list[tuple[float, float, float]]:
    """(y, x0, x1) of every thin horizontal cell border on the page."""
    out = []
    for o in list(page.curves) + list(page.rects) + list(page.lines):
        height = o["bottom"] - o["top"]
        width = o["x1"] - o["x0"]
        if height <= _BORDER_MAX_THICKNESS and 10 < width <= _CELL_MAX_WIDTH:
            out.append(((o["top"] + o["bottom"]) / 2, o["x0"], o["x1"]))
    return out


def _column_bounds(borders: list[tuple[float, float, float]]) -> list[float]:
    return _cluster([b[1] for b in borders] + [b[2] for b in borders], tol=1.5)


def _words(chars: list[dict]) -> list[tuple[float, float, str]]:
    """Group chars into words: (line_y, x0, text). Whitespace separates words."""
    lines: list[list[dict]] = []
    for ch in sorted(chars, key=lambda c: (c["top"], c["x0"])):
        if lines and abs(ch["top"] - lines[-1][0]["top"]) <= _LINE_TOLERANCE:
            lines[-1].append(ch)
        else:
            lines.append([ch])
    words = []
    for line in lines:
        line.sort(key=lambda c: c["x0"])
        cur: list[dict] = []
        for ch in line:
            if ch["text"].isspace():
                if cur:
                    words.append(cur)
                    cur = []
                continue
            if cur and ch["x0"] - cur[-1]["x1"] > _WORD_GAP:
                words.append(cur)
                cur = []
            cur.append(ch)
        if cur:
            words.append(cur)
    return [
        (w[0]["top"], w[0]["x0"], "".join(c["text"] for c in w))
        for w in words
    ]


def _join(a: str, b: str) -> str:
    return (a + " " + b).strip()


def parse_ucmr_pdf(path: str | Path) -> ParsedList:
    path = Path(path)
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    header: list[str] | None = None
    records: list[list[str]] = []
    row_pages: list[int] = []
    pending: list[str] | None = None
    fragments = 0
    orphans: list[str] = []
    title = ""
    xb: list[float] | None = None

    with pdfplumber.open(path) as pdf:
        n_pages = len(pdf.pages)
        for page_no, page in enumerate(pdf.pages, start=1):
            borders = _horizontal_borders(page)
            if xb is None:
                xb = _column_bounds(borders)
                if len(xb) != len(EXPECTED_HEADER) + 1:
                    raise UcmrParseError(
                        f"expected {len(EXPECTED_HEADER) + 1} column boundaries, "
                        f"found {len(xb)}: {[round(x, 1) for x in xb]}"
                    )
            ncol = len(xb) - 1

            # Row bands: the ID column's borders come as (top, bottom) pairs.
            ys = _cluster(
                [y for y, x0, x1 in borders
                 if abs(x0 - xb[0]) < 2 and abs(x1 - xb[1]) < 2],
                tol=0.2,
            )
            if len(ys) % 2:
                raise UcmrParseError(
                    f"page {page_no}: odd number of ID-column borders ({len(ys)})"
                )
            bands = [(ys[i], ys[i + 1]) for i in range(0, len(ys), 2)]

            cells: dict[int, list[list[tuple[float, float, str]]]] = {}
            page_orphans: list[tuple[float, float, str]] = []
            for top, x0, text in _words(page.chars):
                band = next(
                    (i for i, (t, b) in enumerate(bands) if t - 1 <= top <= b + 1),
                    None,
                )
                if band is None:
                    page_orphans.append((top, x0, text))
                    continue
                col = next(
                    (i for i in range(ncol) if xb[i] - 1 <= x0 < xb[i + 1] - 1),
                    ncol - 1,
                )
                cells.setdefault(band, [[] for _ in range(ncol)])[col].append(
                    (top, x0, text)
                )

            if page_orphans:
                text = " ".join(t for _, _, t in sorted(page_orphans))
                if page_no == 1 and not title and text.startswith("Neidentificate"):
                    title = text
                else:
                    orphans.append(f"p{page_no}: {text}")

            page_records = [
                [" ".join(t for _, _, t in sorted(cell)) for cell in cells[band]]
                for band in sorted(cells)
            ]
            for k, rec in enumerate(page_records):
                if header is None and rec[0] == "ID":
                    header = rec
                    continue
                if _ID_RE.fullmatch(rec[0]):
                    if pending is not None:
                        rec = [_join(a, b) for a, b in zip(pending, rec)]
                        pending = None
                    records.append(rec)
                    row_pages.append(page_no)
                    continue
                fragments += 1
                if k == 0 and records and pending is None:
                    # top of page: the rest of the previous page's last row
                    records[-1] = [_join(a, b) for a, b in zip(records[-1], rec)]
                else:
                    # bottom of page: the start of the next page's first row
                    pending = rec if pending is None else [
                        _join(a, b) for a, b in zip(pending, rec)
                    ]

    if pending is not None:
        orphans.append("unattached fragment: " + " | ".join(pending))
    if header is None:
        raise UcmrParseError("no header row found")

    m = re.match(r"Neidentificate\s+(.*)$", title)
    return ParsedList(
        path=str(path),
        sha256=sha,
        title=title,
        code=m.group(1).strip() if m else "",
        pages=n_pages,
        header=header,
        rows=[dict(zip(header, rec)) for rec in records],
        row_pages=row_pages,
        fragments_joined=fragments,
        orphan_text=orphans,
    )


def _validate(p: ParsedList) -> list[Check]:
    ids = [r.get("ID", "") for r in p.rows]
    checks = [
        Check("header", p.header == EXPECTED_HEADER, True,
              "" if p.header == EXPECTED_HEADER else f"got {p.header}"),
        Check("has_rows", bool(p.rows), True, f"{len(p.rows)} rows"),
        Check("id_shape", all(_ID_RE.fullmatch(i) for i in ids), True),
        Check("id_unique", len(set(ids)) == len(ids), True,
              f"{len(ids)} rows, {len(set(ids))} unique IDs"),
        Check("no_orphan_text", not p.orphan_text, True,
              "; ".join(p.orphan_text[:3])),
    ]
    dist = {r.get("Distributie", "") for r in p.rows}
    checks.append(Check("distributie_constant", len(dist) <= 1, True,
                        f"{len(dist)} distinct values"))
    if ids and all(_ID_RE.fullmatch(i) for i in ids):
        nums = [int(i) for i in ids]
        span = max(nums) - min(nums) + 1
        checks.append(Check("id_contiguous", span == len(nums), False,
                            f"{len(nums)} IDs over a range of {span}"))
    return checks


def write_csv(p: ParsedList, out: str | Path) -> None:
    with open(out, "w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=p.header)
        w.writeheader()
        w.writerows(p.rows)


def main(argv: list[str] | None = None) -> int:
    import argparse

    ap = argparse.ArgumentParser(description="Parse a UCMR-ADA Neidentificate PDF")
    ap.add_argument("pdf")
    ap.add_argument("--csv", help="write the rows to this CSV file")
    args = ap.parse_args(argv)
    p = parse_ucmr_pdf(args.pdf)
    print(f"{p.title or '(no title)'}: {len(p.rows)} rows, {p.pages} pages, "
          f"{p.fragments_joined} page-split fragments joined")
    print(f"sha256 {p.sha256}")
    for c in p.validate():
        mark = "ok  " if c.ok else ("FAIL" if c.blocking else "warn")
        print(f"  [{mark}] {c.name} {c.detail}")
    if args.csv:
        write_csv(p, args.csv)
    return 0 if p.ok else 1


if __name__ == "__main__":
    sys.exit(main())
