import re

from regasit.validate.ids import (gtin_ok, ipi_base_ok, ipi_name_ok, iswc_ok,
                                  isni_ok, isrc_issues, isrc_syntax_ok)
from regasit.validate.rules import validate_catalog, validate_work


def work(**kw):
    w = {"id": 1, "work_no": "A1", "title": "Titlu", "alt_titles": [], "iswc": "T-034.524.680-1",
         "writers": [{"id": 1, "last_name": "Popescu", "first_name": "Ion", "role": "C",
                      "ipi": "00052210040", "pr_share": 100}],
         "performers": [], "label": "", "nota": ""}
    w.update(kw)
    return w


def codes(res):
    return {r["rule_code"] for r in res}


def test_valid_ids():
    assert iswc_ok("T-034.524.680-1") and iswc_ok("T-801.412.391-3") and iswc_ok("T0345246801")
    assert ipi_base_ok("I-001068130-6") and ipi_base_ok("I-000000229-7")
    assert ipi_name_ok("00052210040") and ipi_name_ok("00045620792") and ipi_name_ok("00000000199")
    assert isni_ok("000000012146438X") and isni_ok("0000000121032683") and isni_ok("0000-0001-2281-955X")
    assert gtin_ok("4006381333931") and gtin_ok("036000291452") and gtin_ok("96385074")
    assert isrc_syntax_ok("RO-ABC-24-00001") and isrc_issues("RO-ABC-24-00001") == []


def test_invalid_ids():
    assert not iswc_ok("T-034.524.680-2") and not iswc_ok("034524680")
    assert not ipi_base_ok("I-001068130-5") and not ipi_name_ok("00052210041")
    assert not isni_ok("000000012146438Y") and not gtin_ok("4006381333932")
    assert not isrc_syntax_ok("RO-AB-24-00001")
    assert ("ERROR", "doc_prefix") in isrc_issues("US-S1Z-20-00001")
    assert ("WARNING", "dummy") in isrc_issues("GB-000-00-00000")
    assert ("WARNING", "future_year") in isrc_issues("RO-ABC-49-00001")


def test_valid_work_is_clean():
    assert [r for r in validate_work(work()) if r["severity"] != "INFO"] == []


def test_wrong_iswc_check_digit_is_flagged():
    r = [x for x in validate_work(work(iswc="T-034.524.680-2")) if x["severity"] == "ERROR"]
    assert r and r[0]["field"] == "iswc" and "1" in r[0]["message_ro"]


def test_bad_writer_ipi_flagged():
    w = work()
    w["writers"][0]["ipi"] = "00052210041"
    r = [x for x in validate_work(w) if x["rule_code"] == "ID_IPI"]
    assert r and r[0]["field"] == "writers[0].ipi" and r[0]["severity"] == "ERROR"


def two(a, b):
    ws = []
    for i, s in enumerate((a, b)):
        ws.append({"id": i, "last_name": f"Autor{i}", "first_name": "X", "role": "CA", "ipi": "", "pr_share": s})
    return work(writers=ws)


def test_99_5_split_is_flagged():
    r = [x for x in validate_work(two(50, 49.5)) if x["rule_code"] == "S1"]
    assert r and r[0]["severity"] == "ERROR"
    assert "S1" not in codes(validate_work(two(50, 50)))
    assert "S1" not in codes(validate_work(two(50, 49.95)))


def test_thirds_and_missing_and_placeholders():
    ws = [{"id": i, "last_name": f"A{i}", "first_name": "B", "role": "C", "ipi": "", "pr_share": 33.33} for i in range(3)]
    assert "S3" in codes(validate_work(work(writers=ws)))
    assert "S1_MISSING" in codes(validate_work(two(50, None)))
    bad = work(writers=[{"last_name": "UNKNOWN", "first_name": "", "role": "AR", "ipi": "", "pr_share": 100}])
    assert {"S5", "S6", "S7"} <= codes(validate_work(bad))


def test_names_and_catalog():
    w = work(title="Ţară", writers=[{"last_name": "Ştefan", "first_name": "A", "role": "C", "ipi": "00052210040", "pr_share": 100},
                                    {"last_name": "Alt", "first_name": "B", "role": "C", "ipi": "00052210040", "pr_share": 0}])
    c = codes(validate_work(w))
    assert "N3" in c and "N_DUP_IPI" in c
    a = work(id=1)
    b = work(id=2, writers=[{"last_name": "Popescu", "first_name": "Ion", "role": "C", "ipi": "00045620792", "pr_share": 100}])
    cat = validate_catalog([a, b])
    n1 = [r for r in cat if r["rule_code"] == "N1"]
    assert {r["work_id"] for r in n1} == {1, 2}
    c = work(id=3, writers=[{"last_name": "Popescu", "first_name": "Ioan", "role": "C", "ipi": "00052210040", "pr_share": 100}])
    assert "N7" in codes(validate_catalog([a, c]))


def test_no_money_words():
    import inspect, regasit.validate.rules as m
    assert not re.search(r"\b(lei|RON|EUR)\b|€", inspect.getsource(m))
