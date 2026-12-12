import re, sys, zlib
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
data = open(sys.argv[1],'rb').read()
print('size', len(data))
print(repr(data[:700]))
for m in re.finditer(rb'/(Producer|Creator|CreationDate|Title|Count|Subtype\s*/Type\d|BaseFont|Encoding)\s*(\([^)]*\)|\d+|/[A-Za-z0-9+\-]+)', data):
    print(m.group(0)[:200])
objs = re.findall(rb'(\d+) 0 obj(.*?)stream\r?\n(.*?)endstream', data, re.S)
print('nstreams', len(objs))
n=0
for num, d, s in objs:
    try:
        t = zlib.decompress(s)
    except Exception as e:
        continue
    if b'BT' in t and n < 1:
        print('obj', num, d[:200]); print(t[:3000].decode('latin-1')); n+=1
