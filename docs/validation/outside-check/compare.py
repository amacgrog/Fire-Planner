import json,collections
hh=json.load(open('hh.json'));f=json.load(open('pe_fed.json'));t=json.load(open('tc.json'))
a=[json.load(open(f'pe_{k}.json')) for k in(0,1)]
idx=[0,0]
n=len(hh);pe=tcn=tri=0;big=[];ss=0
for i,h in enumerate(hh):
    d1=h['fp_fed']-f['income_tax'][i];d2=h['fp_fed']-t['iitax'][i];h['d1']=d1;h['d2']=d2
    ss+=abs(h['fp_ss']-f['tax_unit_taxable_social_security'][i])<2
    k=(i//24)%2;h['pst']=a[k]['state_income_tax'][idx[k]];idx[k]+=1
    h['fpst']=h['fp_state']
    h['ds']=h['fpst']-h['pst']
W=lambda k,x:sum(abs(h[k])<=x for h in hh)
print('FED n',n,'PE <=1',W('d1',1),'<=5',W('d1',5),'<=100',W('d1',100),'| TC <=1',W('d2',1),'<=5',W('d2',5),'<=100',W('d2',100),'| SS ok',ss)
print('either <=1',sum(min(abs(h['d1']),abs(h['d2']))<=1 for h in hh))
for h in sorted(hh,key=lambda h:-min(abs(h['d1']),abs(h['d2'])))[:6]: print({k:v for k,v in h.items() if k not in('fpst','fp_total','pst','ds')})
c=collections.Counter()
for h in hh:
    c[(round(h['d1']/50)*50,round(h['d2']/50)*50)]+=1
print(c.most_common(12))
# Maryland, Indiana (local tax) and the states without a tax on this income are left out of the state comparison
OUT='ak fl nv nh sd tn tx wa wy md in'.split();S=[abs(h['ds']) for h in hh if h['st'] not in OUT]
print('STATE all',len(S),'within $5, $100, $500:',*[sum(v<=x for v in S) for x in(5,100,500)])
print('STATE: st n within $5, within $100, median diff, max')
import statistics as s
R=[]
for st in dict.fromkeys(h['st'] for h in hh if h['st'] not in OUT):
    x=[h for h in hh if h['st']==st];d=[h['ds'] for h in x]
    R.append((sum(abs(v)<=5 for v in d),st,sum(abs(v)<=100 for v in d),round(s.median(d)),round(max(d,key=abs))))
for r in sorted(R,reverse=True):print(r[1],r[0],r[2],r[3],r[4],end=' | ')
json.dump(hh,open('cmp.json','w'))
