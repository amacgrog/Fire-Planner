import json,numpy as np
from policyengine_us import Simulation
hh=json.load(open('hh.json'));Y=lambda x:{"2026":x};P={};T={};H={}
for i,h in enumerate(hh):
    m=[]
    for w in 'AB'[:2 if h['joint'] else 1]:
        n=f'{w}{i:05d}';m.append(n)
        d=dict(age=h['age'+w],social_security_retirement=h['ss'+w],taxable_ira_distributions=h['trad' if w=='A' else 'tradB'],taxable_private_pension_income=h['pensionA'] if w=='A' else 0,
          long_term_capital_gains=h['gain'] if w=='A' else 0,qualified_dividend_income=h['qdiv'] if w=='A' else 0)
        P[n]={a:Y(b) for a,b in d.items()}
    g=f'g{i:05d}';T[g]={"members":m};H[g]={"members":m,"state_name":Y(h['st'].upper())}
s=Simulation(situation=dict(people=P,tax_units=T,marital_units=T,households=H,spm_units=T,families=T))
g=lambda v:np.array(s.calculate(v,2026)).tolist()
json.dump(dict(state=g('state_income_tax'),fed=g('income_tax')),open('pe.json','w'))
