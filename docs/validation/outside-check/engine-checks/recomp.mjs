import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import {rng} from './gen.mjs';
const Y0=+(process.env.TAX_YEAR||2026); // the plan's first year; birth years follow from it
ensureUsConditions();const E=await loadEngine({ taxYear: Y0 });
const {runProjection}=await E.src('us/core/projection/run-projection.js'),{standardYearSource}=await E.src('shared/core/projection/year-sources.js'),{STANDARD_MODE}=await E.src('us/core/projection/year-modes.js');
const B={stateTax:'tx',tenure:'rent',rent:0,bondYears:0,cliffGuardEnabled:false,medicareYearly:0,healthcare:0,healthPremiumA:0,healthPremiumB:0,singlePerson:true,ageA:60,ageB:60,retireAgeA:60,retireAgeB:60,lifeExpectancyA:95,lifeExpectancyB:95,incomeA:0,incomeB:0,spending:0,taxable:0,tradIraA:0,tradIraB:0,trad401kA:0,trad401kB:0,rothIraA:0,rothIraB:0,roth401kA:0,roth401kB:0,cash:0,cashReserve:0,ssMonthlyA:0,ssMonthlyB:0,pensionCoverage:'none',inflation:0,returnRate:0,bondReturn:0,hysaRate:0,dividendYield:0,incomeGrowth:0,withdrawalTiming:'end',rothConvEnabled:false,survivorEnabled:false,acaEnabled:false,ltcEnabled:false,medicalInflation:0,tradIraBasisPctA:0,tradIraBasisPctB:0,basisRatio:100,ruleOf55A:false,ruleOf55B:false,rothIraBasisA:0,rothIraBasisB:0};
const run=(p)=>{const i=E.inputsOf({...B,...p}),ctx=E.ctxOf(i),trace=[];const s=runProjection(ctx,{mode:STANDARD_MODE,source:standardYearSource(i),retireAgeA:i.retireAgeA,retireAgeB:i.retireAgeB,trace});s.i=i;s.trace=trace;return s};
const S={};let sec='';const ck=(n,got,exp,tol=.02)=>{const k=sec;S[k]??={n:0,bad:0,ex:[]};S[k].n++;if(!(Math.abs(got-exp)<=tol+1e-9*Math.abs(exp))){S[k].bad++;if(S[k].ex.length<4)S[k].ex.push(`${n}: planner ${got} expected ${exp}`)}};
const R=rng(4242),I=(a,b)=>a+Math.floor(R()*(b-a+1)),C=a=>a[I(0,a.length-1)];
const pmt=(p,r,n)=>r?p*r/(1-Math.pow(1+r,-n)):p/n;
// month-by-month fixed loan. returns per-year {paid,bal}
const am=(bal,p0,apr,yrs,extra,startM,years)=>{const r=apr/1200,n=yrs*12,P=pmt(p0,r,n);let k=0,o=[];for(let y=0;y<years;y++){let paid=0;for(let m=0;m<12;m++){if(y*12+m<startM||bal<=1e-9||k>=n)continue;const it=bal*r;let pr=Math.min(bal,P-it+extra);if(P<it)pr=Math.min(bal,extra);bal-=pr;paid+=pr+it;k++}o.push({paid,bal:(y+1)*12<=startM?0:bal})}return o};
sec='mortgage + own-home costs';
for(let t=0;t<150;t++){const p=I(50,700)*1000,yrs=C([10,15,20,30]),apr=I(0,90)/10,ex=C([0,0,150,900]),b=Math.round(p*(.2+.8*R())),m=C([0,0,2,7,12]),hv=I(100,900)*1000,hg=I(0,60)/10,inf=I(0,50)/10,pt=I(0,15)*1000,pg=I(0,40)/10,hi=3000,hig=I(0,60)/10,mt=I(0,9)*1000;
 const s=run({tenure:'own',homeValue:hv,homeGrowth:hg,mortgagePrincipal:p,mortgage:b,mortgageRate:apr,mortgageYears:yrs,extraPrincipal:ex,maintenance:mt,propertyTax:pt,propertyTaxGrowth:pg,homeInsurance:hi,homeInsuranceGrowth:hig,inflation:inf,rothIraA:9e6,...(m?{planStartMonth:m}:{})});
 const o=am(b,p,apr,yrs,ex,m?m-1:0,36),sh=m?(13-m)/12:1;let h=hv;s.rows.forEach((r,y)=>{const g=y===0?sh:1;h*=Math.pow(1+hg/100,g);
  ck('housing y'+y,r.housing,o[y].paid+g*(mt*(1+inf/100)**y+pt*(1+pg/100)**y+hi*(1+hig/100)**y));if(r.homeWithdrawn===0)ck('equity y'+y,r.homeEquity,Math.max(0,h-o[y].bal),.05)})}
