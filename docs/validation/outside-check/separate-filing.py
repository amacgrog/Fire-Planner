# couples in the six separate-filing states: PolicyEngine with investments all on A (as the register's run) and split half and half
import json,os,numpy as np
from policyengine_us import Simulation
YEAR=os.environ.get('TAX_YEAR','2026')
H0=json.load(open('hh.json'));S=['dc','de','ar','ms','mo','ky']
hh=[h for h in H0 if h['st'] in S and h['joint']]
P={};T={};H={};Y=lambda x:{YEAR:x};rows=[]
for v,mode in enumerate(['all on A','half each']):
  for i,h in enumerate(hh):
    g=f'g{v}_{i}';m=[]
    for w in 'AB':
        n=f'{w}{v}_{i}';m.append(n);s=(1 if w=='A' else 0) if v==0 else .5
        d=dict(age=h['age'+w],employment_income=h['wage'+w],social_security_retirement=h['ss'+w],long_term_capital_gains=h['gain']*s,qualified_dividend_income=h['qdiv']*s,taxable_interest_income=h['int']*s)
        if w=='A':d.update(taxable_private_pension_income=h['pensionA'],taxable_ira_distributions=h['trad'])
        P[n]={a:Y(float(b)) for a,b in d.items()}
    T[g]={"members":m};H[g]={"members":m,"state_name":Y(h['st'].upper())}
G={k:{"members":x["members"]} for k,x in H.items()}
s=Simulation(situation=dict(people=P,tax_units=T,marital_units=G,households=H,spm_units=G,families=G))
r=np.array(s.calculate('state_income_tax',int(YEAR))).reshape(2,len(hh))
json.dump([dict(h,pe_A=float(r[0][i]),pe_half=float(r[1][i])) for i,h in enumerate(hh)],open('split.json','w'))
for st in S:
    x=[(h,r[0][i],r[1][i]) for i,h in enumerate(hh) if h['st']==st]
    f=lambda j:[h['fp_state']-t[j] for t in x for h in [t[0]]]
    a,b=f(1),f(2)
    print(st,len(x),'within $5: A',sum(abs(z)<=5 for z in a),'half',sum(abs(z)<=5 for z in b),'| within $100: A',sum(abs(z)<=100 for z in a),'half',sum(abs(z)<=100 for z in b),'| half diffs',[round(z) for z in b])
