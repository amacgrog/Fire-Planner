// Whole plans: the GIS in each year's row against the ESDC table at that year's own income (income and table both in the year's money).
import fs from 'node:fs';const R=new URL('../../../../src/',import.meta.url).pathname;const L=r=>import(R+r);
const Real=Date,PIN=Real.UTC(2026,5,15,12);globalThis.Date=class extends Real{constructor(...a){a.length?super(...a):super(PIN)}static now(){return PIN}};
const {normalizeState}=await L('canada/core/inputs/normalize-state.js'),store=await L('shared/core/store.js'),{storeContext}=await L('canada/core/projection/store-context.js'),{simulateFresh}=await L('shared/core/projection/simulate.js');
const T=JSON.parse(fs.readFileSync(new URL('../../../sources/',import.meta.url).pathname+'gis-tables-2026q4.json'));const look=(k,x)=>{for(const [a,b,m] of T[k])if(x>=a&&x<b+.01)return 12*m;return 0};
const D=(await L('canada/core/inputs/defaults.js')).defaults;

const base={...D,province:'on',incomeA:0,incomeB:0,ageA:66,ageB:66,retireAgeA:66,retireAgeB:66,spending:30000,taxable:0,hysa:0,cash:0,rent:0,homeValue:0,mortgageBalance:0,maintenance:0,dividendYield:0,lifestyle:0,cppStartAgeA:60,cppStartAgeB:60,cppBenefitBasisA:'atClaim',cppBenefitBasisB:'atClaim',oasBenefitBasisA:'atClaim',oasBenefitBasisB:'atClaim',pensionSplitEnabled:true};
const cases={single:{singlePerson:true,cppMonthlyA:500,rrspA:120000,tfsaA:200000,rrspB:0,tfsaB:0,spending:28000},
 couple:{singlePerson:false,cppMonthlyA:500,cppMonthlyB:300,rrspA:80000,rrspB:0,tfsaA:300000,tfsaB:0,spending:42000},
 couple2:{singlePerson:false,cppMonthlyA:700,cppMonthlyB:500,rrspA:300000,rrspB:0,tfsaA:50000,tfsaB:0,spending:52000},
 allowance:{singlePerson:false,ageB:61,cppMonthlyA:500,cppMonthlyB:0,rrspA:0,rrspB:0,tfsaA:500000,tfsaB:0,spending:40000}};
for(const [n,c] of Object.entries(cases)){store.assignState(normalizeState({...base,...c}));const s=store.state,out=simulateFresh(),rows=out.rows||out;let bad=0,worst=0,shown=0,paid=0,N=0;
 for(const r of rows){const f=Math.pow(1.025,r.year??r.age-66),i=rows.indexOf(r),F=Math.pow(1+s.inflation/100,i),old=!!c.singlePerson;const aA=66+i,aB=old?0:(s.ageB+i);
  const inc=((c.cppMonthlyA+(old?0:c.cppMonthlyB||0))*12)+(r.traditionalWithdrawn+0)/F; // CPP rises with prices
  let g=0;if(old)g=look('table1.gistotal',inc);else if(aB>=65)g=2*look('table2.gistotal',inc);else if(aB>=60){const a=look('table4.alwtotal',inc);g=a+look('table4.gistotal',inc)}else g=look('table3.gistotal',inc);
  const p=(r.benefitGis+r.benefitAllowance)/F,d=p-g;N++;if(p>0)paid++;if(Math.abs(d)>40)bad++;if(Math.abs(d)>Math.abs(worst))worst=d;
  if((i<2||Math.abs(d)>40&&shown++<3))console.log(n,'year',i,'age',aA,'income',Math.round(inc),'GIS+Allow',Math.round(p),'table',Math.round(g),'rmd',Math.round(r.rmd/F),'wd',Math.round(r.traditionalWithdrawn/F))}
 console.log('==',n,N,'years, paid in',paid,'over $40:',bad,'worst',worst.toFixed(0))}
