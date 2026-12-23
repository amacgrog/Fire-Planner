// node --conditions=us proto.mjs K N SECONDS set
import { loadEngine } from '/home/user/Fire-Planner/tests/helpers/engine-node.mjs';
import { GAP_CASES, legacyToAccounts } from '/home/user/Fire-Planner/tests/unit/helpers/scan-grid.mjs';
import { household } from '../review2/lib.mjs';
const [K,N,T]=process.argv.slice(2,5).map(Number), set=process.argv[5];
const E=await loadEngine();
const {makePlan,BRACKET_CANDIDATES,orderPhasesOf}=await E.src('us/core/cliff-plan/plan-shape.js'), {bracketCandidateBetter,greedyAccepts,refineTargets}=await E.src('us/core/cliff-plan/solver.js');
const rpSrc=await E.src('us/core/projection/run-projection.js');
const CONV_FELL_CHOICE='the bracket conversion (target not reachable this year)';
let runs=0;
const late=a=>a??Infinity;
function H(I){ const conv=I.rothConvEnabled;
  const evalP=(plan)=>{runs++;const s=E.run(E.ctxOf(I,{planMode:'apply',plan}));
    if(plan.conv) for(const r of s.rows){const t=plan.conv[r.age]; if(t&&typeof t==='object'&&CONV_FELL_CHOICE&&r.convChoice===CONV_FELL_CHOICE) return null;}
    const m=E.measure(I,s); return {score:m.value,real:m.real,depletedAge:m.depletedAge,homeDrawAge:m.homeDrawAge,plan,sim:s};};
  const ages=[];const years=I.singlePerson?I.lifeExpectancyA-I.ageA:Math.max(I.lifeExpectancyA-I.ageA,I.lifeExpectancyB-I.ageB);
  for(let a=I.ageA;a<=I.ageA+years;a++) ages.push(a);
  const cAges=conv?ages.filter(a=>a>=I.rothConvStartAge&&a<=I.rothConvEndAge):[];
  const lines=(c)=>{const s=new Map();for(const a in c||{}){const t=c[a];if(typeof t==='object'&&t)s.set(JSON.stringify(t),t)}return [...s.values()]};
  const setI=(p,a,i)=>{const x={...p.intents};if(i)x[a]=i;else delete x[a];return makePlan({...p,intents:x,family:Object.keys(x).length?'all':'none'})};
  const setC=(p,as,t)=>{const x={...(p.conv||{})};for(const a of as){if(t===null)delete x[a];else x[a]=t}return makePlan({...p,conv:Object.keys(x).length?x:null})};
  const under=(l)=>({kind:'under',line:l,ret:'H'});
  const under0=(a)=>{const o=[];const bAge=a-I.ageA+I.ageB; if(I.acaEnabled&&(a<65||(!I.singlePerson&&bAge<65)))o.push('aca400'); if(a>=63||(!I.singlePerson&&bAge>=63))o.push('irmaa1','irmaa2'); return o};
  const local=(start,kinds,cap)=>{ let cur=start; const r0=runs; let changed=true, left=()=>runs-r0<cap;
    const tryP=(p)=>{ if(!left())return false; const m=evalP(p); if(m&&greedyAccepts(m,cur)){cur=m;changed=true;return true} return false; };
    for(let pass=0;pass<4&&changed&&left();pass++){changed=false;
      if(kinds.includes('i')) for(const a of ages){ const now=cur.plan.intents[a]; if(now) tryP(setI(cur.plan,a,null)); for(const l of under0(a)) if(!(cur.plan.intents[a]&&cur.plan.intents[a].line===l&&cur.plan.intents[a].kind==='under')) tryP(setI(cur.plan,a,under(l))); }
      if(kinds.includes('p')) for(const a of ages){ const i1=cur.plan.intents[a],i2=cur.plan.intents[a+1]; if(i1&&i2) tryP(setI(setI(cur.plan,a,null),a+1,null)); else if(!i1&&!i2) for(const l of under0(a).slice(0,1)) tryP(setI(setI(cur.plan,a,under(l)),a+1,under(l))); }
      if(kinds.includes('c')) for(const a of cAges){ const b=cur.plan.bracket??I.rothConvBracket; for(const t of refineTargets((cur.plan.conv||{})[a],b,lines(cur.plan.conv))) tryP(setC(cur.plan,[a],t)); }
      if(kinds.includes('b')) for(const len of [2,3,5,8]) for(let i=0;i+len<=cAges.length;i++) for(const t of ['none','b10','b12','b22','b24',null]) tryP(setC(cur.plan,cAges.slice(i,i+len),t));
      const om=(p,k,as,v)=>{const x={...(p[k]||{})};for(const y of as){if(v===null)delete x[y];else x[y]=v}const q=Object.keys(x).length?x:null;return makePlan({...p,[k]:q,...(k==='orders'?{orderPhases:orderPhasesOf(E.ctxOf(I),q)}:{})})};
      if(kinds.includes('o')) for(const len of [1,3,6]) for(let i=0;i+len<=ages.length;i+=len===1?1:2){const as=ages.slice(i,i+len); for(const v of ['traditional',null]) if(as.some(y=>((cur.plan.orders||{})[y]||null)!==v)) tryP(om(cur.plan,'orders',as,v)); if(len===1&&!I.singlePerson) for(const v of ['A','B',null]) if(((cur.plan.splits||{})[as[0]]||null)!==v) tryP(om(cur.plan,'splits',as,v)); }
    } return {m:cur,runs:runs-r0}; };
  return {evalP,local}; }
