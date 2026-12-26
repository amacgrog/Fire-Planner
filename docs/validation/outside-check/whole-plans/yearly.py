# Year by year, ours against another tool. python yearly.py ours.json other.json [household ...]
import json,sys
a,b=json.load(open(sys.argv[1])),json.load(open(sys.argv[2]))
ks=sys.argv[3:] 
F=['tax','health','ss','pension','wages','rmd','housing','spend','wTax','wTrad','wRoth','taxable','trad','roth','total']
print('household  years  end ours    end other   gap%   first year each figure is $50 or more apart')
for k in a:
    A,B=a[k]['rows'],b.get(k,{}).get('rows') or []
    if ks and k not in ks: continue
    if not B: print(k,'no result:',b.get(k,{}).get('status'),b.get(k,{}).get('msg','')); continue
    first={f:next((x['age'] for x,y in zip(A,B) if abs(x.get(f,0)-y.get(f,0))>=50),None) for f in F}
    e,o=A[-1]['total'],B[-1]['total']
    print(f"{k:9}{len(A)}/{len(B)} {e:12,.0f} {o:12,.0f} {100*(e/o-1) if o else 0:+6.2f}  ",{f:v for f,v in first.items() if v})
    if ks:
        for x,y in zip(A,B):
            print(x['age'],' '.join(f"{f}:{x.get(f,0):.0f}{y.get(f,0)-x.get(f,0):+.0f}" for f in F if abs(x.get(f,0))+abs(y.get(f,0))>1))
