import re,sys,zlib
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
data=open(sys.argv[1],'rb').read()
objs={int(m.group(1)):m.group(2) for m in re.finditer(rb'(\d+) 0 obj(.*?)endobj', data, re.S)}
print(objs[7][:400])
m=re.search(rb'/ToUnicode (\d+) 0 R', objs[7]); n=int(m.group(1)); o=objs[n]
s=re.search(rb'stream\r?\n(.*)endstream',o,re.S).group(1)
try: s=zlib.decompress(s)
except Exception as e: print('nz',e)
print(s[:1500].decode('latin-1'))
