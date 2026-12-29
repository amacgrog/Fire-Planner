// seed 77003311. Set A basic; set B extras (kids, itemizing, SE).
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();
const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
const T=await E.src('us/core/tax/federal-tax.js');
let s=77003311;const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};
const U=(a,b)=>Math.round(a+(b-a)*R()), pick=a=>a[Math.floor(R()*a.length)];
const logU=(m)=>R()<0.12?0:Math.round(Math.exp(Math.log(500)+R()*(Math.log(m)-Math.log(500))));
// Where the edges are: the year's own lines (Rev. Proc. 2025-32 and 2026-35). They only place test households; no expected value comes from here.
const LINES={2026:{STD:{mfj:32200,single:16100,hoh:24150},EX:{mfj:1650,single:2050,hoh:2050},SALT:[40400,505000],
 BR:{mfj:[24800,100800,211400,403550,512450,768700],single:[12400,50400,105700,201775,256225,640600],hoh:[17700,67450,105700,201750,256200,640600]},GB:{mfj:[98900,613700],single:[49450,545500],hoh:[66200,579600]}},
2027:{STD:{mfj:33200,single:16600,hoh:24925},EX:{mfj:1700,single:2100,hoh:2100},SALT:[40804,510050],
 BR:{mfj:[25600,104050,218250,416650,529100,793650],single:[12800,52025,109125,208325,264550,661375],hoh:[18250,69650,109100,208300,264550,661350]},GB:{mfj:[102100,633600],single:[51050,563200],hoh:[68350,598400]}}};
const {STD,EX,BR,GB,SALT}=LINES[+(process.env.TAX_YEAR||2026)];for(const x of [STD,EX,BR,GB])x.qss=x.mfj;
const hh=[];
const base=(st)=>({st,set:'',ageA:45,ageB:st==='mfj'||st==='two'?44:0,wageA:0,wageB:0,pensionA:0,pensionB:0,trad:0,ssA:0,ssB:0,gain:0,qdiv:0,int:0,kids:st==='hoh'||st==='qss'?[10]:[],ptax:0,mort:0,med:0,seA:0,seB:0});
const add=(set,st,o)=>hh.push({...base(st),...o,set});
const D=[-1,0,1],ST=['mfj','single','hoh','qss'];
for(const st of ST){
 for(const b of BR[st]) for(const d of D){ add('edge-bracket',st,{wageA:b+STD[st]+d}); add('edge-bracket-pension65',st,{ageA:70,pensionA:b+STD[st]+EX[st]+d}); }
 for(const g of GB[st]) for(const d of D){
  add('edge-gain-zero-ordinary',st,{gain:g+STD[st]+d});
  add('edge-gain-zero-ordinary65',st,{ageA:66,ageB:st==='mfj'?61:0,gain:g+STD[st]+EX[st]+d});
  add('edge-gain-stack',st,{trad:Math.round(g*0.6)+STD[st],gain:g-Math.round(g*0.6)+d});
  add('edge-ordinary-at-gainband',st,{trad:g+STD[st]+d,gain:pick([500,1500,20000,300000])});
 }
 const ss=st==='mfj'?[32000,44000]:[25000,34000];
 for(const b of ss) for(const d of D) for(const ben of [9000,30000,48000]) add('edge-ss',st,{ageA:67,ageB:st==='mfj'?66:0,ssA:ben,pensionA:Math.max(0,b-ben/2+d)});
 for(const ben of [20000,40000]) for(const d of D){const up=ss[1],bs=st==='mfj'?6000:4500; add('edge-ss-85cap',st,{ageA:67,ssA:ben,pensionA:Math.round(up-ben/2+(0.85*ben-Math.min(bs,ben/2))/0.85)+d});}
 const sp=st==='mfj'?150000:75000,se=sp+100000;
 for(const b of [sp,se]) for(const d of D){ add('edge-senior-one',st,{ageA:65,ageB:st==='mfj'?64:0,trad:b+d}); add('edge-senior-two',st,{ageA:70,ageB:st==='mfj'?68:0,pensionA:b+d-1000,int:1000}); }
 const n=st==='mfj'||st==='qss'?250000:200000;
 for(const d of D){ add('edge-niit',st,{trad:n-20000+d,int:10000,gain:10000}); add('edge-niit-gainonly',st,{gain:n+d}); add('edge-niit-inv<excess',st,{trad:n+d+5000,int:5000}); }
 for(const b of [SALT[1],Math.ceil(SALT[1]+(SALT[0]-10000)/.3)]) for(const d of D){ add('edge-salt',st,{trad:b+d,ptax:45000,mort:20000}); }
 for(const d of [-1,0,1]) add('edge-salt-cap',st,{trad:300000,ptax:SALT[0]+d,mort:10000});
 const c=st==='mfj'?400000:200000; for(const d of [-1,0,1,1000,1001,25000]) add('edge-ctc',st,{wageA:c+d,kids:[5,9]});
 const am=st==='mfj'?250000:200000; void am;
}
const rnd=(set,i,extra)=>{ const st=['mfj','single','hoh','qss','two'][i%5],cpl=st==='mfj'||st==='two';
 const old=R()<0.45, ageA=old?U(62,90):U(28,64); let ageB=cpl?Math.max(25,ageA+U(-12,8)):0; if(cpl&&R()<0.25){ageB=U(55,64);}
 const zero=R()<0.12, m=pick([60000,150000,400000,2000000]);
 const o={ageA,ageB,wageA:zero||old&&R()<.6?0:logU(m),wageB:zero||!cpl||R()<.4?0:logU(m/2),pensionA:zero||!old?0:(R()<.6?U(0,90000):0),pensionB:zero||!cpl||ageB<62?0:(R()<.4?U(0,60000):0),trad:zero?0:(R()<.6?logU(m):0),
 ssA:ageA>=62&&R()<.8?U(6000,62000):0,ssB:cpl&&ageB>=62&&R()<.8?U(4000,50000):0,gain:R()<.7?logU(m):0,qdiv:R()<.6?logU(m/6):0,int:R()<.6?logU(m/10):0};
 add(set,st,{...o,...extra?.(st,o,cpl)}); };
