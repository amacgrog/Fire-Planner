import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
const base={stateTax:'tx',tenure:'rent',rent:0,singlePerson:true,ageA:66,retireAgeA:66,lifeExpectancyA:95,taxable:0,trad401kA:0,tradIraA:0,rothIraA:1e6,rothIraBasisA:1e6,roth401kA:0,cash:0,cashReserve:0,ssMonthlyA:0,incomeA:0,healthcare:0,medicareYearly:0,healthPremiumA:0,cliffGuardEnabled:false,bondGlideYears:0,bondDrawdownPct:0,bondCapPct:0,bondSizing:'gross',bondStart:'build',withdrawalTiming:'end'};
const o={};
for(const by of [0,2,4,8]) for(const sp of [35000,40000,45000,50000]) for (const t of ['end','start','mid']){const i=E.inputsOf({...base,bondYears:by,spending:sp,withdrawalTiming:t});const c=E.historical(E.ctxOf(i));
 o[`${by}_${sp}_${t}`]=c.cycles.map(z=>({s:z.startYear,dep:z.depletedAge,inv:z.rows.map(r=>Math.round(r.investable)),b:z.rows.slice(0,4).map(r=>Math.round(r.bonds))}));}
const mc={};
for(const by of [0,4]) for(const sp of [40000,50000]){const i=E.inputsOf({...base,bondYears:by,spending:sp,withdrawalTiming:'start'});const c=E.ctxOf(i);
 const m=await (async()=>E.monteCarlo(c,2000))();mc[`${by}_${sp}`]={r:m.successRate,real:m.bands.real.filter((_,j)=>j%10==9||j==0)};}
o.mc=mc;
const S=await E.src('shared/core/projection/simulate.js');
const i=E.inputsOf({...base,bondYears:4,spending:45000,withdrawalTiming:'start'}),d=E.inputsOf({bondYears:4,bondGlideYears:5,bondCapPct:20,bondDrawdownPct:10,bondStart:'build',spending:72000});
o.seeds={};for(const n of [500,1000,2000]){o.seeds[n]=[1,2,3,4,5,6,7,8,9,10,11,12].map(s=>S.monteCarloSummaryWith(E.ctxOf(i),n,s*7919).successRate);}
fs.writeFileSync('bk.json',JSON.stringify(o));console.log(o['4_40000_end'][0],JSON.stringify(o.mc),o.seeds);
