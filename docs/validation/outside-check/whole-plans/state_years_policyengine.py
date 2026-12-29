import json,os,numpy as np
from policyengine_us import Simulation
YEAR=os.environ.get('TAX_YEAR','2026')
hh=json.load(open('hh.json'));Y=lambda x:{YEAR:x};P={};T={};H={}
for i,h in enumerate(hh):
    m=[]
    for w in 'AB'[:2 if h['joint'] else 1]:
        n=f'{w}{i:05d}';m.append(n);s=.5 if h['joint'] else 1
        d=dict(age=h['age'+w],social_security_retirement=h['ss'+w],taxable_ira_distributions=h['trad' if w=='A' else 'tradB'],taxable_private_pension_income=h['pensionA'] if w=='A' else 0,
          long_term_capital_gains=h['gain']*s,qualified_dividend_income=h['qdiv']*s) # a couple's half each, as the planner has them
        P[n]={a:Y(b) for a,b in d.items()}
    g=f'g{i:05d}';T[g]={"members":m};H[g]={"members":m,"state_name":Y(h['st'].upper())}
sim=Simulation(situation=dict(people=P,tax_units=T,marital_units=T,households=H,spm_units=T,families=T))
g=lambda v:np.array(sim.calculate(v,int(YEAR))).tolist()
json.dump(dict(state=g('state_income_tax'),fed=g('income_tax')),open('pe.json','w'))
