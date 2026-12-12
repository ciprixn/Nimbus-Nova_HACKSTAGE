import zipfile,re,sys,collections
sys.stdout.reconfigure(encoding='utf-8',errors='replace')
z=zipfile.ZipFile(sys.argv[1]); names=z.namelist(); print(names)
ss=[]
if 'xl/sharedStrings.xml' in names:
    x=z.read('xl/sharedStrings.xml').decode('utf-8')
    for si in re.findall(r'<si>(.*?)</si>',x,re.S):
        ss.append(''.join(re.findall(r'<t[^>]*>(.*?)</t>',si,re.S)))
print('workbook sheets:',re.findall(r'<sheet [^>]*name="([^"]+)"',z.read('xl/workbook.xml').decode()))
for n in [n for n in names if n.startswith('xl/worksheets/sheet')]:
    x=z.read(n).decode('utf-8'); rows=re.findall(r'<row[^>]*>(.*?)</row>',x,re.S)
    print('==',n,'rows',len(rows), 'dim', re.findall(r'<dimension ref="([^"]+)"',x))
    out=[]
    for r in rows:
        cells=[]
        for attrs,body in re.findall(r'<c ([^>]*?)(?:/>|>(.*?)</c>)',r,re.S):
            ref=re.search(r'r="([A-Z]+)\d+"',attrs).group(1); t=re.search(r't="(\w+)"',attrs)
            v=re.search(r'<v>(.*?)</v>',body or ''); is_=re.search(r'<t[^>]*>(.*?)</t>',body or '')
            val = ss[int(v.group(1))] if (t and t.group(1)=='s' and v) else (is_.group(1) if is_ else (v.group(1) if v else ''))
            cells.append(f'{ref}={val}')
        out.append(cells)
    for c in out[:14]: print(' | '.join(c))
    print('...'); 
    for c in out[-3:]: print(' | '.join(c))
    allv=' '.join(' '.join(c) for c in out)
    print('non-ascii:',collections.Counter(ch for ch in allv if ord(ch)>127).most_common(15))
