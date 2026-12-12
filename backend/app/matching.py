"""Pașii 4-6: blocking, scor, reguli -> tabela match. CLI: python -m app.matching"""
from collections import defaultdict

from rapidfuzz import fuzz

from .db import Match, NormalizedRow, SessionLocal, Work, init_db

TITLE_MIN, AUTHOR_MIN = 80, 85


def _tokens(s: str, minlen=4) -> set[str]:
    return {t for t in s.split() if len(t) >= minlen}


def best_author(row_authors: list[str], work_authors: list[dict]):
    best = (0.0, None, None)
    for ra in row_authors:
        for wa in work_authors:
            sc = fuzz.token_set_ratio(ra, wa["norm"])
            if sc > best[0]:
                best = (sc, ra, wa["nume"])
    return best


def duration_signal(a, b):
    if not a or not b:
        return None, 0.0
    diff = abs(a - b) / max(a, b)
    return round(diff, 2), (10.0 if diff > 0.2 else 0.0)


def run_matching() -> dict:
    stats = defaultdict(int)
    with SessionLocal() as s:
        s.query(Match).filter(Match.stare.in_(["candidat", "de_revizuit"])).delete()
        works = s.query(Work).all()
        rows = s.query(NormalizedRow).all()
        # blocking: index pe tokenii autorilor și ai titlurilor
        by_author_tok, by_title_tok = defaultdict(set), defaultdict(set)
        for r in rows:
            for a in r.autori:
                for t in _tokens(a):
                    by_author_tok[t].add(r.id)
            for t in _tokens(r.titlu_norm or ""):
                by_title_tok[t].add(r.id)
        rows_by_id = {r.id: r for r in rows}
        from .normalize import norm
        for w in works:
            titles = [norm(w.titlu)] + [norm(t) for t in (w.titluri_alternative or [])]
            cand = set()
            for a in w.autori:
                for t in _tokens(a["norm"]):
                    cand |= by_author_tok.get(t, set())
            for t in titles:
                # token rar = apare în puține rânduri (<= 50)
                for tok in _tokens(t):
                    if len(by_title_tok.get(tok, ())) <= 50:
                        cand |= by_title_tok[tok]
            for rid in cand:
                r = rows_by_id[rid]
                a_sc, a_row, a_work = best_author(r.autori, w.autori)
                if not r.are_titlu:
                    if a_sc >= AUTHOR_MIN:  # fără titlu -> direct la revizuire
                        s.add(Match(raw_row_id=r.raw_row_id, work_id=w.id, scor_lexical=0.0, scor_final=round(a_sc * 0.4, 1),
                                    stare="de_revizuit", dovezi={"titlu": {"potrivit": None, "nota": "rândul nu are titlu"},
                                    "autor": {"potrivit": True, "scor": a_sc, "rand": a_row, "catalog": a_work}}))
                        stats["de_revizuit"] += 1
                    continue
                t_sc = max(fuzz.token_set_ratio(r.titlu_norm, t) for t in titles)
                if t_sc < TITLE_MIN or a_sc < AUTHOR_MIN:
                    stats["respins_regula"] += 1
                    continue
                diff, pen = duration_signal(r.durata_sec, w.durata_sec)
                final = max(0.0, 0.6 * t_sc + 0.4 * a_sc - pen)
                interp = fuzz.token_set_ratio(r.interpret_norm or "", norm(w.interpret or "")) if r.interpret_norm and w.interpret else None
                dovezi = {
                    "titlu": {"potrivit": True, "scor": t_sc, "rand": r.titlu_norm, "catalog": w.titlu},
                    "autor": {"potrivit": True, "scor": a_sc, "rand": a_row, "catalog": a_work},
                    "interpret": {"potrivit": None if interp is None else interp >= 85, "scor": interp,
                                  "rand": r.interpret_norm, "catalog": w.interpret,
                                  "nota": "semnal informativ; potrivirea doar pe interpret este interzisă"},
                    "durata": {"potrivit": None if diff is None else diff <= 0.2, "diferenta_relativa": diff,
                               "rand": r.durata_sec, "catalog": w.durata_sec},
                    "versiune": {"rand": r.versiune or None},
                }
                s.add(Match(raw_row_id=r.raw_row_id, work_id=w.id, scor_lexical=round(t_sc, 1),
                            scor_final=round(final, 1), dovezi=dovezi, stare="candidat"))
                stats["candidat"] += 1
        s.commit()
    return dict(stats)


if __name__ == "__main__":
    init_db()
    print(run_matching())
