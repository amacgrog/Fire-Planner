# Writes households.json: the eleven standard households every tool is given. Amounts in 2026 dollars; everyone is born in January,
# so an age holds for the whole year. All start on 1 January 2026.
import json
C=dict(ret=6.0,infl=2.5,div=1.5,partB=202.90*12,order='taxable, traditional, Roth')
def h(k,label,ages,end,spend,tax,basis,trad,roth,pia,claim,**x):
    return dict(k=k,label=label,ages=ages,end=end,spend=spend,taxable=tax,basisPct=basis,trad=trad,roth=roth,pia=pia,claim=claim,
      retire=x.pop('retire',ages),wages=x.pop('wages',[0]*len(ages)),deferral=x.pop('deferral',[0]*len(ages)),pension=x.pop('pension',0),pensionAge=x.pop('pensionAge',65),
      aca=x.pop('aca',0),mortgage=x.pop('mortgage',None),home=x.pop('home',0),deathA=x.pop('deathA',None),survivorPct=x.pop('survivorPct',100))
H=[
 h('single','Single, 65, modest savings',[65],[95],52000,400000,60,[600000],[100000],[2200],[67]),
 h('couple','Couple, 66 and 64',[66,64],[96,94],90000,500000,50,[500000,300000],[100000,50000],[2800,1600],[67,67]),
 h('early','Couple retiring at 52 and 50 on marketplace insurance',[52,50],[94,92],75000,1300000,60,[700000,300000],[150000,50000],[2200,1500],[67,67],aca=22000),
 h('trad','Single, 62, nearly all in traditional accounts',[62],[95],80000,150000,70,[1800000],[0],[3000],[70]),
 h('roth','Couple, 63, mostly Roth',[63,63],[95,95],70000,150000,80,[200000,100000],[500000,400000],[2400,1200],[67,67]),
 h('broker','Couple, 60, large brokerage account',[60,60],[95,95],160000,3500000,40,[400000,200000],[100000,0],[3200,2000],[70,67]),
 h('pension','Couple, 65 and 63, with an inflation-linked pension',[65,63],[95,93],85000,250000,70,[400000,150000],[50000,50000],[2000,1500],[67,67],pension=36000,pensionAge=65),
 h('stagger','Couple, 58 and 55, retiring at 60 and 60',[58,55],[95,92],85000,300000,70,[800000,300000],[50000,50000],[2700,2200],[67,67],retire=[60,60],wages=[110000,70000],deferral=[10000,5000]),
 h('home','Couple, 64 and 62, with a mortgage',[64,62],[94,92],75000,600000,60,[600000,250000],[100000,50000],[2600,1500],[67,67],mortgage=dict(bal=200000,rate=5.0,years=15),home=500000),
 h('survivor','Couple, 68 and 66; the first dies at 80',[68,66],[80,95],85000,400000,60,[700000,200000],[100000,50000],[3000,1200],[70,67],deathA=80,survivorPct=75),
 h('short','Single, 66, runs out of money',[66],[95],52000,100000,80,[250000],[50000],[1900],[67]),
]
json.dump(dict(common=C,households=H),open('households.json','w'),indent=1)