sec='loans fixed (incl. future, stub)';
for(let t=0;t<200;t++){const p=I(5,200)*1000,yrs=C([3,5,10,15]),apr=I(0,120)/10,ex=C([0,0,100]),b=Math.round(p*(.2+.8*R())),m=C([0,0,4,9]),fut=R()<.4?I(1,15):0,sm=fut?C([0,3,11]):0,inf=I(0,50)/10;
 const s=run({inflation:inf,rothIraA:9e6,loans:[{principal:p,balance:b,rate:apr,term:yrs,extra:ex,...(fut?{startAge:60+fut}:{}),...(sm?{startMonth:sm}:{})}],...(m?{planStartMonth:m}:{})});
 const amt=fut?p*(1+inf/100)**fut:b,o=am(amt,fut?amt:p,apr,yrs,ex,fut?fut*12+(sm?sm-1:0):(m?m-1:0),36);
 s.rows.forEach((r,y)=>{ck('pay y'+y,r.loanPayment,o[y].paid);ck('bal y'+y,r.loanBalance,y<fut?0:o[y].bal);if(fut)ck('cash',r.loanCash,y===fut?amt:0)})}
sec='revolving debt';
for(let t=0;t<200;t++){const b=I(1,60)*1000,apr=I(0,30),mp=I(1,5),fl=I(0,60),fx=C([0,200,700]);const s=run({rothIraA:9e6,loans:[{type:'revolving',balance:b,rate:apr,minPct:mp,minFloor:fl,payment:fx}]});let x=b;s.rows.forEach((r,y)=>{let paid=0;for(let m=0;m<12;m++){if(x<=0)continue;const o=x*(1+apr/1200),q=Math.min(o,Math.max(fx,o*mp/100,fl));x=o-q;paid+=q}ck('pay',r.loanPayment,paid);ck('bal',r.loanBalance,x)})}
sec='rent then buy';
for(let t=0;t<150;t++){const by=I(1,12),bm=C([0,0,4,10]),basis=C(['market','budget']),price=I(150,900)*1000,hg=I(0,60)/10,inf=I(0,50)/10,dn=I(5,50),cl=I(0,5),term=C([15,30]),ex=C([0,300]),rate=I(0,80)/10,rent=I(5,40)*100,rg=I(0,50)/10,mt=3000,pt=5000,cash=R()<.3;
 const s=run({tenure:'rentThenBuy',buyAge:60+by,buyPriceBasis:basis,homeValue:price,buyPrice:price,homeGrowth:hg,inflation:inf,buyDownPct:dn,buyClosingPct:cl,buyTerm:term,buyExtraPrincipal:ex,buyRate:rate,mortgageRate:rate,buyCash:cash,rent,rentGrowth:rg,maintenance:mt,propertyTax:pt,propertyTaxGrowth:0,homeInsurance:0,rothIraA:9e6,...(bm?{buyMonth:bm}:{})});
 if(t===0)S._i=Object.keys(s.i).filter(k=>/buy/i.test(k)&&!/bond/.test(k)).map(k=>k+'='+s.i[k]).join(' ');
 const pr=price*(1+(basis==='market'?hg:inf)/100)**by,loan=cash?0:pr*(1-dn/100),up=pr-loan+pr*cl/100,o=am(loan,loan,rate,term,ex,by*12+(bm?bm-1:0),36),w=bm?(13-bm)/12:1;
 s.rows.forEach((r,y)=>{const rt=rent*12*(1+rg/100)**y,own=mt*(1+inf/100)**y+pt;ck(`housing y-by=${y-by} ${basis} cash${cash} bm${bm}`,r.housing,y<by?rt:y===by?rt*(1-w)+up+own*w+o[y].paid:own+o[y].paid);if(y>=by&&!bm&&!r.homeWithdrawn)ck(`eq y-by=${y-by} ${basis}`,r.homeEquity,pr*(1+hg/100)**(y-by+1)-o[y].bal,.1)})}
