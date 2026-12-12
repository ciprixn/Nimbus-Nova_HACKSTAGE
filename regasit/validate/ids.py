"""Check-digit / format validators for music identifiers (pure Python).

Algorithms ported from research/prototypes/verify/ids.py (re-run against
published identifiers). Every ``*_ok`` function returns a bool and tolerates
common punctuation (dots, hyphens, spaces).
"""
import re
from datetime import date


def _compact(s) -> str:
    return re.sub(r"[\s.\-]", "", str(s or "")).upper()


def iswc_ok(s) -> bool:
    """ISO 15707: T + 9 digits + check; C = (10 - (1 + sum(i*d_i)) mod 10) mod 10."""
    x = _compact(s)
    if not re.fullmatch(r"T\d{10}", x):
        return False
    d = [int(c) for c in x[1:]]
    t = 1 + sum((i + 1) * v for i, v in enumerate(d[:9]))
    return (10 - t % 10) % 10 == d[9]


def iswc_expected_check(s):
    """Correct check digit for the first 9 digits, or None if unparseable."""
    x = _compact(s)
    if not re.fullmatch(r"T\d{9,10}", x):
        return None
    t = 1 + sum((i + 1) * int(c) for i, c in enumerate(x[1:10]))
    return (10 - t % 10) % 10


def ipi_base_ok(s) -> bool:
    """I + 9 digits + check; same as ISWC with initial weight 2."""
    x = _compact(s)
    if not re.fullmatch(r"I\d{10}", x):
        return False
    d = [int(c) for c in x[1:]]
    t = 2 + sum((i + 1) * v for i, v in enumerate(d[:9]))
    return (10 - t % 10) % 10 == d[9]


def ipi_name_ok(s) -> bool:
    """11 digits (left-padded); weights 10..2 on first 9; check = (101 - sum mod 101) mod 101."""
    x = _compact(s)
    if not re.fullmatch(r"\d{1,11}", x):
        return False
    d = x.zfill(11)
    t = sum(int(c) * (10 - i) for i, c in enumerate(d[:9]))
    return (101 - t % 101) % 101 == int(d[9:])


def isni_ok(s) -> bool:
    """ISO 27729, ISO/IEC 7064 MOD 11-2 (check may be X)."""
    x = _compact(s)
    if not re.fullmatch(r"\d{15}[\dX]", x):
        return False
    t = 0
    for c in x[:15]:
        t = (t + int(c)) * 2
    r = (12 - t % 11) % 11
    return ("X" if r == 10 else str(r)) == x[15]


def gtin_ok(s) -> bool:
    """GTIN-8/12/13/14: weights 3,1 from the rightmost body digit, mod 10."""
    x = _compact(s)
    if not x.isdigit() or len(x) not in (8, 12, 13, 14):
        return False
    t = sum(int(c) * (3 if i % 2 == 0 else 1) for i, c in enumerate(reversed(x[:-1])))
    return (10 - t % 10) % 10 == int(x[-1])


ISRC_RE = re.compile(r"[A-Z]{2}[A-Z0-9]{3}\d{7}")
_ISRC_DOC_PREFIXES = {"USS1Z", "JMK40"}


def isrc_syntax_ok(s) -> bool:
    """ISO 3901 has no check digit; strip 'ISRC', hyphens, spaces; uppercase."""
    x = re.sub(r"ISRC|[-\s]", "", str(s or "").upper())
    return bool(ISRC_RE.fullmatch(x))


def isrc_issues(s, today: date = None) -> list:
    """Layered ISRC checks -> list of (severity, code). Empty list = fine.

    The IFPI prefix list is not embedded (reference data, day-1 task), so an
    unknown-prefix check is intentionally absent.
    """
    if not isrc_syntax_ok(s):
        return [("ERROR", "syntax")]
    x = re.sub(r"ISRC|[-\s]", "", str(s).upper())
    out = []
    if x[:5] in _ISRC_DOC_PREFIXES:
        out.append(("ERROR", "doc_prefix"))
    if len(set(x[2:])) == 1 or x[5:] == "0" * 7:
        out.append(("WARNING", "dummy"))
    yy = int(x[5:7])
    year = (today or date.today()).year
    full = 1900 + yy if yy >= 50 else 2000 + yy
    if full > year:
        out.append(("WARNING", "future_year"))
    return out
