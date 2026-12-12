import json
import os
from datetime import UTC, datetime

from sqlalchemy import (JSON, Column, DateTime, ForeignKey, Float, Integer, String, Text,
                        create_engine)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

DB_URL = os.environ.get("DB_URL", "sqlite:///data/regasit.db")
engine = create_engine(DB_URL, connect_args={"check_same_thread": False} if DB_URL.startswith("sqlite") else {})
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
Base = declarative_base()


class RawRow(Base):
    __tablename__ = "raw_row"
    id = Column(Integer, primary_key=True)
    cod_fisier = Column(String, index=True)
    id_societate = Column(String)
    text_brut = Column(Text)            # rândul neschimbat
    campuri = Column(JSON)              # câmpurile parsate, ca în fișier
    norm = relationship("NormalizedRow", uselist=False, back_populates="raw")


class NormalizedRow(Base):
    __tablename__ = "normalized_row"
    id = Column(Integer, primary_key=True)
    raw_row_id = Column(Integer, ForeignKey("raw_row.id"), unique=True)
    titlu_norm = Column(String)
    versiune = Column(String)
    autori = Column(JSON)               # listă de nume normalizate
    interpret_norm = Column(String)
    durata_sec = Column(Integer)
    executii = Column(Integer)
    post = Column(String)
    are_titlu = Column(Integer)
    are_autor = Column(Integer)
    raw = relationship("RawRow", back_populates="norm")


class Work(Base):
    __tablename__ = "work"
    id = Column(Integer, primary_key=True)
    titlu = Column(String)
    titluri_alternative = Column(JSON)
    autori = Column(JSON)               # [{"nume":..., "cota":...}]
    interpret = Column(String)
    durata_sec = Column(Integer)
    iswc = Column(String)
    isrc = Column(String)
    sursa = Column(String)


class Person(Base):
    __tablename__ = "person"
    id = Column(Integer, primary_key=True)
    nume_canonic = Column(String, unique=True)
    aliasuri = Column(JSON, default=list)


class Match(Base):
    __tablename__ = "match"
    id = Column(Integer, primary_key=True)
    raw_row_id = Column(Integer, ForeignKey("raw_row.id"), index=True)
    work_id = Column(Integer, ForeignKey("work.id"), nullable=True)
    scor_lexical = Column(Float)
    scor_final = Column(Float, index=True)
    dovezi = Column(JSON)
    stare = Column(String, index=True)  # candidat / confirmat / respins / de_revizuit
    raw = relationship("RawRow")
    work = relationship("Work")


class Decision(Base):
    __tablename__ = "decision"
    id = Column(Integer, primary_key=True)
    match_id = Column(Integer, ForeignKey("match.id"), index=True)
    cine = Column(String)
    cand = Column(DateTime, default=lambda: datetime.now(UTC).replace(tzinfo=None))
    motiv = Column(Text)
    stare_noua = Column(String)


def init_db():
    os.makedirs("data", exist_ok=True)
    Base.metadata.create_all(engine)
