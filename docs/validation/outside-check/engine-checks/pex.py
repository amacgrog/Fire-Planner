import json,os,numpy as np
from returns import returns
from policyengine_us import Simulation
YEAR=os.environ.get('TAX_YEAR','2026')
hh=json.load(open('hh.json'));rs=returns(hh)
P={};T={};H={};M={};Y=lambda x:{YEAR:x}
FS=dict(mfj='JOINT',single='SINGLE',hoh='HEAD_OF_HOUSEHOLD',qss='SURVIVING_SPOUSE')
for n,(i,st,ps,trad,gain,qd,it,kids,pt,mo,med) in enumerate(rs):
    m=[];adults=[]
    for j,a in enumerate(ps):
        k=f'{"AB"[j]}{n:05d}';m.append(k);adults.append(k)
        d=dict(age=a[0],employment_income=a[1],taxable_private_pension_income=a[2],social_security_retirement=a[3],sstb_self_employment_income=a[4])
        if j==0:d.update(taxable_ira_distributions=trad,long_term_capital_gains=gain,qualified_dividend_income=qd,taxable_interest_income=it,real_estate_taxes=pt,deductible_mortgage_interest=mo)
        P[k]={a:Y(b) for a,b in d.items()}
    for j,a in enumerate(kids):
        k=f'K{j}{n:05d}';m.append(k);P[k]={"age":Y(a),"is_full_time_student":Y(a==18)}
    g=f'g{n:05d}';T[g]={"members":m,"filing_status":Y(FS[st]),"itemized_medical_expenses":Y(med),"state_and_local_sales_or_income_tax":Y(0)}
    M[g]={"members":adults}
    for kk in m[len(adults):]:M[kk]={"members":[kk]}
    H[g]={"members":m,"state_name":Y('TX')}
G={k:{"members":v["members"]} for k,v in H.items()}
s=Simulation(situation=dict(people=P,tax_units=T,marital_units=M,households=H,spm_units=G,families=G))
tu=lambda v:np.array(s.calculate(v,int(YEAR),map_to='tax_unit')).tolist()
o={}
for v in ["income_tax","adjusted_gross_income","eitc","alternative_minimum_tax","net_investment_income_tax","taxable_income","tax_unit_taxable_social_security","self_employment_tax","additional_medicare_tax","taxable_income_deductions","itemized_taxable_income_deductions_reduction","qualified_business_income_deduction","ctc","refundable_ctc","non_refundable_ctc","salt_deduction","additional_senior_deduction","savers_credit","income_tax_before_credits","premium_tax_credit","elderly_disabled_credit","recovery_rebate_credit"]:
    try:o[v]=tu(v)
    except Exception as e:print(v,repr(e)[:100])
json.dump(o,open('pe.json','w'));print('pe ok',len(rs))
