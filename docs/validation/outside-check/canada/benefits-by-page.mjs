// The planner's benefits against a second version written from the government pages as read on 2026-12-29 (benefit year from July 2026, GIS October to December 2026).
import fs from 'node:fs';
const R=new URL('../../../../src/',import.meta.url).pathname;const L=r=>import(R+r);
const Real=Date,PIN=Real.UTC(2026,5,15,12);globalThis.Date=class extends Real{constructor(...a){a.length?super(...a):super(PIN)}static now(){return PIN}};
const {normalizeState}=await L('canada/core/inputs/normalize-state.js'),store=await L('shared/core/store.js'),{storeContext}=await L('canada/core/projection/store-context.js');
const {BEN,benefitsFor}=await L('canada/core/benefits/benefits.js');
const T=JSON.parse(fs.readFileSync(new URL('../../../sources/',import.meta.url).pathname+'gis-tables-2026q4.json'));
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff},pick=a=>a[Math.floor(rnd()*a.length)],num=m=>Math.round(rnd()*m);
const look=(k,x)=>{const t=T[k];for(const [a,b,m] of t)if(x>=a&&x<b+.01)return 12*m;return 0};
const pos=x=>Math.max(0,x),sum=a=>a.reduce((x,y)=>x+y,0);
function gis(h){const ex=w=>Math.min(w,5000)+.5*Math.min(pos(w-5000),10000),inc=pos(h.inc-ex(h.wA)-ex(h.wB));let g=0,al=0;
 const pA=h.aA>=65&&h.oA>0,pB=h.c&&h.aB>=65&&h.oB>0;
 if(!h.c){if(pA)g=look('table1.gistotal',inc);else if(h.surv&&h.aA>=60&&h.aA<65)al=look('table5.alwstotal',inc)}
 else if(pA&&pB)g=2*look('table2.gistotal',inc);
 else if(pA||pB){const o=pA?h.aB:h.aA;if(o>=60&&o<65){al=look('table4.alwtotal',inc);g=al>0?look('table4.gistotal',inc):look('table3.gistotal',inc)}else g=look('table3.gistotal',inc)}
 return {g,al,pA,pB,inc}}
const PR={
 on(h,G){const a=(h.c?2:1)+h.k.length;let ost=pos(378*a-.04*pos(h.fam-(h.c||h.k.length?36309:29047)));const m=h.k.filter(x=>x<18).length;const ocb=pos(146.66*12*m-.08*pos(h.fam-26865));
  const occ=.2*h.rent,sen=h.aA>=64||h.c&&h.aB>=64;const en=Math.min(290,occ),pt=Math.min(sen?Math.min(.1*occ,581)+617:Math.min(.1*occ,944)+73,occ);
  const th=sen?(h.c||m?43571:36309):(h.c||m?36309:29047);const oe=occ>0?pos(en+pt-.02*pos(h.fam-th)):0;return ost+ocb+oe},
 bc(h){const m=h.k.filter(x=>x<18).length;if(!m)return 0;let mx=(h.c?0:41.66),fl=0;for(let i=0;i<m;i++){mx+=[145.83,91.66,75][Math.min(i,2)];fl+=[64.58,62.5,60.41][Math.min(i,2)]}mx*=12;fl*=12;
  return h.fam<96562?Math.max(fl,mx-.04*pos(h.fam-30176)):pos(fl-.04*(h.fam-96562))},
 ab(h,G){let v=0;const m=Math.min(4,h.k.filter(x=>x<18).length);if(m){const b=[1529,2293,3057,3821][m-1],w=[782,1494,1920,2061][m-1];v+=pos(b-[.0805,.1207,.1609,.2011][m-1]*pos(h.fam-28116))+pos(Math.min(w,.15*pos(h.wA+h.wB-2760))-[.034,.0649,.0834,.0895][m-1]*pos(h.fam-47115))}
  if(G.pA||G.pB){const u=pos(h.inc-Math.min(3600,h.wA+h.wB));v+=h.c?pos(5918-.1717*u):pos(3946-.1714*u)}return v},
 sk(h,G){let v=pos(460*(h.c||h.k.length?2:1)+181*Math.min(2,h.k.length)-(1282/42323)*pos(h.fam-39345));
  if(G.g>0){const o=G.pA?h.aB:h.aA,[mx,z,f]=!h.c?[360,4560,0]:G.pA&&G.pB?[650,7440,0]:G.al>0?[360,9120,0]:[360,11808,9184];v+=12*mx*pos(1-pos(h.inc-f)/(z-f))}return v},
 nb(h,G){let v=0;const m=h.k.filter(x=>x<18).length;if(m){v+=pos(250*m-(m>1?.05:.025)*pos(h.fam-20000))+pos(Math.min(250,.04*pos(h.wA+h.wB-3750))-.05*pos(h.fam-20921));if(h.fam<=20000)v+=100*h.k.filter(x=>x>=5&&x<18).length}
  v+=pos(300+(h.c||h.k.length?300:0)+100*(h.c?h.k.length:pos(h.k.length-1))-.02*pos(h.fam-35000));if(G.g+G.al>0)v+=629;return v},
 ns(h){let v=0;const m=h.k.filter(x=>x<18).length;if(m){if(h.fam<26000)v+=1524.96*m;else if(h.fam<34000)v+=1524.96*(1+(m-1)/2)}return v+pos(255+60*h.k.length-.05*pos(h.fam-30000))},
 pe(h){let v=0;const m=h.k.filter(x=>x<18).length;v+=12*m*(h.fam<45000?34.16:h.fam<=80000?24.16:0);const b=h.c||h.k.length>0,mx=b?365:310,z=b?114000:108500;return v+(h.fam<=95000?mx:h.fam<z?mx-(mx-175)*(h.fam-95000)/(z-95000):175)},
 nl(h){let v=0;const m=h.k.filter(x=>x<18).length;if(m&&h.fam<38193){let t=0;for(let i=0;i<m;i++)t+=12*[157.33,166.83,179.16,192.5][Math.min(i,3)];v+=t*Math.min(1,pos(1-(h.fam-20397)/(38193-20397)))+1800*h.k.filter(x=>x<5).length}
  if(h.aA>=64||h.c&&h.aB>=64)v+=pos(1882-1882/(46549-30409)*pos(h.fam-30409));return v},
 mb(h){const m=h.k.filter(x=>x<18).length;return m?pos(420*m*Math.min(1,1-pos(h.fam-15000)/((m<4?20435:[22242,24052,25864][Math.min(m-4,2)])-15000))):0},
 qc(h){const m=h.k.filter(x=>x<18).length;let v=0;if(m)v+=Math.max(1221*m+(h.c?0:430),3068*m+(h.c?0:1077)-.04*pos(h.fam-(h.c?60398:44032)));
  v+=pos(363+(h.c?363+906:172+746)+158*m-.06*pos(h.fam-43195));const w=h.wA+h.wB,t=h.c?19828:12808,e=h.c?3600:2400,mx=h.c?(m?4057:1882.45):(m?3122.4:1207.33);
  if(w>e)v+=pos(mx*(Math.min(w,t)-e)/(t-e)-.1*pos(h.fam-t));return v}};
