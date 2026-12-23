import { loadEngine } from '/home/user/Fire-Planner/tests/helpers/engine-node.mjs';
export function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function household(seed){
  const r=rng(seed*7919+13), pick=(...a)=>a[Math.floor(r()*a.length)], b=(p)=>r()<p, rd=(lo,hi,s)=>Math.round((lo+r()*(hi-lo))/s)*s;
  const single=b(.45), ageA=pick(50,53,55,57,59,60,61,62,63,64), ageB=ageA+pick(-9,-6,-3,0,2,4,7);
  const retA=ageA+pick(0,0,0,1,3,5,2.5), retB=ageB+pick(0,0,0,2,4,3.5);
  const conv=b(.6), tags=[];
  const p={singlePerson:single,filingStatus:'mfj',ageA,ageB,retireAgeA:retA,retireAgeB:retB,lifeExpectancyA:pick(85,90,95),lifeExpectancyB:pick(85,90,95),
   stateTax:pick('ny','ca','tx','fl','ma','pa','il','mn','nj','or','wi','co'),acaEnabled:true,acaEnhanced:false,medicaidWhenEligible:b(.8),
   spending:rd(35000,140000,1000),taxable:rd(100000,2000000,10000),basisRatio:pick(20,50,80,100),cash:rd(0,150000,5000),
   trad401kA:rd(100000,1200000,10000),trad401kB:single?0:rd(0,900000,10000),tradIraA:rd(0,500000,10000),tradIraB:0,rothIraA:rd(0,300000,10000),rothIraB:0,roth401kA:0,
   incomeA:rd(50000,150000,1000),incomeB:rd(40000,150000,1000),healthcare:pick(9000,18000,26000),
   ssMonthlyA:rd(800,3500,50),ssStartAgeA:pick(62,62,63,65,67,70),ssMonthlyB:rd(500,3000,50),ssStartAgeB:pick(62,63,67,70),
   rothConvEnabled:conv,rothConvStartAge:ageA,rothConvEndAge:pick(64,70,74),rothConvBracket:pick(12,22,24),
   ruleOf55A:b(.4),withdrawalTiming:pick('mid','mid','end','start'),smoothWithdrawals:b(.2),guardrailsEnabled:b(.2),bondYears:pick(0,4),
   tenure:pick('own','rent'),mortgage:pick(0,200000),mortgagePrincipal:300000,mortgageYears:pick(5,15,25),homeValue:pick(300000,600000)};
  if(!p.mortgage)p.mortgageYears=0;
  const inc=[],one=[];
  if(b(.25)){inc.push({name:'',amount:rd(5000,60000,1000),startAge:ageA,endAge:pick(62,64,67),followGrowth:false,growth:0,owner:'A',kind:'self',contribute:b(.3),deferralType:'traditional',deferralPct:10,profitSharingPct:10,healthPremium:pick(0,0,6000)});tags.push('self');}
  if(b(.15)){inc.push({name:'',amount:rd(5000,40000,1000),startAge:pick(55,60,62),endAge:99,followGrowth:false,growth:1,owner:'A',kind:'other'});tags.push('other');}
  if(b(.25)){one.push({age:ageA+pick(0,1,3,5),amount:rd(50000,500000,10000),kind:pick('inheritedTrad','inheritedTrad','inheritedRoth'),owner:'A'});tags.push('inh');}
  if(b(.1)){one.push({age:ageA+pick(1,3),amount:rd(20000,100000,1000),kind:pick('gain','ordinary'),owner:'A'});}
  if(b(.25)){p.children=[{birthYear:pick(2008,2012,2016,2020),student:b(.5)}];if(b(.4))p.children.push({birthYear:2014,student:false});tags.push('kids');}
  if(!single&&b(.3)){p.survivorEnabled=true;p.survivorPartner=pick('A','B');p.survivorDeathAge=(p.survivorPartner==='A'?ageA:ageB)+pick(2,4,8);tags.push('surv');}
  if(b(.25)){p.pensionCoverage=single?'A':pick('A','both');p.pensionYearlyA=rd(5000,40000,1000);p.pensionStartAgeA=pick(55,60,62,65);tags.push('pens');}
  if(!single&&b(.12)){p.filingStatus='single';p.marryLater=b(.5);p.marriageAgeA=ageA+3;tags.push('2ret');}
  if(b(.2))p.lumpExpenses=[{amount:rd(20000,120000,5000),age:ageA+pick(1,2,4)}];
  if(b(.2)){p.irmaaPriorKnown=true;p.irmaaMagiPrior2=rd(50000,400000,1000);p.irmaaMagiPrior1=rd(50000,400000,1000);}
  p.incomeSources=inc;p.oneTimeIncome=one;
  if(b(.15))p.tradIraBasisPctA=40;
  if(b(.15))p.sepp72tIraA=true;
  return{p,tags};
}
export async function engines(){
  const o={};for(const m of ['off','dry',null]){const E=await loadEngine({acaRetryMode:m});o[m??'on']=E;}
  const rp=await o.on.src('us/core/projection/run-projection.js'),ym=await o.on.src('us/core/projection/year-modes.js'),ys=await o.on.src('shared/core/projection/year-sources.js');
  const sim=await o.on.src('shared/core/projection/simulate.js'),hd=await import('/home/user/Fire-Planner/src/shared/core/projection/run-context.js');
  const traced=(E,I,opts={})=>{const trace=[];const ctx=E.ctxOf(I,opts);const s=rp.runProjection(ctx,{mode:ym.STANDARD_MODE,source:ys.standardYearSource(I),retireAgeA:I.retireAgeA,retireAgeB:I.retireAgeB,trace});return{sim:s,rows:s.rows,trace,...E.measure(I,s)}};
  return{o,traced,rp,ym,ys,sim};
}
