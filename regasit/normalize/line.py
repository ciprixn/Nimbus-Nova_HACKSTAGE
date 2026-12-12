"""Turn one raw UCMR-ADA row into the canonical fields the matcher uses.

What a column means depends on the kind of list (see PLAN.md): in ambient
lists the title, when there is one, sits in "Emisiune"; in concert lists
"Producator" and "Emisiune" carry a running setlist number. Duration is not
derived at all: concert rows use a constant 2:00 and ambient "Secunde" is
accumulated play time, so neither says anything about the track's length.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .names import split_names, split_writers
from .text import NORM_VERSION, Title, clean, fold, parse_title, strip_setlist_prefix

KIND_CONCERT = "concert"
KIND_AMBIENT = "ambient"
KIND_UNKNOWN = "unknown"   # radio / TV / online lists: not profiled yet


def detect_kind(row: dict[str, str]) -> str:
    if "spectacole" in fold(row.get("Distributie", "")):
        return KIND_CONCERT
    if "ambiental" in fold(row.get("Post", "")):
        return KIND_AMBIENT
    return KIND_UNKNOWN


def _int(s: str) -> int | None:
    s = s.strip()
    return int(s) if s.isdigit() else None


@dataclass(frozen=True)
class NormalizedLine:
    line_id: str
    kind: str
    title: Title
    writers: tuple[str, ...]       # folded, split; composers then lyricists
    performers: tuple[str, ...]    # informational only, never a match basis
    label: str
    usage_seconds: int | None      # total reported seconds (not track length)
    executions: int | None
    flags: frozenset[str] = field(default_factory=frozenset)
    norm_version: str = NORM_VERSION

    @property
    def matchable(self) -> bool:
        """A line with neither a title nor a writer cannot be matched."""
        return bool(self.title.core or self.writers)


def normalize_line(row: dict[str, str], lexicon=frozenset()) -> NormalizedLine:
    kind = detect_kind(row)
    flags: set[str] = set()

    title_raw = row.get("Titlu piesa", "")
    if not title_raw.strip() and kind == KIND_AMBIENT and row.get("Emisiune", "").strip():
        title_raw = row["Emisiune"]
        flags.add("title_from_emisiune")
    title = parse_title(title_raw)
    if title.missing:
        flags.add("title_placeholder" if title_raw.strip() else "no_title")
    if title.from_bracket:
        flags.add("title_from_bracket")

    writers, unresolved = split_writers(row.get("Autor", ""), lexicon)
    lyricists, unresolved2 = split_writers(row.get("Textier", ""), lexicon)
    for w in lyricists:
        if w not in writers:
            writers.append(w)
    if unresolved or unresolved2:
        flags.add("writers_run_together")
    if not writers:
        flags.add("no_writers")

    performers = split_names(row.get("Interpret", ""))
    autor, interpret = fold(row.get("Autor", "")), fold(row.get("Interpret", ""))
    if autor and autor == interpret:
        # the writer evidence may just be the performer copied over
        flags.add("author_equals_performer")

    label = row.get("Producator", "")
    if kind == KIND_CONCERT:
        label = strip_setlist_prefix(label)

    minutes, seconds = _int(row.get("Minute", "")), _int(row.get("Secunde", ""))
    usage = None if minutes is None and seconds is None else (minutes or 0) * 60 + (seconds or 0)

    return NormalizedLine(
        line_id=row.get("ID", ""),
        kind=kind,
        title=title,
        writers=tuple(writers),
        performers=tuple(performers),
        label=clean(label),
        usage_seconds=usage,
        executions=_int(row.get("Executii", "")),
        flags=frozenset(flags),
    )
