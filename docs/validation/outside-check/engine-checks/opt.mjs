import fs from 'node:fs';
import {E,store,set,simulateWith,storeContext,hh,cps,sim,plan as pl,normalizeState} from './lib.mjs';
const {optimizePlan}=await E.src('us/core/optimizer/plan-search.js');
const {US_OBJECTIVES,gainInTodaysDollars}=await E.src('us/core/optimizer/objectives.js');
const {planFingerprintJson}=await E.src('us/core/cliff-plan/plan-fingerprint.js');
const {fnv1a32}=await E.src('shared/core/format/hash.js');
const [N0,N1]=process.argv.slice(2).map(Number),out=[],t0=Date.now();
for(let k=N0;k<N1;k++){let {p,tags}=hh.household(430000+k);p.guardrailsEnabled=false;p.lifeExpectancyA=Math.min(p.lifeExpectancyA,92);if(!p.singlePerson)p.lifeExpectancyB=Math.min(p.lifeExpectancyB,92);
 const M=(st)=>{const c=storeContext(),s=simulateWith(c),price=storeContext({withPlan:false}),f=(1+st.inflation/100)**(s.rows.at(-1).year+1);const h=sim.runHistoricalCyclesWith(c);
  return {s,end:US_OBJECTIVES.endValue.value(price,s)/f,rawEnd:s.rows.at(-1).total/f,cost:US_OBJECTIVES.lifetimeCost.value(price,s),spend:s.rows.reduce((a,r)=>a+(r.expenses-r.healthcare)/(1+st.inflation/100)**r.year,0),dep:s.depletedAge,home:s.homeDrawAge,hist:h.successRate}};
 let st=set({...p,cliffGuardEnabled:false,rothConvEnabled:false});const none=M(st);
 st=set({...p,cliffGuardEnabled:false});const off=M(st);
 st=set({...p,cliffGuardEnabled:true});const auto=M(st);const base=JSON.parse(JSON.stringify(st));
 const r=optimizePlan(pl.storeRunContext(store.state),{objective:'endValue'});
 let ap=null,used=null;
 if(r.plan&&r.winner==='search'){const fp=String(fnv1a32(planFingerprintJson(normalizeState(base))));
  st=set({...base,storedPlan:{v:1,plan:JSON.parse(JSON.stringify(r.plan)),objective:'endValue',mult:(r.mult||[1,1,1]).slice(),madeFor:fp,taxYear:2026,summary:{gain:r.gain,success:{hist:[1,1],mc:[1,1]}}}});ap=M(st);used=cps.report?.stored??null;}
 const R=(m)=>m&&({end:Math.round(m.end),raw:Math.round(m.rawEnd),cost:Math.round(m.cost),spend:Math.round(m.spend),dep:m.dep,home:m.home,hist:+(100*m.hist).toFixed(1)});
 const o={k,conv:!!p.rothConvEnabled,none:R(none),off:R(off),auto:R(auto),gain:r.gain&&Math.round(r.gain),win:r.winner,ap:R(ap),used:used&&{u:used.used,r:used.reason},st:base.stateTax,tags:tags.join()};
 out.push(o);console.log(JSON.stringify(o));if(Date.now()-t0>1500000)break;}
fs.writeFileSync(`opt_${N0}.json`,JSON.stringify(out));
