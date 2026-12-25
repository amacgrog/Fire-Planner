// seeded random households
export function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
export function household(seed){
 const r=rng(seed*7919+13),I=(a,b)=>a+Math.floor(r()*(b-a+1)),P=(p)=>r()<p,C=(a)=>a[Math.floor(r()*a.length)],K=(a,b)=>I(a,b)*1000;
 const single=P(.35),ageA=I(24,78),ageB=Math.max(20,Math.min(85,ageA+I(-12,12)));
 const h={singlePerson:single,stateTax:C(['tx','tx','ca','ma','ny','pa','il','oh']),ageA,ageB,
 lifeExpectancyA:Math.max(ageA+3,I(82,100)),lifeExpectancyB:Math.max(ageB+3,I(82,100)),
 retireAgeA:P(.3)?ageA:Math.min(75,ageA+I(0,25)),retireAgeB:P(.3)?ageB:Math.min(75,ageB+I(0,25)),
 incomeA:K(0,320),incomeB:K(0,200),matchA:I(0,8),matchB:I(0,8),profitSharingPctA:C([0,0,5]),k401TypeA:C(['traditional','roth']),k401TypeB:C(['traditional','roth']),
 k401PctA:I(0,100),k401PctB:I(0,100),catchupPctA:I(0,100),catchupPctB:I(0,100),iraPctA:I(0,100),iraPctB:I(0,100),iraTypeA:C(['traditional','roth']),iraTypeB:C(['traditional','roth']),
 iraBackdoorA:P(.2),iraBackdoorB:P(.2),megaBackdoor:P(.2),megaPctA:I(0,100),incomeKindA:C(['wages','wages','wages','self']),incomeKindB:C(['wages','wages','self']),
 spending:K(20,160),incomeGrowth:I(0,50)/10,inflation:I(0,60)/10,medicalInflation:I(0,30)/10,taxable:K(0,1500),basisRatio:I(0,100),
 tradIraA:K(0,900),tradIraB:K(0,500),trad401kA:K(0,900),trad401kB:K(0,500),rothIraA:K(0,300),rothIraB:K(0,300),roth401kA:K(0,200),roth401kB:K(0,100),
 rothIraBasisA:K(0,100),rothIraBasisB:0,roth401kBasisPctA:I(0,100),tradIraBasisPctA:C([0,0,10,40]),tradIraBasisPctB:C([0,0,30]),
 cash:K(0,200),cashReserve:K(0,80),bondYears:C([0,0,2,4,5.5]),bridgeBondYears:C([0,0,0,3]),bondGlideYears:C([0,5,10]),bondStart:C(['build','build','held']),bondBuyStart:C(['retire','now']),bondBuyYears:C([0,0,3]),
 bondSizing:C(['gross','net']),bondCapPct:C([0,20,40]),bondTradPct:I(0,100),bondNowTradPct:C([0,0,20]),bondNowTaxablePct:C([0,0,20]),withdrawalTiming:C(['mid','start','end']),
 smoothWithdrawals:P(.25),cliffGuardEnabled:P(.3),guardrailsEnabled:P(.25),survivorEnabled:!single&&P(.35),survivorPartner:C(['A','B']),survivorSpendingPct:I(50,100),
 returnRate:I(-20,100)/10,bondReturn:I(0,60)/10,hysaRate:I(0,50)/10,dividendYield:I(0,40)/10,qualifiedDivPct:I(0,100),
 tenure:C(['own','own','rent','rentThenBuy']),homeValue:K(100,1200),homeGrowth:I(0,60)/10,mortgagePrincipal:K(0,600),mortgageRate:I(0,80)/10,mortgageYears:C([10,15,30]),extraPrincipal:C([0,0,200,1000]),
 maintenance:K(0,12),propertyTax:K(0,15),propertyTaxGrowth:I(0,50)/10,homeInsurance:K(0,4),homeInsuranceGrowth:I(0,60)/10,rent:I(0,50)*100,rentGrowth:I(0,50)/10,
 ssMonthlyA:I(0,40)*100,ssStartAgeA:I(62,70),ssMonthlyB:I(0,40)*100,ssStartAgeB:I(62,70),ssBenefitBasisA:C(['atClaim','pia']),ssBenefitBasisB:C(['atClaim','pia']),ssBenefitCutPct:C([0,0,22]),
 pensionCoverage:C(['none','a','b','both']),pensionYearlyA:K(0,40),pensionStartAgeA:I(55,70),pensionYearlyB:K(0,30),pensionStartAgeB:I(55,70),
 healthPremiumA:I(0,300),healthPremiumB:I(0,300),healthcare:K(0,30),medicareYearly:K(0,14),acaEnabled:P(.4),acaEnhanced:P(.2),ltcEnabled:P(.2),ltcAgeA:I(75,90),ltcAgeB:I(75,90),
 filingStatus:C(['mfj','mfj','single']),marryLater:!single&&P(.1),marriageAgeA:ageA+I(1,10),rothConvEnabled:P(.35),rothConvStartAge:Math.max(ageA,I(50,65)),rothConvBracket:C([12,22,24]),
 ruleOf55A:P(.2),ruleOf55B:P(.2),sepp72tIraA:P(.12),sepp72tK401B:P(.1),buyAge:ageA+I(0,12),buyCash:P(.3),buyPriceBasis:C(['market','budget']),buyDownPct:I(5,50),buyClosingPct:I(0,5),buyTerm:C([15,30]),buyExtraPrincipal:C([0,300])};
 h.rothConvEndAge=h.rothConvStartAge+I(0,12);h.mortgage=Math.round(h.mortgagePrincipal*r());
 h.survivorDeathAge=(h.survivorPartner==='A'?ageA:ageB)+I(1,25);
 if(P(.3))h.planStartMonth=I(2,12); if(P(.3)&&h.tenure==='rentThenBuy')h.buyMonth=I(2,12);
 const rows=(n,f)=>Array.from({length:P(.35)?I(1,n):0},f);
 h.loans=rows(3,()=>P(.3)?{type:'revolving',balance:K(1,40),rate:I(0,29),minPct:I(0,4),minFloor:I(0,50),payment:C([0,300,900])}:{principal:K(5,200),balance:K(1,100),rate:I(0,12),term:C([3,5,10,15]),extra:C([0,0,100]),...(P(.4)?{startAge:ageA+I(1,15)}:{})});
 h.otherAssets=rows(2,(_,i)=>({type:C(['property','vehicle']),owned:P(.5),buyAge:ageA+I(0,10),price:K(10,500),paid:K(5,300),growth:I(-10,30)/10,depreciation:C([0,10]),carry:K(0,8),sell:P(.5)?ageA+I(1,30):'keep',loan:P(.4)&&i<h.loans.length?i:-1,owner:C(['A','B','joint'])}));
 h.spendingTiers=rows(2,()=>{const a=ageA+I(0,20);return{amount:K(20,150),startAge:a,endAge:a+I(0,20),followGrowth:P(.7),growth:3}});
 h.incomeSources=rows(3,()=>{const a=ageA+I(0,15);return{amount:K(5,120),startAge:a,endAge:a+I(0,15),kind:C(['other','wages','self']),owner:C(['A','B']),contribute:P(.4),deferralType:C(['roth','traditional']),deferralPct:I(0,100),matchPct:I(0,6),afterTaxPct:I(0,50),personalPct:I(0,100),profitSharingPct:I(0,25),healthPremium:C([0,100]),followGrowth:P(.6),growth:2,...(P(.3)?{startMonth:I(2,12)}:{}),...(P(.3)?{endMonth:I(1,11)}:{})}});
 h.incomeChanges=rows(2,()=>({owner:C(['A','B']),unemployed:P(.4),amount:K(0,150),benefitWeekly:I(0,900),weeks:I(0,52),startAge:ageA+I(0,10),endAge:ageA+I(3,25),...(P(.4)?{startMonth:I(2,12)}:{})}));
 h.oneTimeIncome=rows(3,()=>({amount:K(5,400),age:ageA+I(-5,25),flat:P(.3),kind:C(['free','wages','ordinary','gain','inheritedTrad','inheritedRoth','inheritedTrad']),owner:C(['A','B']),gainPct:I(0,100)}));
 h.extraExpenses=rows(2,()=>{const a=ageA+I(0,20);return{amount:K(1,30),startAge:a,endAge:a+I(0,15),followGrowth:P(.7),growth:4}});
 h.lumpExpenses=rows(2,()=>({amount:K(1,90),age:ageA+I(0,20),repeatEvery:C([0,5]),untilAge:85,flat:P(.3)}));
 h.children=rows(3,()=>({birthYear:I(2004,2030),student:P(.5)}));
 return h}
