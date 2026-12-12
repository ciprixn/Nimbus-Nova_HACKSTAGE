"""Normalizare text pentru potrivire. Fără dependențe de DB."""
import re
import unicodedata

import ftfy
from unidecode import unidecode

# sedilă (U+015F/U+0163/U+015E/U+0162) -> virgulă (U+0219/U+021B/U+0218/U+021A)
_SEDILLA = str.maketrans({"ş": "ș", "ţ": "ț", "Ş": "Ș", "Ţ": "Ț"})

_VERSION_WORDS = r"(radio edit|remix|rmx|live|sped up|speed up|slowed|acoustic|extended|original mix|edit|version|mix)"
_VERSION_PAREN = re.compile(r"\s*[\(\[]([^)\]]*?" + _VERSION_WORDS + r"[^)\]]*?)[\)\]]\s*$", re.I)
_VERSION_DASH = re.compile(r"\s+-\s+([^-]*?" + _VERSION_WORDS + r"[^-]*?)\s*$", re.I)
# „... Radio Edit" / „... Derun Remix" lipit direct la final
_VERSION_TAIL = re.compile(r"\s+((?:\w+\s+)?(?:remix|rmx)|radio edit|sped up|speed up|live version)\s*$", re.I)


def fix_text(s: str) -> str:
    """Repară mojibake și unifică ș/ț pe forma cu virgulă. Păstrează majusculele."""
    if s is None:
        return ""
    s = ftfy.fix_text(str(s))
    s = unicodedata.normalize("NFC", s).translate(_SEDILLA)
    return re.sub(r"\s+", " ", s).strip()


def norm(s: str) -> str:
    """Litere mici, fără diacritice și punctuație, forme canonice pentru feat./&."""
    s = fix_text(s).lower()
    s = re.sub(r"\b(feat|ft|featuring)\b\.?", " feat ", s)
    s = s.replace("&", " and ")
    s = unidecode(s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def split_glued(s: str) -> str:
    """„AlexandruCotoi" -> „Alexandru Cotoi", „CarlaSDreams" -> „Carla S Dreams"."""
    s = fix_text(s)
    s = re.sub(r"(?<=[a-zăâîșț])(?=[A-ZĂÂÎȘȚ])", " ", s)
    return re.sub(r"(?<=[A-ZĂÂÎȘȚ])(?=[A-ZĂÂÎȘȚ][a-zăâîșț])", " ", s)


def extract_version(title: str) -> tuple[str, str]:
    """Returnează (titlu_fără_versiune, versiune_normalizată)."""
    t = fix_text(title)
    for rx in (_VERSION_PAREN, _VERSION_DASH, _VERSION_TAIL):
        m = rx.search(t)
        if m:
            return t[: m.start()].strip(), norm(m.group(1))
    return t, ""


def split_authors(s: str) -> list[str]:
    """Desparte autorii separați cu „/" sau „;" și normalizează fiecare nume."""
    if not s:
        return []
    out = []
    for part in re.split(r"[/;]", str(s)):
        n = norm(split_glued(part))
        if n and n not in out:
            out.append(n)
    return out


def duration_sec(minute, secunde) -> int | None:
    try:
        m = int(float(minute)) if str(minute).strip() not in ("", "nan", "None") else 0
        s = int(float(secunde)) if str(secunde).strip() not in ("", "nan", "None") else 0
    except ValueError:
        return None
    total = m * 60 + s
    return total or None
