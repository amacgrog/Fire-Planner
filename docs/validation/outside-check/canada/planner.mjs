// The planner's income tax for the same households, against taxtips.cjs's file. Usage: node --conditions=canada planner.mjs 2026 tt.json
import {createRequire} from 'node:module';import fs from 'node:fs';
const Y=+process.argv[2],H=createRequire(import.meta.url)('./households.cjs'),R=new URL('../../../../src/',import.meta.url).href;
const Real=Date,PIN=Real.UTC(Y,5,15,12);globalThis.Date=class extends Real{constructor(...a){a.length?super(...a):super(PIN)}static now(){return PIN}};
const L=r=>import(R+r);
const {normalizeState}=await L('canada/core/inputs/normalize-state.js'),store=await L('shared/core/store.js'),{storeContext}=await L('canada/core/projection/store-context.js'),{incomeTaxCA}=await L('canada/core/tax/tax.js'),{OAS_RECOVERY,PROV_TAX}=await L('canada/core/tax/rules.js');
const tt=JSON.parse(fs.readFileSync(process.argv[3]||'tt.json')).filter(o=>o.y===Y),out=[];
for(const o of tt){const h=H.find(x=>x.n===o.n);
 store.assignState(normalizeState({province:o.pr.toLowerCase(),singlePerson:!h.ageB}));const ctx=storeContext({withPlan:false});
 const side=s=>({other:(h['oas'+s]||0)+(h['cpp'+s]||0)+(h['pen'+s]||0)+(h['rrsp'+s]||0)+(h['div'+s]||0)*1.38,dtc:(h['div'+s]||0)*1.38});const a=side('A'),b=side('B');
 // single returns take gains as `gains`; the only couple has none
 const prof={singlePerson:!h.ageB,otherA:a.other,otherB:b.other,dtcA:a.dtc,dtcB:b.dtc,penA:h.penA||0,penB:h.penB||0,ageA:h.ageA,ageB:h.ageB||null,year:0,oasA:h.oasA||0,oasB:h.oasB||0,earnedA:0,earnedB:0,dependents:[],medical:h.med||0,amtCarryA:0,amtCarryB:0,amtCarryQA:0,amtCarryQB:0};
 const t=incomeTaxCA(ctx,prof,h.gainA||0,0),claw=OAS_RECOVERY.a+OAS_RECOVERY.b;
 out.push({y:Y,taxYear:ctx.taxYear,pr:o.pr,n:o.n,tt:o.totA+o.totB,us:t,claw,d:t-(o.totA+o.totB),dClaw:claw+o.claw,fedOurs:h.ageB?null:PROV_TAX.fed,fedTT:o.fedA+o.fedB});}
const P=['ON','BC','AB','SK','MB','NB','NS','PE','NL'];
console.log('planner minus TaxTips,',Y,'taxYear',out[0].taxYear);console.log('household'.padEnd(11)+P.map(p=>p.padStart(9)).join('')+'   federal (ON)');
for(const h of H){const r=P.map(p=>out.find(o=>o.pr===p&&o.n===h.n));console.log(h.n.padEnd(11)+r.map(o=>o.d.toFixed(0).padStart(9)).join('')+'   '+(r[0].fedOurs===null?'':(r[0].fedOurs-r[0].fedTT).toFixed(0)));}
console.log('largest recovery-tax gap',Math.max(...out.map(o=>Math.abs(o.dClaw))).toFixed(1));
