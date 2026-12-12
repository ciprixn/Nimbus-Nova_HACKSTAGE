import csv,sys,collections,re
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
for f in sys.argv[1:]:
    rows=list(csv.reader(open(f,encoding='utf-8')))
    h=rows[0]; d=rows[1:]
    print('=====',f,'rows',len(d))
    ids=[r[0] for r in d]; print('unique ids',len(set(ids)),'min',min(ids),'max',max(ids))
    for i,c in enumerate(h):
        vals=[r[i] for r in d]
        empty=sum(1 for v in vals if not v.strip())
        multi=sum(1 for v in vals if '\n' in v)
        top=collections.Counter(v.replace('\n',' / ') for v in vals).most_common(4)
        print(f'  {c:14s} empty={empty:5d} wrapped={multi:5d} top={top}')
    nonascii=collections.Counter(ch for r in d for v in r for ch in v if ord(ch)>127)
    print('  non-ascii chars:',nonascii.most_common(30))
    glued=[v for r in d for v in (r[3],r[4],r[5]) for v in [v.replace('\n',' ')] if re.search(r'[a-zăâîșțş][A-ZĂÂÎȘȚŞ]',v)]
    print('  glued-camel samples',len(glued),glued[:15])
