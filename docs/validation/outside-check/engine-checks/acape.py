import json,os,numpy as np
from policyengine_us import Simulation
YEAR=os.environ.get('TAX_YEAR','2026')
hh=json.load(open('aca.json'));Y=lambda x:{YEAR:x}
P={};T={};M={};H={}
for n,h in enumerate(hh):
    a=[f'A{n}']+([f'B{n}'] if h['cpl'] else []);k=[f'K{j}_{n}' for j in range(h['kids'])]
    P[a[0]]=dict(age=Y(h['ageA']),taxable_ira_distributions=Y(h['magi']))
    if h['cpl']:P[a[1]]=dict(age=Y(h['ageB']))
    for x in k:P[x]=dict(age=Y(8))
    g=f'g{n}';T[g]=dict(members=a+k,slcsp=Y(h['prem']));M[g]=dict(members=a);H[g]=dict(members=a+k,state_name=Y(h['st'].upper()))
    for x in k:M[x]=dict(members=[x])
G={k:{"members":v["members"]} for k,v in H.items()}
s=Simulation(situation=dict(people=P,tax_units=T,marital_units=M,households=H,spm_units=G,families=G))
o={}
for v in ['aca_ptc','aca_ptc_before_filing_gate','aca_magi','aca_magi_fraction','tax_unit_fpg','is_medicaid_eligible','is_basic_health_program_eligible','is_aca_ptc_eligible']:
    try:o[v]=np.array(s.calculate(v,int(YEAR),map_to='tax_unit')).astype(float).tolist()
    except Exception as e:print(v,repr(e)[:80])
# how many of the household's adults (not its children) are on Medicaid; people come in the order they were added: A, B, children
m=np.array(s.calculate('is_medicaid_eligible',int(YEAR))).astype(float).tolist();k=0;o['medicaid_adults']=[]
for h in hh:
    a=1+int(h['cpl']);o['medicaid_adults'].append(sum(m[k:k+a]));k+=a+h['kids']
assert k==len(m)
json.dump(o,open('acape.json','w'))
