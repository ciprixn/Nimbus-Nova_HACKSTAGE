"""Ingestie fișiere UCMR-ADA (data/raw/) și import catalog. CLI: python -m app.ingest"""
import io
import re
import sys
from pathlib import Path

import pandas as pd

from .db import NormalizedRow, Person, RawRow, SessionLocal, Work, init_db
from .normalize import duration_sec, extract_version, fix_text, norm, split_authors

COLS = ["ID", "Distributie", "Titlu piesa", "Autor", "Interpret", "Textier", "Producator",
        "Emisiune", "Spatiu emisie", "Orchestra", "Minute", "Secunde", "Executii", "Post"]


def _decode(raw: bytes) -> str:
    for enc in ("utf-8-sig", "utf-16", "cp1250", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def read_table(path: Path) -> pd.DataFrame:
    """Citește fișierul indiferent de format: xlsx/xls, html, csv/tsv. Formatul real NU a fost verificat pe fișiere brute."""
    ext = path.suffix.lower()
    if ext in (".xlsx", ".xlsm", ".xls"):
        df = pd.read_excel(path, dtype=str)
    else:
        text = _decode(path.read_bytes())
        if re.search(r"<table", text, re.I):
            df = pd.read_html(io.StringIO(text), flavor="lxml")[0].astype(str)
        else:
            sep = max([",", ";", "\t", "|"], key=lambda c: text[:5000].count(c))
            df = pd.read_csv(io.StringIO(text), sep=sep, dtype=str, engine="python", on_bad_lines="skip")
    df = df.fillna("")
    # dacă prima linie e antetul real, îl folosim; altfel atribuim coloanele așteptate
    if not set(c.strip() for c in df.columns) & set(COLS) and len(df.columns) == len(COLS):
        df.columns = COLS
    df.columns = [str(c).strip() for c in df.columns]
    return df


def ingest_file(path: Path) -> int:
    cod = path.stem
    df = read_table(path)
    n = 0
    with SessionLocal() as s:
        s.query(NormalizedRow).filter(NormalizedRow.raw_row_id.in_(
            s.query(RawRow.id).filter(RawRow.cod_fisier == cod))).delete(synchronize_session=False)
        s.query(RawRow).filter(RawRow.cod_fisier == cod).delete()
        for _, r in df.iterrows():
            campuri = {k: fix_text(v) for k, v in r.to_dict().items()}
            text_brut = " | ".join(str(v) for v in r.to_dict().values())
            titlu, versiune = extract_version(campuri.get("Titlu piesa", ""))
            autori = split_authors(campuri.get("Autor", ""))
            raw = RawRow(cod_fisier=cod, id_societate=campuri.get("ID", ""), text_brut=text_brut, campuri=campuri)
            raw.norm = NormalizedRow(
                titlu_norm=norm(titlu), versiune=versiune, autori=autori,
                interpret_norm=norm(campuri.get("Interpret", "")),
                durata_sec=duration_sec(campuri.get("Minute", ""), campuri.get("Secunde", "")),
                executii=int(re.sub(r"\D", "", campuri.get("Executii", "")) or 0),
                post=campuri.get("Post", ""),
                are_titlu=int(bool(norm(titlu))), are_autor=int(bool(autori)))
            s.add(raw)
            n += 1
        s.commit()
    return n


def import_catalog(path: Path) -> int:
    df = pd.read_csv(path, dtype=str, sep=None, engine="python").fillna("")
    n = 0
    with SessionLocal() as s:
        s.query(Work).delete()
        for _, r in df.iterrows():
            if not r.get("titlu", "").strip():
                continue
            nume = [fix_text(x) for x in r.get("autori", "").split(";") if x.strip()]
            cote = [x.strip() for x in r.get("cote", "").split(";") if x.strip()]
            autori = [{"nume": a, "norm": norm(a), "cota": float(cote[i]) if i < len(cote) and cote[i].replace(".", "", 1).isdigit() else None}
                      for i, a in enumerate(nume)]
            known = {c for c in cote if c.replace(".", "", 1).isdigit()}
            if len(known) == len(nume) and nume and abs(sum(float(c) for c in cote) - 100) > 0.5:
                print(f"AVERTISMENT: cotele pentru „{r['titlu']}” nu însumează 100", file=sys.stderr)
            s.add(Work(titlu=fix_text(r["titlu"]),
                       titluri_alternative=[fix_text(x) for x in r.get("titluri_alternative", "").split(";") if x.strip()],
                       autori=autori, interpret=fix_text(r.get("interpret", "")),
                       durata_sec=int(r["durata_sec"]) if r.get("durata_sec", "").isdigit() else None,
                       iswc=r.get("iswc", ""), isrc=r.get("isrc", ""), sursa=r.get("sursa", "")))
            for a in nume:
                if not s.query(Person).filter_by(nume_canonic=a).first():
                    s.add(Person(nume_canonic=a, aliasuri=sorted({norm(a), " ".join(reversed(norm(a).split()))})))
            n += 1
        s.commit()
    return n


if __name__ == "__main__":
    init_db()
    raw_dir = Path("data/raw")
    files = [p for p in sorted(raw_dir.glob("*")) if p.is_file() and not p.name.startswith(".")]
    if not files:
        print("Nu există fișiere în data/raw/ — pune acolo fișierele UCMR-ADA descărcate.")
    for p in files:
        print(f"{p.name}: {ingest_file(p)} rânduri")
    cat = Path("data/catalog.csv")
    if cat.exists():
        print(f"catalog: {import_catalog(cat)} opere")
    else:
        print("Lipsește data/catalog.csv (copiază data/catalog.template.csv și completează).")
