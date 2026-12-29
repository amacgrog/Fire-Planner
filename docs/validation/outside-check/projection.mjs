import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
const base={stateTax:'tx',tenure:'rent',rent:0,bondYears:0,cliffGuardEnabled:false,medicareYearly:0,healthcare:0,healthPremiumA:0,healthPremiumB:0};
const C={
 single65:{singlePerson:true,ageA:65,retireAgeA:65,lifeExpectancyA:95,spending:60000,taxable:300000,basisRatio:60,trad401kA:0,tradIraA:700000,rothIraA:100000,rothIraBasisA:100000,cash:30000,cashReserve:30000,ssMonthlyA:2000,ssStartAgeA:67},
 couple62:{singlePerson:false,ageA:62,ageB:62,retireAgeA:62,retireAgeB:62,lifeExpectancyA:95,lifeExpectancyB:95,spending:95000,taxable:500000,basisRatio:50,trad401kA:0,trad401kB:0,tradIraA:900000,tradIraB:600000,rothIraA:100000,rothIraB:50000,rothIraBasisA:100000,rothIraBasisB:50000,cash:40000,cashReserve:40000,ssMonthlyA:2600,ssStartAgeA:67,ssMonthlyB:1800,ssStartAgeB:67},
 lean70:{singlePerson:true,ageA:70,retireAgeA:70,lifeExpectancyA:95,spending:52000,taxable:100000,basisRatio:80,trad401kA:0,tradIraA:250000,rothIraA:50000,rothIraBasisA:50000,cash:20000,cashReserve:20000,ssMonthlyA:2200,ssStartAgeA:70},
};
const o={};
for(const[k,p]of Object.entries(C)){const i=E.inputsOf({...base,...p});const r=E.run(E.ctxOf(i));o[k]={p:{...i,...p},rows:r.rows.map(x=>({age:x.age,taxable:x.taxable,traditional:x.traditional,roth:x.roth,cash:x.cash,tax:x.tax,ss:x.ss,rmd:x.rmd,exp:x.expenses,wT:x.traditionalWithdrawn,wX:x.taxableWithdrawn,wR:x.rothWithdrawn,re:x.reinvested})),dep:r.depletedAge}}
// 4% rule: all-Roth, no tax, 30 years, historical
const h={singlePerson:true,ageA:66,retireAgeA:66,lifeExpectancyA:95,taxable:0,trad401kA:0,tradIraA:0,rothIraA:1000000,rothIraBasisA:1000000,cash:0,cashReserve:0,ssMonthlyA:0,withdrawalTiming:'start'};
for(const sp of [30000,35000,40000,45000,50000,60000])for(const [yr,n] of [['start','start'],['end','end']]){const i=E.inputsOf({...base,...h,spending:sp,withdrawalTiming:n});const c=E.historical(E.ctxOf(i));if(sp===30000&&n==='start')console.log(Object.keys(c),c.length??'',JSON.stringify(c).slice(0,600));o['hist_'+sp+'_'+n]=(c.cycles||c).map?.(z=>({s:z.startYear??z.start,ok:z.success??z.depletedAge,rows:(z.rows||[]).length,end:(z.rows||[]).at?.(-1)?.total}))}
fs.writeFileSync('proj.json',JSON.stringify(o));
for(const k of Object.keys(C)){console.log(k,o[k].dep);for(const r of o[k].rows.filter((_,i)=>i%6==0||i<4))console.log(Object.entries(r).map(([a,b])=>a+':'+Math.round(b)).join(' '))}
