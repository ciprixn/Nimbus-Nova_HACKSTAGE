"""Catalogue import from a flat CSV: one line per (work, writer).

Columns (see data/catalog.template.csv):
  work_no, title, alt_titles, iswc, writer_last_name, writer_first_name,
  writer_role, writer_ipi, pr_share, performers, label, nota
`alt_titles` and `performers` hold several values separated by "|".
Work-level columns are read from the first line of each work_no.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from pathlib import Path

from ..normalize.names import name_key
from ..normalize.text import Title, clean, fold, parse_title

COLUMNS = [
    "work_no", "title", "alt_titles", "iswc", "writer_last_name",
    "writer_first_name", "writer_role", "writer_ipi", "pr_share",
    "performers", "label", "nota",
]
SHARE_TOLERANCE = 0.06   # the MLC's CWR rule: ownership totals 100% +/- 0.06


@dataclass(frozen=True)
class Writer:
    last_name: str
    first_name: str = ""
    role: str = ""
    ipi: str = ""
    pr_share: float | None = None

    @property
    def display(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def key(self) -> str:
        return name_key(self.display)

    @property
    def surname_initial_keys(self) -> frozenset[str]:
        """"<surname token> <first initial>"; the surname alone for mononyms."""
        last = fold(self.last_name).split()
        first = fold(self.first_name)
        if not first:
            return frozenset([" ".join(last)]) if last else frozenset()
        return frozenset(f"{tok} {first[0]}" for tok in last)


@dataclass
class Work:
    work_no: str
    title: Title
    alt_titles: list[Title] = field(default_factory=list)
    iswc: str = ""
    writers: list[Writer] = field(default_factory=list)
    performers: list[str] = field(default_factory=list)   # name keys
    label: str = ""
    nota: str = ""


@dataclass
class Catalog:
    works: list[Work]
    warnings: list[str]
    is_demo: bool

    def writer_names(self) -> list[str]:
        return sorted({w.display for work in self.works for w in work.writers})


def _multi(s: str) -> list[str]:
    return [p.strip() for p in s.split("|") if p.strip()]


def load_catalog(path: str | Path) -> Catalog:
    works: dict[str, Work] = {}
    warnings: list[str] = []
    with open(path, encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        missing = [c for c in ("work_no", "title", "writer_last_name") if c not in (reader.fieldnames or [])]
        if missing:
            raise ValueError(f"catalogue is missing columns: {missing}")
        for n, row in enumerate(reader, start=2):
            row = {k: (v or "").strip() for k, v in row.items() if k}
            no = row.get("work_no", "")
            if not no:
                warnings.append(f"line {n}: no work_no, skipped")
                continue
            work = works.get(no)
            if work is None:
                title = parse_title(row.get("title", ""))
                if title.missing:
                    warnings.append(f"line {n}: work {no} has no usable title")
                work = works[no] = Work(
                    work_no=no,
                    title=title,
                    alt_titles=[parse_title(t) for t in _multi(row.get("alt_titles", ""))],
                    iswc=row.get("iswc", ""),
                    performers=[name_key(p) for p in _multi(row.get("performers", ""))],
                    label=clean(row.get("label", "")),
                    nota=row.get("nota", ""),
                )
            if row.get("writer_last_name"):
                share = None
                if row.get("pr_share"):
                    try:
                        share = float(row["pr_share"].replace(",", "."))
                    except ValueError:
                        warnings.append(f"line {n}: pr_share {row['pr_share']!r} is not a number")
                work.writers.append(Writer(
                    last_name=row["writer_last_name"],
                    first_name=row.get("writer_first_name", ""),
                    role=row.get("writer_role", ""),
                    ipi=row.get("writer_ipi", ""),
                    pr_share=share,
                ))
    for work in works.values():
        if not work.writers:
            warnings.append(f"work {work.work_no}: no writers")
        shares = [w.pr_share for w in work.writers]
        if shares and all(s is not None for s in shares):
            total = sum(shares)
            if abs(total - 100) > SHARE_TOLERANCE and total != 0:
                warnings.append(f"work {work.work_no}: writer shares total {total:g}, not 100")
    all_works = list(works.values())
    return Catalog(
        works=all_works,
        warnings=warnings,
        is_demo=any("demo" in fold(w.nota) for w in all_works),
    )
