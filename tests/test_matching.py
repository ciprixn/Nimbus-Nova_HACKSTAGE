"""Matching tests. Catalogue fixtures are fictional; list rows are built in
the shape of real UCMR-ADA rows."""

import textwrap
from pathlib import Path

import pytest

from regasit.catalog.io import load_catalog
from regasit.match.engine import BAND_REJECT, BAND_REVIEW, BAND_STRONG, match_groups, score_pair
from regasit.match.run import run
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