const MA={ name:'MA', p:()=>{const p={singlePerson:false,ageA:57,ageB:57,retireAgeA:57,retireAgeB:57,acaEnabled:true,stateTax:'ma',spending:80000,taxable:300000};return {...p,lifeExpectancyA:90,lifeExpectancyB:90,rothConvEnabled:true,rothConvStartAge:57,rothConvEndAge:74,...legacyToAccounts({traditional:1400000,roth:100000},p),withdrawalTiming:'end',bondYears:5}}};
const list=function*(){ if(set==='val'){ const hh=[...[0,2,1].map(i=>({name:GAP_CASES[i].name,p:()=>GAP_CASES[i].patch(90,90)})),MA];
   for(const nud of [{},{spending:1.05},{spending:.95},{returnRate:'+.5'},{returnRate:'-.5'},{taxable:1.1}]) for(const conv of [true,false]) for(const h of hh){const q={...E.inputsOf({...h.p(),acaEnhanced:false}),rothConvEnabled:conv};for(const k in nud)q[k]=typeof nud[k]==='string'?q[k]+Number(nud[k]):Math.round(q[k]*nud[k]);yield [h.name+' '+JSON.stringify(nud)+(conv?'':' noconv'),q];} }
  else for(let s=300000;;s++){const h=household(s);h.p.guardrailsEnabled=false;yield ['rnd '+s+(h.p.rothConvEnabled?'':' noconv'),h.p];} };
const t00=performance.now();let idx=0;
const g=(a,b)=>a===b?0:(late(a.depletedAge)!==late(b.depletedAge)||late(a.homeDrawAge)!==late(b.homeDrawAge))?`AGE ${b.depletedAge}/${b.homeDrawAge}->${a.depletedAge}/${a.homeDrawAge}`:b.score?+((a.score/b.score-1)*100).toFixed(3):0;
for(const [name,p] of list()){ if(idx++%N!==K)continue; if((performance.now()-t00)/1000>T)break;
  const I0=E.inputsOf(p),IT={...I0,rothConvStartSearch:'thorough'},h=H(IT); const tm=()=>performance.now(); const out={name};
  try{ let t=tm(); const best=(a,b)=>b&&bracketCandidateBetter(b,a)?b:a, conv=IT.rothConvEnabled;
   const Tm=h.evalP(E.autoPlan(IT).plan); out.tT=Math.round(tm()-t);
   t=tm(); const X=h.evalP(E.autoPlan({...IT,withdrawalMixEnabled:true}).plan); out.tMix=Math.round(tm()-t); out.mix=g(best(Tm,X),Tm);
   t=tm(); const o=h.evalP(E.optimize(IT,'endValue').plan); out.tO=Math.round(tm()-t); const O=best(Tm,o); out.opt=g(O,Tm);
   const pol=(k,s,cap)=>{t=tm();const r=h.local(s,k,cap);const w=best(O,r.m);return [g(w,O),r.runs,Math.round(tm()-t),w]};
   const kinds=conv?['icpb','o','icpbo']:['ip','o','ipo']; let W=O; for(const k of kinds){const r=pol(k,O,2500);out['P'+k.replace('icpb','ip')]=r.slice(0,3);W=best(W,r[3])}
   // the two best other brackets, polished, against the best so far
   if(conv){t=tm();const st=[];for(const b of BRACKET_CANDIDATES)if(b!==IT.rothConvBracket){const pb=E.autoPlan({...IT,rothConvBracket:b,rothConvStartSearch:'off'}).plan;const m=h.evalP(makePlan({...pb,bracket:pb.bracket??b,bracketFrom:IT.rothConvBracket}));if(m)st.push(m)} st.sort((a,b)=>b.score-a.score);let Z=W;for(const s of st.slice(0,2)){Z=best(Z,h.local(s,'icpbo',2500).m)} out.starts=[g(Z,W),0,Math.round(tm()-t)];W=Z}
   out.total=g(W,Tm); out.overO=g(W,O); }catch(e){out.err=e.message}
  console.log(JSON.stringify(out)); }
