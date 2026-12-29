"""Independent whole-projection replica. Written from the Methodology card text + IRS figures of the year; no planner code used."""
import json,csv
import os;Y0=int(os.environ.get('TAX_YEAR','2026'))
o=json.load(open('proj.json'))
BR={'mfj':[(0,.10),(24800,.12),(100800,.22),(211400,.24),(403550,.32),(512450,.35),(768700,.37)],'single':[(0,.10),(12400,.12),(50400,.22),(105700,.24),(201775,.32),(256225,.35),(640600,.37)]}
STD={'mfj':32200,'single':16100};EX={'mfj':1650,'single':2050};G={'mfj':(98900,613700),'single':(49450,545500)}
SSB={'mfj':(32000,44000),'single':(25000,34000)};NI={'mfj':250000,'single':200000}
if Y0==2027: # Rev. Proc. 2026-35, read 2026-12-29
    BR={'mfj':[(0,.10),(25600,.12),(104050,.22),(218250,.24),(416650,.32),(529100,.35),(793650,.37)],'single':[(0,.10),(12800,.12),(52025,.22),(109125,.24),(208325,.32),(264550,.35),(661375,.37)]}
    STD={'mfj':33200,'single':16600};EX={'mfj':1700,'single':2100};G={'mfj':(102100,633600),'single':(51050,563200)}
ULT=dict(zip(range(72,101),[27.4,26.5,25.5,24.6,23.7,22.9,22.0,21.1,20.2,19.4,18.5,17.7,16.8,16.0,15.2,14.4,13.7,12.9,12.2,11.5,10.8,10.1,9.5,8.9,8.4,7.8,7.3,6.8,6.4]))
def tax(f,yr,ix,n65,ss,ordy,qd,gain):
    oth=ordy+qd+gain;a,b=SSB[f];p=oth+ss/2
    t=0 if p<=a else min(.5*(p-a),.5*ss) if p<=b else min(.85*ss,.85*(p-b)+min(.5*(b-a),.5*ss))
    agi=oth+t;d=(STD[f]+n65*EX[f])*ix
    if yr<=2028: d+=n65*max(0,6000-.06*max(0,agi-(150000 if f=='mfj' else 75000)))
    ti=max(0,agi-d);lt=min(ti,qd+gain);o_=ti-lt;x=0;B=BR[f]
    for i,(lo,r) in enumerate(B):
        hi=B[i+1][0]*ix if i+1<len(B) else 9e99
        x+=r*max(0,min(o_,hi)-lo*ix)
    g0,g1=G[f][0]*ix,G[f][1]*ix
    z=max(0,min(ti,g0)-o_);h=max(0,ti-max(o_,g1));x+=.15*(lt-z-h)+.20*h
    return x+.038*max(0,min(ordy_inv[0]+qd+gain,agi-NI[f]))
ordy_inv=[0]
def run(c):
    p=c['p'];sg=p['singlePerson'];f='single' if sg else 'mfj'
    r,inf,cr=.07,.025,.04;X=p['taxable'];bas=X*p['basisRatio']/100
    own=[p['tradIraA']]+([] if sg else [p['tradIraB']]);R=p['rothIraA']+(0 if sg else p['rothIraB']);C=p['cash']
    A=[p['ageA']]+([] if sg else [p['ageB']]);SM=[(p['ssMonthlyA'],p['ssStartAgeA'])]+([] if sg else [(p['ssMonthlyB'],p['ssStartAgeB'])]);out=[]
    for y in range(p['lifeExpectancyA']-A[0]+1):
        ix=(1+inf)**y;ages=[a+y for a in A];sp=p['spending']*ix
        ss=sum(m*12*ix for (m,s),a in zip(SM,ages) if a>=s)
        # RMD: 73 if born 1951-59, 75 if born 1960+
        rm=[b/ULT[a] if a>=(75 if Y0-A0>=1960 else 73) else 0 for b,a,A0 in zip(own,ages,A)];rmd=sum(rm)
        qd=X*.015*.9;od=X*.015*.1;intr=C*cr;ordy_inv[0]=od+intr
        cap=p['cashReserve']*ix
        n65=sum(a>=65 for a in ages)
        def solve(need):
            wx=min(need,X);need-=wx;wt=min(need,sum(own)-rmd);need-=wt;wr=min(need,R);return wx,wt,wr,need-wr
        gp=lambda wx: wx*max(0,1-basis_frac)
        # spec: dividends/interest are part of the account's return; reinvested dividends raise basis
        basis_frac=min(1,(bas)/X) if X>0 else 1
        lo,hi=0,sp*3+1e5
        for _ in range(80):
            t_=(lo+hi)/2;need=max(0,sp+t_-ss-rmd);wx,wt,wr,sh=solve(need)
            t2=tax(f,Y0+y,ix,n65,ss,rmd+wt+od+intr,qd,gp(wx))
            if t2>t_: lo=t_
            else: hi=t_
        T=hi;need=sp+T-ss-rmd;wx,wt,wr,sh=solve(max(0,need));sur=max(0,-need)
        out.append((ages[0],X,sum(own),R,C,T,wx,wt,wr,sur,rmd,sh))
        # growth, mid-year timing: withdrawals/deposits miss/earn half a year
        spent_rmd=rmd-min(sur,rmd)
        tot=sum(own);X_=X
        X=(X-wx)*(1+r)+wx*r/2+sur*1.0
        bas=bas-wx*basis_frac+sur+ (X_*.015)
        own=[max(0,(b-q-(wt*(b-q)/(tot-rmd) if tot>rmd else 0))*(1+r)+(q*(spent_rmd/rmd if rmd else 0)+(wt*(b-q)/(tot-rmd) if tot>rmd else 0))*r/2+(q*(1-spent_rmd/rmd)*r if rmd else 0)) for b,q in zip(own,rm)]
        R=(R-wr)*(1+r)+wr*r/2
        C=C*(1+cr)
        # cash above the (indexed) reserve goes to brokerage
        tgt=p['cashReserve']*ix
        if C>tgt: X+=C-tgt;bas+=C-tgt;C=tgt
        out[-1]+=(X,sum(own),R,C)
    return out
for k in('single65','couple62','lean70'):
    q=run(o[k]);print('==',k);w=0
    print('first age short of money: replica',next((a[0] for a in q if a[11]>1),None),'planner',o[k]['dep'])
    for a,b in zip(q,o[k]['rows']):
        x=a[-4:];mine=sum(x);fp=b['taxable']+b['traditional']+b['roth']+b['cash'];d=mine/fp-1 if fp>1000 else 0
        if b['age']%5==0 or b['age']<o[k]['p']['ageA']+3: print(b['age'],'total mine',round(mine),'FP',round(fp),f'{d*100:+.2f}%','| X',round(x[0]),round(b['taxable']),'T',round(x[1]),round(b['traditional']),'R',round(x[2]),round(b['roth']),'tax',round(a[5]),round(b['tax']))
