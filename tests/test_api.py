"""End-to-end API test of the demo path: seed -> login -> upload list ->
catalogue -> run -> review -> audit -> claim pack -> author link."""

from __future__ import annotations

import io
import os
import tempfile
import time
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
os.environ["REGASIT_DATA"] = tempfile.mkdtemp(prefix="regasit-test-")

from fastapi.testclient import TestClient  # noqa: E402

from api.main import app  # noqa: E402
from scripts.seed import PASSWORD, main as seed  # noqa: E402

LIST = ROOT / "data" / "samples" / "ucmr-ada" / "2026-004.pdf"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        seed()
        yield c


def login(c, email):
    r = c.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def wait(c, url, h, field="status", busy="parsing", timeout=120):
    end = time.time() + timeout
    while time.time() < end:
        body = c.get(url, headers=h).json()
        if body[field] != busy:
            return body
        time.sleep(0.5)
    raise AssertionError(f"{url} still {busy}")


def test_auth_errors(client):
    r = client.get("/api/v1/me")
    assert r.status_code == 401 and r.json()["error"]["code"] == "unauthorized"
    r = client.post("/api/v1/auth/login", json={"email": "editura@regasit.local", "password": "nope"})
    assert r.status_code == 401
    r = client.post("/api/v1/auth/register", json={"name": "A", "email": "a@b.ro", "password": "parola-lunga",
                                                    "account_type": "author", "account_name": "A"})
    assert r.status_code == 200 and r.json()["user"]["role"] == "admin"
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    me = client.get("/api/v1/me", headers=h).json()
    assert me["account"]["type"] == "author" and me["demo"] is False and me["thresholds_calibrated"] is False


def test_demo_path(client):
    h = login(client, "editura@regasit.local")
    me = client.get("/api/v1/me", headers=h).json()
    assert me["demo"] is True

    works = client.get("/api/v1/catalog/works", headers=h).json()
    assert works["total"] == 40

    with open(LIST, "rb") as fh:
        r = client.post("/api/v1/sources", headers=h, files={"file": ("2026-004.pdf", fh, "application/pdf")})
    assert r.status_code == 200, r.text
    src = wait(client, f"/api/v1/sources/{r.json()['id']}", h)
    assert src["status"] == "parsed", src
    assert src["rows"] == 618 and src["code"] == "2026-004"
    lines = client.get(f"/api/v1/sources/{src['id']}/lines?page_size=5", headers=h).json()
    assert lines["total"] == 618 and len(lines["items"]) == 5 and "Titlu piesa" in lines["items"][0]["raw"]

    run = client.post("/api/v1/runs", headers=h).json()
    run = wait(client, f"/api/v1/runs/{run['id']}", h, busy="running")
    assert run["status"] == "done", run
    assert run["groups"] > 0

    q = client.get("/api/v1/review/queue", headers=h).json()
    assert q["total"] > 0
    item = q["items"][0]
    assert item["top"] and item["status"] == "pending"
    totals = [i["top"]["total"] for i in q["items"]]
    assert totals == sorted(totals, reverse=True)

    gid = item["group_id"]
    detail = client.get(f"/api/v1/review/groups/{gid}", headers=h).json()
    assert detail["lines"] and detail["candidates"]
    assert all(e["field"] in {"title", "alt_title", "writer", "performer", "label", "duration"}
               for c in detail["candidates"] for e in c["evidence"])
    work_id = detail["candidates"][0]["work"]["id"]

    url = f"/api/v1/review/groups/{gid}/decision"
    assert client.post(url, headers=h, json={"action": "UNDO"}).status_code == 409
    d = client.post(url, headers=h, json={"action": "CONFIRM", "work_id": work_id}).json()
    assert d["group_status"] == "confirmed"
    d = client.post(url, headers=h, json={"action": "UNDO"}).json()
    assert d["group_status"] == "pending"
    d = client.post(url, headers=h, json={"action": "CONFIRM", "work_id": work_id}).json()
    assert d["group_status"] == "confirmed"

    st = client.get("/api/v1/stats", headers=h).json()
    assert st["confirmed"] == 1 and st["lines"] == 618 and st["demo"] is True

    v = client.get("/api/v1/admin/audit/verify", headers=h).json()
    assert v == {"ok": True, "checked": 3, "first_broken_id": None}
    audit = client.get("/api/v1/admin/audit", headers=h).json()
    assert audit["items"][0]["action"] == "CONFIRM" and audit["items"][0]["prev_hash"] == audit["items"][1]["hash"]

    # claims: unconfirmed groups are refused
    other = q["items"][1]["group_id"]
    r = client.post("/api/v1/claims", headers=h, json={"work_id": work_id, "group_ids": [other]})
    assert r.status_code == 409
    claim = client.post("/api/v1/claims", headers=h, json={"work_id": work_id, "group_ids": [gid]}).json()
    assert claim["lines"] and claim["status"] == "draft"
    z = client.get(f"/api/v1/claims/{claim['id']}/download", headers=h)
    assert z.status_code == 200
    names = zipfile.ZipFile(io.BytesIO(z.content)).namelist()
    assert "cerere_revendicare.docx" in names and "linii.csv" in names
    cover = zipfile.ZipFile(io.BytesIO(z.content)).read("00_CITESTE_NU_A_FOST_DEPUS.txt").decode()
    assert "NU a fost depus" in cover

    writer_id = claim["work"]["writers"][0]["id"]
    link = client.post(f"/api/v1/claims/{claim['id']}/confirmations", headers=h, json={"writer_id": writer_id}).json()
    assert link["qr_svg"].startswith("<svg") and "/c/" in link["url"]
    pub = client.get(f"/api/v1/confirm/{link['token']}").json()
    assert pub["work_title"] and pub["answered"] is False
    assert client.post(f"/api/v1/confirm/{link['token']}", json={"outcome": "DA", "share_ok": True}).status_code == 200
    assert client.post(f"/api/v1/confirm/{link['token']}", json={"outcome": "NU"}).status_code == 409
    assert client.get("/api/v1/confirm/garbage").status_code == 404


