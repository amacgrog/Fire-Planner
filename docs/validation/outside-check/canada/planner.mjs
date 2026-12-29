// The planner's income tax for households.cjs. Usage: node --conditions=canada planner.mjs <2026|2027>
import {createRequire} from 'node:module';import fs from 'node:fs';
const Y=+process.argv[2],H=createRequire(import.meta.url)('./households.cjs'),R=new URL('../../../../src/',import.meta.url).href;
const Real=Date,PIN=Real.UTC(Y,5,15,12);globalThis.Date=class extends Real{constructor(...a){a.length?super(...a):super(PIN)}static now(){return PIN}};
const L=r=>import(R+r);
const {normalizeState}=await L('canada/core/inputs/normalize-state.js'),store=await L('shared/core/store.js'),{storeContext}=await L('canada/core/projection/store-context.js'),{incomeTaxCA,payrollItems}=await L('canada/core/tax/tax.js'),{OAS_RECOVERY,PROV_TAX}=await L('canada/core/tax/rules.js');
const out=[];
for(const h of H){store.assignState(normalizeState({province:h.pr.toLowerCase(),singlePerson:!h.ageB}));const ctx=storeContext({withPlan:false}),z=s=>{const w=h['wage'+s]||0,p=w?{...payrollItems(ctx,w,0,h['age'+s])}:{deduction:0,fedCredit:0,provCredit:0,provDeduction:0,cash:0};
  return {w,p,other:w-(p.deduction||0)+(h['oas'+s]||0)+(h['cpp'+s]||0)+(h['pen'+s]||0)+(h['rrsp'+s]||0)+(h['div'+s]||0)*1.38,dtc:(h['div'+s]||0)*1.38}};
 const a=z('A'),b=z('B'),prof={singlePerson:!h.ageB,otherA:a.other,otherB:b.other,dtcA:a.dtc,dtcB:b.dtc,penA:h.penA||0,penB:h.penB||0,ageA:h.ageA,ageB:h.ageB||null,year:0,oasA:h.oasA||0,oasB:h.oasB||0,earnedA:a.w-(a.p.deduction||0),earnedB:b.w-(b.p.deduction||0),dependents:[],medical:0,fedCreditA:a.p.fedCredit||0,fedCreditB:b.p.fedCredit||0,provCreditA:a.p.provCredit||0,provCreditB:b.p.provCredit||0,provDedA:a.p.provDeduction||0,provDedB:b.p.provDeduction||0,amtCarryA:0,amtCarryB:0,amtCarryQA:0,amtCarryQB:0};
 out.push({...h,ctxYear:ctx.taxYear,tax:incomeTaxCA(ctx,prof,h.gain||0,0),netA:a.other,netB:b.other,rate:ctx.inputs.province});}
fs.writeFileSync('ours'+Y+'.json',JSON.stringify(out));console.log(Y,out.length,out[0].ctxYear,out[2].tax);
