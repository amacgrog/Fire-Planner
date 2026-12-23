import json,glob
R=[json.loads(l) for f in glob.glob('/tmp/claude-0/s/363091365564/scratchpad/deep/h?.txt') for l in open(f) if l[0]=='{']
print('errors',sum('err' in r for r in R)); R=[r for r in R if 'err' not in r]; print('households',len(R),'opt better',sum(bool(r['opt']) for r in R),'polish better',sum(bool(r['overO']) for r in R))
def cmp(a,b,X,t):
    d=[r[b]['survived']-r[a]['survived'] for r in X]
    f=lambda k,lo:(lambda v:f'n {len(v)} up {sum(x>.1 for x in v)} down {sum(x<-.1 for x in v)} mean {sum(v)/len(v):.2f} median {sorted(v)[len(v)//2]:.2f} min {min(v):.2f} max {max(v):.2f}')([(r[b][k]/r[a][k]-1)*100 for r in X if r[a][k]>lo])
    print('\n',t,len(X),'| survive more',sum(x>0 for x in d),'fewer',sum(x<0 for x in d),'net',sum(d)); print('  median:',f('median',5000)); print('  worst10:',f('worst10',5000))
cmp('hT','hO',[r for r in R if r['opt']],'Optimize vs Thorough')
P=[r for r in R if r['overO']]; cmp('hO','hW',P,'polish vs Optimize')
cmp('hO','hW',[r for r in P if isinstance(r['overO'],(int,float)) and r['overO']>.5],'polish >0.5% vs Optimize')
cmp('hT','hW',[r for r in R if r['opt'] or r['overO']],'Deep vs Thorough')
ok=[r for r in P if r['hW']['survived']>=r['hO']['survived'] and r['hW']['median']>=r['hO']['median']*.999 and r['hW']['worst10']>=r['hO']['worst10']*.999]
print('\npolish passes a history guard',len(ok),'of',len(P),[r['overO'] for r in ok][:12])
t=sorted(r['tP'] for r in R); print('polish ms (3 kinds, 3 procs) median',t[len(t)//2],'p90',t[int(len(t)*.9)],'max',t[-1])