def test_isolation_and_manager(client):
    h_pub = login(client, "editura@regasit.local")
    h_aut = login(client, "autor@regasit.local")
    wid = client.get("/api/v1/catalog/works", headers=h_pub).json()["items"][0]["id"]
    assert client.get(f"/api/v1/catalog/works/{wid}", headers=h_aut).status_code == 404

    h_mgr = login(client, "manager@regasit.local")
    roster = client.get("/api/v1/roster", headers=h_mgr).json()["items"]
    aid = roster[0]["id"]
    w = client.post(f"/api/v1/catalog/works?author_id={aid}", headers=h_mgr, json={
        "title": "Cântec nou", "writers": [{"last_name": "Ionescu", "first_name": "Ana", "role": "CA", "pr_share": 100}]})
    assert w.status_code == 200, w.text
    assert client.get(f"/api/v1/catalog/works?author_id={aid}", headers=h_mgr).json()["total"] == 1
    assert client.get("/api/v1/catalog/works", headers=h_mgr).json()["total"] == 0
    # someone else's author id is refused
    pub_acc = client.get("/api/v1/me", headers=h_pub).json()["account"]["id"]
    assert client.get(f"/api/v1/catalog/works?author_id={pub_acc}", headers=h_mgr).status_code == 403
    assert client.get("/api/v1/roster", headers=h_pub).status_code == 403


def test_validator_and_admin(client):
    h = login(client, "editura@regasit.local")
    r = client.post("/api/v1/validate", headers=h, json={
        "title": "Test", "iswc": "T-034524680-2",
        "writers": [{"last_name": "A", "role": "CA", "pr_share": 50}, {"last_name": "B", "role": "CA", "pr_share": 49.5}]})
    codes = {x["rule_code"] for x in r.json()["results"]}
    assert "ID_ISWC" in codes and "S1" in codes
    assert client.get("/api/v1/validate/catalog", headers=h).json()["total"] >= 0
    assert client.get("/api/v1/admin/users", headers=h).json()["total"] >= 1
    s = client.put("/api/v1/admin/settings", headers=h, json={"strong_min": 12}).json()
    assert s["strong_min"] == 12
    assert client.put("/api/v1/admin/settings", headers=h, json={"review_min": 20}).status_code == 422
    h_admin = login(client, "admin@regasit.local")
    assert client.get("/api/v1/admin/users", headers=h_admin).json()["total"] >= 4


def test_no_currency_in_api():
    import re
    pat = re.compile(r"\b(lei|RON|EUR)\b|€")
    for f in (ROOT / "api").rglob("*.py"):
        assert not pat.search(f.read_text(encoding="utf-8")), f
