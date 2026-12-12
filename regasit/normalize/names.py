"""Splitting and keying of person names from CMO lists.

The lists give writers as free text: "A / B", "A & B Ft C", or several names
run together with no separator at all. Name order (given name first or
surname first) is not reliable, so keys never depend on it.
"""

from __future__ import annotations

import re
from itertools import permutations

from .text import PLACEHOLDERS, fold

# Separators observed in the sample lists. "si" / "and" are deliberately not
# separators: they did not occur between writers there, and they would cut
# names such as "Florence And The Machine".
_SPLIT_RE = re.compile(
    r"\s*(?:/|&|,|;|\||\+|\bft\b\.?|\bfeat\b\.?|\bfeaturing\b|\bvs\b\.?|\bx\b)\s*",
    re.I,
)
_CAMEL_RE = re.compile(r"(?<=[a-zăâîșț])(?=[A-ZĂÂÎȘȚ])")

MAX_NAME_TOKENS = 4          # longest name a lexicon entry may have
RUN_TOGETHER_MIN_TOKENS = 5  # an unseparated string this long is suspect


def split_camel(raw: str) -> str:
    """"AlexandruCotoi" -> "Alexandru Cotoi" (only useful on cased input)."""
    return _CAMEL_RE.sub(" ", raw)


def split_names(raw: str) -> list[str]:
    """Split on explicit separators; returns folded names, placeholders removed,
    duplicates removed, original order kept."""
    out: list[str] = []
    for part in _SPLIT_RE.split(raw):
        name = fold(part)
        if name and name not in PLACEHOLDERS and name not in out:
            out.append(name)
    return out


def name_key(name: str) -> str:
    """Order-insensitive key: "cotoi alexandru" and "alexandru cotoi" agree."""
    return " ".join(sorted(fold(name).split()))


def surname_initial_keys(name: str) -> frozenset[str]:
    """Every "<token> <initial of another token>" pair of the name.

    GEMA's ICE policy accepts a writer match on last name plus first initial.
    Since the lists do not say which token is the surname, two names agree on
    this level when their key sets intersect. One-token names give the token.
    """
    tokens = fold(name).split()
    if len(tokens) == 1:
        return frozenset(tokens)
    return frozenset(
        f"{a} {b[0]}" for a, b in permutations(tokens, 2) if len(a) > 1
    )


def build_lexicon(names) -> frozenset[frozenset[str]]:
    """Known writer names (e.g. from the catalogue) as token sets."""
    out = set()
    for n in names:
        tokens = fold(n).split()
        if 2 <= len(tokens) <= MAX_NAME_TOKENS:
            out.add(frozenset(tokens))
    return frozenset(out)


def segment_run_together(name: str, lexicon: frozenset[frozenset[str]]) -> tuple[list[str], bool]:
    """Cut a run-together string into names using known writer names.

    Returns (names, fully_resolved). Dynamic programming picks the cut that
    covers the most tokens with known names, then the fewest pieces. Tokens no
    known name covers stay together as one unresolved piece; nothing is
    invented and no token is dropped.
    """
    tokens = fold(name).split()
    n = len(tokens)
    if not lexicon or n < 3:
        return ([" ".join(tokens)] if tokens else []), False

    # best[i] = (covered tokens, -pieces, cut list) for tokens[:i]
    best: list[tuple[int, int, list[tuple[int, int, bool]]]] = [(0, 0, [])]
    for i in range(1, n + 1):
        cands = []
        # unknown single token, merged later with unknown neighbours
        c, p, cuts = best[i - 1]
        cands.append((c, p - 1, cuts + [(i - 1, i, False)]))
        for size in range(2, MAX_NAME_TOKENS + 1):
            j = i - size
            if j < 0:
                break
            if frozenset(tokens[j:i]) in lexicon and len(set(tokens[j:i])) == size:
                c, p, cuts = best[j]
                cands.append((c + size, p - 1, cuts + [(j, i, True)]))
        best.append(max(cands, key=lambda t: (t[0], t[1])))

    names: list[str] = []
    unknown: list[str] = []
    for j, i, known in best[n][2]:
        if known:
            if unknown:
                names.append(" ".join(unknown))
                unknown = []
            names.append(" ".join(tokens[j:i]))
        else:
            unknown.extend(tokens[j:i])
    if unknown:
        names.append(" ".join(unknown))
    covered = best[n][0]
    if covered == 0:
        return [" ".join(tokens)], False
    return names, covered == n


def split_writers(raw: str, lexicon: frozenset[frozenset[str]] = frozenset()) -> tuple[list[str], bool]:
    """Full writer split: separators first, then lexicon segmentation of long
    unseparated pieces. Returns (names, has_unresolved_run_together)."""
    names: list[str] = []
    unresolved = False
    for part in split_names(raw):
        if len(part.split()) >= RUN_TOGETHER_MIN_TOKENS or (
            lexicon and len(part.split()) >= 3 and frozenset(part.split()) not in lexicon
        ):
            pieces, resolved = segment_run_together(part, lexicon)
            if not resolved and len(part.split()) >= RUN_TOGETHER_MIN_TOKENS:
                unresolved = True
        else:
            pieces = [part]
        for p in pieces:
            if p and p not in names:
                names.append(p)
    return names, unresolved
