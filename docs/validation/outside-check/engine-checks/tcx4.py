# tc4.json (recomp4.mjs) against Tax-Calculator: the tax of years with an HSA, a home sale, a plan's first part-year, scaled tax rates and a filled bracket. Run where tc4.json is.
import json,os,sys
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import pandas as pd,taxcalc as tc
from taxcalc_year import YEAR,policy
T=json.load(open('tc4.json'))
def calc(rows,scale=1,gscale=1):
    d=pd.DataFrame([dict(RECID=i+1,MARS=2 if h['joint'] else 1,XTOT=2 if h['joint'] else 1,age_head=h['ageA'],age_spouse=h['ageB'] if h['joint'] else 0,
      e00200=h['wageA']+h['wageB'],e00200p=h['wageA'],e00200s=h['wageB'],e01500=h['trad'],e01700=h['trad'],e02400=h['ss'],p23250=h['gain'],elderly_dependents=0) for i,h in enumerate(rows)])
    p=policy();p.set_year(YEAR) # so that the rates read below are this year's
    if scale!=1 or gscale!=1:
        r={}
        for k in ['II_rt%d'%i for i in range(1,8)]+['AMT_rt1','AMT_rt2_addon']: r[k]={YEAR:float(getattr(p,k)[0] if getattr(p,k).ndim else getattr(p,k))*scale}
        for k in ['CG_rt1','CG_rt2','CG_rt3','AMT_CG_rt1','AMT_CG_rt2','AMT_CG_rt3']: r[k]={YEAR:float(getattr(p,k)[0] if getattr(p,k).ndim else getattr(p,k))*gscale}
        p.implement_reform(r)
    c=tc.Calculator(policy=p,records=tc.Records(data=d,start_year=YEAR,gfactors=None,weights=None));c.advance_to_year(YEAR);c.calc_all();return c
def say(n,d,tol=1):
    b=sorted(((abs(x),i) for x,i in d),reverse=True);print(n,'n=%d within $%g: %d worst %.2f'%(len(d),tol,sum(x<=tol for x,_ in b),b[0][0]),[(round(x,2),i) for x,i in b if x>tol][:4])
for kind in ('hsa','home','stub'):
    R=[h for h in T if h['kind']==kind];c=calc(R);it=c.array('iitax')
    # the worker's half of the payroll tax and the 0.9% on high pay
    fica=[sum(.062*min(w,192300 if YEAR==2027 else 184500)+.0145*w for w in ((h['wageA'],h['wageB']) if h['joint'] else (h['wageA'],))) for h in R];amc=c.array('ptax_amc')
    say(kind,[(h['planner']-it[i]-fica[i]-(amc[i] if kind!='home' else 0),i) for i,h in enumerate(R)])
by={}
for h in (x for x in T if x['kind']=='rate'): by.setdefault((h['scale'],h['gscale']),[]).append(h)
d=[]
for (s,g),R in by.items():
    it=calc(R,s,g).array('iitax');d+=[(h['planner']-it[i],(round(s,2),round(g,2),h['trad'],h['gain'],h['joint'])) for i,h in enumerate(R)]
say('scaled rates',d)
R=[h for h in T if h['kind']=='fill'];c=calc(R);agi=c.array('c00100');it=c.array('iitax')
say('fill: tax of the year',[(h['planner']-it[i],i) for i,h in enumerate(R) if h['law']])
u=[(h['top']+h['std']-agi[i],h) for i,h in enumerate(R)];z=[x for x in u if x[1]['conv']>0]
# the first income of each Medicare surcharge: CMS, 2027 fact sheet; 2026 from MLN Matters MM14279 (single, couple)
M={2027:[(112000,141000,177000,212000,500000),(224000,282000,354000,424000,750000)],2026:[(109000,137000,171000,205000,500000),(218000,274000,342000,410000,750000)]}[YEAR]
top=line=empty=0;odd=[]
for (x,h),a in zip(u,agi):
    if h['conv']<=0: continue
    if abs(x)<=1: top+=1
    elif x>1 and h['near65'] and min(abs(m-1-a) for m in M[h['joint']])<=1.01: line+=1
    elif h['left']<1: empty+=1
    else: odd.append((round(x),round(float(a)),h['ageA'],h['joint'],h['t'],h['y']))
print('years with a conversion',len(z),'| income at the top of the bracket',top,'| $1 under a Medicare line, from 63',line,'| traditional account emptied',empty,'| other',len(odd),odd[:6])
print('years without a conversion',len(u)-len(z))
