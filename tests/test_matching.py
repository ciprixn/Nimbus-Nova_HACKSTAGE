"""Matching tests. Catalogue fixtures are fictional; list rows are built in
the shape of real UCMR-ADA rows."""

import textwrap
from pathlib import Path

import pytest

from regasit.bridge import cmd_match
from regasit.catalog.io import load_catalog
from regasit.match.engine import BAND_REJECT, BAND_REVIEW, BAND_STRONG, WorkIndex, match_groups, score_pair
from regasit.match.run import load_rows, run
from regasit.match.usage import group_lines
from regasit.normalize.line import normalize_line
from regasit.normalize.names import build_lexicon

ROOT = Path(__file__).parent.parent

CATALOG = textwrap.dedent("""\
    work_no,title,alt_titles,iswc,writer_last_name,writer_first_name,writer_role,writer_ipi,pr_share,performers,label,nota
    W1,În lipsa ta,Fara tine,,Popescu,Ion,CA,,50,Trupa Exemplu,Casa Exemplu,FICTIV
    W1,,,,Ionescu,Maria,A,,50,,,FICTIV
    W2,Noapte,,,Georgescu,Dan,CA,,100,Trupa Exemplu,Casa Exemplu,FICTIV
    W3,Te iubesc mai mult,,,Stan,Elena,CA,,60,Alt Interpret,,FICTIV
    W3,,,,Dobre,Paul,A,,30,,,FICTIV
    """)


@pytest.fixture(scope="module")
def catalog(tmp_path_factory):
    p = tmp_path_factory.mktemp("cat") / "c.csv"
    p.write_text(CATALOG, encoding="utf-8")
    return load_catalog(p)


def row(title="", autor="", interpret="", producator="", n="1", post="Festival"):
    return {"ID": n, "Distributie": "2026-999 Spectacole - Test", "Titlu piesa": title,
            "Autor": autor, "Interpret": interpret, "Textier": "", "Producator": producator,
            "Emisiune": "", "Spatiu emisie": "", "Orchestra": "", "Minute": "2", "Secunde": "0",
            "Executii": "1", "Post": post}


def best(catalog, **kw):
    lex = build_lexicon(catalog.writer_names())
    groups, _ = group_lines([normalize_line(row(**kw), lex)])
    res = match_groups(groups, catalog)[0]
    return res, (res.candidates[0] if res.candidates else None)


def test_catalog_import(catalog):
    assert [w.work_no for w in catalog.works] == ["W1", "W2", "W3"]
    assert catalog.works[0].title.core == "in lipsa ta"
    assert [w.display for w in catalog.works[0].writers] == ["Ion Popescu", "Maria Ionescu"]
    assert catalog.warnings == ["work W3: writer shares total 90, not 100"]
    assert not catalog.is_demo


def test_exact_title_and_writer_is_strong(catalog):
    # the list strips diacritics and may print surname first
    _, c = best(catalog, title="In Lipsa Ta", autor="Popescu Ion / Ionescu Maria")
    assert c.work.work_no == "W1" and c.band == BAND_STRONG
    assert c.level("title") == "exact" and c.level("writer") == "full"
    assert c.level("duration") == "not_applicable"


def test_surname_plus_initial(catalog):
    _, c = best(catalog, title="In Lipsa Ta", autor="Popescu I")
    assert c.level("writer") == "surname_initial" and c.band == BAND_REVIEW


def test_given_name_plus_other_surname_is_not_an_initial_match(catalog):
    # "Ion Pavel" shares the given name and the initial P with Ion Popescu
    lex = build_lexicon(catalog.writer_names())
    groups, _ = group_lines([normalize_line(row(title="In Lipsa Ta", autor="Ion Pavel"), lex)])
    c = score_pair(groups[0], catalog.works[0])
    assert c.level("writer") == "none"
    # same title, different writer: a different song, so not proposed at all
    assert c.band == BAND_REJECT


def test_g1_performer_only_is_never_a_candidate(catalog):
    res, c = best(catalog, title="Cu Totul Altceva", autor="Vasile Marin",
                  interpret="Trupa Exemplu", producator="3 Casa Exemplu")
    assert c is None
    assert res.performer_only == 2          # W1 and W2 share performer and label


def test_g2_alt_title_only_is_capped_at_review(catalog):
    _, c = best(catalog, title="Fara Tine", autor="Ion Popescu / Maria Ionescu",
                interpret="Trupa Exemplu", producator="1 Casa Exemplu")
    assert c.work.work_no == "W1" and "G2" in c.gates and c.band == BAND_REVIEW
    assert c.level("alt_title") == "exact" and c.level("writer") == "full"


