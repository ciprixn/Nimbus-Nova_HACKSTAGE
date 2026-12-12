"""Golden-file tests on three real UCMR-ADA lists (see PLAN.md).

The expected values were established by an independent, stdlib-only
reconstruction during research; its output is in data/samples/ucmr-ada-csv/.
"""

import csv
from functools import lru_cache
from pathlib import Path

import pytest

from regasit.ingest.ucmr_pdf import EXPECTED_HEADER, ParsedList, parse_ucmr_pdf

SAMPLES = Path(__file__).parent.parent / "data" / "samples"

# code: (rows, first ID, last ID, page-split fragments, contiguous IDs)
GOLDEN = {
    "2024-353": (1127, 143160950, 143162668, 4, False),
    "2026-003": (261, 159193411, 159193671, 7, True),
    "2026-004": (618, 156802547, 156803164, 14, True),
}


@lru_cache(maxsize=None)
def parsed(code: str) -> ParsedList:
    return parse_ucmr_pdf(SAMPLES / "ucmr-ada" / f"{code}.pdf")


@pytest.mark.parametrize("code", GOLDEN)
def test_golden_counts(code):
    rows, first, last, fragments, contiguous = GOLDEN[code]
    p = parsed(code)
    ids = [int(r["ID"]) for r in p.rows]
    assert p.title == f"Neidentificate {code}"
    assert p.code == code
    assert p.header == EXPECTED_HEADER
    assert len(p.rows) == rows
    assert (min(ids), max(ids)) == (first, last)
    assert p.fragments_joined == fragments
    assert p.orphan_text == []
    checks = {c.name: c for c in p.validate()}
    assert p.ok
    assert checks["id_contiguous"].ok is contiguous


@pytest.mark.parametrize("code", GOLDEN)
def test_matches_independent_reconstruction(code):
    def squash(s):
        return " ".join(s.split())

    with open(SAMPLES / "ucmr-ada-csv" / f"{code}.csv", encoding="utf-8", newline="") as fh:
        expected = [[squash(c) for c in row] for row in csv.reader(fh)]
    p = parsed(code)
    got = [p.header] + [[r[h] for h in p.header] for r in p.rows]
    assert got == expected


def test_no_money_and_ascii_only():
    # Plan rule R3: the public lists carry no amounts. Also no diacritics.
    for code in GOLDEN:
        for r in parsed(code).rows:
            text = " ".join(r.values())
            assert text.isascii()
            assert "\t" not in text


def test_concert_profile_facts():
    p = parsed("2026-004")
    assert {r["Distributie"] for r in p.rows} == {"2026-004 Spectacole - Untold 2025"}
    assert {(r["Minute"], r["Secunde"], r["Executii"]) for r in p.rows} == {("2", "0", "1")}
    assert {r["Post"] for r in p.rows} == {"Untold"}


def test_ambient_profile_facts():
    p = parsed("2024-353")
    assert all(r["Titlu piesa"] == "" and r["Distributie"] == "" for r in p.rows)
    assert sum(1 for r in p.rows if not r["Autor"]) == 653


def test_validation_blocks_bad_files():
    good = parsed("2026-003")
    dup = ParsedList(
        path="x", sha256="x", title=good.title, code=good.code, pages=1,
        header=good.header, rows=good.rows[:2] + good.rows[:1], row_pages=[1, 1, 1],
    )
    assert not dup.ok
    drift = ParsedList(
        path="x", sha256="x", title=good.title, code=good.code, pages=1,
        header=good.header[:-1] + ["Statie"], rows=good.rows[:2], row_pages=[1, 1],
    )
    assert not drift.ok
