import json,pandas as pd,numpy as np,taxcalc as tc
from taxcalc_year import YEAR,policy
hh=json.load(open('hh.json'));r=[]
for i,h in enumerate(hh):
    wa,wb=h['wageA'],h['wageB']
    r.append(dict(RECID=i+1,MARS=2 if h['joint'] else 1,XTOT=2 if h['joint'] else 1,age_head=h['ageA'],age_spouse=h['ageB'],e00200=wa+wb,e00200p=wa,e00200s=wb,e01500=h['pensionA'],e01700=h['pensionA'],e01400=h['trad'],e02400=h['ssA']+h['ssB'],p23250=h['gain'],e00600=h['qdiv'],e00650=h['qdiv'],e00300=h['int'],elderly_dependents=0))
df=pd.DataFrame(r);rec=tc.Records(data=df,start_year=YEAR,gfactors=None,weights=None)
c=tc.Calculator(policy=policy(),records=rec);c.advance_to_year(YEAR);c.calc_all()
json.dump({'iitax':c.array('iitax').tolist(),'agi':c.array('c00100').tolist(),'ptax_amc':c.array('ptax_amc').tolist(),'c02500':c.array('c02500').tolist(),'std':c.array('standard').tolist()},open('tc.json','w'));print('tc ok')
