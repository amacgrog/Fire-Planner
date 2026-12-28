# The market history of the planner beside two other copies. python3 -I history-data.py <repo> <owl's rates.csv> <shiller.csv>
# rates.csv: owlplanner/data/rates.csv in Owl's own environment (S&P 500, 10-year notes, inflation). shiller.csv: github.com/datasets/s-and-p-500.
import re,csv,sys
src=open(sys.argv[1]+'/src/shared/core/projection/historical-data.js').read()
H={int(r[0]):r for r in (list(map(float,m.split(','))) for m in re.findall(r'^\s+\[(\d{4},[^\]]+)\]',src,re.M))}
O={int(r['year']):r for r in csv.DictReader(open(sys.argv[2]))}
S={r['Date'][:7]:r for r in csv.DictReader(open(sys.argv[3]))}
print(len(H),'years',min(H),'to',max(H))
for name,i,k in(('S&P 500',1,'S&P 500'),('inflation',2,'Inflation'),('10-year bond',3,'T-Notes')):
    d=[(y,r[i],float(O[y][k])) for y,r in H.items()]
    print(name,'against Owl: largest difference',round(max(abs(a-b) for _,a,b in d),3),'over 0.015:',[x for x in d if abs(x[1]-x[2])>0.015])
cpi=lambda y:float(S[f'{y}-12']['Consumer Price Index'])
print('inflation against Shiller, December to December:',[(y,round(100*(cpi(y)/cpi(y-1)-1),2),H[y][2]) for y in range(2022,2026)])
print('all years: largest difference',round(max(abs(100*(cpi(y)/cpi(y-1)-1)-H[y][2]) for y in H),3))
