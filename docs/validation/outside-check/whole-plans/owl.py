# The same households in Owl (PyPI owlplanner 2026.11.19, GPL-3.0; not part of this repository). pip install it in an environment
# of its own, then: python -I owl.py <this folder> [STATE] [out.json]
# With a state its loop is slow: ONLY=single,couple picks households. DIV=0 leaves dividends out.
# Owl is an optimizer. It is held to our rules: spending fixed, taxable then traditional then Roth, no conversions but a household's own
# `conv` (that amount in each of those years of the first person, nothing in the others). `from` runs a household through the market years
# from that year on, all stocks. SET=conversions-markets.json or harder.json reads the households that use them.
import sys,json,os
from concurrent.futures import ProcessPoolExecutor
import numpy as np, pandas as pd
def run(a):
    h,C,state=a;state=h.get('state',state)
    # A plan that runs out has no solution at the stated spending: shorten it a year at a time and report the last age that works.
    k,o=solve(h,C,state);end=h['end'][-1]
    if o['rows'] or len(h['ages'])>1 and not h.get('deathA'): return k,o
    s=len(h['ages'])-1 # the survivor of a couple whose first partner dies
    while not o['rows'] and h['end'][s]>h['ages'][s]+3+s*(h['end'][0]-h['ages'][0]):
        h={**h,'end':h['end'][:s]+[h['end'][s]-1]};k,o=solve(h,C,state)
    o['lastAgeFunded']=h['end'][s];return k,o
