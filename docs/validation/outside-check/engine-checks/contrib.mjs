import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
const Cn=await E.src('us/core/income/contributions.js'),I=await E.src('us/core/income/ira-deduction.js'),D=await E.src('us/core/income/distributions.js'),T=await E.src('us/core/tax/federal-tax.js');
// Notice 2025-67 and, for TAX_YEAR=2027, Notice 2026-66 (https://www.irs.gov/pub/irs-drop/n-26-66.pdf, read 2026-12-29); wage base: Publication 15
const K={2026:{d:24500,c50:8000,c60:11250,all:72000,comp:360000,roth:150000,j:129000,s:81000,sp:242000,wb:184500},2027:{d:25500,c50:8500,c60:11750,all:75000,comp:375000,roth:155000,j:133000,s:83000,sp:250000,wb:192300}}[+(process.env.TAX_YEAR||2026)];
let s=5512377;const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296};const U=(a,b)=>Math.round(a+(b-a)*R());
let n=0,bad=0;const near=(a,b)=>Math.abs(a-b)<.01;
// W-2: independent
for(let i=0;i<4000;i++){const age=[U(22,75),49,50,59,60,63,64][i%7],w=[U(0,60000),U(0,400000),K.roth,K.roth+1,K.d,K.all,900000][U(0,6)],mt=U(0,10),ps=U(0,25),mega=R()<.5,kt=R()<.5?'traditional':'roth',it=R()<.5?'traditional':'roth';
 const inp=E.inputsOf({singlePerson:true,ageA:age,matchA:mt,profitSharingPctA:ps,megaBackdoor:mega,k401TypeA:kt,iraTypeA:it});
 const r=Cn.retirementContributions(E.ctxOf(inp),{wageA:w,wageB:0,age,ageB:null,singlePerson:true,limitFactor:1});
 const d=Math.min(w,K.d),cu=Math.min(w-d,age>=60&&age<=63?K.c60:age>=50?K.c50:0),pre=kt==='traditional'?d+(w>K.roth?0:cu):0,ira=Math.min(w-pre,7500+(age>=50?1100:0));
 let room=Math.max(0,Math.min(K.all,w)-d);const comp=Math.min(w,K.comp),m=Math.min(room,comp*mt/100);room-=m;const p=Math.min(room,comp*ps/100);room-=p;const mg=mega?Math.min(room,Math.max(0,w-d-cu)):0;
 const roth=(kt==='roth'?d+cu:(w>K.roth?cu:0))+mg+(it==='roth'?ira:0),trad=(kt==='roth'?0:d+(w>K.roth?0:cu))+(it==='traditional'?ira:0);
 n++;if(!(near(r.rothContrib,roth)&&near(r.traditionalContrib,trad)&&near(r.matchA,m)&&near(r.profitA,p))){bad++;if(bad<5)console.log({age,w,mt,ps,mega,kt,it},r.rothContrib,roth,r.traditionalContrib,trad,r.matchA,m,r.profitA,p);}}
console.log('W-2 contributions',n,'bad',bad);
// Pub 590-A worksheet 1-2 (multiply room by 37.5%... check formula): reduced deduction rounded UP to $10, min $200
n=0;bad=0;const C0=E.ctxOf(E.inputsOf({singlePerson:true}));const pub=(lim,magi,lo,hi)=>{if(magi<=lo)return lim;if(magi>=hi)return 0;const x=(hi-magi)*lim/(hi-lo);return Math.min(lim,Math.max(200,Math.ceil(x/10-1e-9)*10))};
for(const [st,cov,sp,lo,hi] of [['mfj',1,0,K.j,K.j+20000],['single',1,0,K.s,K.s+10000],['hoh',1,0,K.s,K.s+10000],['qss',1,0,K.j,K.j+20000],['mfj',0,1,K.sp,K.sp+10000]]){const r=I.iraRange(C0,st,!!cov,!!sp,false,1);if(r[0]!==lo||r[1]!==hi)console.log('range bad',st,r);
 for(let m=lo-500;m<=hi+500;m+=37)for(const l of [7500,8600]){n++;if(!near(I.iraDeductionLimit(l,m,...r),pub(l,m,lo,hi)))bad++;}}
console.log('IRA deduction',n,'bad',bad,'| none covered',I.iraRange(C0,'mfj',false,false,false,1),'single spouse',I.iraRange(C0,'single',false,true,false,1));
// SE tax + solo hand cases
const c=E.ctxOf(E.inputsOf({singlePerson:true}));
for(const [se,w] of [[100000,0],[433.13,0],[433,0],[250000,0],[100000,150000],[100000,200000]]){const o={};T.selfEmploymentTax(c,se,w,0,o);const ne=.9235*se,x=ne<400?0:.124*Math.min(ne,Math.max(0,K.wb-w))+.029*ne;console.log('SE',se,w,o.tax.toFixed(2),x.toFixed(2));}
const solo=(se,age,p)=>{const o={};T.selfEmploymentTax(c,se,0,0,o);const r=Cn.retirementContributions(E.ctxOf(E.inputsOf({singlePerson:true,ageA:age,profitSharingPctA:p,k401TypeA:'traditional',iraTypeA:'traditional'})),{wageA:0,wageB:0,age,ageB:null,singlePerson:true,limitFactor:1,seA:se,seMainA:se,halfA:o.half});return [r.soloPlanCutA.toFixed(2),r.soloIraCutA.toFixed(2),'C',(se-o.half).toFixed(2),'20% of C',((se-o.half)*.2).toFixed(2)]};
for(const a of [[100000,45,25],[100000,62,25],[300000,45,25],[300000,62,25],[20000,45,25]])console.log('Solo',a,...solo(...a));
// RMD uniform
const uni={72:27.4,73:26.5,74:25.5,75:24.6,76:23.7,77:22.9,78:22.0,79:21.1,80:20.2,81:19.4,82:18.5,83:17.7,84:16.8,85:16.0,86:15.2,87:14.4,88:13.7,89:12.9,90:12.2,91:11.5,92:10.8,93:10.1,94:9.5,95:8.9,96:8.4,97:7.8,98:7.3,99:6.8,100:6.4,101:6.0,102:5.6,103:5.2,104:4.9,105:4.6,106:4.3,107:4.1,108:3.9,109:3.7,110:3.5};
for(const a in uni)if(D.rmdDivisor(+a)!==uni[a])console.log('RMD divisor',a,D.rmdDivisor(+a),uni[a]);
console.log(JSON.stringify(Array.from({length:121},(_,i)=>D.singleLifeFactor(i))));
