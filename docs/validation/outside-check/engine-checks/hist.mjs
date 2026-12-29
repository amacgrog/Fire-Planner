import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import {household} from './gen.mjs';import fs from 'node:fs';
ensureUsConditions();const fix=process.argv[4]==='fix';
const E=await loadEngine(fix?{patches:[['us/core/withdrawals/roth-conversion.js','fromBondConv = conversionAmount - fromTradConv;','fromBondConv = Math.min(bal.bondTraditional, conversionAmount - fromTradConv);']], taxYear: +(process.env.TAX_YEAR || 2026)}:{taxYear: +(process.env.TAX_YEAR || 2026)});
const {HIST}=await E.src('shared/core/projection/historical-data.js');
const N0=+process.argv[2],N=+process.argv[3];let bad=[],yrs=0,runs=0,skipped=0;
for(let s=N0;s<N0+N;s++){const i=E.inputsOf(household(s));let ctx=E.ctxOf(i);if(i.cliffGuardEnabled){const p=E.autoPlan(i,{search:false}).plan;ctx=E.ctxOf(i,{plan:p,planMode:p?'apply':'off'})}
 const H=E.historical(ctx);const cyc=H.cycles.filter((_,k)=>k%9===s%9);
 for(const sim of cyc){runs++;let prev=null;const k0=sim.startYear-1928;
 sim.rows.forEach((r,y)=>{const h=HIST[k0+y],sh=r.share??1,g=(q)=>sh===1?q/100:Math.pow(1+q/100,sh)-1,rs=g(h[1]),rb=g(h[3]),rc=g(i.hysaRate);
  if(y===0){prev=r;return}let inhOpen=0;const f=r.cumFactor;
  for(const o of i.oneTimeIncome)if(o.kind.startsWith('inherited')&&Math.round(o.age)-i.ageA===y)inhOpen+=o.amount*(o.flat?1:f);
  const st=prev.taxable+prev.traditional+prev.roth,W=st+prev.bonds+prev.cash;
  const W1=r.taxable+r.traditional+r.roth+r.cash+r.bonds,ex=W+st*rs+prev.bonds*rb+prev.cash*rc+(r.timingGrowth||0)+r.wages+r.ss+r.pension+r.loanCash+r.oneTimeCash+r.employerContrib+inhOpen+r.homeWithdrawn+r.shortfall+(r.seSettlementIn||0)-r.expenses-r.tax,res=W1-ex;yrs++;
  if(Math.abs(res)>1+1e-6*W)bad.push({s,start:sim.startYear,y,age:r.age,res:Math.round(res),W:Math.round(W),conv:r.conversionAmount,rs,trad0:prev.traditional,b0:prev.bonds});prev=r})}}
console.log({fix,N,runs,yrs,bad:bad.length,hh:new Set(bad.map(b=>b.s)).size,neg:bad.filter(b=>b.res<0).length,max:Math.max(0,...bad.map(b=>b.res)),pct10:bad.filter(b=>b.res>.1*b.W).length});
bad.sort((a,b)=>b.res-a.res);for(const b of bad.slice(0,6))console.log(JSON.stringify(b));console.log(bad.filter(b=>b.res<0||!b.conv).slice(0,5).map(b=>JSON.stringify(b)).join('\n'))
