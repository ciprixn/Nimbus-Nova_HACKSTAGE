import re, unicodedata
CEDILLA = str.maketrans({"Ş":"Ș","ş":"ș","Ţ":"Ț","ţ":"ț","ã":"ă","Ã":"Ă","ł":"l","Ł":"L"})
def fold(s):
    s = s.replace("\t", " ").translate(CEDILLA)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.casefold()
    s = re.sub(r"[’'`´]", "", s)
    s = re.sub(r"[^\w\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()
def compact(s): return fold(s).replace(" ", "")
print(fold("Răgușit"), fold("Ragusit"), fold("În lipsa ta"), fold("Ştefan Ţară"))
print(compact("We're Gonna"), compact("We Re Gonna"), fold("H Ain't L"))
def iswc_ok(s):
    s = re.sub(r"[-.\s]", "", s.upper())
    if not re.fullmatch(r"T\d{10}", s): return False
    d = s[1:10]; S = 1 + sum((i+1)*int(c) for i, c in enumerate(d))
    return (10 - S % 10) % 10 == int(s[10])
def ipi_base_ok(s):
    m = re.fullmatch(r"I-?(\d{9})-?(\d)", s.strip().upper())
    if not m: return False
    S = 2 + sum((i+1)*int(c) for i, c in enumerate(m.group(1)))
    return (10 - S % 10) % 10 == int(m.group(2))
def ipi_name_ok(s):
    n = re.sub(r"\D", "", s).zfill(11)
    if len(n) != 11: return False
    S = sum(int(n[i])*(10-i) for i in range(9))
    return n[9:] == f"{(101 - S % 101) % 101:02d}"
def gtin_ok(s):
    d = re.sub(r"\D", "", s)
    if len(d) not in (12, 13): return False
    body, chk = [int(c) for c in d[:-1]], int(d[-1])
    S = sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(reversed(body)))
    return (10 - S % 10) % 10 == chk
print(iswc_ok("T-034.524.680-1"), iswc_ok("T-034.524.680-2"), iswc_ok("T-801.412.391-3"))
print(ipi_base_ok("I-001068130-6"), ipi_base_ok("I-000000229-7"))
print(ipi_name_ok("52210040"), ipi_name_ok("00045620792"))
print(gtin_ok("036000291452"), gtin_ok("4006381333931"))
