// CPP and OAS for a year: the start-age factors, the 75-plus step, and the survivor's CPP

import { BENEFIT_RULES } from '../benefits/benefit-rules.js';

  // The months from 65 to a start age, held to the range the benefit can start in (CPP 60 to 70, OAS 65 to 70).
  const monthsFrom65 = (age, lo) => Math.round((Math.min(70, Math.max(lo, age)) - 65) * 12);
  // CPP start-age factor (canada.ca "CPP retirement pension: When to start your pension", read 2026-12-26): 0.6% less for each month
  // before 65 (36% less at 60), 0.7% more for each month after 65 (42% more at 70). PLACEHOLDER 2 (docs/canada-figures-to-check.md): the
  // QPP uses the same factors here (its own reduction is said to run from 0.5% to 0.6% a month with the pension's size).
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
  // The CPP survivor's pension, in 2026 dollars a month (Canada Pension Plan, R.S.C. 1985, c. C-8, s. 58, Justice Canada's consolidation
  // of 2026-10-31, read 2026-12-26). `flat`: the flat rate under 65 (ESDC "Maximum Benefit Amounts", January to March 2026). `baseMax`:
  // the most a base pension and the base part of a survivor's pension come to together, 25% of a twelfth of the average earnings
  // ceiling of 2022 to 2026 (64,900, 66,600, 68,500, 71,300 and 74,600, CRA). Checked against ESDC's 2026 maxima: 803.54 under 65,
  // 904.59 at 65 and over, and 1,531.56 together with the survivor's own pension at 65.
  // PLACEHOLDER 1 (docs/canada-figures-to-check.md): Quebec uses these too; the QPP has its own survivor's pension.
  export const CPP_SURVIVOR = { flat: 238.17, shareUnder65: 0.375, share65: 0.6, offset: 0.4, baseMax: 1441.25 };
  // A partner's monthly CPP at 65 in today's dollars: what the Act works a survivor's pension out from, whatever age they started.
  function cppAt65(inputs, p) {
    const a = p === 'A',
      amount = a ? inputs.cppMonthlyA : inputs.cppMonthlyB;
    return (a ? inputs.cppBenefitBasisA : inputs.cppBenefitBasisB) === 'at65' ? amount : amount / cppStartFactor(a ? inputs.cppStartAgeA : inputs.cppStartAgeB);
  }
  // One part of the survivor's pension before the maximum: the share of the deceased's part less the offset, 40% of it or, if smaller,
  // 40% of the survivor's own part.
  const survivorPart = (share, own) => share - CPP_SURVIVOR.offset * Math.min(share, own);
  // The survivor's yearly CPP in today's dollars at `age`: their own pension once started, and the survivor's pension (s. 58(1) and
  // (2)). The one amount entered is read as base pension up to `baseMax` and as the enhancement above it (which has no maximum). Where
  // an early start reduced the survivor's own pension, the reduction does not apply to the part of it that the survivor's pension was
  // cut by (s. 46(5)). No survivor's pension when the deceased's amount is 0.
  export function survivorCppYearly(inputs, survivor, age) {
    return cppWithSurvivor(inputs, survivor, age, cppAt65(inputs, survivor === 'A' ? 'B' : 'A'));
  }
  // The same for a single person who is already widowed (cppWidowed): the late spouse's monthly CPP at 65 is entered, not modeled.
  // Paid from the start of the plan. `ownStarted` false: what was paid before their own pension started.
  export function widowedCppYearly(inputs, age, ownStarted = true) {
    return cppWithSurvivor(inputs, 'A', age, inputs.cppLateSpouseMonthly, ownStarted);
  }
  export const isWidowed = (inputs) => inputs.singlePerson && inputs.cppWidowed === true;
  function cppWithSurvivor(inputs, survivor, age, theirs, ownStarted = true) {
    const a = survivor === 'A',
      startAge = a ? inputs.cppStartAgeA : inputs.cppStartAgeB,
      started = ownStarted && age >= startAge,
      paid = started ? cppYearly(inputs, survivor) : 0;
    if (!(theirs > 0)) return paid;
    const { baseMax } = CPP_SURVIVOR,
      own = started ? cppAt65(inputs, survivor) : 0,
      ownBase = Math.min(own, baseMax),
      theirBase = Math.min(theirs, baseMax),
      share = age >= 65 ? CPP_SURVIVOR.share65 : CPP_SURVIVOR.shareUnder65,
      pension =
        Math.min(survivorPart(share * theirBase, ownBase), baseMax - ownBase) +
        survivorPart(share * (theirs - theirBase), own - ownBase),
      cutBy = Math.min(own, share * theirs - pension),
      restored = cutBy * Math.max(0, 1 - cppStartFactor(startAge));
    return paid + (pension + restored + (age >= 65 ? 0 : CPP_SURVIVOR.flat)) * 12;
  }
  // The price factor of the CPP and OAS in a year: the benefit cut's (benefitCutPct) from January of its year.
  export function benefitPrices(ctx, year, prices) {
    const { benefitCutPct: cut, benefitCutYear } = ctx.inputs;
    return cut > 0 && ctx.taxYear + year >= benefitCutYear ? (prices * (100 - cut)) / 100 : prices;
  }
  // CPP and OAS (gross, before the OAS recovery tax that personTaxCA charges) for the year: each partner's own
  // benefit once they reach their start age, inflated by `factor`. In the
  // survivor period the survivor has their own CPP with the CPP survivor's pension (survivorCppYearly) and their OWN OAS (never
  // inherited; 7N N9). A single person who is already widowed has the survivor's pension from the first year (widowedCppYearly).
  // `year` is the projection year: the benefit-cut what-if (benefitCutPct, benefitPrices) scales both benefits from January of benefitCutYear on.
  export function cppAndOasIncome(ctx, { age, ageB, singlePerson, factor: prices, isSurvivorPeriod, deceasedIsA, year }) {
    const inputs = ctx.inputs,
      factor = benefitPrices(ctx, year, prices);
    let cppA = (isWidowed(inputs) ? widowedCppYearly(inputs, age) : age >= inputs.cppStartAgeA ? cppYearly(inputs, 'A') : 0) * factor,
      cppB = singlePerson
        ? 0
        : (ageB >= inputs.cppStartAgeB ? cppYearly(inputs, 'B') : 0) * factor;
    let oasGrossA = (age >= inputs.oasStartAgeA ? oasYearly(inputs, 'A') * oasAgeFactor(age) : 0) * factor,
      oasGrossB = singlePerson
        ? 0
        : (ageB >= inputs.oasStartAgeB ? oasYearly(inputs, 'B') * oasAgeFactor(ageB) : 0) * factor;
    if (isSurvivorPeriod) {
      // OAS is never inherited (7N N9): the survivor keeps their OWN OAS, with their own start age and their own 75-plus step (none
      // before their start age; a survivor under 65 may get the Allowance for the Survivor instead, see benefitsFor).
      const survivorCpp = survivorCppYearly(inputs, deceasedIsA ? 'B' : 'A', deceasedIsA ? ageB : age) * factor;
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
