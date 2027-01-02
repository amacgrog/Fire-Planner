// US ACA premium credit, eligibility, household size, healthcare cost, 162(l) deduction

import { stateCodeAt } from '../tax/resident-state.js';
import { qualifyingChildCount } from '../../../shared/core/inputs/lists.js';
import { taxYearOf } from '../tax/federal-rules.js';
import { figures } from '../tax/year-tables.js';
import { taxIndexFactor, medicalGrowth } from '../../../shared/core/projection/year-factors.js';
import { MEDICAID_RULES, medicaidLimit, medicaidWorkIncome, medicaidWorkMet } from './medicaid-rules.js';
import { premiumBase } from './premium-by-age.js';
import { irmaaAppealWindow, irmaaLookbackFiling, irmaaLookbackMagi, irmaaLookbackSplit, irmaaSurcharge, irmaaMagiOf } from './irmaa.js';

  // The enhanced (2021-2025) applicable percentages, IRC 36B(b)(3)(A)(iii): 0% to 150% of the poverty
  // line, then linear within each band to 8.5% at 400%, and 8.5% above it (no cliff).
  const ENHANCED_PTS = [
    [1.5, 0],
    [2.0, 2],
    [2.5, 4],
    [3.0, 6],
    [4.0, 8.5],
  ];
  export function acaExpectedPct(ctx, ratioFpl, enhanced) {
    let pts;
    if (enhanced) {
      if (ratioFpl <= 1.5) return 0;
      pts = ENHANCED_PTS;
    } else {
      const T = figures(ctx);
      if (ratioFpl < 1.33) return T.acaUnder133;
      pts = T.acaPct;
    }
    for (let i = 1; i < pts.length; i++) {
      if (ratioFpl <= pts[i][0]) {
        const [x0, y0] = pts[i - 1],
          [x1, y1] = pts[i];
        return x1 === x0 ? y1 : y0 + ((y1 - y0) * (ratioFpl - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  }
  // Which partners are on the individual (ACA / COBRA / retiree) health market
  // this year: retired, under 65 (Medicare covers them from 65), and without a
  // still-working spouse's employer plan to ride on. While a spouse works,
  // their plan is assumed to cover the retired partner only when the
  // employerCoversSpouse flag for that spouse is set (the default, which makes
  // the pre-65 premium start once BOTH have stopped working); unchecked, the
  // retired partner is on the market from their own retirement date. The
  // household size and MAGI used for the subsidy are the household's on a joint
  // return; per partner with two returns (healthcareCost).
  // Single-person and survivor cases have no spouse's plan to fall back on.
  export function acaEligibility(ctx, c) {
    const { age, ageB, workingA, workingB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB } = c;
    if (singlePerson) return [!workingA && age < 65 && !(isSurvivorPeriod && deceasedIsA), false];
    if (isSurvivorPeriod)
      return [
        !deceasedIsA && !workingA && age < 65,
        !deceasedIsB && !workingB && ageB < 65,
      ];
    return [
      !workingA && age < 65 && (!workingB || !ctx.inputs.employerCoversSpouseB),
      !workingB && ageB < 65 && (!workingA || !ctx.inputs.employerCoversSpouseA),
    ];
  }
  // The ACA tax household: the filer, a spouse while both are alive, and every dependent child the
  // household claims (HealthCare.gov counts tax dependents regardless of age; the model's
  // dependents are the qualifying children of `dependentsInYear`: under 19, or under 24 if a
  // full-time student). The subsidy and the 400%-FPL conversion guard both read this, so they
  // cannot drift apart. The gross premium is not scaled for children: a typed
  // one is what the household actually pays, and the estimate (premium-by-age.js) prices adults only.
  export function acaHouseholdSize(ctx, singlePerson, isSurvivorPeriod, yearIndex) {
    return (singlePerson || isSurvivorPeriod ? 1 : 2) + qualifyingChildCount(ctx.inputs, taxYearOf(ctx, yearIndex));
  }
  // The poverty guidelines the premium credit reads (year-tables.js): the 48 states and DC, Alaska, Hawaii.
  export function fplForHousehold(ctx, size, yearIndex) {
    const st = stateCodeAt(ctx.inputs, yearIndex),
      fpl = figures(ctx).fpl,
      row = st === 'ak' ? fpl.ak : st === 'hi' ? fpl.hi : fpl.states;
    return (row[0] + (Math.max(1, size) - 1) * row[1]) * taxIndexFactor(ctx, yearIndex);
  }
  // The reconciliation kind of a year's premium (the settlement, 162(l)): which of acaNetCost's branches this MAGI takes.
  // 0 no premium; 1 marketplace with an advance credit; 2 marketplace without one (the full premium: under the 100% floor,
  // under the Medicaid line not enrolled, over 400% without the enhanced credit); 3 Medicaid ($0). Same branches and
  // tolerances as acaNetCost.
  export function acaCoverageKind(ctx, magi, householdSize, grossPremium, yearIndex) {
    if (grossPremium <= 0) return 0;
    const ratio = magi > 0 ? magi / fplForHousehold(ctx, householdSize, yearIndex) : 0;
    const mcdLimit = medicaidLimit(stateCodeAt(ctx.inputs, yearIndex));
    if (mcdLimit > 0 && ratio <= mcdLimit + 1e-9) return ctx.inputs.medicaidWhenEligible && medicaidWorkMet(ctx.inputs, taxYearOf(ctx, yearIndex), magi) ? 3 : 2;
    if (ratio < MEDICAID_RULES.ptcFloor - 1e-9) return 2;
    if (!ctx.inputs.acaEnhanced && ratio > 4 + 1e-9) return 2;
    // In the band an advance credit was paid only when the expected contribution is below the premium (1.36B-2(b)(6)(C)):
    // otherwise acaNetCost's min(grossPremium, expected) is the premium itself, no credit, so kind 2.
    return (magi * acaExpectedPct(ctx, ratio, ctx.inputs.acaEnhanced)) / 100 < grossPremium ? 1 : 2;
  }
  // `recon` is a kind from acaCoverageKind: the price on the filed return against the coverage the year was lived in
  // (Treas. Reg. 1.36B-2(b)(6): eligibility for the credit at the final MAGI; (c)(2)(v): a person the Exchange assessed as
  // not eligible for Medicaid keeps the credit). 0 is the in-year price. 3 (Medicaid) costs 0. 1 (advance credit) skips the
  // Medicaid branch and the floor and takes the credit at the final MAGI, with the 400% rule. 2 (no credit) pays the full
  // premium under the Medicaid line (eligible for Medicaid, so no credit), with the floor and the 400% rule as in-year.
  export function acaNetCost(ctx, magi, householdSize, grossPremium, yearIndex, recon = 0) {
    if (grossPremium <= 0) return 0;
    if (recon === 3) return 0;
    const ratio = magi > 0 ? magi / fplForHousehold(ctx, householdSize, yearIndex) : 0;
    if (recon !== 1) {
      // Medicaid and the credit floor (O1). An adult under 65 at or below the state's Medicaid line is
      // eligible for Medicaid and cannot take the credit: $0 when enrolled, else the full premium (which
      // is also the price of failing the work requirement from 2027: a MAGI under medicaidWorkIncome and no
      // child 13 or younger; that bars the credit as well). Below 100% there is no credit in any state.
      // The same 1e-9 tolerance as the 400% line below.
      const mcdLimit = medicaidLimit(stateCodeAt(ctx.inputs, yearIndex));
      if (mcdLimit > 0 && ratio <= mcdLimit + 1e-9) {
        if (recon === 2) return grossPremium;
        return ctx.inputs.medicaidWhenEligible && medicaidWorkMet(ctx.inputs, taxYearOf(ctx, yearIndex), magi) ? 0 : grossPremium;
      }
      if (ratio < MEDICAID_RULES.ptcFloor - 1e-9) return grossPremium;
    }
    // A conversion is sized to land exactly on the 400% line, so the comparison needs a tolerance
    // or a last-bit rounding difference between the two engines would decide the whole premium.
    if (!ctx.inputs.acaEnhanced && ratio > 4 + 1e-9) return grossPremium;
    const expected = (magi * acaExpectedPct(ctx, ratio, ctx.inputs.acaEnhanced)) / 100;
    return Math.min(grossPremium, Math.max(0, expected));
  }
  // Whether Medicaid covers someone's premium in a finished year, for the row (display only: no engine path reads it): '' no, 'income' where
  // the work requirement is met by the year's income, else 'yes'. Read at the realized MAGI (on two returns each partner's own).
  export function medicaidYear(ctx, eligibleA, eligibleB, singlePerson, isSurvivorPeriod, twoReturns, magi, magiA, magiB, year) {
    if (!ctx.inputs.acaEnabled || !(ctx.inputs.healthcareMode === 'state' || ctx.inputs.healthcare > 0) || !(eligibleA || eligibleB)) return '';
    const on = twoReturns
      ? (eligibleA && acaCoverageKind(ctx, magiA, 1 + qualifyingChildCount(ctx.inputs, taxYearOf(ctx, year)), 1, year) === 3) || (eligibleB && acaCoverageKind(ctx, magiB, 1, 1, year) === 3)
      : acaCoverageKind(ctx, magi, acaHouseholdSize(ctx, singlePerson, isSurvivorPeriod, year), 1, year) === 3;
    return !on ? '' : medicaidWorkIncome(ctx.inputs, taxYearOf(ctx, year)) > 0 ? 'income' : 'yes';
  }
  // Scratch: the coverage kinds healthcareCost fills when called with recon -1 (slot 0 the household or A's return, slot 1 B's).
  export const ACA_KIND = [0, 0];
  // One partner's long-term care cost in a year (nominal, a whole year): from their LTC age while alive (`gone`: not in the plan or
  // dead). healthcareCost and the HSA's yearly payment both read it.
  export function ltcCostFor(ctx, yearly, ltcAge, age, gone, factor, year) {
    return (age >= ltcAge && !gone ? yearly : 0) * factor * medicalGrowth(ctx, year);
  }
  // Whether a partner is on Medicare: 65 or more without employer coverage, and in the plan (healthcareCost and the HSA's Part B).
  export function onMedicare(age, employer, gone) {
    return age >= 65 && !employer && !gone;
  }
  // Healthcare and long-term-care cost for the year.
  //  - Pre-65 premium (premiumBase: the typed amount, or the state's price at each partner's age): only for partners on the individual
  //    market (acaEligibleA/B, see acaEligibility). With ACA modeling on it is
  //    run through acaNetCost(), which depends on this year's MAGI estimate
  //    (usesMagiEstimate tells the caller the MAGI iteration must converge);
  //    otherwise it is the flat premium.
  //  - Medicare Part B/D + supplement (ctx.inputs.medicareYearly): per partner,
  //    from max(65, that partner's retirement age); independent of the spouse.
  //  - IRMAA surcharge per Medicare-eligible partner, from the two-year MAGI
  //    lookback on the tiers of the lookback return's filing status; in an
  //    event window (E3, form SSA-44) the lowest of it and this year's / last
  //    year's MAGI (appeal table, see irmaaAppealTable).
  //  - Long-term care once each partner reaches their LTC age.
  // A deceased partner's share drops out in the survivor period.
  // `recon` (B5): 0 is the in-year price; -1 also captures the coverage kinds into ACA_KIND (a side effect, filled only when
  // the ACA branch runs); 1 prices the filed return with reconKindA / reconKindB (see acaNetCost).
  // Months PR 1: `share` (below 1 only in a stub year 0) is the part of the year the plan pays: healthcare, ltc, premA and premB
  // are that share of the year's (each priced on the whole year, the premium credit at the year's MAGI); healthcareFull and
  // ltcFull are the whole year's (the reserve sizing reads them).
  export function healthcareCost(ctx, {
    acaEligibleA,
    acaEligibleB,
    singlePerson,
    isSurvivorPeriod,
    deceasedIsA,
    deceasedIsB,
    workingA,
    workingB,
    factor,
    year,
    age,
    ageB,
    magiProxy,
    irmaaHistory,
    irmaaOneTime = null, // year 0's one-time gains per return, when its MAGI stands in for the returns before the plan
    filing,
    twoReturns = false,
    magiA = 0,
    magiB = 0,
    irmaaHistoryA = null,
    irmaaHistoryB = null,
    twoReturnHistory = null,
    irmaaFilingHistory = null,
    deathYear = Infinity,
    marriedAtDeath = false,
    appeal = null,
    irmaaSsH = 0,
    ssA = 0,
    ssB = 0,
    irmaaStA = 'single',
    recon = 0,
    reconKindA = 0,
    reconKindB = 0,
    share = 1,
  }) {
    const inflate = (amount) => amount * factor * medicalGrowth(ctx, year);
    // An annual `total` shared equally between the two partners (or all Partner
    // A's when single), counting only the partners flagged eligible.
    const sharedCost = (total, eligibleA, eligibleB) =>
      singlePerson
        ? inflate(eligibleA ? total : 0)
        : isSurvivorPeriod
          ? inflate((deceasedIsA ? eligibleB : eligibleA) ? total / 2 : 0)
          : inflate(eligibleA ? total / 2 : 0) + inflate(eligibleB ? total / 2 : 0);
    // Each partner's own premium before any credit (premiumBase), 0 while they are not on the market.
    const fullA = inflate(acaEligibleA ? premiumBase(ctx, age, year, singlePerson) : 0),
      fullB = inflate(acaEligibleB ? premiumBase(ctx, ageB, year, singlePerson) : 0);
    let usesMagiEstimate = false;
    let healthcare;
    // E1c: each person's own part of the premiums on two returns (the 162(l) deduction's base); 0 on one return.
    let premA = 0,
      premB = 0;
    if (ctx.inputs.acaEnabled && (acaEligibleA || acaEligibleB)) {
      if (twoReturns) {
        // Two tax households: A's includes the children A claims; each partner's half of the premium is
        // priced on their own MAGI and poverty line.
        const kids = qualifyingChildCount(ctx.inputs, taxYearOf(ctx, year));
        const ca = acaNetCost(ctx, magiA, 1 + kids, fullA, year, recon === 1 ? reconKindA : 0),
          cb = acaNetCost(ctx, magiB, 1, fullB, year, recon === 1 ? reconKindB : 0);
        if (recon === -1) {
          ACA_KIND[0] = acaCoverageKind(ctx, magiA, 1 + kids, fullA, year);
          ACA_KIND[1] = acaCoverageKind(ctx, magiB, 1, fullB, year);
        }
        healthcare = ca + cb;
        premA = ca;
        premB = cb;
      } else {
        const householdSize = acaHouseholdSize(ctx, singlePerson, isSurvivorPeriod, year);
        const grossPremium = fullA + fullB;
        healthcare = acaNetCost(ctx, magiProxy, householdSize, grossPremium, year, recon === 1 ? reconKindA : 0);
        if (recon === -1) ACA_KIND[0] = acaCoverageKind(ctx, magiProxy, householdSize, grossPremium, year);
      }
      usesMagiEstimate = true;
    } else {
      // acaEligibleA/B already require age < 65, so this flat premium (ACA
      // modeling off, or both partners past 65) stops for a partner at 65;
      // Medicare below is what covers them from then on.
      healthcare = fullA + fullB;
      if (twoReturns) {
        premA = fullA;
        premB = fullB;
      }
    }
    const market = healthcare;
    // Medicare starts at 65 for a partner without employer coverage (workingX here is employer coverage: a W-2 job still
    // worked, or a W-2 stream with a premium): a partner still working at 65
    // is assumed to stay on the employer plan (no late-enrollment penalty,
    // which is not modeled) and to enroll the year they stop working.
    const medicareEligibleA = onMedicare(age, workingA, isSurvivorPeriod && deceasedIsA),
      medicareEligibleB = onMedicare(ageB, workingB, singlePerson || (isSurvivorPeriod && deceasedIsB));
    healthcare += sharedCost(ctx.inputs.medicareYearly, medicareEligibleA, medicareEligibleB);
    if (twoReturns) {
      premA += inflate(medicareEligibleA ? ctx.inputs.medicareYearly / 2 : 0);
      premB += inflate(medicareEligibleB ? ctx.inputs.medicareYearly / 2 : 0);
    }
    // IRMAA applies only to partners actually on Medicare (see above), using the two-year lookback of Medicare's MAGI
    // (irmaaHistory: only the taxable part of Social Security) on the tiers of the lookback return's filing status (E3 decision
    // 1). A lookback year with two returns charges each person on their own MAGI against the single tiers.
    // E3 (spec 5.3): in an appeal window (appeal.eventA/B), a partner whose normal charge is above 0 is charged the lowest of
    // it, this year's MAGI (this pass's estimate: usesMagiEstimate) and, when the event's E was last year, last year's realized
    // MAGI; a candidate is used only when strictly lower. Year 0 without entered prior MAGIs is skipped: its stand-in already
    // reads this year's MAGI.
    const split = twoReturnHistory ? irmaaLookbackSplit(ctx, irmaaHistoryA, irmaaHistoryB, twoReturnHistory, year, irmaaOneTime) : null,
      lookbackMagi = split ? 0 : irmaaLookbackMagi(ctx, irmaaHistory, year, irmaaOneTime),
      lbFiling = split ? 'single' : irmaaLookbackFiling(ctx, irmaaFilingHistory, year, filing, deathYear, marriedAtDeath),
      canAppeal = appeal !== null && (year > 0 || ctx.inputs.irmaaPriorKnown);
    let appealA = -1,
      appealB = -1,
      inYearA = false,
      inYearB = false;
    if (medicareEligibleA) {
      let ia = irmaaSurcharge(ctx, split ? split[0] : lookbackMagi, lbFiling, year);
      const w = canAppeal && ia > 0 ? irmaaAppealWindow(appeal.eventA, year) : 0;
      if (w !== 0) {
        inYearA = true;
        usesMagiEstimate = true;
        ctx.stats.hooks.irmaaInYearCalls++;
        let best = ia;
        if (w === 2) {
          const s = year - 1,
            last = twoReturnHistory && twoReturnHistory[s] ? irmaaSurcharge(ctx, irmaaHistoryA[s], 'single', year) : irmaaSurcharge(ctx, irmaaHistory[s], irmaaFilingHistory[s], year);
          if (last < best) (best = last), (appealA = s);
        }
        const now = twoReturns ? irmaaSurcharge(ctx, irmaaMagiOf(magiA, ssA, irmaaStA), 'single', year) : irmaaSurcharge(ctx, irmaaMagiOf(magiProxy, irmaaSsH, filing), filing, year);
        if (now < best) (best = now), (appealA = year);
        ia = best;
      }
      ia = inflate(ia);
      healthcare += ia;
      if (twoReturns) premA += ia;
    }
    if (medicareEligibleB) {
      let ib = irmaaSurcharge(ctx, split ? split[1] : lookbackMagi, lbFiling, year);
      const w = canAppeal && ib > 0 ? irmaaAppealWindow(appeal.eventB, year) : 0;
      if (w !== 0) {
        inYearB = true;
        usesMagiEstimate = true;
        ctx.stats.hooks.irmaaInYearCalls++;
        let best = ib;
        if (w === 2) {
          const s = year - 1,
            last = twoReturnHistory && twoReturnHistory[s] ? irmaaSurcharge(ctx, irmaaHistoryB[s], 'single', year) : irmaaSurcharge(ctx, irmaaHistory[s], irmaaFilingHistory[s], year);
          if (last < best) (best = last), (appealB = s);
        }
        const now = twoReturns ? irmaaSurcharge(ctx, irmaaMagiOf(magiB, ssB, 'single'), 'single', year) : irmaaSurcharge(ctx, irmaaMagiOf(magiProxy, irmaaSsH, filing), filing, year);
        if (now < best) (best = now), (appealB = year);
        ib = best;
      }
      ib = inflate(ib);
      healthcare += ib;
      if (twoReturns) premB += ib;
    }
    const ltc = ctx.inputs.ltcEnabled
      ? ltcCostFor(ctx, ctx.inputs.ltcYearlyA, ctx.inputs.ltcAgeA, age, isSurvivorPeriod && deceasedIsA, factor, year) +
        ltcCostFor(ctx, ctx.inputs.ltcYearlyB, ctx.inputs.ltcAgeB, ageB, singlePerson || (isSurvivorPeriod && deceasedIsB), factor, year)
      : 0;
    // `medicare`: the part of `healthcare` that is Medicare and IRMAA
    if (share !== 1) return { healthcare: healthcare * share, medicare: (healthcare - market) * share, ltc: ltc * share, usesMagiEstimate, premA: premA * share, premB: premB * share, appealA, appealB, inYearA, inYearB, healthcareFull: healthcare, ltcFull: ltc };
    return { healthcare, medicare: healthcare - market, ltc, usesMagiEstimate, premA, premB, appealA, appealB, inYearA, inYearB, healthcareFull: healthcare, ltcFull: ltc };
  }
  // E1c: the self-employed health insurance deduction (IRC 162(l)) for the year's premiums (`healthcare`: marketplace after
  // the credit, the flat premium, Medicare and IRMAA; all of it is insurance for the household). A person may deduct it
  // only in a year without employer coverage of their own or through a spouse (profile.seAllowX), up to their net
  // self-employment earned income (sePlanNetX: profit less half the SE tax and the Solo 401(k) plan money, IRC 401(c)(2);
  // a traditional IRA does not reduce it). One return: the
  // household's premiums, up to both caps (either spouse may claim the family's). Two returns: each person's own part
  // (premA includes the children). Pure; fills `out`.
  export const SE_HEALTH = [0, 0];
  export function seHealthDeduction(healthcare, premA, premB, twoReturns, profile, out) {
    const capA = profile.seAllowA ? profile.sePlanNetA || 0 : 0,
      capB = profile.seAllowB ? profile.sePlanNetB || 0 : 0;
    if (twoReturns) {
      out[0] = Math.min(premA, capA);
      out[1] = Math.min(premB, capB);
    } else {
      const total = Math.min(healthcare, capA + capB);
      out[0] = Math.min(total, capA);
      out[1] = total - out[0];
    }
    return out;
  }
