"""Independent 4%-rule backtest on Shiller's own monthly data (not the planner's dataset). S&P 500, all stocks, 30 years, start-of-year withdrawals."""
import csv,json
R=[x for x in csv.DictReader(open('data/shiller.csv'))]
P={x['Date'][:7]:(float(x['SP500']),float(x['Dividend'] or 0),float(x['Consumer Price Index'])) for x in R}
def yr(y):
    s=1.0
    for m in range(12):
        a=f'{y-1}-12' if m==0 else f'{y}-{m:02d}';b=f'{y}-{m+1:02d}'
        s*=(P[b][0]+P[b][1]/12)/P[a][0]
    return s,P[f'{y}-12'][2]/P[f'{y-1}-12'][2]
D={y:yr(y) for y in range(1928,2023)};o=json.load(open('proj.json'))
for sp in(30000,35000,40000,45000,50000,60000):
    ok=[];last=2022-29
    for s in range(1928,last+1):
        b,w=1e6,sp;g=True
        for y in range(s,s+30):
            if b<w: g=False;break
            b=(b-w)*D[y][0];w*=D[y][1]
        ok.append((s,g))
    F=[c for c in o[f'hist_{sp}_start'] if c['s'] is None or c['s']<=last]
    fo={c['s']:(c['ok'] in(True,None)) for c in o[f'hist_{sp}_start']}
    dis=[s for s,g in ok if s in fo and fo[s]!=g]
    fr=[fo[s] for s,_ in ok if s in fo]
    print(sp,'Shiller replica',f'{sum(g for _,g in ok)}/{len(ok)}','planner same years',f'{sum(fr)}/{len(fr)}','disagree',dis)
print(o['hist_40000_start'][:2])
