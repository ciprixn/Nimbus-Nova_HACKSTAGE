import re
def iswc_cd(s,w=1):
    d=re.sub(r"\D","",s); t=w+sum((i+1)*int(x) for i,x in enumerate(d[:9])); return (10-t%10)%10, int(d[9]) if len(d)>9 else None
def ipi_name_cd(s):
    d=s.zfill(11); t=sum(int(x)*(10-i) for i,x in enumerate(d[:9])); return (101-t%101)%101, int(d[9:]), t
def isni_cd(s):
    d=re.sub(r"[^0-9X]","",s.upper()); t=0
    for x in d[:15]: t=(t+int(x))*2
    r=(12-t%11)%11; return ('X' if r==10 else str(r)), d[15]
def ean_cd(s):
    d=re.sub(r"\D","",s); body=d[:-1]
    t=sum(int(x)*(3 if i%2==0 else 1) for i,x in enumerate(reversed(body))); return (10-t%10)%10, int(d[-1])
for v in ["T-034.524.680-1","T-801.412.391-3","T-070.237.182-1"]: print("ISWC",v,iswc_cd(v))
for v in ["I-000000229-7","I-001631070-2"]: print("IPIbase",v,iswc_cd(v,2))
for v in ["00000000199","00014107338","00052210040"]: print("IPIname",v,ipi_name_cd(v))
for v in ["000000012281955X","0000000121032683","0000000109010190"]: print("ISNI",v,isni_cd(v))
for v in ["4006381333931","036000291452","5901234123457"]: print("EAN/UPC",v,ean_cd(v))
print('--- wiki examples')
for v in ['00045620792','00052210040','00334284961']: print('IPIname',v,ipi_name_cd(v))
print('IPIbase I-001068130-6',iswc_cd('I-001068130-6',2))
print('ISNI 000000012146438X',isni_cd('000000012146438X'))
