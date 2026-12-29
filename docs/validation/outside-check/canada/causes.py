# Each difference by its cause; run beside compare.py.
import json,collections
exec(open('compare.py').read().split("def tab")[0])
cnt=collections.Counter();rest=[];mx=collections.defaultdict(list)
for x in allr:
    d=x['d']
    if abs(d)<=5: cnt['match']+=1;continue
    t=x['t'];tr=any(t.get('transfer') or []);c=bool(x.get('ageB'));mb=any(t.get('mb')or[]);red=any(t.get('red')or[]);old=x['ageA']>=65
    k=None
    if x['pr']=='BC' and x['y']==2027: k='BC basic amount 2027 (TaxTips slip)'+(' +transfer' if tr else '' if abs(d-1052)<=6 else ' ?')
    elif x['pr']=='MB' and (mb): k='MB family benefit / personal credit'+(' +transfer' if tr else '')
    elif tr: k='transfer of age/pension amounts'
    elif x['pr']=='QC' and c and x['kind']=='work' and not x.get('wageB'): k='QC transfer of the basic amount'
    elif x['pr']=='QC' and d>500: k='QC couple transfers'
    elif x['pr']=='QC' and abs(d)<=130: k='QC drug premium amount'
    elif x['pr']=='NB' and abs(d)<=50: k='NB 2025 amounts'
    elif x['pr']=='PE' and old and -240<d<0: k='PE age part (TaxTips)'
    elif x['pr']=='PE' and red and 0<d<25: k='PE base 23,000'
    elif x['pr']=='NL' and old and d<0: k='NL reduction amounts'
    elif x['pr']=='ON' and red and abs(d)<=13: k='ON reduction 294 v 300'
    if k: cnt[k]+=1;mx[k].append(round(d))
    else: rest.append((x['y'],x['pr'],x['kind'],c,round(x['netA']),round(x['netB']),round(d),t.get('red')))
for k,v in cnt.most_common(): print(v,k,(min(mx[k]),max(mx[k])) if k in mx else '')
print('REST',*rest,sep='\n')
