# Minimal stdlib-only PDF text-position extractor for the UCMR-ADA wkhtmltopdf files (data only; nothing executed)
import re, sys, zlib, collections
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
data = open(sys.argv[1],'rb').read()
objs = {}
for m in re.finditer(rb'(\d+) 0 obj(.*?)endobj', data, re.S):
    objs[int(m.group(1))] = m.group(2)
def stream(o):
    m = re.search(rb'stream\r?\n(.*)endstream', o, re.S)
    if not m: return None
    s = m.group(1)
    try: return zlib.decompress(s)
    except Exception: return s
# fonts -> tounicode maps
fontmap = {}
for n,o in objs.items():
    m = re.search(rb'/ToUnicode (\d+) 0 R', o)
    if m:
        cm = stream(objs[int(m.group(1))])
        mp = {}
        for blk in re.findall(rb'beginbfrange(.*?)endbfrange', cm, re.S):
            for a,b,rest in re.findall(rb'<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(\[[^\]]*\]|<[0-9a-fA-F]+>)', blk):
                a,b=int(a,16),int(b,16)
                if rest.startswith(b'['):
                    vals=re.findall(rb'<([0-9a-fA-F]+)>', rest)
                    for k,v in zip(range(a,b+1),vals): mp[k]=bytes.fromhex(v.decode()).decode('utf-16-be','replace')
                else:
                    c=int(rest[1:-1],16)
                    for k in range(a,b+1): mp[k]=chr(c+k-a)
        for blk in re.findall(rb'beginbfchar(.*?)endbfchar', cm, re.S):
            for a,c in re.findall(rb'<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>', blk):
                cc = bytes.fromhex(c.decode()).decode('utf-16-be', 'replace')
                mp[int(a,16)] = cc
        fontmap[n]=mp
# page objects in order
kids = re.search(rb'/Kids\s*\[(.*?)\]', data, re.S).group(1)
pages = [int(x) for x in re.findall(rb'(\d+) 0 R', kids)]
res_font = {}
out = []
tok_re = re.compile(rb'<[0-9a-fA-F]*>|\[|\]|/[^\s/\[\]<>()]+|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?|[A-Za-z\*\'"]+|\((?:\\.|[^\\)])*\)')
for pi, pn in enumerate(pages, 1):
    po = objs[pn]
    cont = int(re.search(rb'/Contents (\d+) 0 R', po).group(1))
    resn = int(re.search(rb'/Resources (\d+) 0 R', po).group(1))
    fonts = {k.decode(): int(v) for k,v in re.findall(rb'/(F\d+) (\d+) 0 R', objs[resn])}
    # resolve font -> descendant ToUnicode lives on the Type0 font obj
    s = stream(objs[cont])
    stack=[]; ctm=[1,0,0,1,0,0]; tm=None; font=None; size=0
    ops=[]
    def mul(a,b):
        return [a[0]*b[0]+a[1]*b[2], a[0]*b[1]+a[1]*b[3], a[2]*b[0]+a[3]*b[2], a[2]*b[1]+a[3]*b[3], a[4]*b[0]+a[5]*b[2]+b[4], a[4]*b[1]+a[5]*b[3]+b[5]]
    arr=None; pts=[]
    for t in tok_re.findall(s):
        if t==b'[': arr=[]; continue
        if t==b']': ops.append(('ARR',arr)); arr=None; continue
        if arr is not None: arr.append(t); continue
        if re.match(rb'^[-+]?\d*\.?\d+', t) or t.startswith(b'/') or t.startswith(b'<') or t.startswith(b'('):
            ops.append(t); continue
        op=t; args=[]
        while ops and not (isinstance(ops[-1],bytes) and False):
            if isinstance(ops[-1],tuple) or ops[-1][:1] in b'/<(' or re.match(rb'^[-+]?\d*\.?\d+',ops[-1]):
                args.insert(0,ops.pop())
            else: break
        if op==b'q': stack.append(ctm[:])
        elif op==b'Q': ctm = stack.pop() if stack else ctm
        elif op==b'cm': ctm = mul([float(a) for a in args],ctm)
        elif op==b'BT': tm=[1,0,0,1,0,0]
        elif op in (b'm',b'l'):
            pts.append((float(args[0]),float(args[1])))
        elif op==b'f':
            if pts:
                tp=[(x*ctm[0]+y*ctm[2]+ctm[4], x*ctm[1]+y*ctm[3]+ctm[5]) for x,y in pts]
                xs=[a for a,b in tp]; ys=[b for a,b in tp]
                if max(ys)-min(ys)<1.5 and max(xs)-min(xs)>20:
                    out.append((pi, round(sum(ys)/len(ys),1), round(min(xs),1), 'HLINE', str(round(max(xs),1))))
            pts=[]
        elif op==b'h': pass
        elif op==b're': pts=[]
        elif op==b'Tf': font=args[0].decode()[1:]; size=float(args[1])
        elif op==b'Tm': tm=[float(a) for a in args]
        elif op==b'Td': tm=mul([1,0,0,1,float(args[0]),float(args[1])],tm)
        elif op in (b'Tj',b'TJ'):
            mp = fontmap.get(fonts.get(font),{})
            txt=''
            items = args[0][1] if isinstance(args[0],tuple) else [args[0]]
            for it in items:
                if it.startswith(b'<'):
                    h=it[1:-1].decode()
                    for i in range(0,len(h),4): txt+=mp.get(int(h[i:i+4],16),'?')
            M = mul(tm,ctm)
            out.append((pi, round(M[5],1), round(M[4],1), font, txt))
        ops=[]
for r in out: print(*r, sep='\t')
