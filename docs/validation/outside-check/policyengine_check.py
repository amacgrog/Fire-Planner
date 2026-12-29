# Federal and state tax of hh.json (households.mjs) in PolicyEngine: policyengine_check.py fed|0|1 [one|nopremium]
# A couple's gains, dividends and interest are half each, as the planner has them. `one` puts them all on Partner A, as the runs before
# 2026-12-28 did, and writes pe_<part>_one.json. Wages, pensions, Social Security and withdrawals stay with their owner.
# `nopremium` (pe_<part>_nopremium.json) takes out the Medicare Part B premium PolicyEngine charges everyone from 65, for finding causes only.
import json,os,sys,numpy as np
from policyengine_us import Simulation
YEAR=os.environ.get('TAX_YEAR','2026')
part=sys.argv[1]; mode=(sys.argv[2:] or [''])[0]; one=mode=='one'; hh=json.load(open('hh.json'))
if part!='fed':
    k=int(part); hh=[h for i,h in enumerate(hh) if (i//24)%2==k]
P={};T={};H={};M={};S={};F={}
Y=lambda x:{YEAR:x}
for i,h in enumerate(hh):
    m=[]
    for w in 'AB'[:2 if h['joint'] else 1]:
        n=f'{w}{i:05d}';m.append(n)
        d=dict(age=h['age'+w],employment_income=h['wage'+w],social_security_retirement=h['ss'+w])
        s=(1 if w=='A' else 0) if one or not h['joint'] else .5
        d.update(long_term_capital_gains=h['gain']*s,qualified_dividend_income=h['qdiv']*s,taxable_interest_income=h['int']*s)
        if w=='A': d.update(taxable_private_pension_income=h['pensionA'],taxable_ira_distributions=h['trad'])
        if mode=='nopremium': d.update(medicare_part_b_enrolled=False)
        P[n]={a:Y(b) for a,b in d.items()}
    g=f'g{i:05d}'; T[g]={"members":m};S[g]={"members":m};F[g]={"members":m}
    if h['joint']: M[g]={"members":m}
    else: M[g]={"members":m}
    H[g]={"members":m,"state_name":Y('TX' if part=='fed' else h['st'].upper())}
s=Simulation(situation=dict(people=P,tax_units=T,marital_units=M,households=H,spm_units=S,families=F))
g=lambda v:np.array(s.calculate(v,int(YEAR))).tolist()
vs=["adjusted_gross_income","income_tax","tax_unit_taxable_social_security","net_investment_income_tax","taxable_income"]
if part!='fed': vs=["state_income_tax","adjusted_gross_income","income_tax"]
o={v:g(v) for v in vs}; o['ix']=[(h['st'],) for h in hh]
json.dump(o,open(f'pe_{part}{"_"+mode if mode else ""}.json','w'));print(part,'ok',len(hh))