sec='RMD amount (2 partners, own ages)';
const U={72:27.4,73:26.5,74:25.5,75:24.6,76:23.7,77:22.9,78:22,79:21.1,80:20.2,81:19.4,82:18.5,83:17.7,84:16.8,85:16,86:15.2,87:14.4,88:13.7,89:12.9,90:12.2,91:11.5,92:10.8,93:10.1,94:9.5,95:8.9,96:8.4,97:7.8,98:7.3,99:6.8,100:6.4,101:6,102:5.6,103:5.2,104:4.9,105:4.6,106:4.3,107:4.1,108:3.9,109:3.7,110:3.5};
for(let a=60;a<=80;a++)for(const lim of [100,110]){const s=run({singlePerson:false,ageA:a,ageB:a-4,retireAgeA:a,retireAgeB:a-4,lifeExpectancyA:lim,lifeExpectancyB:lim-4,tradIraA:1e6,tradIraB:4e5,returnRate:4,filingStatus:'mfj'});let A=1e6,Bb=4e5;const st=x=>Y0-x>=1960?75:73;
 sec=lim===100?'RMD amount to age 100':'RMD amount ages 101-110';
 s.rows.forEach((r,y)=>{const x=a+y,z=a-4+y,ra=x>=st(a)?A/U[x]:0,rb=z>=st(a-4)?Bb/U[z]:0;if(lim===100||x>100)ck(`start ${a} age ${x}`,r.rmd,ra+rb,.05);A=A*1.04-ra;Bb=Bb*1.04-rb; if(lim===110&&x>=100){/* re-seed from trace to isolate the divisor */const d=s.trace[y].trad;A=d[0]+d[1];Bb=d[2]+d[3]}})}
