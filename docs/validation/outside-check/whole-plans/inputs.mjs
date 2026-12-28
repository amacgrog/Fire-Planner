// One household of households.json / conversions-markets.json as this planner's inputs, and its pinned conversions as an amount map (age ->
// nominal dollars, or null). Shared by ours.mjs and tests/unit/us/outside-answers.test.js, so both run the very same plan.
export function householdInputs(h, C, st) {
  const two = h.ages.length === 2, m = h.mortgage;
  return {
    stateTax: st, singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: h.ages[0], retireAgeA: h.retire[0], lifeExpectancyA: h.deathA ? h.ages[0] + h.end[1] - h.ages[1] : h.end[0],
    ...(two && { ageB: h.ages[1], retireAgeB: h.retire[1], lifeExpectancyB: h.end[1] }),
    incomeA: h.wages[0], incomeB: h.wages[1] || 0, incomeGrowth: C.infl, spending: h.spend, taxable: h.taxable, basisRatio: h.basisPct,
    trad401kA: h.deferral[0] ? h.trad[0] : 0, trad401kB: h.deferral[1] ? h.trad[1] : 0, tradIraA: h.deferral[0] ? 0 : h.trad[0], tradIraB: h.deferral[1] ? 0 : h.trad[1] || 0,
    rothIraA: h.roth[0], rothIraB: h.roth[1] || 0, rothIraBasisA: h.roth[0] || 1, rothIraBasisB: h.roth[1] || 1, roth401kA: 0, roth401kB: 0, cash: 0, cashReserve: 0, bondYears: 0,
    // deferrals grow with pay here: the percent of the 2026 limit that gives the 2026 dollars (24,500; catch-up set to zero)
    k401PctA: (100 * h.deferral[0]) / 24500, k401PctB: (100 * (h.deferral[1] || 0)) / 24500, catchupPctA: 0, catchupPctB: 0, iraPctA: 0, iraPctB: 0,
    returnRate: C.ret, bondReturn: C.ret, hysaRate: C.ret, inflation: C.infl, medicalInflation: 0, dividendYield: C.div, qualifiedDivPct: 100, withdrawalTiming: 'start',
    ssMonthlyA: h.pia[0], ssStartAgeA: h.claim[0], ssBenefitBasisA: 'pia', ssMonthlyB: h.pia[1] || 0, ssStartAgeB: h.claim[1] || 67, ssBenefitBasisB: 'pia',
    pensionCoverage: h.pension ? 'a' : 'none', pensionYearlyA: h.pension, pensionStartAgeA: h.pensionAge,
    healthcare: h.aca, acaEnabled: h.aca > 0, healthPremiumA: 0, healthPremiumB: 0, medicareYearly: C.partB * h.ages.length, irmaaPriorKnown: true, irmaaMagiPrior1: 0, irmaaMagiPrior2: 0,
    cliffGuardEnabled: false, rothConvEnabled: !!h.conv, ...(h.conv && { rothConvStartAge: h.conv.from, rothConvEndAge: h.conv.to }),
    ...(m ? { tenure: 'own', homeValue: h.home, homeGrowth: C.infl, mortgagePrincipal: m.bal, mortgage: m.bal, mortgageRate: m.rate, mortgageYears: m.years, maintenance: 0, propertyTax: 0, homeInsurance: 0 } : { tenure: 'rent', rent: 0 }),
    ...(h.deathA && { survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: h.deathA + 1, survivorSpendingPct: h.survivorPct }), 
  };
}
export const conversionMap = (h) =>
  h.conv ? new Map(Array.from({ length: h.conv.to - h.conv.from + 1 }, (_, i) => [h.conv.from + i, h.conv.amount])) : null;
