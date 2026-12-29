# Tax-Calculator's rules for a tax year. Release 6.9.1 only projects the amounts of 2027 from its inflation forecast, so the published ones are put in.
# They were read on 2026-12-29 in Rev. Proc. 2026-35 (https://www.irs.gov/pub/irs-drop/rp-26-35.pdf, sections 3.01, .03, .05, .11, .15 and .28) and, for the
# wage base, IRS Publication 15 (2027). The state and local tax cap needs nothing: the statute's own 1% steps are in the program.
import os,taxcalc as tc
YEAR=int(os.environ.get('TAX_YEAR','2026'))
# order: single, joint, separate, head of household, surviving spouse
J=lambda single,joint,separate,head:[single,joint,separate,head,joint]
P2027=dict(SS_Earnings_c=192300,STD=J(16600,33200,16600,24925),STD_Aged=J(2100,1700,1700,2100),
  CG_brk1=J(51050,102100,51050,68350),CG_brk2=J(563200,633600,316800,598400),AMT_CG_brk1=J(51050,102100,51050,68350),AMT_CG_brk2=J(563200,633600,316800,598400),
  II_brk1=J(12800,25600,12800,18250),II_brk2=J(52025,104050,52025,69650),II_brk3=J(109125,218250,109125,109100),II_brk4=J(208325,416650,208325,208300),
  II_brk5=J(264550,529100,264550,264550),II_brk6=J(661375,793650,396825,661350),
  AMT_em=J(93000,144700,72350,93000),AMT_em_ps=J(515950,1031900,515950,515950),AMT_brk1=J(252500,252500,126250,252500),
  PT_qbid_taxinc_thd=[208300,416600,208325,208300,208300],PT_qbid_min_ded=415,PT_qbid_min_qbi=1030,CTC_c=2300,ACTC_c=1800)
def policy():
    p=tc.Policy()
    if YEAR==2027: p.implement_reform({k:{2027:v} for k,v in P2027.items()})
    elif YEAR!=2026: raise SystemExit(f'no published amounts here for {YEAR}')
    return p
