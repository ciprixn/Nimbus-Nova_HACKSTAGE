"""Normalisation tests. The examples are real values from the sample lists."""

import csv
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

import pytest

from regasit.normalize.line import normalize_line
from regasit.normalize.names import (
    build_lexicon, name_key, segment_run_together, split_camel, split_names,
    split_writers, surname_initial_keys,
)
from regasit.normalize.text import (
    clean, compact, fold, is_placeholder, parse_title, strip_setlist_prefix,
)

CSV_DIR = Path(__file__).parent.parent / "data" / "samples" / "ucmr-ada-csv"


@lru_cache(maxsize=None)
def lines(code):
    with open(CSV_DIR / f"{code}.csv", encoding="utf-8", newline="") as fh:
        rows = [{k: " ".join(v.split()) for k, v in r.items()} for r in csv.DictReader(fh)]
    return rows, [normalize_line(r) for r in rows]


# --- text ---------------------------------------------------------------

@pytest.mark.parametrize("raw, expected", [
    ("Răgușit", "ragusit"),
    ("RĂGUŞIT", "ragusit"),            # legacy cedilla form
    ("În lipsa ta", "in lipsa ta"),
    ("Ain't\tNobody", "aint nobody"),  # TAB-as-space quirk, apostrophe dropped
    ("Łukasz  Żak", "lukasz zak"),
    ("Carla's Dreams!", "carlas dreams"),
    ("", ""),
])
def test_fold(raw, expected):
    assert fold(raw) == expected


def test_compact_bridges_apostrophe_replaced_by_space():
    assert compact("We Re Guna Fight Em Off") == compact("We're Guna Fight 'Em Off")
    assert compact("Carla S Dreams") == compact("Carla's Dreams")


@pytest.mark.parametrize("raw", ["Id", "Various Artists", "N A", "(nespecificata)", "Farainfo | Farainfo".split("|")[0]])
def test_placeholders(raw):
    assert is_placeholder(raw)
    assert clean(raw) == ""


def test_real_names_are_not_placeholders():
    assert clean("Ragusit") == "ragusit"


def test_setlist_prefix():
    assert strip_setlist_prefix("12 Def Jam Records") == "Def Jam Records"
    assert strip_setlist_prefix("Seek Music") == "Seek Music"
    assert strip_setlist_prefix("2040") == "2040"


@pytest.mark.parametrize("raw, core, version, featured", [
    ("Hey Boy Hey Girl (artbat Remix)", "hey boy hey girl", "artbat remix", ""),
    ("Dance With You (extended Mix)", "dance with you", "extended mix", ""),
    ("Sunset Surfing (instrumental)", "sunset surfing", "instrumental", ""),
    ("Pump Up The Jam (acappella)", "pump up the jam", "acappella", ""),
    ("Djabo (feat Demetra)", "djabo", "", "demetra"),
    ("He S A Dream (extended Mix)", "he s a dream", "extended mix", ""),
    ("The Woman Fro", "the woman fro", "", ""),
])
def test_parse_title(raw, core, version, featured):
    t = parse_title(raw)
    assert (t.core, t.version, t.featured) == (core, version, featured)
    assert t.raw == raw                      # raw is never overwritten


def test_title_placeholder_and_bracket():
    assert parse_title("Id").missing
    t = parse_title("Id [make You Feel]")
    assert t.core == "make you feel" and t.from_bracket
    assert parse_title("(tujamo Vip)").missing   # only a version tag, no title


# --- names --------------------------------------------------------------

@pytest.mark.parametrize("raw, expected", [
    ("Aristotelis Dasopoulos / Eduard Cuciuc", ["aristotelis dasopoulos", "eduard cuciuc"]),
    ("Sama Us & Serve Cold", ["sama us", "serve cold"]),
    ("Dj George A & Albert Vishi Ft Miruna Oprea", ["dj george a", "albert vishi", "miruna oprea"]),
    ("Alpha Vs Beta X Gamma", ["alpha", "beta", "gamma"]),
    ("Various Artists", []),
    ("N A / Eduard Cuciuc / Eduard Cuciuc", ["eduard cuciuc"]),
    ("Alex Maxim", ["alex maxim"]),          # "x" inside a word is not a separator
])
def test_split_names(raw, expected):
    assert split_names(raw) == expected


def test_name_keys_ignore_order():
    assert name_key("Cotoi Alexandru") == name_key("Alexandru Cotoi")
    assert surname_initial_keys("Alexandru Cotoi") & surname_initial_keys("Cotoi A")
    assert surname_initial_keys("Alexandru Cotoi") & surname_initial_keys("A Cotoi")
    assert not surname_initial_keys("Alexandru Cotoi") & surname_initial_keys("Andrei Popescu")


def test_split_camel():
    assert split_camel("AlexandruCotoi") == "Alexandru Cotoi"


def test_segment_run_together_with_lexicon():
    lex = build_lexicon([
        "Albert Alexandru Constantin", "Cojocaru Andra Stefania", "Chris Falcone",
    ])
    names, unresolved = split_writers(
        "Chris Falcone Albert Alexandru Constantin Cojocaru Andra Stefania", lex)
    assert names == ["chris falcone", "albert alexandru constantin", "cojocaru andra stefania"]
    assert not unresolved
    # an unknown stretch stays whole and is reported, never guessed
    names, unresolved = split_writers(
        "Mvrcu Albert Alexandru Constantin Stefan Avram Cherescu", lex)
    assert names == ["mvrcu", "albert alexandru constantin", "stefan avram cherescu"]
    assert unresolved


def test_segment_never_drops_tokens():
    lex = build_lexicon(["Albert Alexandru Constantin"])
    raw = "Rome Simmi Albert Alexandru Constantin Dragos Vlad Neagu"
    names, _ = segment_run_together(raw, lex)
    assert " ".join(names) == fold(raw)


def test_without_lexicon_long_strings_are_kept_whole_and_flagged():
    raw = "Chris Falcone Albert Alexandru Constantin Cojocaru Andra Stefania"
    names, unresolved = split_writers(raw)
    assert names == [fold(raw)] and unresolved


# --- whole lines, on the real sample lists -------------------------------

@pytest.mark.parametrize("code, kind, matchable, same_as_performer", [
    ("2026-003", "concert", 261, 42),
    ("2026-004", "concert", 615, 55),
    ("2024-353", "ambient", 338, 117),
])
def test_real_lists(code, kind, matchable, same_as_performer):
    rows, ls = lines(code)
    assert {l.kind for l in ls} == {kind}
    assert sum(l.matchable for l in ls) == matchable
    assert sum("author_equals_performer" in l.flags for l in ls) == same_as_performer
    assert [l.line_id for l in ls] == [r["ID"] for r in rows]


def test_ambient_list_is_mostly_unmatchable():
    rows, ls = lines("2024-353")
    flags = Counter(f for l in ls for f in l.flags)
    # 653 empty authors + 105 "Various Artists" + 31 "N A"
    assert flags["no_writers"] == 789
    assert flags["title_from_emisiune"] == 29
    assert all(l.executions is None for l in ls)


def test_concert_label_loses_setlist_number_and_duration_is_not_a_length():
    rows, ls = lines("2026-004")
    numbered = [(r, l) for r, l in zip(rows, ls) if re.match(r"\d+\s+\S", r["Producator"])]
    assert len(numbered) > 500
    for r, l in numbered:
        assert l.label == clean(r["Producator"].split(" ", 1)[1])
    assert {l.usage_seconds for l in ls} == {120}
    assert {l.executions for l in ls} == {1}
