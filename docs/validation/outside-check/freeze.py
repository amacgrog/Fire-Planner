# Turns the outside programs' answers into the fixtures of tests/unit/us/outside-answers.test.js.
# python3 -I freeze.py <repo> <basic folder> [<wide folder> <aca folder> <plans folder>]   (with the first two only, tax-2026.json alone)
#   basic: hh.json, pe_fed.json, tc.json, cmp.json (households.mjs, policyengine_check.py, taxcalc_check.py, compare.py)
#   wide: hh.json, pe.json, tc.json (engine-checks/mk.mjs, pex.py, tcx.py)    aca: aca.json, acape.json    plans: owl_TX.json, owl_cm.json, owl_h.json (owl.py)
#   python3 -I freeze.py <repo> plans <plans folder>: plans-owl.json alone, from owl_TX.json, owl_cm.json, owl_h.json
# Only the made-up households and the outside answers go in, never a figure of this planner.
import json,sys,os,collections
repo,B,*rest=sys.argv[1:];out=repo+'/tests/fixtures/outside-answers/'
sys.path.insert(0,repo+'/docs/validation/outside-check/engine-checks')
from returns import returns
L=lambda d,f:json.load(open(os.path.join(d,f)))
def save(name,meta,cols,rows):
    with open(out+name,'w') as f:
        f.write('{"source": '+json.dumps(meta)+',\n"columns": '+json.dumps(cols)+',\n"rows": [\n'+',\n'.join(json.dumps(r,separators=(',',':')) for r in rows)+'\n]}\n')
c=lambda x:round(x,2)+0
def freeze_plans(P):
    ends,last={},{}   # last: the last age (of the survivor) a plan that runs out can still pay for
    for f,s in(('owl_TX.json','households.json'),('owl_cm.json','conversions-markets.json'),('owl_h.json','harder.json')):
        L_=L(P,f);L_={h['k']:L_[h['k']] for h in json.load(open(os.path.join(repo,'docs/validation/outside-check/whole-plans',s)))['households'] if h['k'] in L_};last.update({k:o['lastAgeFunded'] for k,o in L_.items() if 'lastAgeFunded' in o})
        ends[s]={k:round(o['rows'][-1]['total']) for k,o in L_.items() if o['rows'] and 'lastAgeFunded' not in o}
    json.dump({'source':"Owl 2026.11.19 (owl.py), Texas or the household's own state, end balance in dollars; the last age funded of a plan that runs out",'ends':ends,'lastAge':last},open(out+'plans-owl.json','w'),indent=1)
if B=='plans': freeze_plans(rest[0]); sys.exit()
PE,TC='PolicyEngine US 2.273.0','Tax-Calculator 6.9.1'
hh,tc=L(B,'cmp.json'),L(B,'tc.json')['iitax'];pe=L(B,'pe_fed.json')['income_tax']
K=['st','kind','joint','ageA','ageB','wageA','wageB','pensionA','trad','ssA','ssB','gain','qdiv','int']
save('tax-2026.json',f'{PE} and {TC}, tax year 2026',K+['federalPE','federalTC','statePE'],[[h[k] if not isinstance(h[k],bool) else int(h[k]) for k in K]+[c(pe[i]),c(tc[i]),c(h['pst'])] for i,h in enumerate(hh)])
if not rest: sys.exit()
W,A,P=rest
hh,t,p=L(W,'hh.json'),L(W,'tc.json'),L(W,'pe.json')
T=collections.Counter();Q=collections.Counter()
for n,r in enumerate(returns(hh)):
    T[r[0]]+=sum(t[k][n] for k in('iitax','ptax_amc','setax','eitc','c07240','c07200'))
    Q[r[0]]+=sum(p[k][n] for k in('income_tax','eitc','self_employment_tax','additional_medicare_tax','savers_credit','elderly_disabled_credit'))
K=['st','ageA','ageB','wageA','wageB','pensionA','pensionB','trad','ssA','ssB','gain','qdiv','int','ptax','mort','med','seA','seB','kids']
save('federal-wide-2026.json',f'{PE} and {TC}, tax year 2026: income, self-employment and Additional Medicare tax, before the credits the planner leaves out',K+['totalPE','totalTC'],[[h[k] for k in K]+[c(Q[i]),c(T[i])] for i,h in enumerate(hh)])
# the premium left to pay in the outside program: nothing when every adult is on Medicaid (children are not counted), else the premium less the credit
hh,p=L(A,'aca.json'),L(A,'acape.json');p=[0 if m>=1+h['cpl'] else max(0,h['prem']-x) for h,x,m in zip(hh,p['aca_ptc'],p['medicaid_adults'])];K=['st','cpl','kids','magi','prem']
save('aca-2026.json',f'{PE}, plan year 2026',K+['costPE'],[[int(h[k]) if isinstance(h[k],bool) else h[k] for k in K]+[c(p[i])] for i,h in enumerate(hh)])
freeze_plans(P)
