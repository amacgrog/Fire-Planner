import json,glob,statistics as st
def q(xs,p):
    xs=sorted(xs); return xs[int(p*(len(xs)-1)+.5)] if xs else float('nan')
def load(pat):
    R=[json.loads(l) for f in sorted(glob.glob(pat)) for l in open(f)]
    return [r for r in R if 'error' not in r]
late=lambda a:1e9 if a is None else a
def row(name,rs):
    n=len(rs); mv=[r for r in rs if not r['same']]
    pct=lambda r:(r['on']['real']/r['off']['real']-1)*100 if r['off']['real']>0 else None
    ps=[pct(r) for r in mv if pct(r) is not None]
    g=lambda t:sum(1 for p in ps if p>t)
    dl=[r['on']['real']-r['off']['real'] for r in mv]
    later=sum(1 for r in mv if late(r['on']['dep'])>late(r['off']['dep']) or late(r['on']['home'])>late(r['off']['home']))
    earlier=sum(1 for r in mv if late(r['on']['dep'])<late(r['off']['dep']) or late(r['on']['home'])<late(r['off']['home']))
    H=[(r['off']['h'],r['on']['h']) for r in mv]
    rel=lambda a,b,k:(b[k]/a[k]-1)*100 if a[k]>0 else (0 if b[k]==0 else 1e9)
    med=[rel(a,b,'median') for a,b in H]; w10=[rel(a,b,'worst10') for a,b in H]
    su=sum(1 for a,b in H if b['survived']>a['survived']); sd=sum(1 for a,b in H if b['survived']<a['survived'])
    paths=sum(a['n'] for a,b in H); ds=sum(b['survived']-a['survived'] for a,b in H); dfy=sum(b['failedYears']-a['failedYears'] for a,b in H)
    pu=sum(r.get('pathsUp',0) for r in mv); pd=sum(r.get('pathsDown',0) for r in mv)
    cost=[r['on']['cost']-r['off']['cost'] for r in mv]
    print(f"| {name} | {n} | {len(mv)} | {g(0.001)} / {sum(1 for p in ps if p<-0.001)} | {g(0.5)} | {q(ps,.5):.2f}% / {q(ps,.9):.2f}% / {max(ps,default=0):.1f}% | {q(dl,.5):,.0f} | {later} / {earlier} | {sum(1 for c in cost if c<-1)} / {sum(1 for c in cost if c>1)} | {sum(1 for m in med if m>.1)} / {sum(1 for m in med if m<-.1)} ({q(med,.5):+.2f}%; worst {min(med,default=0):.1f}%) | {sum(1 for m in w10 if m>.1)} / {sum(1 for m in w10 if m<-.1)} (worst {min(w10,default=0):.1f}%) | {su} / {sd} (net paths {ds:+d} of {paths}; failed years {dfy:+d}) | {pu} / {pd} |")
def table(title,R):
    print('\n'+title)
    print("| group | n | plans changed | std end up / down | up >0.5% | std gain median / p90 / max (of changed) | median gain, today's $ | run-out or home later / earlier | lifetime tax+hc lower / higher | hist median up / down (median change; worst) | hist worst-10% up / down | hist survived up / down | hist paths up / down |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    row('all',R)
    for c in (False,True):
        row('converting' if c else 'not converting',[r for r in R if r['conv']==c])
    if any(r['guard'] for r in R):
        for c in (False,True):
            for g in (False,True): row(('converting' if c else 'not converting')+(', guardrails' if g else ', no guardrails'),[r for r in R if r['conv']==c and r['guard']==g])
    for s in (True,False): row('single' if s else 'couple',[r for r in R if r['single']==s])
    if not all(r['aca'] for r in R):
        for s in (True,False): row('ACA on' if s else 'ACA off',[r for r in R if r['aca']==s])
    for c in (False,True):
        rs=[r for r in R if r['conv']==c]; to=[r['off']['dt'] for r in rs]; tn=[r['on']['dt'] for r in rs]
        print(f"planning ms ({'converting' if c else 'not converting'}): off median {st.median(to):.0f} / mean {st.mean(to):.0f} / p90 {q(to,.9)} / max {max(to)}; on median {st.median(tn):.0f} / mean {st.mean(tn):.0f} / p90 {q(tn,.9)} / max {max(tn)}; total x{sum(tn)/sum(to):.2f}")
import sys
table('RANDOM (seeds 1000-1599)',load('rand_*.jsonl'))
table('GRID (768)',load('grid_*.jsonl'))
if glob.glob('pre6_*.jsonl'): table('RANDOM pre-step-6 bond',load('pre6_*.jsonl'))
