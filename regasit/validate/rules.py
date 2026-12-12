"""Engine 2 rules: ID checks, split rules (S*), name rules (N*).

Only rules whose data exists in the API work shape are implemented:
S2 (territories), S4 (publishers), S8 (publisher cap), S9 (recordings) and N4/N5
need data the work dict does not carry and are skipped.
"""
import re
import unicodedata

from .ids import ipi_base_ok, ipi_name_ok, iswc_expected_check, iswc_ok

TOL = 0.06
PLACEHOLDER_NAMES = {"UNKNOWN", "COPYRIGHT CONTROL", "NECUNOSCUT", "ANONIM"}
AUTHOR_ROLES = {"C", "CA"}
CEDILLA = str.maketrans({"ş": "ș", "Ş": "Ș", "ţ": "ț", "Ţ": "Ț"})
_CEDILLA_RE = re.compile("[şŞţŢ]")


def _res(code, severity, field, msg):
    return {"rule_code": code, "severity": severity, "field": field, "message_ro": msg}


def _norm_ipi(v):
    return re.sub(r"[\s.\-]", "", str(v or "")).upper()


def _full_name(w):
    return " ".join(x.strip() for x in ((w.get("last_name") or ""), (w.get("first_name") or "")) if x and x.strip())


def _exact_key(name):
    return re.sub(r"\s+", " ", name.translate(CEDILLA)).strip().casefold()


