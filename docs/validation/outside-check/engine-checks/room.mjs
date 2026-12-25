import fs from 'node:fs';
import {E,store,set,ctxFor,projectionVerdict,simulateWith,storeContext,room,hh,cps,nestEggs} from './lib.mjs';
const N0=+process.argv[2],N1=+process.argv[3],out=[];const t0=Date.now();
for(let k=N0;k<N1;k++){
  let {p,tags}=hh.household(410000+k);
  if(k%2){ // working households, wider accumulate
    p={...p,ageA:p.ageA-15,ageB:p.ageB-15,children:[],oneTimeIncome:[],incomeSources:[],lumpExpenses:[]};
    p.rothConvStartAge=p.retireAgeA; }
  p.guardrailsEnabled=false; p.lifeExpectancyA=Math.min(p.lifeExpectancyA,92);
  if(!p.singlePerson)p.lifeExpectancyB=Math.min(p.lifeExpectancyB,92);
  const st=set(p),sel=simulateWith(storeContext()),v=projectionVerdict(st,ctxFor(),sel);
  const lastsKept=(d)=>!simulateWith(ctxFor()(room.spendingVariant(st,d))).depletedAge;
  // brute force grid under kept plan: find non-monotone points
  const base=JSON.parse(JSON.stringify(st));
  const cap=v.room,grid=[];
  const scan=[];for(let f=0;f<=1.001;f+=.1)scan.push(Math.round(v.shown*f/100)*100);
  const bad=v.atCap?[]:scan.filter(d=>!lastsKept(d));      // claimed fine, fails (kept plan)
  const above=v.atCap?[]:[1000,2000,4000,8000].filter(x=>lastsKept(v.room+x)); // lasts beyond "most"
  // the user really types it (plan recomputed)
  const typed=(d)=>{set({...base,spending:Math.max(0,base.spending+d)});return simulateWith(storeContext()).depletedAge;};
  const cand=[v.shown]; const res={};
  res.atShown=typed(v.shown)??null; res.plus1=typed(v.room+1000)??null; res.plus3=typed(v.room+3000)??null; res.half=typed(Math.round(v.shown/2))??null;
  // true max with replanning, coarse upward search
  let extra=0;for(const x of [2000,5000,10000]) if(!typed(v.room+x))extra=x;
  const o={k,single:base.singlePerson,age:base.ageA,ret:base.retireAgeA,sp:base.spending,word:v.word,dep:v.depletedAge,room:v.room,shown:v.shown,atCap:v.atCap,share:+(v.shown/v.shareBase).toFixed(3),bad,above,...res,extra,tags:tags.join(','),plan:!!cps.plan};
  out.push(o);console.log(JSON.stringify(o));
  if(Date.now()-t0>560000){console.log('time');break;}
}
fs.writeFileSync(`room_${N0}.json`,JSON.stringify(out));