def test_g3_no_title_is_capped_at_review(catalog):
    _, c = best(catalog, title="Id", autor="Georgescu Dan")
    assert c.work.work_no == "W2" and "G3" in c.gates and c.band == BAND_REVIEW


def test_g4_copied_performer(catalog):
    _, c = best(catalog, title="", autor="Dan Georgescu", interpret="Dan Georgescu")
    assert {"G3", "G4"} <= set(c.gates) and c.band == BAND_REVIEW


def test_g5_short_title_without_writer_evidence(catalog):
    _, c = best(catalog, title="Noapte")
    assert c.work.work_no == "W2" and "G5" in c.gates and c.band == BAND_REVIEW


def test_g5_common_title_at_custom_api_threshold():
    # A title alone scores 2. At this lowered threshold the gate is decisive.
    works = [
        {"id": 1, "title": "În lipsa ta", "writers": [{"last_name": "Popescu", "first_name": "Ion"}]},
        {"id": 2, "title": "Inlipsa ta (Live)"},
        {"id": 3, "title": "Un singur drum", "alt_titles": ["Un singur drum"]},
    ]
    rows = [row("In lipsa ta"), row("In lipsa ta", "Ion Popescu"), row("Un singur drum")]
    result = cmd_match({"works": works, "strong_min": 2,
                        "lines": [{"id": i, "raw": r} for i, r in enumerate(rows, 1)]})
    matches = {g["line_ids"][0]: g["candidates"] for g in result["groups"]}
    assert len(matches[1]) == 2
    assert all(c["band"] == BAND_REVIEW and "G5" in c["gates"] for c in matches[1])
    assert matches[2][0]["band"] == BAND_STRONG and "G5" not in matches[2][0]["gates"]
    assert matches[3][0]["band"] == BAND_STRONG and "G5" not in matches[3][0]["gates"]


def test_g5_frequency_cutoff_and_ties(catalog):
    from dataclasses import replace
    from regasit.normalize.text import parse_title

    # 101 distinct titles: the second rank is tied. Lower repeats stay out.
    titles = [f"Un titlu {i}" for i in range(101)]
    titles += [titles[0]] * 3 + [titles[1], titles[2]] * 2 + [titles[3]]
    works = [replace(catalog.works[0], work_no=str(i), title=parse_title(t), alt_titles=[])
             for i, t in enumerate(titles)]
    assert WorkIndex(works).common_titles == {parse_title(t).compact for t in titles[:3]}
    assert not WorkIndex([]).common_titles
    _, c = best(replace(catalog, works=works), title=titles[0])
    assert "G5" in c.gates and c.band == BAND_REVIEW


def test_title_contained_in_longer_title_is_not_exact(catalog):
    lex = build_lexicon(catalog.writer_names())
    groups, _ = group_lines([normalize_line(row(title="Te Iubesc"), lex)])
    c = score_pair(groups[0], catalog.works[2])
    assert c.level("title") != "exact" and c.band == BAND_REJECT


def test_g7_lines_without_title_and_writer_are_set_aside(catalog):
    groups, insufficient = group_lines([normalize_line(row(), frozenset())])
    assert groups == [] and len(insufficient) == 1


def test_grouping_collapses_repeats_and_sums_usage():
    lines = [normalize_line(row(title="Noapte", autor="Dan Georgescu", n=str(i))) for i in range(3)]
    groups, _ = group_lines(lines)
    assert len(groups) == 1 and groups[0].line_ids == ["0", "1", "2"]
    assert groups[0].usage_units == 3


def test_demo_catalog_end_to_end_on_another_real_list():
    # The demo catalogue is derived from 2026-003; 2026-004 is a different list.
    catalog, lines, groups, insufficient, results = run(
        str(ROOT / "data/samples/ucmr-ada-csv/2026-004.csv"),
        str(ROOT / "data/demo_catalog/catalog_demo.csv"))
    assert catalog.is_demo and len(catalog.works) == 40
    assert (len(lines), len(groups), len(insufficient)) == (618, 604, 3)
    with_cand = [r for r in results if r.candidates]
    assert len(with_cand) == 11
    assert sum(r.candidates[0].band == BAND_STRONG for r in with_cand) == 9
    for r in with_cand:                     # rule R4 holds on real data
        for c in r.candidates:
            assert c.level("title") in ("exact", "ge95", "ge85") or \
                c.level("alt_title") or c.level("writer") in ("full", "surname_initial")


# --- candidate index ---------------------------------------------------------

def _reportable(group, work):
    """A pair a full pass would report at some threshold: a candidate, or a
    counted performer-only refusal."""
    c = score_pair(group, work)
    return "G1" not in c.gates or any(e.field in ("performer", "label") for e in c.evidence)


