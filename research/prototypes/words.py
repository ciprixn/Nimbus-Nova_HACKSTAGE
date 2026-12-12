import sys, collections
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
rows=[l.rstrip('\n').split('\t',4) for l in open(sys.argv[1],encoding='utf-8')]
page=int(sys.argv[2])
g=collections.defaultdict(list)
for p,y,x,f,t in rows:
    if int(p)==page: g[float(y)].append((float(x),t,f))
for y in sorted(g, reverse=True)[:int(sys.argv[3])]:
    gl=sorted(g[y]); words=[]; cur=None; lastx=None
    for x,t,f in gl:
        if cur is None or x-lastx>9: 
            if cur: words.append(cur)
            cur=[x,'']
        cur[1]+=t; lastx=x
    words.append(cur)
    print(y, ' | '.join(f'{w[0]:.0f}:{w[1]}' for w in words))