for(let i=0;i<1700;i++) rnd('rand-basic',i);
const kidsF=(st)=>{const n=U(st==='hoh'||st==='qss'?1:0,4);return Array.from({length:n},()=>U(0,18));};
for(let i=0;i<400;i++) rnd('rand-kids',i,(st)=>({kids:kidsF(st)}));
for(let i=0;i<500;i++) rnd('rand-itemize',i,(st)=>({ptax:U(0,60000),mort:U(0,45000),med:R()<.4?U(0,150000):0}));
for(let i=0;i<400;i++) rnd('rand-se',i,(st,o,cpl)=>({seA:logU(pick([60000,250000,900000])),seB:cpl&&R()<.4?logU(200000):0,wageA:R()<.6?0:o.wageA}));
const ctxs={}; const ctx=(sp)=>ctxs[sp]??=E.ctxOf(E.inputsOf({stateTax:'tx',singlePerson:sp,inflation:0}));
const prof=(h)=>{ const sp=!(h.st==='mfj'||h.st==='two'),c=ctx(sp),o1={tax:0,half:0,ne:0},o2={...o1};
 T.selfEmploymentTax(c,h.seA,h.wageA,0,o1);T.selfEmploymentTax(c,h.seB,h.wageB,0,o2);
 const nA=h.seA-o1.half,nB=h.seB-o2.half; h.fp_se=o1.tax+o2.tax;
 const p={singlePerson:sp,filing:h.st==='two'?'single':h.st,otherA:h.wageA+h.pensionA+nA,otherB:h.wageB+h.pensionB+nB,wageA:h.wageA,wageB:h.wageB,pensionA:h.pensionA,pensionB:h.pensionB,rmdA:0,rmdB:0,ssA:h.ssA,ssB:h.ssB,ageA:h.ageA,ageB:h.ageB||null,year:0,invOrd:h.int,invQual:h.qdiv,ownerShareA:sp?1:0.5,propertyTax:h.ptax,mortgageInterest:h.mort,medicalExpense:h.med,
 seOn:h.seA+h.seB>0,seNetA:nA,seNetB:nB,seEarnedA:nA,seEarnedB:nB,sePlanNetA:nA,sePlanNetB:nB,seHealthA:0,seHealthB:0,dependents:h.kids.map(a=>({age:a,qualifyingChild:true}))};
 h.fp_pay=T.payrollTax(c,{wageA:h.wageA,wageB:h.wageB,healthPremiumA:0,healthPremiumB:0,filing:p.filing,year:0,seTaxA:o1.tax,seTaxB:o2.tax,seNeA:o1.ne,seNeB:o2.ne});
 h.fp=T.taxFor(c,p,h.gain,h.trad); };
hh.forEach(prof); fs.writeFileSync('hh.json',JSON.stringify(hh));
const by={};hh.forEach(h=>by[h.set]=(by[h.set]||0)+1);console.log(hh.length,by);