def _brute_force(groups, catalog, common_titles, top=5):
    out = []
    for g in groups:
        cands, rejected, performer_only = [], 0, 0
        for w in catalog.works:
            c = score_pair(g, w, common_titles=common_titles)
            if c.band == BAND_REJECT:
                rejected += 1
                if "G1" in c.gates and any(e.field in ("performer", "label") for e in c.evidence):
                    performer_only += 1
                continue
            cands.append(c)
        cands.sort(key=lambda c: -c.total)
        out.append(([(c.work.work_no, c.total, c.band, tuple(c.gates)) for c in cands[:top]],
                    rejected, performer_only))
    return out


def _assert_index_is_lossless(groups, catalog):
    index = WorkIndex(catalog.works)
    scored = 0
    for g in groups:
        proposed = set(index.candidates(g))
        scored += len(proposed)
        missed = [w.work_no for i, w in enumerate(catalog.works) if i not in proposed and _reportable(g, w)]
        assert not missed, (g.title_core, g.writers, missed)
    got = [([(c.work.work_no, c.total, c.band, tuple(c.gates)) for c in r.candidates], r.rejected, r.performer_only)
           for r in match_groups(groups, catalog)]
    assert got == _brute_force(groups, catalog, index.common_titles)
    return scored


def _real_groups(code, catalog):
    lexicon = build_lexicon(catalog.writer_names())
    rows = load_rows(str(ROOT / f"data/samples/ucmr-ada-csv/{code}.csv"))
    return group_lines([normalize_line(r, lexicon) for r in rows])[0]


def test_candidate_index_on_fixture_catalogue(catalog):
    lexicon = build_lexicon(catalog.writer_names())
    rows = [row("In lipsa ta", "ION POPESCU"), row("In lipsa ta!", "", n="2"), row("Fara tine", "", n="3"),
            row("", "POPESCU I", n="4"), row("Altceva", "", interpret="TRUPA EXEMPLU", n="5"),
            row("Altceva", "", producator="CASA EXEMPLU", n="6"), row("Te iubesc", "STAN ELENA", n="7"),
            row("Mai mult te iubesc", "", n="8"), row("Noapte", "DAN GEORGESCU", interpret="TRUPA EXEMPLU", n="9"),
            row("Noapte buna", "", n="10"), row("Ceva fara legatura", "NIMENI CUNOSCUT", n="11")]
    groups, _ = group_lines([normalize_line(r, lexicon) for r in rows])
    _assert_index_is_lossless(groups, catalog)


@pytest.mark.parametrize("code", ["2026-003", "2026-004", "2024-353"])
def test_candidate_index_on_real_lists(code):
    catalog = load_catalog(ROOT / "data/demo_catalog/catalog_demo.csv")
    groups = _real_groups(code, catalog)
    scored = _assert_index_is_lossless(groups, catalog)
    assert scored < len(groups) * len(catalog.works) / 4      # and it does skip most pairs


def test_candidate_index_on_near_miss_titles():
    """Works whose titles are small edits of real list titles sit right on the
    85-point boundary, which is where an index could lose a candidate."""
    import random
    from regasit.catalog.io import Catalog, Work, Writer
    from regasit.normalize.text import parse_title

    base = load_catalog(ROOT / "data/demo_catalog/catalog_demo.csv")
    groups = [g for g in _real_groups("2026-003", base) if g.title_core]
    rnd = random.Random(20261212)

    def edit(title):
        words = title.split()
        kind = rnd.randrange(5)
        if kind == 0 and len(title) > 3:
            i = rnd.randrange(len(title))
            return title[:i] + title[i + 1:]                      # drop a character
        if kind == 1 and len(words) > 1:
            rnd.shuffle(words)
            return " ".join(words)                                 # reorder the words
        if kind == 2:
            return title + " " + rnd.choice(["live", "remix", "mea", "2"])   # add a word
        if kind == 3 and len(title) > 3:
            i = rnd.randrange(len(title))
            return title[:i] + rnd.choice("aeiou") + title[i + 1:]  # change a character
        return title[: max(2, len(title) * 2 // 3)]                # cut the end off

    works = []
    for n, g in enumerate(groups[:160]):
        works.append(Work(work_no=f"N{n}", title=parse_title(edit(g.title_core)),
                          alt_titles=[parse_title(edit(g.title_core))] if n % 3 == 0 else [],
                          writers=[Writer(last_name="Autor Inventat")]))
    catalog = Catalog(works=works, warnings=[], is_demo=False)
    _assert_index_is_lossless(groups, catalog)
