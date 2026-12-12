"""Deterministic text normalisation (norm_v1). Raw values are never overwritten:
every function returns new keys and the caller keeps the original cell."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

NORM_VERSION = "norm_v1"

# Unicode normalisation does not unify the legacy cedilla forms with the
# correct Romanian comma-below letters, and Polish l-stroke does not decompose.
_CHAR_MAP = str.maketrans({
    "Ş": "Ș", "ş": "ș", "Ţ": "Ț", "ţ": "ț",
    "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ø": "o", "Ø": "O", "ß": "ss",
})
_APOSTROPHES = re.compile(r"[’'`´ʼ]")
_NON_WORD = re.compile(r"[^\w\s]|_")
_SPACES = re.compile(r"\s+")

# Values that stand for "no information" in the observed lists.
PLACEHOLDERS = frozenset({
    "id", "various artists", "n a", "na", "nespecificata", "unknown", "farainfo",
})

_VERSION_WORDS = (
    "remix|mix|edit|live|acoustic|instrumental|extended|version|cover|karaoke|"
    "vip|acapella|acappella|bootleg|mashup|rework|dub|flip|remaster|remastered"
)
_GROUP_RE = re.compile(r"[\(\[]([^)\]]*)[\)\]]")
_VERSION_RE = re.compile(rf"\b(?:{_VERSION_WORDS})\b", re.I)
_FEAT_RE = re.compile(r"^\s*(?:feat|ft|featuring)\.?\s+(.+)$", re.I)
_SETLIST_PREFIX = re.compile(r"^\d+\s+(?=\S)")


def fold(s: str) -> str:
    """Case-, diacritic- and punctuation-insensitive form of `s`."""
    s = s.replace("\t", " ").translate(_CHAR_MAP)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.casefold()
    s = _APOSTROPHES.sub("", s)
    s = _NON_WORD.sub(" ", s)
    return _SPACES.sub(" ", s).strip()


def compact(s: str) -> str:
    """Whitespace-insensitive key, so "We Re" equals "We're"."""
    return fold(s).replace(" ", "")


def is_placeholder(s: str) -> bool:
    return fold(s) in PLACEHOLDERS


def clean(s: str) -> str:
    """Folded value, or "" when it is empty or a known placeholder."""
    f = fold(s)
    return "" if f in PLACEHOLDERS else f


def strip_setlist_prefix(s: str) -> str:
    """Drop the leading running number concert lists put before a value."""
    return _SETLIST_PREFIX.sub("", s.strip())


@dataclass(frozen=True)
class Title:
    raw: str
    core: str            # folded title without version / featuring groups
    compact: str         # core with spaces removed
    version: str         # folded version tags, "; "-joined ("" if none)
    featured: str        # folded featured-artist text ("" if none)
    from_bracket: bool   # core was taken from a bracket after a placeholder

    @property
    def missing(self) -> bool:
        return not self.core


def parse_title(raw: str) -> Title:
    """Split a title into its core and its version / featuring groups.

    A remix or live version is usually the same work, so the version is kept
    apart and must not be compared as part of the title.
    """
    versions: list[str] = []
    featured: list[str] = []
    other: list[str] = []

    def take(m: re.Match) -> str:
        inner = m.group(1)
        feat = _FEAT_RE.match(inner)
        if feat:
            featured.append(fold(feat.group(1)))
        elif _VERSION_RE.search(inner):
            versions.append(fold(inner))
        else:
            other.append(inner)
            return m.group(0)       # not a tag: leave it in the title
        return " "

    rest = _GROUP_RE.sub(take, raw)
    core = fold(rest)
    from_bracket = False
    if other:
        outside = fold(_GROUP_RE.sub(" ", rest))
        if outside in PLACEHOLDERS:
            # "Id [make You Feel]": the placeholder carries the title in brackets
            core = fold(" ".join(other))
            from_bracket = True
    if core in PLACEHOLDERS:
        core = ""
    return Title(
        raw=raw,
        core=core,
        compact=core.replace(" ", ""),
        version="; ".join(v for v in versions if v),
        featured="; ".join(f for f in featured if f),
        from_bracket=from_bracket,
    )
