# PolicyEngine's 2027 state tax with every state amount it only projects held at its 2026 figure, so that what is left of a gap is a rule, not a
# forecast. python policyengine_held.py 0|1, in the folder with the 2027 hh.json; writes pe_<part>_held.json. An amount counts as projected when its
# source file has an uprating rule and no value dated 2027. It says nothing about what a state will publish.
import json,os,re,sys,numpy as np
import policyengine_us as pu
from policyengine_us import Simulation,CountryTaxBenefitSystem
from policyengine_core.reforms import Reform
part=int(sys.argv[1]);hh=json.load(open('hh.json'));states=list(dict.fromkeys(h['st'] for h in hh))[part::2];root=os.path.dirname(pu.__file__)+'/parameters/gov/states/'
OUT='ak fl nv nh sd tn tx wa wy md in'.split();states_=[s for s in states if s not in OUT]
files={}
def projected(name):
    p=name.split('.')[2:]
    for k in range(len(p),0,-1):
        f=root+'/'.join(re.sub(r'\[.*?\]','',x) for x in p[:k])+'.yaml'
        if os.path.exists(f):
            t=files.setdefault(f,open(f).read());return 'uprating' in t and '2027-' not in t
    return False
S=CountryTaxBenefitSystem().parameters.gov.states;held={}
for st in states_:
    for p in getattr(S,st).tax.income.get_descendants():
        if not hasattr(p,'values_list'):continue
        try:a,b=p('2026-06-01'),p('2027-06-01')
        except Exception:continue
        if isinstance(a,(int,float)) and not isinstance(a,bool) and a!=b and projected(p.name):held[p.name]={'2027-01-01.2027-12-31':a}
print(len(held),'amounts held')
hh=[h for h in hh if h['st'] in states];Y=lambda x:{'2027':x};P={};T={};H={}
for i,h in enumerate(hh):
    m=[]
    for w in 'AB' if h['joint'] else 'A':
        n=f'{w}{i}';m.append(n);s=.5 if h['joint'] else 1
        d=dict(age=h['age'+w],employment_income=h['wage'+w],social_security_retirement=h['ss'+w],long_term_capital_gains=h['gain']*s,qualified_dividend_income=h['qdiv']*s,taxable_interest_income=h['int']*s)
        if w=='A':d.update(taxable_private_pension_income=h['pensionA'],taxable_ira_distributions=h['trad'])
        P[n]={a:Y(float(b)) for a,b in d.items()}
    T[f'g{i}']={'members':m};H[f'g{i}']={'members':m,'state_name':Y(h['st'].upper())}
G={k:{'members':x['members']} for k,x in H.items()}
sit=lambda:dict(people=P,tax_units=T,marital_units=G,households=H,spm_units=G,families=G)
s=Simulation(situation=sit(),reform=Reform.from_dict(held,country_id='us'))
o={'state_income_tax':np.array(s.calculate('state_income_tax',2027)).tolist()}
json.dump(o,open(f'pe_{part}_held.json','w'));print('ok',len(hh))
