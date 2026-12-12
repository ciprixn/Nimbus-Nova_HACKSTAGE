import sys, collections, csv, re
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
geom=sys.argv[1]; outcsv=sys.argv[2]
glyph=collections.defaultdict(list); hl=collections.defaultdict(list)
for l in open(geom,encoding='utf-8'):
    p,y,x,f,t=l.rstrip('\n').split('\t',4); p=int(p);y=float(y);x=float(x)
    if f=='HLINE': hl[p].append((y,x,float(t)))
    else: glyph[p].append((y,x,t))
# column boundaries from page 1 header row
xb=sorted({round(x,0) for y,x,x2 in hl[1] if x2-x<70} | {round(x2,0) for y,x,x2 in hl[1] if x2-x<70})
ncol=len(xb)-1
def col(x):
    for i in range(ncol):
        if xb[i]-1<=x<xb[i+1]-1: return i
    return ncol-1
header=None; out=[]; pending=None; stats=collections.Counter(); split_rows=0
for p in sorted(glyph):
    # ID-column cell borders
    ys=sorted({y for y,x,x2 in hl[p] if abs(x-xb[0])<2 and abs(x2-xb[1])<2}, reverse=True)
    # pair into cells: borders come as (top,bottom) with ~0.6pt gap between adjacent cells
    bands=[]
    i=0
    while i+1<len(ys):
        bands.append((ys[i],ys[i+1])); i+=2
    cells=collections.defaultdict(lambda: collections.defaultdict(list))
    orphan=0
    for y,x,t in glyph[p]:
        b=None
        for bi,(top,bot) in enumerate(bands):
            if bot-1<=y<=top+1: b=bi;break
        if b is None: orphan+=1; continue
        cells[b][col(x)].append((-y,x,t))
    stats['orphan_glyphs']+=orphan
    pagerecs=[]
    for bi in sorted(cells):
        rec=[]
        for c in range(ncol):
            g=sorted(cells[bi][c]); lines=[]; cur=None
            for ny,x,t in g:
                if cur is None or abs(ny-cur[0])>1.5:
                    cur=[ny,[]]; lines.append(cur)
                cur[1].append((x,t))
            txt=[]
            for ny,gl in lines:
                gl.sort(); s2=''
                for x,t in gl: s2+=t
                txt.append(s2.replace('\t',' '))
            rec.append('\n'.join(txt))
        if rec[0].startswith('Neidentificate'): continue
        if rec[0]=='ID': header=rec; continue
        pagerecs.append(rec)
    for k,rec in enumerate(pagerecs):
        if re.fullmatch(r'\d+', rec[0]):
            if pending:
                rec=[(a+'\n'+b).strip('\n') for a,b in zip(pending,rec)]; pending=None
            out.append(rec); continue
        stats['split_fragments']+=1
        if k==0 and out and not pending:   # top-of-page fragment -> continuation of previous page's last row
            out[-1]=[(a+'\n'+b).strip('\n') for a,b in zip(out[-1],rec)]
        else:                   # bottom-of-page fragment -> start of next page's first row
            pending=rec
with open(outcsv,'w',encoding='utf-8',newline='') as fh:
    w=csv.writer(fh); w.writerow(header); w.writerows(out)
print('cols',ncol,'header',header,'rows',len(out),dict(stats))
