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
sec='conversion ladder seasoning (5 tax years), FIFO, 10%';
for(let t=0;t<60;t++){const sp=I(30,60)*1000,amt0=I(200,900)*1000,rr=I(0,6),tx=I(1,5)*1e5,a=I(40,52);const s=run({ageA:a,retireAgeA:a,lifeExpectancyA:a+14,tradIraA:amt0,taxable:tx,spending:sp,returnRate:rr,rothConvEnabled:true,rothConvStartAge:a,rothConvEndAge:a+12,rothConvBracket:12});
 let b=0,conv=[],V=0;s.rows.forEach((r,y)=>{const x=a+y;if(x>=59||!isFinite(V))return;V*=1+rr/100;while(conv.length&&conv[0].y+5<=y)b+=conv.shift().v;if(r.conversionAmount>0){conv.push({y,v:r.conversionAmount});V+=r.conversionAmount}
  let w=r.rothWithdrawn;V-=w;let pen=0;let q=Math.min(w,b);b-=q;w-=q;while(w>1e-6&&conv.length){const c=conv[0],k=Math.min(c.v,w);c.v-=k;w-=k;pen+=k;if(c.v<1e-6)conv.shift()}pen+=w;
  const tr=r.traditionalWithdrawn;if(Math.abs(V-r.roth)>1)V=NaN;else ck(`a${a} y${y}`,r.earlyPenalty,.1*(pen+tr),1)})}
sec='stub year 0 shares';
for(let t=0;t<100;t++){const m=I(2,12),sh=(13-m)/12,inc=I(50,200)*1000,ret=R()<.5;const s=run({planStartMonth:m,ageA:50,retireAgeA:ret?50:60,incomeA:inc,k401PctA:0,iraPctA:0,catchupPctA:0,matchA:0,profitSharingPctA:0,spending:60000,rent:1000,tenure:'rent',cash:5e4,cashReserve:5e4,hysaRate:4,returnRate:7,taxable:2e6,withdrawalTiming:'end',healthcare:12000,inflation:3});const r=s.rows[0];ck('spend',r.baseSpend,60000*sh);ck('rent',r.housing,12000*sh);ck('wages',r.wages,ret?0:inc*sh);ck('hc',r.healthcare,ret?12000*sh:0);const q=s.rows[1];ck('y1 spend',q.baseSpend,61800);ck('y1 wages',q.wages,ret?0:inc)}
sec='smooth/tax order conservation of need (txW+trW+roth covers need)';
for(const [k,v] of Object.entries(S))console.log(k,`n=${v.n} bad=${v.bad} `+v.ex.join(' | '));