def solve(h,C,state):
    import owlplanner as owl
    n=len(h['ages']);names=['Ann','Bob'][:n]
    p=owl.Plan(names,[f"{2026-x}-01-15" for x in h['ages']],h['end'],h['k'],verbose=False)
    p.setAccountBalances(taxable=[h['taxable']/n]*n,taxDeferred=h['trad'],taxFree=h['roth'],startDate='01-01',units='1')
    p.setCostBasis([h['taxable']*h['basisPct']/100/n]*n,units='1')
    p.setDividendRate(C['div']);p.setExpirationYearOBBBA(2100)
    if h.get('from'): p.setRates('historical',h['from'])
    else: p.setRates('user',values=[C['ret'],(h.get('bonds') or {}).get('ret',C['ret']),(h.get('bonds') or {}).get('ret',C['ret']),C['infl']])
    p.setInterpolationMethod('linear')
    b=h.get('bonds') or dict(pct=0,ret=C['ret']);mix=[100-b['pct'],0,b['pct'],0]
    p.setAllocationRatios('spouses',generic=[mix,mix])
    p.setSpendingProfile('flat',h['survivorPct'] if n==2 else 100)
    p.setSocialSecurity(h['pia'],h['claim'])
    p.setPension([h['pension']/12,0][:n],[h['pensionAge'],65][:n],indexed=[True]*n,survivor_fraction=[h.get('pensionSurvivorPct',100)/100]*n)
    if h['aca']: p.setACA(h['aca'],units='1')
    if state!='TX': p.setStateTax(state)
    from owlplanner import hfp_io
    tl,hl=hfp_io.build_hfp_dataframes(p)
    for i,nm in enumerate(names):
        for r in range(int(p.horizons[i])):
            if h['ages'][i]+r<h['retire'][i]:
                f=(1+C['infl']/100)**r
                tl[nm].at[5+r,'anticipated wages']=(h['wages'][i]-h['deferral'][i])*f; tl[nm].at[5+r,'401k ctrb']=h['deferral'][i]*f
    # Owl pays 11 checks in the year a benefit starts (paid a month in arrears); this planner and RetireGolden pay 12. The missing
    # check is handed to the household as untaxed cash, so the rest of the years can be compared.
    for i,nm in enumerate(names):
        z=p.zetaBar_in[i] if hasattr(p,'zetaBar_in') and np.any(p.zetaBar_in) else p.zeta_in[i]*np.cumprod([1]+[1+C['infl']/100]*(p.N_n-1))
        c=h['claim'][i]-h['ages'][i]
        if 0<=c<p.horizons[i]-1: tl[nm].at[5+c,'big-ticket items']=max(0,float(z[c+1]/(1+C['infl']/100)-z[c]))
    if h.get('conv'):
        c=h['conv']
        for i,nm in enumerate(names):
            for k in range(int(p.horizons[i])):
                # `split`: each partner converts the same share of their own account, as this planner does; after a death the survivor converts it all
                part=c['split'][i] if 'split' in c and all(k<x for x in p.horizons[:n]) else 1 if 'split' in c else i==0
                tl[nm].at[5+k,'Roth conv']=float(c['amount']*part if c['from']<=h['ages'][0]+k<=c['to'] else 0); tl[nm].at[5+k,'Roth conv fixed']=True
    p.setContributions(tl)
    pay=np.zeros(p.N_n)
    if h['mortgage']:
        m=h['mortgage'];hl['Debts']=pd.DataFrame([dict(active=True,name='home loan',type='mortgage',year=2026,term=m['years'],amount=m['bal'],rate=m['rate'],property='')])
        p.houseLists=hl;p.processDebtsAndFixedAssets();pay=p.debt_payments_n
    o=dict(**({} if h.get('conv') else dict(noRothConversions='Ann',maxRothConversion=0)),netSpending=h['spend'],units='1',withdrawalOrder='taxable_first',withMedicare='loop',previousMAGIs=[0,0],maxTime=60)
    p.solve('maxBequest',o)
    # Near the edge its loop can stop before the Medicare premium has settled (the premium comes out too low): not a solution.
    # Every year must charge at least the basic premium of the people on Medicare.
    alive=lambda k:sum(h['ages'][i]+k>=65 and k<p.horizons[i] for i in range(n))
    if p.caseStatus=='solved' and any(p.M_n[k]<0.999*C['partB']*p.gamma_n[k]*alive(k) for k in range(p.N_n)): p.caseStatus='premium not settled'
    if p.caseStatus!='solved': return h['k'],dict(status=p.caseStatus,msg=str(p.solverMessage),rows=[])
    N=p.N_n;s=lambda x,k:float(np.sum(x[...,k]))
    rows=[dict(year=int(p.year_n[k]),age=h['ages'][0]+k,tax=float(p.payroll_n[k]+p.T_n[k]+p.U_n[k]+p.J_n[k]+p.st_T_n[k]),health=float(p.M_n[k]+p.ACA_n[k]),
        ss=s(p.zetaBar_in,k),pension=s(p.piBar_in,k),wages=s(p.omega_in,k),rmd=s(p.rmd_in,k),wTrad=s(p.w_ijn[:,1],k),wTax=s(p.w_ijn[:,0],k),wRoth=s(p.w_ijn[:,2],k),housing=float(pay[k]),spend=float(p.g_n[k]),deposit=s(p.d_in,k),
        taxable=s(p.b_ijn[:,0],k+1),trad=s(p.b_ijn[:,1],k+1),roth=s(p.b_ijn[:,2],k+1),cash=0,total=s(p.b_ijn[:,:3],k+1),magi=float(p.MAGI_n[k]),conv=s(p.x_in,k),state=float(p.st_T_n[k])) for k in range(N)]
    # residual: how far its loop was from settling, dollars over the whole plan (Social Security, premiums, credit, gains ...)
    return h['k'],dict(status=p.caseStatus,conv=p.convergenceType,residual={k:round(v['abs_sum']) for k,v in (p.fixedPointResidual or {}).items()},rows=rows)
if __name__=='__main__':
    d=json.load(open(os.path.join(sys.argv[1],os.environ.get('SET','households.json'))))
    if os.environ.get('DIV'): d['common']['div']=float(os.environ['DIV'])
    st=sys.argv[2] if len(sys.argv)>2 else 'TX'
    if os.environ.get('ONLY'): d['households']=[h for h in d['households'] if h['k'] in os.environ['ONLY'].split(',')]
    with ProcessPoolExecutor(3) as ex: out=dict(ex.map(run,[(h,d['common'],st) for h in d['households']]))
    json.dump(out,open(sys.argv[3] if len(sys.argv)>3 else 'owl.json','w'))
    for k,o in out.items(): print(k.ljust(9),o['status'],o.get('msg',''),len(o['rows']),*( [round(o['rows'][-1]['total']),round(o['rows'][0]['tax']),round(o['rows'][0]['health'])] if o['rows'] else []))
