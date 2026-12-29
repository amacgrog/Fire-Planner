import json,collections,os
BASE={'2026':184500,'2027':192300}[os.environ.get('TAX_YEAR','2026')]   # the Social Security wage base
from returns import returns
hh=json.load(open('hh.json'));rs=returns(hh);t=json.load(open('tc.json'));p=json.load(open('pe.json'))
TC=collections.defaultdict(lambda:collections.defaultdict(float));PE=collections.defaultdict(lambda:collections.defaultdict(float))
for n,r in enumerate(rs):
    for k,v in t.items():TC[r[0]][k]+=v[n]
    for k,v in p.items():PE[r[0]][k]+=v[n]
rows=[]
for i,h in enumerate(hh):
    fica=sum(min(h[w],BASE)*.062+h[w]*.0145 for w in('wageA','wageB'))
    amc=h['fp_pay']-fica-h['fp_se'];h['amc']=amc
    a=h['fp']+amc+h['fp_se']   # planner: income tax+NIIT+AMC+SE
    T=TC[i];P=PE[i]
    tt=T['iitax']+T['ptax_amc']+T['setax']+T['eitc']+T['c07240']+T['c07200'];pp=P['income_tax']+P['eitc']+P['self_employment_tax']+P['additional_medicare_tax']+P['savers_credit']+P['elderly_disabled_credit']
    h.update(cmp=a,dt=a-tt,dp=a-pp,amtT=T['c09600'],amtP=P['alternative_minimum_tax'],T=dict(T),P=dict(P))
    rows.append(h)
if __name__=='__main__':
    N=collections.OrderedDict()
    print('set n | TC<=1 PE<=1 either | after adding AMT: TC PE either')
    for s in list(dict.fromkeys(h['set'] for h in rows))+['ALL']:
        x=[h for h in rows if s in('ALL',h['set'])]
        c=lambda f:sum(f(h) for h in x)
        print(f"{s:28}",len(x),c(lambda h:abs(h['dt'])<=1),c(lambda h:abs(h['dp'])<=1),c(lambda h:min(abs(h['dt']),abs(h['dp']))<=1),'|',c(lambda h:abs(h['dt']+h['amtT'])<=1),c(lambda h:abs(h['dp']+h['amtP'])<=1),c(lambda h:min(abs(h['dt']+h['amtT']),abs(h['dp']+h['amtP']))<=1),'AMT>0',c(lambda h:h['amtT']>1),c(lambda h:h['amtP']>1), 'max',round(max((h['dt'] for h in x),key=abs)),round(max((h['dp'] for h in x),key=abs)))
    keep=['st','set','ageA','ageB','wageA','wageB','pensionA','pensionB','trad','ssA','ssB','gain','qdiv','int','kids','ptax','mort','med','seA','seB']
    n=0;seen=collections.Counter()
    for h in rows:
        dt=h['dt']+h['amtT'];dp=h['dp']+h['amtP']
        if min(abs(dt),abs(dp))>1:
            seen[h['set']]+=1
            if seen[h['set']]<=5:print(h['set'],{k:h[k] for k in keep if h[k]},'cmp',round(h['cmp']),'dt',round(dt,1),'dp',round(dp,1))
