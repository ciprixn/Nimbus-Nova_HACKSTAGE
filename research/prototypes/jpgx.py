import re,sys
d=open(sys.argv[1],'rb').read()
i=0;n=0
for m in re.finditer(rb'/DCTDecode.*?stream\r?\n', d, re.S):
    s=m.end(); e=d.find(b'\xff\xd9', s)
    while e!=-1 and d[e+2:e+12].strip()[:9]!=b'endstream': e=d.find(b'\xff\xd9',e+2)
    if e==-1: continue
    open(f'{sys.argv[2]}_{n}.jpg','wb').write(d[s:e+2]); print('wrote',n,e+2-s); n+=1
