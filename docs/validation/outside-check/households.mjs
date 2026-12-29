// Random US households, 2026 tax, planner side. Output: JSON of inputs + the planner's figures, components split by difference.
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();
const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
const {taxFor}=await E.src('us/core/tax/federal-tax.js');
const {stateIncomeTax,SOURCES_JOINT,SOURCES_SINGLE}=await E.src('us/core/tax/state-tax.js');
const {taxableSocialSecurity}=await E.src('us/core/tax/social-security-tax.js');
let s=20261225;const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};const U=(a,b)=>Math.round(a+(b-a)*R());
const states='al,ak,az,ar,ca,co,ct,de,fl,ga,hi,id,il,in,ia,ks,ky,la,me,md,ma,mi,mn,ms,mo,mt,ne,nv,nh,nj,nm,ny,nc,nd,oh,ok,or,pa,ri,sc,sd,tn,tx,ut,vt,va,wa,wv,wi,wy,dc'.split(',');
const out=[];
for(const st of states) for(let k=0;k<24;k++){
 const kind=['work','early','ss','mixed'][k%4], joint=k%8<4;
 const old=kind==='ss', ageA=old?U(66,82):kind==='mixed'?U(60,72):U(35,59), ageB=joint?(old?U(66,82):Math.max(30,ageA-U(0,5))):0;
 const h={st,kind,joint,ageA,ageB,wageA:kind==='work'||kind==='mixed'?U(20,220)*1000:0,wageB:joint&&kind==='work'?U(0,180)*1000:0,
  pensionA:old?U(0,40)*1000:0, trad:kind==='work'?0:U(0,150)*1000, ssA:old||(kind==='mixed'&&ageA>=62)?U(12,42)*1000:0, ssB:old&&joint?U(8,36)*1000:0,
  gain:kind==='work'?U(0,10)*1000:U(0,90)*1000, qdiv:U(0,12)*1000, int:U(0,8)*1000};
 const inp=E.inputsOf({stateTax:st,singlePerson:!joint}), ctx=E.ctxOf(inp), c0=E.ctxOf(E.inputsOf({stateTax:'tx',singlePerson:!joint}));
 const p={singlePerson:!joint,filing:joint?'mfj':'single',otherA:h.wageA+h.pensionA,otherB:h.wageB,wageA:h.wageA,wageB:h.wageB,pensionA:h.pensionA,pensionB:0,rmdA:0,rmdB:0,ssA:h.ssA,ssB:h.ssB,ageA,ageB,year:0,invOrd:h.int,invQual:h.qdiv,ownerShareA:1,age:ageA};
 // extraA/extraB: not-earned streams, none
 // taxFor fills the state sources, so the state tax is read right after it
 const tot=taxFor(ctx,{...p},h.gain,h.trad), stt='ak,fl,nv,nh,sd,tn,tx,wy'.includes(st)?0:stateIncomeTax(ctx,joint?SOURCES_JOINT:SOURCES_SINGLE,p.filing,0), fed=taxFor(c0,{...p},h.gain,h.trad);
 h.fp_total=tot;h.fp_state=stt;h.fp_fed=fed; h.fp_ss=taxableSocialSecurity(h.ssA+h.ssB,p.otherA+p.otherB+h.gain+h.qdiv+h.int+h.trad,p.filing);
 out.push(h);}
fs.writeFileSync('hh.json',JSON.stringify(out));console.log(out.length,out[2]);