def _fold_key(name):
    x = unicodedata.normalize("NFKD", name.translate(CEDILLA))
    x = "".join(c for c in x if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", x.casefold())


def _share(w):
    """-> (value|None, error?)"""
    v = w.get("pr_share")
    if v is None or (isinstance(v, str) and not v.strip()):
        return None, False
    try:
        f = float(str(v).replace(",", "."))
    except ValueError:
        return None, True
    if f < 0 or f > 100:
        return None, True
    return f, False


def _check_ipi(raw):
    """Return None if valid, else an error message fragment."""
    x = _norm_ipi(raw)
    if x.startswith("I"):
        return None if ipi_base_ok(x) else "cifra de control a numărului de bază IPI este greșită"
    if x.isdigit() and 1 <= len(x) <= 11:
        return None if ipi_name_ok(x) else "cifra de control a numărului de nume IPI este greșită"
    return "format IPI invalid (se așteaptă 11 cifre sau I-NNNNNNNNN-C)"


def validate_work(work: dict) -> list:
    out = []
    writers = work.get("writers") or []

    # --- identifiers -------------------------------------------------------
    iswc = (work.get("iswc") or "").strip()
    if iswc:
        if not iswc_ok(iswc):
            exp = iswc_expected_check(iswc)
            hint = f" (cifra corectă ar fi {exp})" if exp is not None and len(re.sub(r"\D", "", iswc)) == 10 else ""
            out.append(_res("ID_ISWC", "ERROR", "iswc",
                            f"ISWC „{iswc}” este invalid: cifră de control sau format greșit{hint}."))
    else:
        out.append(_res("ID_ISWC_MISSING", "INFO", "iswc", "Lucrarea nu are ISWC."))

    for i, w in enumerate(writers):
        ipi = w.get("ipi")
        if ipi and str(ipi).strip():
            err = _check_ipi(ipi)
            if err:
                out.append(_res("ID_IPI", "ERROR", f"writers[{i}].ipi",
                                f"IPI „{ipi}” pentru {_full_name(w) or 'autor'}: {err}."))

    # --- splits ------------------------------------------------------------
    shares, missing = [], []
    for i, w in enumerate(writers):
        v, bad = _share(w)
        if bad:
            out.append(_res("S1_INVALID", "ERROR", f"writers[{i}].pr_share",
                            f"Cota PR a lui {_full_name(w) or 'autor'} nu este un număr între 0 și 100."))
        elif v is None:
            missing.append(i)
        else:
            shares.append(v)
    if writers and len(missing) == len(writers):
        out.append(_res("S1_MISSING", "WARNING", "writers",
                        "Nicio cotă PR completată; împărțirea nu poate fi verificată."))
    elif missing:
        for i in missing:
            out.append(_res("S1_MISSING", "WARNING", f"writers[{i}].pr_share",
                            f"Cota PR lipsește pentru {_full_name(writers[i]) or 'autor'}."))
    elif shares:
        total = round(sum(shares), 4)
        if total != 0 and not (100 - TOL <= total <= 100 + TOL):
            out.append(_res("S1", "ERROR", "writers",
                            f"Cotele PR însumează {total:g}%, nu 100% (toleranță ±{TOL})."))
        elif len(shares) == 3 and all(abs(s - 33.33) < 1e-9 for s in shares):
            out.append(_res("S3", "INFO", "writers",
                            "Cote de treimi (33,33 × 3 = 99,99): se acceptă, dar se recomandă 33,34 pentru unul dintre autori."))

    for i, w in enumerate(writers):
        name = _full_name(w)
        if not name or name.upper() in PLACEHOLDER_NAMES:
            out.append(_res("S5", "ERROR", f"writers[{i}].last_name",
                            "Autor fără nume cunoscut (UNKNOWN / COPYRIGHT CONTROL nu sunt acceptate)."))
        if not (w.get("ipi") and str(w["ipi"]).strip()):
            out.append(_res("S6", "WARNING", f"writers[{i}].ipi",
                            f"{name or 'Autor'} nu are număr IPI."))
    if writers and not any((w.get("role") or "").upper() in AUTHOR_ROLES for w in writers):
        out.append(_res("S7", "ERROR", "writers",
                        "Lucrarea trebuie să aibă cel puțin un autor cu rolul C sau CA."))

    # --- names -------------------------------------------------------------
    seen = {}
    for i, w in enumerate(writers):
        x = _norm_ipi(w.get("ipi"))
        if x:
            if x in seen:
                out.append(_res("N_DUP_IPI", "WARNING", f"writers[{i}].ipi",
                                f"Același IPI apare și la autorul nr. {seen[x] + 1}."))
            else:
                seen[x] = i
    fields = [("title", work.get("title"))] + [(f"alt_titles[{i}]", t) for i, t in enumerate(work.get("alt_titles") or [])]
    for i, w in enumerate(writers):
        fields += [(f"writers[{i}].last_name", w.get("last_name")), (f"writers[{i}].first_name", w.get("first_name"))]
    for i, p in enumerate(work.get("performers") or []):
        fields.append((f"performers[{i}]", p if isinstance(p, str) else (p or {}).get("name")))
    fields.append(("label", work.get("label")))
    for f, v in fields:
        if isinstance(v, str) and _CEDILLA_RE.search(v):
            out.append(_res("N3", "WARNING", f,
                            f"„{v}” conține ş/ţ cu sedilă; propunere: „{v.translate(CEDILLA)}” (ș/ț cu virgulă)."))
    return out


def validate_catalog(works: list) -> list:
    out = []
    for w in works:
        wid = w.get("id")
        for r in validate_work(w):
            r["work_id"] = wid
            out.append(r)

    by_exact, by_ipi = {}, {}
    for w in works:
        for i, wr in enumerate(w.get("writers") or []):
            name, ipi = _full_name(wr), _norm_ipi(wr.get("ipi"))
            if not name or not ipi:
                continue
            by_exact.setdefault(_exact_key(name), {}).setdefault(ipi, []).append((w.get("id"), i, name))
            by_ipi.setdefault(ipi, {}).setdefault(_fold_key(name), []).append((w.get("id"), i, name))

    def emit(code, sev, occ, msg):
        for wid, i, _ in occ:
            out.append({**_res(code, sev, f"writers[{i}].ipi", msg), "work_id": wid})

    for key, ipis in by_exact.items():
        if len(ipis) > 1:
            occ = [o for v in ipis.values() for o in v]
            emit("N1", "ERROR", occ, f"Același nume „{occ[0][2]}” are IPI-uri diferite în catalog: {', '.join(sorted(ipis))}.")
    folded = {}
    for key, ipis in by_exact.items():
        folded.setdefault(_fold_key(key), {}).update({k: v for k, v in ipis.items()})
    for fk, ipis in folded.items():
        exact_keys = {k for k, v in by_exact.items() if _fold_key(k) == fk}
        if len(ipis) > 1 and len(exact_keys) > 1:
            occ = [o for v in ipis.values() for o in v]
            emit("N2", "WARNING", occ, "Nume asemănătoare cu IPI-uri diferite: posibil duplicat.")
    for ipi, names in by_ipi.items():
        if len(names) > 1:
            occ = [o for v in names.values() for o in v]
            emit("N7", "WARNING", occ,
                 f"IPI {ipi} apare cu nume diferite: {', '.join(sorted({o[2] for o in occ}))}.")
    return out
