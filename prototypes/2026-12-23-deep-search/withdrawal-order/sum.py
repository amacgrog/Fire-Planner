import json,sys,glob,statistics as st
files=sys.argv[1:]
R=[]
for f in files:
    for l in open(f):
        r=json.loads(l)
        if 'error' in r: print('ERR',r['id'],r['error'][:200]); continue
        R.append(r)
late=lambda a: 1e9 if a is None else a
def cls(r):
    a,b=r['off'],r['on']
    d={}
    d['laterDep']=late(b['dep'])>late(a['dep']); d['earlierDep']=late(b['dep'])<late(a['dep'])
    d['laterHome']=late(b['home'])>late(a['home']); d['earlierHome']=late(b['home'])<late(a['home'])
    d['pct']=(b['real']/a['real']-1)*100 if a['real']>0 else (0 if b['real']==a['real'] else float('inf'))
    d['dreal']=b['real']-a['real']; d['dcost']=b['cost']-a['cost']
    if 'h' in a:
        ha,hb=a['h'],b['h']
        d['dsurv']=hb['survived']-ha['survived']; d['n']=ha['n']
        d['med']=(hb['median']/ha['median']-1)*100 if ha['median']>0 else 0
        d['w10']=(hb['worst10']/ha['worst10']-1)*100 if ha['worst10']>0 else (0 if hb['worst10']==0 else 999)
        d['mean']=(hb['mean']/ha['mean']-1)*100 if ha['mean']>0 else 0
        d['dfy']=hb['failedYears']-ha['failedYears']
    return d
def q(xs,p):
    xs=sorted(xs); 
    return xs[min(len(xs)-1,int(p*(len(xs)-1)+.5))] if xs else float('nan')
def block(name,rs):
    n=len(rs)
    if not n: return
    mv=[(r,cls(r)) for r in rs if not r['same']]
    up=[d for r,d in mv if d['pct']>0.001]; dn=[d for r,d in mv if d['pct']<-0.001]
    hs=[d for r,d in mv if 'med' in d]
    f=lambda xs: f"{len(xs)}"
    print(f"{name}: n={n} moved={len(mv)} ({100*len(mv)/n:.0f}%) | det end up {len(up)} (med {q([d['pct'] for d in up],.5):.2f}%, max {max([d['pct'] for d in up],default=0):.2f}%) down {len(dn)} (min {min([d['pct'] for d in dn],default=0):.3f}%) | dep later {sum(d['laterDep'] for r,d in mv)} earlier {sum(d['earlierDep'] for r,d in mv)} home later {sum(d['laterHome'] for r,d in mv)} earlier {sum(d['earlierHome'] for r,d in mv)}")
    if hs:
        g=lambda k,t: (sum(1 for d in hs if d[k]>t), sum(1 for d in hs if d[k]<-t))
        print(f"   hist ({len(hs)} moved): survived up/down {g('dsurv',0)} | median up/down >0.1% {g('med',.1)} (med of changes {q([d['med'] for d in hs],.5):.2f}%, min {min(d['med'] for d in hs):.2f}%, max {max(d['med'] for d in hs):.2f}%) | worst10 up/down >0.1% {g('w10',.1)} (min {min(d['w10'] for d in hs):.2f}%, max {max(d['w10'] for d in hs):.2f}%) | mean up/down {g('mean',.1)} | failedYears fewer/more {sum(1 for d in hs if d['dfy']<0)}/{sum(1 for d in hs if d['dfy']>0)}")
    to=[r['off']['dt'] for r in rs]; tn=[r['on']['dt'] for r in rs]
    print(f"   plan ms: off median {st.median(to):.0f} mean {st.mean(to):.0f} p90 {q(to,.9)} max {max(to)} | on median {st.median(tn):.0f} mean {st.mean(tn):.0f} p90 {q(tn,.9)} max {max(tn)} | ratio of sums {sum(tn)/max(1,sum(to)):.2f}")
block('ALL',R)
for k,lab in [('conv','converting'),('guard','guardrails'),('single','single'),('aca','ACA')]:
    block(lab+' yes',[r for r in R if r[k]]); block(lab+' no',[r for r in R if not r[k]])
for c in (True,False):
    for g in (True,False):
        block(f"conv={c} guard={g}",[r for r in R if r['conv']==c and r['guard']==g])
print('--- worst by hist median / worst10 / survived / det')
mv=[(r,cls(r)) for r in R if not r['same']]
def show(r,d): print(f"  id {r['id']} [{r['name']}] conv {r['conv']} guard {r['guard']} single {r['single']} aca {r['aca']} {r['st']} age {r['ageA']} | det {d['pct']:.2f}% | hist surv {r['off']['h']['survived']}->{r['on']['h']['survived']}/{d['n']} med {d['med']:.2f}% w10 {d['w10']:.2f}% mean {d['mean']:.2f}% | ord {r['on']['nOrd']} {r['on']['ordKinds']} spl {r['on']['nSpl']} br {r['off']['bracket']}->{r['on']['bracket']} conv# {r['off']['nConv']}->{r['on']['nConv']} int {r['off']['nInt']}->{r['on']['nInt']}")
for key in ('med','w10','dsurv'):
    print(' worst',key)
    for r,d in sorted(mv,key=lambda x:x[1][key])[:8]: show(r,d)
print(' best det')
for r,d in sorted(mv,key=lambda x:-x[1]['pct'])[:10]: show(r,d)
print(' best med')
for r,d in sorted(mv,key=lambda x:-x[1]['med'])[:6]: show(r,d)
