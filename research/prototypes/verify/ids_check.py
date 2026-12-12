import re
def iswc_check(d9):
    s = 1 + sum((i+1)*int(c) for i,c in enumerate(d9))
    return (10 - s % 10) % 10
def ipi_base_check(d9):
    s = 2 + sum((i+1)*int(c) for i,c in enumerate(d9))
    return (10 - s % 10) % 10
def ipi_name_valid(n):
    n = re.sub(r"\D","",n).zfill(11)
    s = sum(int(n[i])*(10-i) for i in range(9))
    return n[9:] == "%02d" % ((101 - s % 101) % 101)
def isni_valid(x):
    x = x.replace(" ","").upper()
    t = 0
    for c in x[:15]:
        t = (t + int(c)) * 2
    r = (12 - t % 11) % 11
    return x[15] == ("X" if r == 10 else str(r))
def gtin_valid(code):
    d = [int(c) for c in code]
    body, chk = d[:-1], d[-1]
    s = sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(reversed(body)))
    return (10 - s % 10) % 10 == chk
print("ISWC 034524680 ->", iswc_check("034524680"), "expect 1")
print("ISWC 801412391 ->", iswc_check("801412391"), "expect 3")
print("IPI base 001068130 ->", ipi_base_check("001068130"), "expect 6")
print("IPI base 000000229 ->", ipi_base_check("000000229"), "expect 7")
for n in ["00052210040","00045620792","00334284961","00000000199"]:
    print("IPI name", n, ipi_name_valid(n))
for x in ["000000012146438X","000000012281955X","0000000121032683"]:
    print("ISNI", x, isni_valid(x))
for g in ["4006381333931","5901234123457","036000291452"]:
    print("GTIN", g, gtin_valid(g))
# negative tests
print("neg ISWC", iswc_check("034524681"))
print("neg IPI name", ipi_name_valid("00052210041"))
print("neg GTIN", gtin_valid("4006381333932"))
