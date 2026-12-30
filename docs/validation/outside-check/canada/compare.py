# Compares the files the other scripts wrote (run in the same folder): python3 compare.py, then causes.py for the count by cause.
import json,collections
rate=dict(ON=.0505,BC=.056,AB=.08,SK=.105,MB=.108,NB=.094,NS=.0879,PE=.095,NL=.087)
allr=[]
for y in (2026,2027):
    o=json.load(open(f'ours{y}.json'));e=[h for h in o if h['pr']!='QC'];q=[h for h in o if h['pr']=='QC']
    p=[json.load(open(f'tt{y}_{i}.json')) for i in(0,1)];tt=[p[i%2][i//2] for i in range(432)]
    for h,t in list(zip(e,tt))+list(zip(q,json.load(open(f'qc{y}.json')))):
        d=h['tax']-t['fed']-t['prov']
        if h['pr']=='MB': # Manitoba's personal tax credit (MB479) is a benefit in the planner (mbptc), a cut in tax at TaxTips
            c=bool(h.get('ageB'));d-=max(0,195+195*c+113*((h['ageA']>=65)+(c and h['ageB']>=65))-.01*(h['netA']+h['netB']+(h.get('gain') or 0)/2))
        allr.append(dict(h,y=y,t=t,d=d))
json.dump(allr,open('all.json','w'))
P=['ON','BC','AB','SK','MB','NB','NS','PE','NL','QC']
def tab(rows,title):
    print(title,f"$5 {sum(abs(r['d'])<=5 for r in rows)}, $100 {sum(abs(r['d'])<=100 for r in rows)}, $500 {sum(abs(r['d'])<=500 for r in rows)} of {len(rows)}")
for y in (2026,2027):
    r=[x for x in allr if x['y']==y];tab(r,str(y))
    for p in P: z=[x for x in r if x['pr']==p];print('  ',p,'within 5:',sum(abs(x['d'])<=5 for x in z),'of',len(z),{k:sum(abs(x['d'])<=5 for x in z if x['kind']==k) for k in('work','early','old','lowold')})
print()
for x in allr:
    if x['y']==2026 and abs(x['d'])>5:
        t=x['t'];tr=[round(v) for v in (t.get('transfer') or []) if v]
        print(x['pr'],x['kind'],'C' if x.get('ageB') else 'S',round(x['netA']+x.get('gain',0)/(4 if x.get('ageB') else 2)),round(x['netB']+(x.get('gain',0)/4 if x.get('ageB') else 0)),'d',round(x['d']),'transfer',tr,'mb',[v for v in(t.get('mb') or []) if v],'red',[v for v in(t.get('red') or []) if v],'amt',[v for v in (t.get('amt')or[]) if v])