const fed=h=>{const n=h.k.length,cg=pos((h.c?890+234*n:n?445*2+234*(n-1)+234:445+Math.min(234,.02*pos(h.fam-11564)))-.05*pos(h.fam-46432));
 const m=h.k.filter(x=>x<18);let cc=0;if(m.length){const i=Math.min(4,m.length)-1;cc=sum(m.map(x=>x<6?8157:6883))-(h.fam<=82847?[.07,.135,.19,.23][i]*pos(h.fam-38237):[3123,6022,8476,10260][i]+[.032,.057,.08,.095][i]*(h.fam-82847))}return [cg,pos(cc)]};
const cwb=h=>{const b=h.c||h.k.length;const w=h.wA+h.wB;if(w<=3000)return 0;return pos(Math.min(b?2813:1633,.27*(w-3000))-.15*pos(h.fam-(b?30639:26855)))};
let tot=0;for(const p of Object.keys(PR)){store.assignState(normalizeState({province:p,singlePerson:true}));const st={max:0,n:0,bad:0,gmax:0,fmax:0,ex:null};
 for(let i=0;i<3000;i++){const c=rnd()<.5,old=rnd()<.6,aA=old?pick([60,62,64,65,68,72,76,85]):pick([30,45,55,59]),aB=c?(old?pick([50,58,60,63,64,65,70,80]):pick([28,40,56])):0;
  const oA=aA>=65&&rnd()<.85?9150*(aA>=75?1.1:1):0,oB=c&&aB>=65&&rnd()<.85?9150*(aB>=75?1.1:1):0,wA=rnd()<.4?num(40000):0,wB=c&&rnd()<.3?num(30000):0,xA=num(pick([4000,20000,60000,110000])),xB=c?num(pick([2000,15000,40000])):0;
  const k=old?[]:Array.from({length:pick([0,1,2,3,5])},()=>num(16));const surv=!c&&rnd()<.5,rent=p==='on'?num(18000):0;
  const h={c,aA,aB,oA,oB,wA,wB,k,surv,rent,fam:oA+oB+wA+wB+xA+xB,inc:wA+wB+xA+xB};
  const prof={singlePerson:!c,otherA:oA+wA+xA,otherB:oB+wB+xB,ageA:aA,ageB:c?aB:null,year:0,oasA:oA,oasB:oB,earnedA:wA,earnedB:wB,survivor:surv,rentPaid:rent,propertyTaxPaid:0,dependents:k.map(age=>({age}))};
  const ctx=globalThis.CX&&globalThis.CXP===p?globalThis.CX:(globalThis.CXP=p,globalThis.CX=storeContext({withPlan:false}));
  benefitsFor(ctx,prof,0,0);const G=gis(h),[cg,cc]=fed(h);let pr=PR[p](h,G),mine=BEN.provChild+BEN.provSenior+BEN.provCredit;
  if(p==='mb')mine=BEN.provChild; if(p==='nl'){const n=k.length,ic=254+Math.min(266,.0532*pos(h.fam-15000))+(c?69:0)+231*n;pr+=pos(ic-.09*pos(h.fam-40000))}
  const dg=BEN.gis+BEN.allowance-G.g-G.al,df=Math.max(Math.abs(BEN.cgeb-cg),Math.abs(BEN.ccb-cc)),d=mine-pr;st.n++;tot++;
  if(Math.abs(dg)>Math.abs(st.gmax))st.gmax=dg;st.fmax=Math.max(st.fmax,df);if(Math.abs(d)>5)st.bad++;if(Math.abs(d)>Math.abs(st.max)){st.max=d;st.ex={...h,mine,pr}}}
 console.log(p,st.n,'GIS+Allowance worst',st.gmax.toFixed(0),'| federal child/essentials worst',st.fmax.toFixed(2),'| provincial worst',st.max.toFixed(1),'over $5:',st.bad,Math.abs(st.max)>5?JSON.stringify(st.ex):'')}
console.log(tot,'CWB examples: single 18,000 pay',cwb({wA:18000,wB:0,fam:18000,c:false,k:[]}),'single 15,000 pay + 15,000 RRSP',cwb({wA:15000,wB:0,fam:30000,c:false,k:[]}),'couple 20,000 pay + 15,000',cwb({wA:20000,wB:0,fam:35000,c:true,k:[]}));
