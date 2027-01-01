// CPP and OAS for a year: the start-age factors, the 75-plus step, and the survivor's CPP

import { BENEFIT_RULES } from '../benefits/benefit-rules.js';
import { countKids } from '../benefits/benefits.js';
import { figuresFor } from '../tax/year-tables.js';
import { dependentsInYear } from '../../../shared/core/inputs/lists.js';

  // The months from 65 to a start age, held to the range the benefit can start in (CPP 60 to 70, QPP 60 to 72, OAS 65 to 70).
  const monthsFrom65 = (age, lo, hi = 70) => Math.round((Math.min(hi, Math.max(lo, age)) - 65) * 12);
  // CPP start-age factor (canada.ca "CPP retirement pension: When to start your pension", read 2026-12-26): 0.6% less for each month
  // before 65 (36% less at 60), 0.7% more for each month after 65 (42% more at 70).
  export function cppStartFactor(startAge) {
    const m = monthsFrom65(startAge, 60);
    return (1000 + (m < 0 ? 6 : 7) * m) / 1000;
  }
  // QPP start-age factor (Act respecting the Quebec Pension Plan, CQLR c. R-9, s. 120.1, read 2026-12-26): before 65, 0.5% less a month and
  // up to 0.1% more, by the size of the pension (`share`: the base pension at 65 as a share of the largest one); after 65, 0.7% more a month
  // up to 72 (58.8%). At the maximum pension that is the 64% at 60 Retraite Quebec prints.
  export function qppStartFactor(startAge, share) {
    const m = monthsFrom65(startAge, 60, QPP_LAST_START);
    return m < 0 ? 1 + (0.005 + 0.001 * Math.min(1, share)) * m : (1000 + 7 * m) / 1000;
  }
  export const QPP_LAST_START = 72;
  // The latest age the plan's CPP or QPP can start: a Quebec resident's pension is read as the QPP's.
  export const cppStartAgeMax = (inputs) => (inputs.province === 'qc' ? QPP_LAST_START : 70);
  export function clampCppStartAges(s) {
    const max = cppStartAgeMax(s);
    for (const k of ['cppStartAgeA', 'cppStartAgeB']) if (Number(s[k]) > max) s[k] = max;
  }
  // The factor for a monthly amount at 65, by the province's plan.
  const startFactor = (inputs, startAge, at65, taxYear) =>
    inputs.province === 'qc' ? qppStartFactor(startAge, at65 / figuresFor(taxYear).qpp.baseMax) : cppStartFactor(startAge);
  // OAS start-age factor (canada.ca "Old Age Security: When to start your pension", read 2026-12-26): 0.6% more for each month after
  // 65, at most 36% at 70. It cannot start before 65.
  export function oasStartFactor(startAge) {
    return (1000 + 6 * monthsFrom65(startAge, 65)) / 1000;
  }
  // OAS 75-plus step: the pension is increased 10 percent from age 75 (permanent since July 2022; the ESDC
  // maximums of January 2027 are 765.55 a month at 65 to 74 and 842.11 at 75 and over). The OAS
  // input is the 65 to 74 amount in today's dollars; this factor is applied by the partner's actual age.
  export function oasAgeFactor(age) {
    const f = BENEFIT_RULES.oas.ageFactors;
    return age >= f[0].from ? f[0].factor : 1;
  }
  // A partner's yearly CPP and OAS in today's dollars once started, before the 75-plus step. The basis inputs say what the entered
  // amount is: 'atClaim' the amount at the start age, taken as it is; 'at65' (a new plan's default) the amount at 65, moved to the start age
  // (and first raised for what an early start gains, where the estimate gave it: earlyGain).
  export function cppYearly(inputs, p, taxYear) {
    const a = p === 'A',
      at65 = (a ? inputs.cppBenefitBasisA : inputs.cppBenefitBasisB) === 'at65',
      start = a ? inputs.cppStartAgeA : inputs.cppStartAgeB,
      monthly = (a ? inputs.cppMonthlyA : inputs.cppMonthlyB) * (at65 ? earlyGain(a ? inputs.cppEarlyA : inputs.cppEarlyB, start) : 1),
      yearly = monthly * 12;
    return at65 ? yearly * startFactor(inputs, start, monthly, taxYear) : yearly;
  }
  // The average behind a pension ends at its start, so for somebody who stops work early a start before 65 leaves empty years out (CPP
  // s. 49(b)(iii); QPP s. 101). `gains`: cppEarlyA/B, the factor at 60 to 64 (cpp-estimate.js), or null; a part year lies between its neighbours.
  function earlyGain(gains, start) {
    if (!gains || start >= 65) return 1;
    const x = Math.max(0, start - 60),
      i = Math.floor(x),
      next = i < 4 ? gains[i + 1] : 1;
    return gains[i] + (next - gains[i]) * (x - i);
  }
  export function oasYearly(inputs, p) {
    const a = p === 'A',
      yearly = (a ? inputs.oasMonthlyA : inputs.oasMonthlyB) * 12;
    return (a ? inputs.oasBenefitBasisA : inputs.oasBenefitBasisB) === 'at65' ? yearly * oasStartFactor(a ? inputs.oasStartAgeA : inputs.oasStartAgeB) : yearly;
  }
  // What a partial OAS pension falls short of the full one, a year in today's dollars, at 65 (no late-start increase, no 75-plus step): the GIS
  // makes it up (benefitsFor). An amount within 4% of the latest maximum is read as a full pension: it may be a maximum typed in a year or two ago.
  export function oasShort(inputs, p, full) {
    const a = p === 'A',
      monthly = a ? inputs.oasMonthlyA : inputs.oasMonthlyB,
      at65 = (a ? inputs.oasBenefitBasisA : inputs.oasBenefitBasisB) === 'at65' ? monthly : monthly / oasStartFactor(a ? inputs.oasStartAgeA : inputs.oasStartAgeB);
    return at65 > 0 && at65 <= full * 0.96 ? (full - at65) * 12 : 0;
  }
  // The CPP survivor's pension (Canada Pension Plan, R.S.C. 1985, c. C-8, s. 58, Justice Canada's consolidation
  // of 2026-10-31, read 2026-12-26). Its flat rate under 65, and the most a base pension and the base part of a survivor's pension
  // come to together, are `cpp` in the year tables (year-tables.js). Checked against ESDC's 2026 maxima: 803.54 under 65,
  // 904.59 at 65 and over, and 1,531.56 together with the survivor's own pension at 65.
  export const CPP_SURVIVOR = { shareUnder65: 0.375, share65: 0.6, offset: 0.4 };
  // The QPP's (CQLR c. R-9, s. 133 and 134, read 2026-12-26): the CPP's shares of the base pension, half of the enhancement at any age, and
  // under 65 a fixed part that depends on the survivor's age and children. The published maximum of each age is a cap, under 65 on the fixed
  // part too (`qpp` in year-tables.js).
  const QPP_ENHANCED_SHARE = 0.5;
  // The base part of it, a month, without the fixed part, for a survivor whose own pension has started (s. 136 under 65, s. 136.1 from 65;
  // LegisQuebec, up to date to 2026-10-15, read 2026-12-29). `theirBase`: the deceased's base pension at 65; `ownBase`: the survivor's own,
  // which counts as paid, early or late; the largest base pension is moved to the survivor's start age too (s. 116.6 and 120.1, ratio of one).
  function qppBesideOwn(theirBase, ownBase, baseMax, startAge, age) {
    const paid = ownBase * qppStartFactor(startAge, ownBase / baseMax),
      room = Math.max(0, baseMax * qppStartFactor(startAge, 1) - paid),
      under65 = CPP_SURVIVOR.shareUnder65 * theirBase;
    return Math.min(room, age >= 65 ? Math.max(under65, CPP_SURVIVOR.share65 * theirBase - CPP_SURVIVOR.offset * paid) : under65);
  }
  // The fixed part under 65, less what it and the rest of the survivor's pension (`rest`) come to above the published maximum.
  function qppFlat(Q, age, withChildren, rest) {
    const [fixed, max] = age >= 45 ? [Q.fixed45, Q.survivor45] : withChildren ? [Q.fixedParent, Q.survivorParent] : [Q.fixedYoung, Q.survivorYoung];
    return Math.min(fixed, max - rest);
  }
  // A partner's monthly CPP at 65 in today's dollars: what the Act works a survivor's pension out from, whatever age they started (the average
  // behind it ends at the start, so an early start's gain is in it).
  function cppAt65(inputs, p, taxYear) {
    const a = p === 'A',
      amount = a ? inputs.cppMonthlyA : inputs.cppMonthlyB;
    const start = a ? inputs.cppStartAgeA : inputs.cppStartAgeB;
    if ((a ? inputs.cppBenefitBasisA : inputs.cppBenefitBasisB) === 'at65') return amount * earlyGain(a ? inputs.cppEarlyA : inputs.cppEarlyB, start);
    if (inputs.province !== 'qc') return amount / cppStartFactor(start);
    // The QPP's early factor depends on the amount at 65 itself: at the largest reduction or above it, else the root of
    // x (1 - 0.005 m) - 0.001 m x^2 / baseMax = amount.
    const { baseMax } = figuresFor(taxYear).qpp,
      m = -monthsFrom65(start, 60, QPP_LAST_START);
    if (m <= 0) return amount / qppStartFactor(start, 1);
    const top = amount / qppStartFactor(start, 1);
    if (top >= baseMax) return top;
    const b = 1 - 0.005 * m,
      k = (0.001 * m) / baseMax;
    return (b - Math.sqrt(b * b - 4 * k * amount)) / (2 * k);
  }
  // One part of the survivor's pension before the maximum: the share of the deceased's part less the offset, 40% of it or, if smaller,
  // 40% of the survivor's own part.
  const survivorPart = (share, own) => share - CPP_SURVIVOR.offset * Math.min(share, own);
  // The survivor's yearly CPP in today's dollars at `age` (in Quebec the QPP: qppBesideOwn): their own pension once started, and the survivor's pension (s. 58(1) and
  // (2)). The one amount entered is read as base pension up to `baseMax` and as the enhancement above it (which has no maximum). Where
  // an early start reduced the survivor's own pension, the reduction does not apply to the part of it that the survivor's pension was
  // cut by (s. 46(5)). No survivor's pension when the deceased's amount is 0.
  // `taxYear`: the plan's first year (the QPP's figures follow it).
  export function survivorCppYearly(inputs, survivor, age, taxYear) {
    return cppWithSurvivor(inputs, survivor, age, cppAt65(inputs, survivor === 'A' ? 'B' : 'A', taxYear), true, taxYear);
  }
  // The same for a single person who is already widowed (cppWidowed): the late spouse's monthly CPP at 65 is entered, not modeled.
  // Paid from the start of the plan. `ownStarted` false: what was paid before their own pension started.
  export function widowedCppYearly(inputs, age, ownStarted, taxYear) {
    return cppWithSurvivor(inputs, 'A', age, inputs.cppLateSpouseMonthly, ownStarted, taxYear);
  }
  export const isWidowed = (inputs) => inputs.singlePerson && inputs.cppWidowed === true;
  function cppWithSurvivor(inputs, survivor, age, theirs, ownStarted, taxYear) {
    const a = survivor === 'A',
      startAge = a ? inputs.cppStartAgeA : inputs.cppStartAgeB,
      started = ownStarted && age >= startAge,
      paid = started ? cppYearly(inputs, survivor, taxYear) : 0;
    if (!(theirs > 0)) return paid;
    const Y = figuresFor(taxYear),
      Q = inputs.province === 'qc' ? Y.qpp : null,
      baseMax = Q === null ? Y.cpp.baseMax : Q.baseMax,
      own = started ? cppAt65(inputs, survivor, taxYear) : 0,
      ownBase = Math.min(own, baseMax),
      theirBase = Math.min(theirs, baseMax),
      share = age >= 65 ? CPP_SURVIVOR.share65 : CPP_SURVIVOR.shareUnder65;
    if (Q !== null) {
      const whole = (own > 0 ? qppBesideOwn(theirBase, ownBase, baseMax, startAge, age) : share * theirBase) + QPP_ENHANCED_SHARE * (theirs - theirBase);
      if (age >= 65) return paid + Math.min(whole, Q.survivor65) * 12;
      const withChildren = age < 45 && countKids(dependentsInYear(inputs, taxYear + Math.floor(age - (a ? inputs.ageA : inputs.ageB))), 0, 17) > 0;
      return paid + (whole + qppFlat(Q, age, withChildren, whole)) * 12;
    }
    const pension = Math.min(survivorPart(share * theirBase, ownBase), baseMax - ownBase) + survivorPart(share * (theirs - theirBase), own - ownBase),
      cutBy = Math.min(own, share * theirBase + share * (theirs - theirBase) - pension),
      restored = cutBy * Math.max(0, 1 - cppStartFactor(startAge));
    return paid + (pension + restored + (age < 65 ? Y.cpp.flat : 0)) * 12;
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
    let cppA = (isWidowed(inputs) ? widowedCppYearly(inputs, age, true, ctx.taxYear) : age >= inputs.cppStartAgeA ? cppYearly(inputs, 'A', ctx.taxYear) : 0) * factor,
      cppB = singlePerson
        ? 0
        : (ageB >= inputs.cppStartAgeB ? cppYearly(inputs, 'B', ctx.taxYear) : 0) * factor;
    let oasGrossA = (age >= inputs.oasStartAgeA ? oasYearly(inputs, 'A') * oasAgeFactor(age) : 0) * factor,
      oasGrossB = singlePerson
        ? 0
        : (ageB >= inputs.oasStartAgeB ? oasYearly(inputs, 'B') * oasAgeFactor(ageB) : 0) * factor;
    if (isSurvivorPeriod) {
      // OAS is never inherited (7N N9): the survivor keeps their OWN OAS, with their own start age and their own 75-plus step (none
      // before their start age; a survivor under 65 may get the Allowance for the Survivor instead, see benefitsFor).
      const survivorCpp = survivorCppYearly(inputs, deceasedIsA ? 'B' : 'A', deceasedIsA ? ageB : age, ctx.taxYear) * factor;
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
