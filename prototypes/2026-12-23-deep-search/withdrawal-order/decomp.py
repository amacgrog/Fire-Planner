import json,sys,statistics as st
R=[json.loads(l) for f in sys.argv[1:] for l in open(f)]
R=[r for r in R if 'error' not in r and not r['same']]
def q(xs,p):
    xs=sorted(xs); return xs[int(p*(len(xs)-1)+.5)]
for lab,rs in [('all moved',R),('non-conv',[r for r in R if not r['conv']]),('conv',[r for r in R if r['conv']]),('non-conv no guard',[r for r in R if not r['conv'] and not r['guard']]),('conv no guard',[r for r in R if r['conv'] and not r['guard']])]:
    rows=[]
    for r in rs:
        a,b=r['off'],r['on']
        if a['value']<=0: continue
        k=a['real']/a['value']  # deflator
        pre=lambda x:(x['est']['T']+x['est']['R']+x['est']['X']+x['est']['C'])
        d={'dreal':b['real']-a['real'],'dcost':b['cost']-a['cost'],'dpre':(pre(b)-pre(a))*k,'dT':(b['est']['T']-a['est']['T'])*k,'dX':(b['est']['X']-a['est']['X'])*k,'dR':(b['est']['R']-a['est']['R'])*k,'pct':(b['real']/a['real']-1)*100}
        for rate in (0,.12,.22,.32):
            v=lambda x:(x['est']['R']+x['est']['X']+x['est']['C']+x['est']['T']*(1-rate))
            d['f%d'%int(rate*100)]=(v(b)-v(a))*k
        # implied FP heirs' rate on off
        rows.append(d)
    n=len(rows)
    print(f"{lab}: n={n} | d end (today's $) median {q([d['dreal'] for d in rows],.5):,.0f} mean {st.mean(d['dreal'] for d in rows):,.0f} p90 {q([d['dreal'] for d in rows],.9):,.0f} | d lifetime tax+hc median {q([d['dcost'] for d in rows],.5):,.0f} (lower in {sum(d['dcost']<-1 for d in rows)}, higher in {sum(d['dcost']>1 for d in rows)}) | d end traditional median {q([d['dT'] for d in rows],.5):,.0f} d taxable median {q([d['dX'] for d in rows],.5):,.0f} d roth median {q([d['dR'] for d in rows],.5):,.0f}")
    for key,name in (('f0','heirs 0% (pre-tax)'),('f12','flat 12%'),('f22','flat 22%'),('f32','flat 32%')):
        print(f"   {name}: on better in {sum(d[key]>1 for d in rows)}, worse in {sum(d[key]<-1 for d in rows)}; median change {q([d[key] for d in rows],.5):,.0f}")
