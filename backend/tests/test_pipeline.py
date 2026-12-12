"""Test end-to-end pe date SINTETICE create în test (nu sunt date reale UCMR-ADA)."""
import os

os.environ["DB_URL"] = "sqlite:///:memory:"
from pathlib import Path  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app.ingest import COLS, import_catalog, ingest_file  # noqa: E402
from app.matching import run_matching  # noqa: E402


def test_pipeline(tmp_path):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool
    db.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    db.SessionLocal = sessionmaker(bind=db.engine, expire_on_commit=False)
    import app.ingest as ing, app.matching as mt, app.main as mn
    ing.SessionLocal = mt.SessionLocal = mn.SessionLocal = db.SessionLocal
    db.Base.metadata.create_all(db.engine)

    f = tmp_path / "TEST-001.csv"
    rows = [
        ["1", "", "Noapte alba Radio Edit", "Ana Popescu / Ion Ionescu", "Mira", "", "", "", "", "", "3", "10", "5", "Radio X"],
        ["2", "", "Altceva complet", "Ana Popescu", "Mira", "", "", "", "", "", "2", "0", "1", "Radio X"],
        ["3", "", "", "AnaPopescu", "", "", "", "", "", "", "", "", "2", "Radio Y"],
        ["4", "", "Noapte alba", "Alt Om", "Andra", "", "", "", "", "", "3", "10", "1", "Radio Z"],
    ]
    f.write_text(";".join(COLS) + "\n" + "\n".join(";".join(r) for r in rows), encoding="utf-8")
    c = tmp_path / "catalog.csv"
    c.write_text("titlu,titluri_alternative,autori,cote,interpret,durata_sec,iswc,isrc,sursa\n"
                 "Noapte albă,,Ana Popescu;Ion Ionescu,50;50,Mira,190,,,TEST\n", encoding="utf-8")
    assert ing.ingest_file(f) == 4
    assert ing.import_catalog(c) == 1
    stats = mt.run_matching()
    assert stats["candidat"] == 1          # doar rândul 1; rândul 4 = alt autor, rândul 2 = alt titlu
    assert stats["de_revizuit"] == 1       # rândul 3 fără titlu
    cl = TestClient(mn.app)
    ms = cl.get("/matches").json()
    assert ms[0]["scor_final"] > 80
    mid = ms[0]["id"]
    assert cl.get(f"/matches/{mid}").json()["dovezi"]["titlu"]["potrivit"] is True
    assert cl.get(f"/matches/{mid}/dosar").status_code == 409
    assert cl.post(f"/matches/{mid}/decision", json={"stare": "confirmat", "cine": "test"}).json()["ok"]
    assert "Noapte albă" in cl.get(f"/matches/{mid}/dosar").text
    assert cl.get("/stats").json() == {"total": 4, "cu_titlu": 3, "cu_autor": 4, "cu_ambele": 3}
