// Independent law calculator (written from Rev. Proc. 2025-32, for TAX_YEAR=2027 Rev. Proc. 2026-35, IRC 1,55(not applied),63,68(not applied),86,151,164,24,1411) vs taxFor for plan years 0-34 at 2.5% inflation
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });const T=await E.src('us/core/tax/federal-tax.js');
const hh=JSON.parse(fs.readFileSync('hh.json')).filter(h=>h.st!=='two'&&h.seA+h.seB===0);
const RT=[.1,.12,.22,.24,.32,.35,.37];
const Y0=+(process.env.TAX_YEAR||2026);
const L2026={mfj:{b:[24800,100800,211400,403550,512450,768700],s:32200,x:1650,g:[98900,613700],ss:[32000,44000],n:250000,sr:150000,c:400000},
single:{b:[12400,50400,105700,201775,256225,640600],s:16100,x:2050,g:[49450,545500],ss:[25000,34000],n:200000,sr:75000,c:200000},
hoh:{b:[17700,67450,105700,201750,256200,640600],s:24150,x:2050,g:[66200,579600],ss:[25000,34000],n:200000,sr:75000,c:200000},
qss:{b:[24800,100800,211400,403550,512450,768700],s:32200,x:1650,g:[98900,613700],ss:[25000,34000],n:250000,sr:75000,c:200000}};
const with27=(l,b,s,x,g)=>({...l,b,s,x,g});
const L2027={mfj:with27(L2026.mfj,[25600,104050,218250,416650,529100,793650],33200,1700,[102100,633600]),single:with27(L2026.single,[12800,52025,109125,208325,264550,661375],16600,2100,[51050,563200]),
hoh:with27(L2026.hoh,[18250,69650,109100,208300,264550,661350],24925,2100,[68350,598400]),qss:with27(L2026.qss,[25600,104050,218250,416650,529100,793650],33200,1700,[102100,633600])};
const L={2026:L2026,2027:L2027}[Y0];
const K={2026:{ex:[140200,90100],ph:[1000000,500000],r28:244500,ctc:2200,actc:1700},2027:{ex:[144700,93000],ph:[1031900,515950],r28:252500,ctc:2300,actc:1800}}[Y0];
const law=(h,y,minRule)=>{const l=L[h.st],f=1.025**y,Y=Y0+y,p=h.pensionA+h.pensionB+h.wageA+h.wageB+h.trad+h.int,gd=h.gain+h.qdiv,B=h.ssA+h.ssB;
 const pr=p+gd+B/2;let ts=0;if(pr>l.ss[1])ts=Math.min(.85*B,.85*(pr-l.ss[1])+Math.min(.5*B,.5*(l.ss[1]-l.ss[0])));else if(pr>l.ss[0])ts=Math.min(.5*B,.5*(pr-l.ss[0]));
 const agi=p+gd+ts,old=(h.ageA>=65)+(h.st==='mfj'&&h.ageB>=65);
 const std=(l.s+old*l.x)*f;
 const cap=Y>2029?10000:Math.max(10000,[40400,40804,41212.04,41624.1604][Y-2026]-.3*Math.max(0,agi-505000*1.01**(Y-2026)));
 const it=Math.min(cap,h.ptax)+h.mort+Math.max(0,h.med-.075*agi);
 const over=agi-l.b[5]*f,itL=over>0?it-2/37*Math.min(it,over):it;let d=Math.max(std,itL);if(Y<=2028)d+=old*Math.max(0,6000-.06*Math.max(0,agi-l.sr));
 const ti=Math.max(0,agi-d),g=Math.min(gd,ti),o=ti-g;
 const sch=x=>{let t=0,q=0;[...l.b.map(v=>v*f),Infinity].forEach((c,i)=>{t+=Math.max(0,Math.min(x,c)-q)*RT[i];q=c});return t};
 const z=l.g[0]*f,h15=l.g[1]*f,g0=Math.max(0,Math.min(ti,z)-Math.min(o,z)),g15=Math.max(0,Math.min(ti,h15)-Math.max(o,Math.min(ti,z))),g20=g-g0-g15;
 let t=sch(o)+.15*g15+.2*g20;if(minRule)t=Math.min(t,sch(ti));
 {const J=h.st==='mfj'||h.st==='qss',ex0=(J?K.ex[0]:K.ex[1])*f,ph=(J?K.ph[0]:K.ph[1])*f,itemized=itL>std;
  // section 68 for the 37% bracket, applied by the caller below through d
  const amti=Math.max(0,agi-(itemized?h.mort+Math.max(0,h.med-.075*agi):0)),ex=Math.max(0,ex0-.5*Math.max(0,amti-ph)),b=Math.max(0,amti-ex),R=v=>.26*Math.min(v,K.r28*f)+.28*Math.max(0,v-K.r28*f);
  // Form 6251 part III
  const gg=Math.min(gd,b),oo=b-gg,zr=Math.min(gg,Math.max(0,z-Math.max(0,ti-gd))),fr=Math.min(gg-zr,Math.max(0,h15-Math.max(0,ti-gd)-zr)),tm=Math.min(R(b),R(oo)+.15*fr+.2*(gg-zr-fr));
  t+=Math.max(0,tm-t);}
 const n=h.kids.filter(a=>a<17).length,od=h.kids.length-n,red=50*Math.ceil(Math.max(0,agi-l.c)/1000);
 const tot=Math.max(0,K.ctc*f*n+500*od-red),nr=Math.min(t,tot),ew=h.wageA+h.wageB;
 const rf=Math.min(Math.max(0,tot-nr),K.actc*f*n,.15*Math.max(0,ew-2500));
 return t-nr-rf+.038*Math.min(gd+h.int,Math.max(0,agi-l.n));};
const ctx=sp=>E.ctxOf(E.inputsOf({stateTax:'tx',singlePerson:sp,inflation:2.5})),C={true:ctx(true),false:ctx(false)};
let N=0;const res={};
for(const y of [0,1,2,3,4,10,20,34]){let ok=0,okm=0,m=0,w=null,maxMin=0;for(const h of hh){const sp=h.st!=='mfj';
 const v=T.taxFor(C[sp],{singlePerson:sp,filing:h.st,otherA:h.wageA+h.pensionA,otherB:h.wageB+h.pensionB,wageA:h.wageA,wageB:h.wageB,pensionA:h.pensionA,pensionB:h.pensionB,rmdA:0,rmdB:0,ssA:h.ssA,ssB:h.ssB,ageA:h.ageA,ageB:h.ageB||null,year:y,invOrd:h.int,invQual:h.qdiv,ownerShareA:1,propertyTax:h.ptax,mortgageInterest:h.mort,medicalExpense:h.med,dependents:h.kids.map(a=>({age:a,qualifyingChild:true}))},h.gain,h.trad);
 const d=v-law(h,y,false),dm=v-law(h,y,true);if(Math.abs(d)<=.51)ok++;else if(Math.abs(d)>Math.abs(m)){m=d;w=h}if(Math.abs(dm)<=.51)okm++;maxMin=Math.max(maxMin,dm);}
 console.log('tax year',Y0+y,'n',hh.length,'match without min rule',ok,'max diff',m.toFixed(2),'| with 1(h) min rule',okm,'largest overcharge',maxMin.toFixed(2),w&&JSON.stringify(w).slice(0,250));}
