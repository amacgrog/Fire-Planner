// What the MI / ME / ID differences cost a real early-retirement plan, and whether the headline "spend $X more" holds.
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
const mi=['us/core/tax/state-rules.js',"        traditionalMinAge: 0,\n        applies: { pension: true, traditional: true },\n        tiers: [ [ 0, { single: 67610","        traditionalMinAge: 59.5,\n        applies: { pension: true, traditional: true },\n        tiers: [ [ 0, { single: 67610"];
const me=['us/core/tax/state-rules.js',"        traditionalMinAge: 0,\n        applies: { pension: true, traditional: true },\n        tiers: [ [ 0, 49824 ] ]","        traditionalMinAge: 59.5,\n        applies: { pension: true, traditional: true },\n        tiers: [ [ 0, 49824 ] ]"];
const id=['us/core/tax/state-rules.js',"tax: { kind: 'flat', rate: 0.053 }","tax: { kind: 'graduated', columns: { single: [[0,0],[4811,0.053]], mfj: [[0,0],[9622,0.053]] } }"];
const A=await loadEngine(),B=await loadEngine({patches:[mi,me,id]});
for(const joint of [false,true])for(const st of ['mi','me','id']){const p={stateTax:st,singlePerson:!joint,ageA:45,ageB:45,retireAgeA:45,retireAgeB:45,lifeExpectancyA:90,lifeExpectancyB:90,tenure:'rent',rent:0,spending:joint?80000:55000,taxable:100000,trad401kA:1200000,trad401kB:joint?700000:0,tradIraA:0,rothIraA:50000,rothIraB:0,sepp72tK401A:true,ssMonthlyA:2000,ssMonthlyB:2000,ssStartAgeA:67,ssStartAgeB:67,bondYears:0,cliffGuardEnabled:false,healthcare:0,medicareYearly:0};
 const go=E=>{const i=E.inputsOf({...p,sepp72tK401A:false});const r=E.run(E.ctxOf(i));let t=0,early=0;for(const x of r.rows){const v=x.tax/Math.pow(1.025,x.year);t+=v;if(x.age<60)early+=v}return[Math.round(early),Math.round(t),r.depletedAge]};
 console.log(st,joint?'couple':'single','tax to 59 / lifetime (today $): shipped',go(A),'corrected',go(B));}
const {normalizeState}=await A.src('us/ui/inputs/normalize-state.js');const {defaults}=await A.src('us/core/inputs/defaults.js').catch(()=>({}));
for(const add of [0,12000,13000,16000]){const i=normalizeState({...(defaults||{}),spending:60000+add});const plan=A.autoPlan(i);const r=A.run(A.ctxOf(i,{planMode:'apply',plan:plan.plan??plan}));console.log('example household +',add,'runs out at',r.depletedAge)}
