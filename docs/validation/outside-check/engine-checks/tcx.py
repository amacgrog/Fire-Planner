import json,pandas as pd,numpy as np,taxcalc as tc,sys,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from taxcalc_year import YEAR,policy
from returns import returns
hh=json.load(open('hh.json'));rs=returns(hh);r=[]
MARS=dict(mfj=2,single=1,hoh=4,qss=5)
for n,(i,st,ps,trad,gain,qd,it,kids,pt,mo,med) in enumerate(rs):
    a=ps[0];b=ps[1] if len(ps)>1 else (0,0,0,0,0)
    r.append(dict(RECID=n+1,MARS=MARS[st],XTOT=len(ps)+len(kids),age_head=a[0],age_spouse=b[0],e00200=a[1]+b[1],e00200p=a[1],e00200s=b[1],e00900=a[4]+b[4],e00900p=a[4],e00900s=b[4],
     e01500=a[2]+b[2],e01700=a[2]+b[2],e01400=trad,e02400=a[3]+b[3],p23250=gain,e00600=qd,e00650=qd,e00300=it,e18500=pt,e19200=mo,e17500=med,
     n24=sum(k<17 for k in kids),nu18=sum(k<18 for k in kids),nu13=sum(k<13 for k in kids),nu06=sum(k<6 for k in kids),EIC=min(3,len(kids)),
     PT_SSTB_income=1,exact=1,credit_claim_urn=0.0,e26270=0))
df=pd.DataFrame(r);rec=tc.Records(data=df,start_year=YEAR,gfactors=None,weights=None)
c=tc.Calculator(policy=policy(),records=rec);c.advance_to_year(YEAR);c.calc_all()
o={v:c.array(v).tolist() for v in ['iitax','c00100','ptax_amc','c02500','standard','eitc','c09600','setax','qbided','c04470','niit','c04800','c05800','c07100','c11070','ctc_total','othertaxes','refund','c07240','c07200','senior_deduction','c05200','taxbc']}
json.dump(o,open('tc.json','w'));print('tc ok',len(r))
