import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import {household} from './gen.mjs';import fs from 'node:fs';
ensureUsConditions();const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
const {runProjection}=await E.src('us/core/projection/run-projection.js'),{standardYearSource}=await E.src('shared/core/projection/year-sources.js'),{STANDARD_MODE}=await E.src('us/core/projection/year-modes.js');
const N0=+(process.argv[2]||0),N=+(process.argv[3]||1500);let bad=[],years=0,skipped=0,maxr=0,feat={},errs=0,hb=[],lb=[];
for(let s=N0;s<N0+N;s++){let h=household(s),i;try{i=E.inputsOf(h);let ctx=E.ctxOf(i);if(i.cliffGuardEnabled){const p=E.autoPlan(i,{search:false}).plan;ctx=E.ctxOf(i,{plan:p,planMode:p?'apply':'off'})}
 const trace=[];const sim=runProjection(ctx,{mode:STANDARD_MODE,source:standardYearSource(i),retireAgeA:i.retireAgeA,retireAgeB:i.retireAgeB,trace});
 const inf=1+i.inflation/100;let W,prev=null,seC=0,home=i.tenure==='own'?i.homeValue:0;
 const T=(x)=>Object.values(x).reduce((a,b)=>a+b,0);
 sim.rows.forEach((r,y)=>{const sh=r.share??1,g=(q)=>sh===1?q/100:Math.pow(1+q/100,sh)-1,rs=g(i.returnRate),rb=g(i.bondReturn),rc=g(i.hysaRate);
  let stock,bond,cash;const single=i.singlePerson;
  // inherited rows open?
  const f=Math.pow(inf,y);let inhOpen=0,inhStart=0;
  for(const o of i.oneTimeIncome)if(o.kind.startsWith('inherited')){const ry=Math.round(o.age)-i.ageA;if(ry===y)inhOpen+=o.amount*(o.flat?1:f);if(ry<0&&!(ry+10<0&&+(process.env.TAX_YEAR||2026)+ry>=2020))inhStart+=o.amount}
  if(y===0){const all=i.taxable+i.tradIraA+i.trad401kA+i.rothIraA+i.roth401kA+(single?0:i.tradIraB+i.trad401kB+i.rothIraB+i.roth401kB);
   const unknown=(i.bondYears>0||i.bridgeBondYears>0)&&(i.bondStart==='held'||sim.retirementYear<1||i.bondNowTradPct+i.bondNowRothPct+i.bondNowTaxablePct>0);
   if(unknown&&(rs!==rb||rb!==rc)){skipped++;prev=r;seC=trace[y].seSettle||0;home=home*(1+g(i.homeGrowth))-r.homeWithdrawn;return}
   stock=all+inhStart;bond=0;cash=i.cash;W=stock+cash}
  else{stock=prev.taxable+prev.traditional+prev.roth;bond=prev.bonds;cash=prev.cash;W=stock+bond+cash}
  const growth=stock*rs+bond*rb+cash*rc+(r.timingGrowth||0);
  const inn=r.wages+r.ss+r.pension+r.loanCash+r.oneTimeCash+r.employerContrib+(r.preStartTaxPaid||0)+inhOpen+r.homeWithdrawn+r.shortfall+(r.seSettlementIn||0);
  const out=r.expenses+r.tax;
  const W1=r.taxable+r.traditional+r.roth+r.cash+r.bonds,res=W1-(W+growth+inn-out);years++;
  const tol=1+1e-6*W; if(Math.abs(res)>maxr)maxr=Math.abs(res);
  if(Math.abs(res)>tol)bad.push({s,y,age:r.age,res:Math.round(res*100)/100,flow:trace[y].flowOwn,forced:trace[y].forcedPass,refund:trace[y].forcedRefund,sh,W:Math.round(W),short:r.shortfall,rs});
  // components
  const comp=r.baseSpend+r.healthcare+r.ltc+r.housing+r.loanPayment+r.extraExpense+r.lumpExpense;if(Math.abs(comp-r.expenses)>.01)bad.push({s,y,comp:comp-r.expenses});
  const neg=['taxable','traditional','roth','cash','bonds','homeEquity'].filter(k=>r[k]<-.01);if(neg.length)bad.push({s,y,neg});
  if(![r.taxable,r.traditional,r.roth,r.cash,r.tax].every(Number.isFinite))bad.push({s,y,nan:1});
  prev=r;});
 }catch(e){errs++;if(errs<4)console.log(s,e.stack.split('\n').slice(0,4).join('|'))}}
console.log({N,years,skipped,bad:bad.length,badHH:new Set(bad.map(b=>b.s)).size,maxr,errs});
fs.writeFileSync('cons.json',JSON.stringify(bad));
for(const b of bad.slice(0,25))console.log(JSON.stringify(b));
