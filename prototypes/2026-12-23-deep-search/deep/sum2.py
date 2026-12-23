import json,glob
D='/tmp/claude-0/s/363091365564/scratchpad/deep/'
md=lambda q:sorted(q)[len(q)//2]; p90=lambda q:sorted(q)[int(len(q)*.9)]
for tag,fs in (('validation','v?.txt'),('random','r?.txt')):
    R=[json.loads(l) for f in glob.glob(D+fs) for l in open(f) if l[0]=='{']
    for nc in (0,1):
        X=[r for r in R if ('noconv' in r['name'])==bool(nc) and 'err' not in r]
        if not X: continue
        print('\n##',tag,['conv','noconv'][nc],len(X),'errors',sum('err' in r for r in R))
        for k,ref in (('mix','T'),('opt','T'),('Pip','O'),('Po','O'),('Pipo','O'),('starts','W'),('overO','O'),('total','T')):
            v=[(r[k][0] if isinstance(r[k],list) else r[k],r['name']) for r in X if k in r]
            a=[x for x in v if isinstance(x[0],str)]; n=sorted([x[0] for x in v if not isinstance(x[0],str) and x[0]>0],reverse=True)
            print(f'{k:7}over {ref}: better {len(n)+len(a)}/{len(v)} >0.5% {sum(x>.5 for x in n)} ages {len(a)}',n[:9],a[:3])
        for k in ('tT','tO'): print(k,md([r[k] for r in X]),p90([r[k] for r in X]),end=' | ')
        for k in ('Pip','Po','Pipo','starts'):
            v=[r[k] for r in X if k in r]
            if v: print(k,'ms',md([q[2] for q in v]),p90([q[2] for q in v]),'runs',md([q[1] for q in v]),end=' | ')
        print()
