"""Collapse identical usage lines into one group before matching: the same
song repeats across stages, stations and months."""

from __future__ import annotations

from dataclasses import dataclass, field

from ..normalize.line import NormalizedLine

SECONDS_PER_UNIT = 180   # ESTIMATE: the ambient list's median reported seconds


@dataclass
class UsageGroup:
    title_core: str
    title_compact: str
    writers: tuple[str, ...]
    performers: tuple[str, ...]
    label: str
    kind: str
    lines: list[NormalizedLine] = field(default_factory=list)

    @property
    def flags(self) -> frozenset[str]:
        return frozenset().union(*(l.flags for l in self.lines))

    @property
    def line_ids(self) -> list[str]:
        return [l.line_id for l in self.lines]

    @property
    def usage_units(self) -> float:
        """Relative usage, never money: executions where the list reports
        them, otherwise reported seconds / 180."""
        total = 0.0
        for l in self.lines:
            if l.executions:
                total += l.executions
            elif l.usage_seconds:
                total += l.usage_seconds / SECONDS_PER_UNIT
        return total


def group_lines(lines: list[NormalizedLine]) -> tuple[list[UsageGroup], list[NormalizedLine]]:
    """Returns (groups, insufficient). Lines with neither title nor writer
    (gate G7, DATE_INSUFICIENTE) are set aside and never matched."""
    groups: dict[tuple, UsageGroup] = {}
    insufficient: list[NormalizedLine] = []
    for l in lines:
        if not l.matchable:
            insufficient.append(l)
            continue
        key = (l.title.core, l.writers, l.performers)
        g = groups.get(key)
        if g is None:
            g = groups[key] = UsageGroup(
                title_core=l.title.core, title_compact=l.title.compact,
                writers=l.writers, performers=l.performers, label=l.label, kind=l.kind,
            )
        g.lines.append(l)
    return list(groups.values()), insufficient