sec='withdrawal timing';
for(const [tm,f] of [['end',0],['mid',.5],['start',1]])for(const rr of [-10,0,5,9])for(const acct of ['taxable','rothIraA']){const s=run({withdrawalTiming:tm,returnRate:rr,[acct]:3e6,spending:60000,inflation:2});let W=3e6;s.rows.forEach((r,y)=>{const n=60000*1.02**y+r.tax;W=W*(1+rr/100)-n*(1+f*rr/100);if(W>1e5)ck(`${tm} ${rr} ${acct} y${y}`,r.investable,W,.5)})}
sec='brokerage basis and dividends';
for(let t=0;t<100;t++){const g=I(0,9),dy=I(0,Math.min(40,g*10))/10,bs=I(10,100),q=I(0,100),w=I(20,90)*1000;const s=run({taxable:3e6,basisRatio:bs,dividendYield:dy,qualifiedDivPct:q,returnRate:g,spending:w,inflation:2});let V=3e6,b=3e6*bs/100;s.rows.forEach((r,y)=>{const div=V*dy/100;const V1=V*(1+g/100),b1=b+div;const need=r.expenses+r.tax;if(V1<need*1.2)V=NaN;if(!(V>0))return;const fr=Math.max(0,1-b1/V1);ck('magi y'+y,r.magiProxy,div+need*fr,1);V=V1-need;b=b1*(1-need/V1);ck('V',r.taxable,V,1);ck('basis',s.trace[y].taxableBasis,b,1)})}
sec='SS claim factor (own, at FRA amount)';
const fraM=by=>by>=1960?804:by>=1955?792+2*(by-1954):by>=1943?792:780+2*(by-1937);
for(let a=50;a<=62;a++)for(let c=62;c<=70;c++){const s=run({ageA:a,retireAgeA:a,lifeExpectancyA:80,rothIraA:5e6,ssMonthlyA:2000,ssBenefitBasisA:'pia',ssStartAgeA:c,inflation:2,ssBenefitCutPct:C([0,20]),ssBenefitCutStartYear:2034});const d=fraM(Y0-a)-12*c,f=d>0?1-Math.min(d,36)*5/900-Math.max(0,d-36)*5/1200:1-d*2/300;s.rows.forEach((r,y)=>{const cut=s.i.ssBenefitCutPct&&Y0+y>=2034?.8:1;ck(`a${a} c${c}`,r.ss,a+y>=c?24000*f*1.02**y*cut:0)})}
sec='SS spousal (statute offset incl. DRC)';
for(let t=0;t<300;t++){const a=I(50,62),b=a+I(-6,6),ca=Math.max(a,I(62,70)),cb=Math.max(b,I(62,70)),pa=I(10,40)*100,pb=I(0,12)*100;const s=run({singlePerson:false,filingStatus:'mfj',ageA:a,ageB:b,retireAgeA:a,retireAgeB:b,lifeExpectancyA:85,lifeExpectancyB:85,rothIraA:5e6,ssMonthlyA:pa,ssMonthlyB:pb,ssBenefitBasisA:'pia',ssBenefitBasisB:'pia',ssStartAgeA:ca,ssStartAgeB:cb});
 const of=(x,c)=>{const d=fraM(Y0-x)-12*c;return d>0?1-Math.min(d,36)*5/900-Math.max(0,d-36)*5/1200:1-d*2/300};const sf=(x,c)=>{const d=fraM(Y0-x)-12*c;return d>0?1-Math.min(d,36)*25/3600-Math.max(0,d-36)*5/1200:1};
 const one=(x,c,P,x2,c2,P2,y)=>{const own=x+y>=c?P*of(x,c):0;const st=Math.max(c,x+(c2-x2));let e=0;if(x+y>=st){const drc=P*Math.max(0,of(x,c)-1);e=Math.max(0,Math.max(0,.5*P2-P)*sf(x,st)-(drc))}return 12*(own+e)};
 s.rows.forEach((r,y)=>{const D=(of(a,ca)>1&&pa>0&&.5*pb>pa)||(of(b,cb)>1&&pb>0&&.5*pa>pb);sec=D?'SS spousal, own claim after FRA (statute)':'SS spousal, no delayed credit in play';ck(`ages ${a}/${b} claim ${ca}/${cb} pia ${pa}/${pb}`,r.ss,one(a,ca,pa,b,cb,pb,y)+one(b,cb,pb,a,ca,pa,y),.1)})}
sec='pension, LTC, medical inflation';
for(let t=0;t<60;t++){const pa=I(5,40)*1000,sa=I(60,70),mi=I(0,30)/10,inf=I(0,40)/10,la=I(75,85),h=I(5,20)*1000,ps=C([true,false]);const s=run({rothIraA:9e6,pensionCoverage:'a',pensionYearlyA:pa,pensionStartAgeA:sa,medicalInflation:mi,inflation:inf,ltcEnabled:true,ltcYearlyA:50000,ltcAgeA:la,healthcare:h,medicareYearly:6000});if(t===0)S._p=Object.keys(s.i).filter(k=>/pension|cola|medical/i.test(k)).map(k=>k+'='+s.i[k]).join(' ');
 s.rows.forEach((r,y)=>{const g=((1+inf/100)*(1+mi/100))**y,g2=(1+(inf+mi)/100)**y;const x=60+y;ck(`ltc y${y}`,r.ltc,x>=la?50000*g:0,1);ck('pension nominal? y'+y,r.pension,x>=sa?pa*(1+inf/100)**y:0,.1);if(x<65)ck('pre65',r.healthcare,h*g,1);else ck('medicare y'+y,r.healthcare,6000*g,1)})}
for(const [k,v] of Object.entries(S))console.log(k,typeof v==='string'?v:`n=${v.n} bad=${v.bad} `+v.ex.join(' | '));
