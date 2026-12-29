import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });const A=await E.src('us/core/healthcare/aca.js');
let s=88112211;const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};const U=(a,b)=>Math.round(a+(b-a)*R());
// the poverty line the year's credit uses (HHS guidelines of the year before)
const [F1,F2]={2026:[15650,5500],2027:[15960,5680]}[+(process.env.TAX_YEAR||2026)];
const st='al,ak,az,ar,ca,co,ct,de,fl,ga,hi,id,il,in,ia,ks,ky,la,me,md,ma,mi,mn,ms,mo,mt,ne,nv,nh,nj,nm,ny,nc,nd,oh,ok,or,pa,ri,sc,sd,tn,tx,ut,vt,va,wa,wv,wi,wy,dc'.split(',');
const o=[];
for(const c of st)for(let k=0;k<32;k++){const cpl=k%2===0,kids=k%8<6?0:U(1,3),n=(cpl?2:1)+kids,f=F1+F2*(n-1);
 const edges=[1.0001,1.3299,1.3301,1.3801,1.5,2,2.5,3,3.9999,4.0001];
 const magi=Math.round(f*(k<10?edges[k]:0.6+R()*4)),prem=U(8,40)*1000;
 const ctx=E.ctxOf(E.inputsOf({stateTax:c,singlePerson:!cpl,acaEnabled:true,children:Array.from({length:kids},()=>({birthYear:+(process.env.TAX_YEAR||2026)-8}))}));
 o.push({st:c,cpl,kids,magi,prem,ageA:U(28,63),ageB:U(28,63),net:A.acaNetCost(ctx,magi,n,prem,0)});}
fs.writeFileSync('aca.json',JSON.stringify(o));console.log(o.length);
