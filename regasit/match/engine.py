"""Field-by-field scoring of (usage group, catalogue work) pairs, hard gates
and routing bands.

Every field is compared into a discrete level; each level has a weight in
bits (Fellegi-Sunter style). The weights are hand-set seeds from PLAN.md and
are NOT calibrated: no labelled data exists yet. The bands only order the
review queue. Nothing here confirms a match - a human does.

Deviation from PLAN.md: the plan's seed thresholds (STRONG >= 14, REJECT < 4)
cannot be reached with its own seed weights on UCMR-ADA data, where the best
possible evidence is exact title + exact writer = 10 bits and a writer-only
match on an untitled line scores 0. The thresholds here are therefore
STRONG >= 10 and REJECT < 0, still uncalibrated.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from math import ceil

from rapidfuzz import fuzz, process
from rapidfuzz.distance import JaroWinkler

from ..catalog.io import Catalog, Work, Writer
from ..normalize.names import name_key, surname_initial_keys
from .usage import UsageGroup

PRIOR = -8.0
STRONG_MIN = 10.0
REVIEW_MIN = 0.0
THRESHOLDS_CALIBRATED = False

TITLE_WEIGHTS = {"exact": 10.0, "ge95": 6.0, "ge85": 3.0, "ge70": 0.0, "lt70": -6.0, "missing": 0.0}
ALT_TITLE_WEIGHT = 5.0
WRITER_WEIGHTS = {"full": 8.0, "surname_initial": 5.0, "fuzzy": 3.0, "none": -4.0, "missing": 0.0}
PERFORMER_WEIGHT = 1.5
LABEL_WEIGHT = 1.0
FUZZY_NAME_MIN = 0.92

_TITLE_STRONG = ("exact", "ge95", "ge85")
BLOCK_TITLE_MIN = 85.0     # the lowest title score that counts as title evidence ("ge85")
_WRITER_STRONG = ("full", "surname_initial")

BAND_STRONG, BAND_REVIEW, BAND_REJECT = "STRONG", "REVIEW", "REJECT"


@dataclass(frozen=True)
class Evidence:
    field: str            # title | alt_title | writer | performer | label | duration
    level: str
    weight: float
    usage_value: str
    catalogue_value: str
    score: float | None = None


@dataclass
class Candidate:
    work: Work
    total: float
    band: str
    evidence: list[Evidence]
    gates: list[str] = field(default_factory=list)   # caps applied, e.g. "G3"

    def level(self, name: str) -> str:
        return next((e.level for e in self.evidence if e.field == name), "")


@dataclass
class GroupResult:
    group: UsageGroup
    candidates: list[Candidate]      # REVIEW and STRONG only, best first
    rejected: int = 0                # pairs scored below the review band
    performer_only: int = 0          # pairs refused by gate G1 with performer/label agreement


def _title_score(a: str, b: str) -> float:
    # token_set_ratio is deliberately not used: it gives 100 when one title
    # is merely contained in the other ("te iubesc" in "te iubesc mai mult").
    return max(fuzz.ratio(a, b), fuzz.token_sort_ratio(a, b))


def _title_level(group: UsageGroup, core: str, compact: str) -> tuple[str, float | None]:
    if not group.title_core:
        return "missing", None
    if not core:
        return "missing", None
    if group.title_core == core or group.title_compact == compact:
        return "exact", 100.0
    s = _title_score(group.title_core, core)
    if s >= 95:
        return "ge95", s
    if s >= 85:
        return "ge85", s
    if s >= 70:
        return "ge70", s
    return "lt70", s


def _monge_elkan(a: str, b: str) -> float:
    ta, tb = a.split(), b.split()
    if not ta or not tb:
        return 0.0

    def one_way(x, y):
        return sum(max(JaroWinkler.similarity(t, u) for u in y) for t in x) / len(x)

    return min(one_way(ta, tb), one_way(tb, ta))


def _writer_pair_level(usage_name: str, w: Writer) -> str:
    if name_key(usage_name) == w.key:
        return "full"
    if surname_initial_keys(usage_name) & w.surname_initial_keys:
        return "surname_initial"
    if _monge_elkan(usage_name, " ".join(sorted(w.key.split()))) >= FUZZY_NAME_MIN:
        return "fuzzy"
    return "none"


_ORDER = {"full": 3, "surname_initial": 2, "fuzzy": 1, "none": 0}


def _writer_evidence(group: UsageGroup, work: Work) -> Evidence:
    if not group.writers or not work.writers:
        return Evidence("writer", "missing", 0.0, " / ".join(group.writers),
                        " / ".join(w.display for w in work.writers))
    best = ("none", "", "")
    agreeing = 0
    for u in group.writers:
        row_best = "none"
        for w in work.writers:
            lvl = _writer_pair_level(u, w)
            if _ORDER[lvl] > _ORDER[row_best]:
                row_best = lvl
            if _ORDER[lvl] > _ORDER[best[0]]:
                best = (lvl, u, w.display)
        if row_best != "none":
            agreeing += 1
    if best[0] == "none":
        return Evidence("writer", "none", WRITER_WEIGHTS["none"], " / ".join(group.writers),
                        " / ".join(w.display for w in work.writers))
    return Evidence("writer", best[0], WRITER_WEIGHTS[best[0]], best[1], best[2],
                    score=float(agreeing))


def score_pair(group: UsageGroup, work: Work, *,
               common_titles: frozenset[str] = frozenset()) -> Candidate:
    ev: list[Evidence] = []

    level, s = _title_level(group, work.title.core, work.title.compact)
    ev.append(Evidence("title", level, TITLE_WEIGHTS[level], group.title_core, work.title.core, s))

    alt_hit = False
    if group.title_core and level not in _TITLE_STRONG:
        for alt in work.alt_titles:
            alvl, asc = _title_level(group, alt.core, alt.compact)
            if alvl in ("exact", "ge95"):
                ev.append(Evidence("alt_title", alvl, ALT_TITLE_WEIGHT, group.title_core, alt.core, asc))
                alt_hit = True
                break

    writer = _writer_evidence(group, work)
    ev.append(writer)

    shared = sorted({name_key(p) for p in group.performers} & set(work.performers))
    performer_ok = bool(shared)
    if performer_ok:
        ev.append(Evidence("performer", "agree", PERFORMER_WEIGHT, shared[0], shared[0]))
    label_ok = bool(group.label and group.label == work.label)
    if label_ok:
        ev.append(Evidence("label", "agree", LABEL_WEIGHT, group.label, work.label))
    # Duration is recorded as not applicable: UCMR-ADA lists carry a constant
    # 2:00 (concerts) or accumulated play time (ambient), never a track length.
    ev.append(Evidence("duration", "not_applicable", 0.0, "", ""))

    total = PRIOR + sum(e.weight for e in ev)
    if alt_hit and level == "lt70":
        total -= TITLE_WEIGHTS["lt70"]   # the alt title explains the main-title mismatch

    title_strong = level in _TITLE_STRONG
    writer_strong = writer.level in _WRITER_STRONG
    gates: list[str] = []

    # G1: without title or writer evidence nothing else may carry a match.
    if not title_strong and not alt_hit and not writer_strong:
        gates.append("G1")
        return Candidate(work, total, BAND_REJECT, ev, gates)

    band = BAND_STRONG if total >= STRONG_MIN else BAND_REVIEW if total >= REVIEW_MIN else BAND_REJECT

    def cap(gate: str) -> None:
        nonlocal band
        gates.append(gate)
        if band == BAND_STRONG:
            band = BAND_REVIEW

    if alt_hit and not title_strong:
        cap("G2")                                   # alternative title only
    if not group.title_core:
        cap("G3")                                   # usage line has no title
    if "author_equals_performer" in group.flags and writer_strong and not title_strong:
        cap("G4")                                   # writer may be a copied performer
    if group.title_core and not writer_strong:
        if (len(group.title_core.split()) <= 2 or group.title_compact in common_titles
                or (title_strong and work.title.compact in common_titles)):
            cap("G5")                               # short or common title without writer evidence
    return Candidate(work, total, band, ev, gates)


class WorkIndex:
    """Candidate generation: the works that score_pair could report for a group.

    score_pair only reports a pair when the title is strong (exact or >= 85),
    an alternative title agrees, or a writer agrees in full or on surname
    plus initial; a pair refused by gate G1 is still counted when a performer
    or the label agrees. Every other pair is a G1 rejection with nothing to
    count. The index returns a superset of the reportable pairs, so skipping
    the rest changes no result; score_pair still decides every candidate.
    """

    def __init__(self, works: list[Work]):
        self.works = works
        self._title: dict[str, set[int]] = {}        # main and alternative titles, by core
        self._compact: dict[str, set[int]] = {}
        self._writer: dict[str, set[int]] = {}       # full name keys
        self._initial: dict[str, set[int]] = {}      # surname + initial keys
        self._performer: dict[str, set[int]] = {}
        self._label: dict[str, set[int]] = {}
        for i, w in enumerate(works):
            for t in (w.title, *w.alt_titles):
                if t.core:
                    self._title.setdefault(t.core, set()).add(i)
                    self._compact.setdefault(t.compact, set()).add(i)
            for x in w.writers:
                self._writer.setdefault(x.key, set()).add(i)
                for k in x.surname_initial_keys:
                    self._initial.setdefault(k, set()).add(i)
            for p in w.performers:
                self._performer.setdefault(p, set()).add(i)
            if w.label:
                self._label.setdefault(w.label, set()).add(i)
        # G5: top 1% of distinct title keys by number of works, including
        # ties. A singleton is never common. The sets count an alias and a
        # primary title on the same work just once, even with spacing changes.
        counts = sorted((len(ids) for ids in self._compact.values()), reverse=True)
        cutoff = max(2, counts[ceil(len(counts) / 100) - 1]) if counts else 2
        self.common_titles = frozenset(k for k, ids in self._compact.items() if len(ids) >= cutoff)
        self._titles = list(self._title)
        self._title_hits: dict[str, frozenset[int]] = {}

    def _by_title(self, core: str) -> frozenset[int]:
        hit = self._title_hits.get(core)
        if hit is None:
            found: set[int] = set()
            # The two scorers of _title_score, run in C over every catalogue title.
            for scorer in (fuzz.ratio, fuzz.token_sort_ratio):
                for _, _, j in process.extract(core, self._titles, scorer=scorer, processor=None,
                                               limit=None, score_cutoff=BLOCK_TITLE_MIN):
                    found |= self._title[self._titles[j]]
            hit = self._title_hits[core] = frozenset(found)
        return hit

    def candidates(self, group: UsageGroup) -> list[int]:
        """Positions in `works`, in catalogue order."""
        found: set[int] = set()
        if group.title_core:
            found |= self._by_title(group.title_core)
            found |= self._compact.get(group.title_compact, set())
        for u in group.writers:
            found |= self._writer.get(name_key(u), set())
            for k in surname_initial_keys(u):
                found |= self._initial.get(k, set())
        for p in group.performers:
            found |= self._performer.get(name_key(p), set())
        if group.label:
            found |= self._label.get(group.label, set())
        return sorted(found)


def match_groups(groups: list[UsageGroup], catalog: Catalog, top: int = 5) -> list[GroupResult]:
    """Scores each group against the works WorkIndex proposes. The works it
    leaves out are rejections by construction and are counted as such."""
    index = WorkIndex(catalog.works)
    results = []
    for g in groups:
        proposed = index.candidates(g)
        res = GroupResult(group=g, candidates=[], rejected=len(catalog.works) - len(proposed))
        for i in proposed:
            c = score_pair(g, catalog.works[i], common_titles=index.common_titles)
            if c.band == BAND_REJECT:
                res.rejected += 1
                if "G1" in c.gates and any(e.field in ("performer", "label") for e in c.evidence):
                    res.performer_only += 1
                continue
            res.candidates.append(c)
        res.candidates.sort(key=lambda c: -c.total)
        del res.candidates[top:]
        results.append(res)
    return results
