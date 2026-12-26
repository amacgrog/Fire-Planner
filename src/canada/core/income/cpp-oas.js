// CPP and OAS for a year: the start-age factors, the 75-plus step, and the survivor's CPP

import { BENEFIT_RULES } from '../benefits/benefit-rules.js';

  // The months from 65 to a start age, held to the range the benefit can start in (CPP 60 to 70, OAS 65 to 70).
  const monthsFrom65 = (age, lo) => Math.round((Math.min(70, Math.max(lo, age)) - 65) * 12);
  // CPP start-age factor (canada.ca "CPP retirement pension: When to start your pension", read 2026-12-26): 0.6% less for each month
  // before 65 (36% less at 60), 0.7% more for each month after 65 (42% more at 70). The QPP uses the same factors here; its own page
  // was not read (its reduction runs from 0.5% to 0.6% a month with the pension's size).
  export function cppStartFactor(startAge) {
    const m = monthsFrom65(startAge, 60);
    return (1000 + (m < 0 ? 6 : 7) * m) / 1000;
  }
  // OAS start-age factor (canada.ca "Old Age Security: When to start your pension", read 2026-12-26): 0.6% more for each month after
  // 65, at most 36% at 70. It cannot start before 65.
  export function oasStartFactor(startAge) {
    return (1000 + 6 * monthsFrom65(startAge, 65)) / 1000;
  }
  // OAS 75-plus step: the pension is increased 10 percent from age 75 (permanent since July 2022; the ESDC
  // maximums are 762.50 a month at 65 to 74 and 838.75 at 75 and over, a ratio of exactly 1.10). The OAS
  // input is the 65 to 74 amount in today's dollars; this factor is applied by the partner's actual age.
  export function oasAgeFactor(age) {
    const f = BENEFIT_RULES.oas.ageFactors;
    return age >= f[0].from ? f[0].factor : 1;
  }
  // A partner's yearly CPP and OAS in today's dollars once started, before the 75-plus step. The basis inputs say what the entered
  // amount is: 'atClaim' the amount at the start age, taken as it is; 'at65' (a new plan's default) the amount at 65, moved to the start age.
  export function cppYearly(inputs, p) {
    const a = p === 'A',
      yearly = (a ? inputs.cppMonthlyA : inputs.cppMonthlyB) * 12;
    return (a ? inputs.cppBenefitBasisA : inputs.cppBenefitBasisB) === 'at65' ? yearly * cppStartFactor(a ? inputs.cppStartAgeA : inputs.cppStartAgeB) : yearly;
  }
  export function oasYearly(inputs, p) {
    const a = p === 'A',
      yearly = (a ? inputs.oasMonthlyA : inputs.oasMonthlyB) * 12;
    return (a ? inputs.oasBenefitBasisA : inputs.oasBenefitBasisB) === 'at65' ? yearly * oasStartFactor(a ? inputs.oasStartAgeA : inputs.oasStartAgeB) : yearly;
  }
  // CPP and OAS (gross, before the OAS recovery tax that personTaxCA charges) for the year: each partner's own
  // benefit once they reach their start age, inflated by `factor`. In the
  // survivor period the household keeps the greater CPP (a simplified survivor swap, not the full CPP survivor-benefit rules)
  // and the survivor's OWN OAS (never inherited; 7N N9).
  // `year` is the projection year: the benefit-cut what-if (benefitCutPct) scales both benefits from January of benefitCutYear on.
  export function cppAndOasIncome(ctx, { age, ageB, singlePerson, factor: prices, isSurvivorPeriod, deceasedIsA, year }) {
    const inputs = ctx.inputs,
      cut = inputs.benefitCutPct,
      factor = cut > 0 && ctx.taxYear + year >= inputs.benefitCutYear ? (prices * (100 - cut)) / 100 : prices;
    let cppA = (age >= inputs.cppStartAgeA ? cppYearly(inputs, 'A') : 0) * factor,
      cppB = singlePerson
        ? 0
        : (ageB >= inputs.cppStartAgeB ? cppYearly(inputs, 'B') : 0) * factor;
    let oasGrossA = (age >= inputs.oasStartAgeA ? oasYearly(inputs, 'A') * oasAgeFactor(age) : 0) * factor,
      oasGrossB = singlePerson
        ? 0
        : (ageB >= inputs.oasStartAgeB ? oasYearly(inputs, 'B') * oasAgeFactor(ageB) : 0) * factor;
    if (isSurvivorPeriod) {
      // Simplified survivor-benefit swap: the survivor keeps the greater of the two CPP pensions, not the full CPP survivor rules. A
      // deceased partner whose amount is entered at 65 counts at that amount, whatever age they chose to start: the survivor's pension
      // is worked out from the pension at 65 (canada.ca "Survivor's pension", read 2026-12-26). It counts from the year they would have
      // been 65, or from the death when they had started it: the real one starts at once but is much smaller for a survivor under 65,
      // which is not modeled. An amount entered as paid at the start age has no amount at 65, and counts from that age.
      // OAS is never inherited (7N N9): the survivor keeps their OWN OAS, with their own start age and their own 75-plus step (none
      // before their start age; a survivor under 65 may get the Allowance for the Survivor instead, see benefitsFor). Only the CPP keeps
      // the greater-of simplification.
      if (deceasedIsA && inputs.cppBenefitBasisA === 'at65') cppA = age >= 65 || inputs.survivorDeathAge > inputs.cppStartAgeA ? inputs.cppMonthlyA * 12 * factor : 0;
      else if (!deceasedIsA && inputs.cppBenefitBasisB === 'at65') cppB = ageB >= 65 || inputs.survivorDeathAge > inputs.cppStartAgeB ? inputs.cppMonthlyB * 12 * factor : 0;
      const survivorCpp = Math.max(cppA, cppB);
      if (deceasedIsA) {
        cppA = 0;
        oasGrossA = 0;
        cppB = survivorCpp;
      } else {
        cppB = 0;
        oasGrossB = 0;
        cppA = survivorCpp;
      }
    }
    return { cppA, cppB, oasGrossA, oasGrossB };
  }
