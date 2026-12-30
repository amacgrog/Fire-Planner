// US per-year stages: the tax profile builder and the housing cost for a year

import { pct } from '../../../shared/core/format/numbers.js';
import { mortgageInterestShare, filingRow, taxYearOf } from '../tax/federal-rules.js';
import { dependentsInYear } from '../../../shared/core/inputs/lists.js';
import { stateRuleForYear } from '../tax/state-tax.js';
import { homeInYear } from '../../../shared/core/income/home-moves.js';
import { planStartMonthOf } from '../../../shared/core/income/year-share.js';

  // Shelter cost for one year: rent, or (once a home is owned) mortgage payment
  // + maintenance + property tax and insurance, plus the one-off cash cost in
  // the year a future purchase happens. Also reports the balance-sheet change
  // that comes with it: `mortgage` is the loan balance when it changes this
  // year and `homeValue` the home's value in the purchase year (both null when
  // nothing changes). projectedExpense() reads only `.housing`,
  // from a `futureBuy` with no purchase cash.
  // Months PR 1: `share` is the year's share (planYearShare; below 1 only in a stub year 0): the cash `housing` keeps that share
  // of the rent, maintenance and property costs and the schedule's own (stub) payment; the purchase cash stays whole. The return's
  // values (propertyTax, rent, mortgageInterest) stay a whole year's (the mortgage's fullInterest0 in year 0). `fullYear` (year 0
  // as a whole year: projectedExpense) reads the mortgage's fullYear0 and fullInterest0.
  // `priceRatio`: the path's price level over the plan's (priceRatioFor). The rent, property tax and insurance growths are nominal at
  // the plan's inflation, like the home's own growth, so a historical year with other prices moves them with it (1 on the plan's path).
  // `homes`: the planned home moves (home-moves.js; null without one). From the first move on the moved-to home sets the costs, each
  // entered in today's dollars and grown like the same cost of today's home. The purchase itself is not here (homeYearTop).
  export function housingForYear(ctx, year, factor, schedule, futureBuy, share = 1, fullYear = false, priceRatio = 1, homes = null) {
    const moved = homes === null ? null : homeInYear(homes, year);
    if (moved !== null) return movedHousing(ctx, moved, year, factor, share, fullYear, priceRatio);
    const ownsHome =
      ctx.inputs.tenure === 'own' || (ctx.inputs.tenure === 'rentThenBuy' && year >= futureBuy.buyYear);
    const propCosts = ownsHome
      ? ctx.inputs.propertyTax * Math.pow(1 + pct(ctx.inputs.propertyTaxGrowth), year) * priceRatio +
        ctx.inputs.homeInsurance * Math.pow(1 + pct(ctx.inputs.homeInsuranceGrowth), year) * priceRatio
      : 0;
    const rent = ctx.inputs.rent * 12 * Math.pow(1 + pct(ctx.inputs.rentGrowth), year) * priceRatio;
    // Federal itemizing inputs: property tax and the deductible share of this
    // year's mortgage interest (limited to $750,000 of original debt).
    const propertyTax = ownsHome
      ? ctx.inputs.propertyTax * Math.pow(1 + pct(ctx.inputs.propertyTaxGrowth), year) * priceRatio
      : 0;
    const whole0 = year === 0 && (fullYear || share !== 1);
    if (ctx.inputs.tenure === 'own') {
      const annualPI = (year === 0 && fullYear ? schedule.fullYear0 : schedule.payments[year]) || 0;
      return {
        housing: share === 1 ? annualPI + ctx.inputs.maintenance * factor + propCosts : annualPI + (ctx.inputs.maintenance * factor + propCosts) * share,
        mortgage: schedule.balances[year] || 0,
        homeValue: null,
        propertyTax,
        rent: 0,
        mortgageInterest:
          ((whole0 ? schedule.fullInterest0 : schedule.interest?.[year]) || 0) * mortgageInterestShare(schedule.originalPrincipal || 0),
      };
    }
    if (ctx.inputs.tenure === 'rent' || year < futureBuy.buyYear)
      return { housing: share === 1 ? rent : rent * share, mortgage: null, homeValue: null, propertyTax: 0, rent, mortgageInterest: 0 };
    // Months PR 3: the purchase year with a buy month splits the year: rent before the cash month b, owning from it (the return
    // by the raw month b0). `from` is the first month the cash counts; fullYear (the whole-year figure) counts from January and b0.
    if (futureBuy.buyMonth !== 0 && year === futureBuy.buyYear) {
      const b = fullYear ? futureBuy.buyMonthRaw : futureBuy.buyMonth,
        b0 = futureBuy.buyMonthRaw,
        from = fullYear || year !== 0 ? 1 : Math.max(1, planStartMonthOf(ctx.inputs)),
        payment = (year === 0 && fullYear ? futureBuy.buySchedule.fullYear0 : futureBuy.buySchedule.payments[year]) || 0;
      return {
        propertyTax: (propertyTax * (13 - b0)) / 12,
        rent: (rent * (b0 - 1)) / 12,
        mortgageInterest:
          ((whole0 ? futureBuy.buySchedule.fullInterest0 : futureBuy.buySchedule.interest?.[year]) || 0) *
          mortgageInterestShare(futureBuy.buySchedule.principal || 0),
        housing: (rent * (b - from)) / 12 + payment + ((ctx.inputs.maintenance * factor + propCosts) * (13 - b)) / 12 + futureBuy.purchaseCash,
        mortgage: futureBuy.buySchedule.balances[year] || 0,
        homeValue: futureBuy.homeValueAtPurchase,
      };
    }
    // Months PR 1: a purchase in year 0 of a stub pays from the start month (buildDeferredMortgage's offset); the whole year's
    // values (fullYear0, fullInterest0) as for the mortgage above.
    const buyAnnualPI = (year === 0 && fullYear ? futureBuy.buySchedule.fullYear0 : futureBuy.buySchedule.payments[year]) || 0;
    return {
      propertyTax,
      rent: 0,
      mortgageInterest:
        ((whole0 ? futureBuy.buySchedule.fullInterest0 : futureBuy.buySchedule.interest?.[year]) || 0) *
        mortgageInterestShare(futureBuy.buySchedule.principal || 0),
      housing:
        share === 1
          ? buyAnnualPI +
            ctx.inputs.maintenance * factor +
            propCosts +
            (year === futureBuy.buyYear ? futureBuy.purchaseCash : 0)
          : buyAnnualPI + (ctx.inputs.maintenance * factor + propCosts) * share + (year === futureBuy.buyYear ? futureBuy.purchaseCash : 0),
      mortgage: futureBuy.buySchedule.balances[year] || 0,
      homeValue: year === futureBuy.buyYear ? futureBuy.homeValueAtPurchase : null,
    };
  }
  function movedHousing(ctx, { row, buys, schedule, loan }, year, factor, share, fullYear, priceRatio) {
    const { inputs } = ctx;
    if (!buys) {
      const rent = row.rent * 12 * Math.pow(1 + pct(inputs.rentGrowth), year) * priceRatio;
      return { housing: rent * share, mortgage: 0, homeValue: null, propertyTax: 0, rent, mortgageInterest: 0 };
    }
    const whole0 = year === 0 && (fullYear || share !== 1),
      propertyTax = row.propertyTax * Math.pow(1 + pct(inputs.propertyTaxGrowth), year) * priceRatio,
      insurance = row.insurance * Math.pow(1 + pct(inputs.homeInsuranceGrowth), year) * priceRatio;
    return {
      housing: ((year === 0 && fullYear ? schedule.fullYear0 : schedule.payments[year]) || 0) + (row.maintenance * factor + propertyTax + insurance) * share,
      mortgage: schedule.balances[year] || 0,
      homeValue: null,
      propertyTax,
      rent: 0,
      mortgageInterest: ((whole0 ? schedule.fullInterest0 : schedule.interest[year]) || 0) * mortgageInterestShare(loan),
    };
  }
  // The share of each filer's traditional draw that is employer-plan (401(k)) money: their 401(k) over their own
  // traditional accounts (`shares`, the ledger's shares of the pool), pro rata as the draws are; a one-person return (a
  // single person or the survivor) owns the whole pool. Read by two state rules: Pennsylvania (employerPlanAfterRetirement:
  // 401(k) money drawn after retirement is exempt at any age), so the share is 0 while that filer still works; and Rhode
  // Island (employerPlanOnly: from 67 only 401(k) money qualifies, never an IRA), which has no "stopped working" test
  // (PUB 2026-01, Example 4), so the share counts while working too (as in Maryland, the same flag, and Maine, employerPlanMinAge). Writes [A, B] into `out` (positional arguments: buildTaxProfile
  // calls it every year).
  export function k401Fractions(ctx, shares, year, singlePerson, isSurvivorPeriod, deceasedIsA, workingA, workingB, out) {
    out[0] = 0;
    out[1] = 0;
    const ownA = shares[0] + shares[1],
      ownB = shares[2] + shares[3],
      yr = stateRuleForYear(ctx, year),
      anyWork = !!(yr && yr.retirement && (yr.retirement.employerPlanOnly || yr.retirement.planFrom < Infinity));
    if (singlePerson || isSurvivorPeriod) {
      const stopped = anyWork || (isSurvivorPeriod && deceasedIsA ? !workingB : !workingA);
      out[0] = stopped ? shares[1] + shares[3] : 0;
    } else {
      out[0] = (anyWork || !workingA) && ownA > 0 ? shares[1] / ownA : 0;
      out[1] = (anyWork || !workingB) && ownB > 0 ? shares[3] / ownB : 0;
    }
  }
  // load-time: a literal array (the k401Fractions output of buildTaxProfile); reads nothing
  const K401_OUT = [0, 0];
  // Whether the year's state rule reads the 401(k) shares (sources.retirement401kA/B, conv401kA/B): Pennsylvania and Rhode Island.
  export function stateReadsK401(ctx, year) {
    const yr = stateRuleForYear(ctx, year),
      r = yr && yr.retirement;
    return !!(r && (r.employerPlan || r.employerPlanOnly || r.conversionExempt || r.planFrom < Infinity));
  }
  // One partner's pre-tax contributions the state taxes: the W-2 plan deferrals (the pay cuts less the IRA dollars in them), the
  // traditional IRA and the self-employed plan money, each where the row's base.taxedContributions says so. The employer's money never counts.
  export function stateTaxedContributions(taxed, wageCuts, iraTrad, soloPlanCut, soloIraCut) {
    return (taxed.plan401k ? Math.max(0, wageCuts - (iraTrad - soloIraCut)) : 0) + (taxed.ira ? iraTrad : 0) + (taxed.selfEmployed ? soloPlanCut : 0);
  }
  // The tax profile handed to taxFor() for the year, plus each partner's
  // "other" ordinary income (wages net of pre-tax contributions and premiums,
  // pension, distributions; not-earned income streams ride in their owner's slot,
  // W-2 stream wages join the owner's wages). The survivor period remaps the surviving partner into the A slot,
  // because taxFor()'s single-person branch reads only the A fields.
  export function buildTaxProfile(ctx, {
    wageA,
    wageB,
    traditionalContribA,
    traditionalContribB,
    healthPremiumA,
    healthPremiumB,
    pensionA,
    pensionB,
    rmdA,
    rmdB,
    streamWagesA = 0,
    streamWagesB = 0,
    streamOtherA = 0,
    streamOtherB = 0,
    streamWageCutA = 0,
    streamWageCutB = 0,
    streamPremiumA = 0,
    streamPremiumB = 0,
    ssA,
    ssB,
    age,
    ageB,
    year,
    singlePerson,
    isSurvivorPeriod,
    deceasedIsA,
    filing,
    inv,
    propertyTax = 0,
    rent = 0,
    ownerShareA = 0.5,
    mortgageInterest = 0,
    tradShares = null,
    workingA = false,
    workingB = false,
    seA = 0,
    seB = 0,
    halfA = 0,
    halfB = 0,
    soloPlanCutA = 0,
    soloPlanCutB = 0,
    soloIraCutA = 0,
    soloIraCutB = 0,
    seAllowA = false,
    seAllowB = false,
    lumpOn = false,
    lumpGainA = 0,
    lumpGainB = 0,
    lumpNoNiitA = 0,
    lumpNoNiitB = 0,
    inhOn = false,
    inheritedA = 0,
    inheritedB = 0,
  }) {
    const profileWageA = Math.max(0, wageA - traditionalContribA - healthPremiumA) + Math.max(0, streamWagesA - streamWageCutA - streamPremiumA),
      profileWageB = Math.max(0, wageB - traditionalContribB - healthPremiumB) + Math.max(0, streamWagesB - streamWageCutB - streamPremiumB);
    // E1c: self-employment net of half the SE tax and the deductible Solo 401(k) and traditional IRA money (seNet: in
    // other, so AGI and MAGI, and in the state's wages); sePlanNet is net of the plan money only (IRC 401(c)(2) earned
    // income: the 162(l) cap, and the QBI base, Treas. Reg. 1.199A-3(b)(1)(vi); an IRA deduction reduces neither);
    // seEarned (net of half the SE tax only) is earned income for the ACTC.
    const sePlanNetA = seA > 0 ? Math.max(0, seA - halfA - soloPlanCutA) : 0,
      sePlanNetB = seB > 0 ? Math.max(0, seB - halfB - soloPlanCutB) : 0,
      seNetA = seA > 0 ? Math.max(0, seA - halfA - soloPlanCutA - soloIraCutA) : 0,
      seNetB = seB > 0 ? Math.max(0, seB - halfB - soloPlanCutB - soloIraCutB) : 0;
    let otherA = profileWageA + pensionA + rmdA + streamOtherA + seNetA,
      otherB = profileWageB + pensionB + rmdB + streamOtherB + seNetB;
    // E1e: the scheduled inherited traditional draw is ordinary income on the heir's return (never through the streams: the state would count it as wages).
    if (inheritedA > 0) otherA += inheritedA;
    if (inheritedB > 0) otherB += inheritedB;
    // Each filer's 401(k) share of their traditional draw (k401Fractions), from the start-of-year ledger. In a conversion
    // year the year loop replaces the discretionary draw's share (k401DrawFracA/B) with the share after the conversion and
    // sets the conversion's own 401(k) share (convK401FracA/B); every pass starts again from these.
    let k401FracA = 0,
      k401FracB = 0;
    if (tradShares) {
      k401Fractions(ctx, tradShares, year, singlePerson, isSurvivorPeriod, deceasedIsA, workingA, workingB, K401_OUT);
      k401FracA = K401_OUT[0];
      k401FracB = K401_OUT[1];
    }
    const profile =
      isSurvivorPeriod && deceasedIsA
        ? {
            filing,
            // Not-earned streams ride in their owner's slot; when A is the deceased the engine has already
            // moved A's streams into B's bucket (streamAmountsForYear), so B's slot is the survivor's.
            otherA: otherB,
            extraA: streamOtherB,
            extraB: 0,
            otherB: 0,
            wageA: profileWageB,
            wageB: 0,
            pensionA: pensionB,
            pensionB: 0,
            rmdA: rmdB,
            rmdB: 0,
            ssA: ssB,
            ssB: 0,
            ageA: ageB,
            // A joint return for the death year still counts the deceased's age
            // (65+ deductions); every later year is a one-person return.
            ageB: filingRow(filing).joint ? age : null,
            singlePerson: true,
            invOrd: inv.ordinary,
            invQual: inv.qualified,
            propertyTax,
            rent,
            ownerShareA: 1,
            k401FracA,
            k401FracB: 0,
            k401DrawFracA: k401FracA,
            k401DrawFracB: 0,
            // The pass's Roth conversion (the first dollars of taxFor's traditionalExtra) and its 401(k) share, set by the year loop.
            conv: 0,
            convK401FracA: 0,
            convK401FracB: 0,
            mortgageInterest,
            year,
            seOn: seA > 0 || seB > 0,
            seNetA: seNetB,
            seNetB: 0,
            sePlanNetA: sePlanNetB,
            sePlanNetB: 0,
            seEarnedA: seB > 0 ? seB - halfB : 0,
            seEarnedB: 0,
            // E1c: the 162(l) permission follows the survivor; the deduction itself is set every MAGI pass.
            seAllowA: seAllowB,
            seAllowB: false,
            // Contributions the state taxes and the state basis they built (set by the year loop; see stateTaxedContributions).
            stateAddOn: false,
            stateAddA: 0,
            stateAddB: 0,
            stateBasisA: 0,
            stateBasisB: 0,
            // Moving house: a home's sale another state taxes, or its own state exempts (set by the year loop; read when homeOn).
            homeOn: false,
            homeGainSkipA: 0,
            homeGainSkipB: 0,
            homeStateTaxA: 0,
            homeStateTaxB: 0,
            // HSA contributions and dividends the state taxes (base.hsaTaxed; set by the year loop).
            stateHsaA: 0,
            stateHsaB: 0,
            stateHsaDivA: 0,
            stateHsaDivB: 0,
            seHealthA: 0,
            seHealthB: 0,
            // E1d: a dead owner's gain never reaches the profile (it is tax-free); B's moves to the survivor's slot.
            lumpOn,
            lumpGainA: lumpGainB,
            lumpGainB: 0,
            lumpGainNoNiitA: lumpNoNiitB,
            lumpGainNoNiitB: 0,
            // E1e: the survivor's slot A carries what was B's.
            inhOn,
            inheritedA: inheritedB,
            inheritedB: 0,
            inhExtraA: 0,
            inhExtraB: 0,
            inhEstA: 0,
            inhEstB: 0,
            inhExclA: 0,
            inhExclB: 0,
            // Children stay with the surviving parent.
            dependents: dependentsInYear(ctx.inputs, taxYearOf(ctx, year)),
          }
        : {
            filing,
            otherA,
            extraA: streamOtherA,
            extraB: streamOtherB,
            otherB,
            wageA: profileWageA,
            wageB: profileWageB,
            pensionA,
            pensionB,
            rmdA,
            rmdB,
            ssA,
            ssB,
            ageA: age,
            ageB,
            singlePerson: singlePerson || isSurvivorPeriod,
            invOrd: inv.ordinary,
            invQual: inv.qualified,
            propertyTax,
            rent,
            // Partner A's share of the traditional pool (the account ledger); a one-person
            // return holds everything in the A slot.
            ownerShareA: singlePerson || isSurvivorPeriod ? 1 : ownerShareA,
            k401FracA,
            k401FracB,
            k401DrawFracA: k401FracA,
            k401DrawFracB: k401FracB,
            conv: 0,
            convK401FracA: 0,
            convK401FracB: 0,
            mortgageInterest,
            year,
            dependents: dependentsInYear(ctx.inputs, taxYearOf(ctx, year)),
            seOn: seA > 0 || seB > 0,
            seNetA,
            seNetB,
            sePlanNetA,
            sePlanNetB,
            seEarnedA: seA > 0 ? seA - halfA : 0,
            seEarnedB: seB > 0 ? seB - halfB : 0,
            // E1c: may each person take the 162(l) deduction this year; the deduction itself is set every MAGI pass.
            seAllowA,
            seAllowB,
            stateAddOn: false,
            stateAddA: 0,
            stateAddB: 0,
            stateBasisA: 0,
            stateBasisB: 0,
            // Moving house: a home's sale another state taxes, or its own state exempts (set by the year loop; read when homeOn).
            homeOn: false,
            homeGainSkipA: 0,
            homeGainSkipB: 0,
            homeStateTaxA: 0,
            homeStateTaxB: 0,
            // HSA contributions and dividends the state taxes (base.hsaTaxed; set by the year loop).
            stateHsaA: 0,
            stateHsaB: 0,
            stateHsaDivA: 0,
            stateHsaDivB: 0,
            seHealthA: 0,
            seHealthB: 0,
            // E1d: this year's taxable one-time gains per owner (false and zeros outside a lump year; taxFor and
            // returnMagis read them only when lumpOn is true).
            lumpOn,
            lumpGainA,
            lumpGainB,
            lumpGainNoNiitA: lumpNoNiitA,
            lumpGainNoNiitB: lumpNoNiitB,
            // E1e: the scheduled inherited draw by slot (already inside otherA/B), the last-resort draw of the pass (0 until Task 6) and
            // New York's decedent room (set once a year by the engine).
            inhOn,
            inheritedA,
            inheritedB,
            inhExtraA: 0,
            inhExtraB: 0,
            inhEstA: 0,
            inhEstB: 0,
            inhExclA: 0,
            inhExclB: 0,
          };
    // wageA0/B0, otherA0/B0: the profile's slots before any IRC 219(g) add-back (already remapped for a survivor); the year
    // loop adds each pass's nondeductible IRA dollars to them. rmdA0/B0: the RMD slots before the backdoor's taxable part (PR 3).
    return { otherA, otherB, profile, wageA0: profile.wageA, wageB0: profile.wageB, otherA0: profile.otherA, otherB0: profile.otherB, rmdA0: profile.rmdA, rmdB0: profile.rmdB };
  }
