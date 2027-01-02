// runProjection: the Canada year-by-year drawdown and compounding engine

import { BEN, benefitsFor } from '../benefits/benefits.js';
import { investmentIncomeCA, OAS_RECOVERY } from '../tax/rules.js';
import { AMT_OUT, AMT_PROVINCE_RATE, amtCarryAt, amtSettle } from '../tax/amt.js';
import { RRSP_LAST_AGE, openingRegistered, openingShareA, shareAfter } from '../accounts/partner-accounts.js';
import { newRespRun, respYear } from '../accounts/resp.js';
import { newSpousalRun, meltAfterRule, settleSpousal, spousalYearTop } from '../accounts/spousal.js';
import { chargeLocked, growLocked, lockedHeld, lockedWait, lockedYearTop, newLockedRun, openLockedDraws, payFromRoom, settleLocked, timeLocked } from '../accounts/locked-in.js';
import { payrollTax, taxFor } from '../tax/tax.js';
import { figures } from '../tax/year-tables.js';
import { growBalances, withdrawRequiredDistributions, applyWithdrawalTimingCA } from './balances.js';
import { housingForYear, requiredDistributions, retirementContributions, rrifMinPct, buildTaxProfile, healthcareCost } from '../income/year-stages.js';
import { benefitPrices, cppAndOasIncome, isWidowed, widowedCppYearly } from '../income/cpp-oas.js';
import { listAmountsForYear } from '../../../shared/core/income/streams-and-lumps.js';
import { activeIncomeChange, basePayMonths, basePayTimed, incomeChangeBoundary, unemploymentBenefitAt } from '../../../shared/core/income/income-changes.js';
import { newAssetRun, assetYearTop, heldAssetGains } from '../../../shared/core/income/other-assets.js';
import { withdrawalTimingFraction } from '../../../shared/core/projection/withdrawal-timing.js';
import { chargeTimingLoss, uncountDraws } from '../../../shared/core/withdrawals/timing-loss.js';
import { newWithdrawal } from '../withdrawals/draws.js';
import { bankOvershoot } from '../withdrawals/strategies.js';
import { guaranteedIncomeAt } from '../withdrawals/reserve-size.js';
import { fillReserveWindow, netReserveTarget } from '../../../shared/core/withdrawals/reserve-window.js';
import { routeSurplus, SURPLUS_OUT, surplusToTfsa } from './year-modes.js';
import { paychecksPerYear, pct } from '../../../shared/core/format/numbers.js';
import { homeInYear, homeYearTop, newHomeRun, planHomes } from '../../../shared/core/income/home-moves.js';
import { makeProjectedExpense } from '../../../shared/core/income/projected-expense.js';
import { planBondLadder, placeHeldReserve, placeOwnedReserve, ownedBonds, rotateIntoBondLadder, refillBondReserve, trimBondReserve, LADDER_OUT } from '../../../shared/core/withdrawals/bond-ladder.js';
import { drawWithSplit, splitWithMeltdown } from './split-after-draws.js';
import { loanPaymentForYear, baseSpendingNominal, futureHomePurchase, loanSchedules, loanSchedule, loanHorizon, mortgageSchedule, mortgageResultAges } from '../../../shared/core/income/spending-and-loans.js';
import { guardrailSpendingMultiplier, newGuardrails, recordGuardrailWithdrawal } from '../../../shared/core/projection/guardrails.js';
import { pensionIncome, pensionPaidBefore } from '../../../shared/core/income/pension-income.js';
import { sweepExcessCash, takeHomeEquity } from '../../../shared/core/withdrawals/draws.js';
import { bondSizingNet, getBondCapPct, getBondDrawdownPct, getBondGlideYears, getBondYears, medicalGrowth, homeGrowthForYear } from '../../../shared/core/projection/year-factors.js';
import { solveMeltdown, applyRrspMeltdown, meltdownSpend, spendMeltdown } from '../withdrawals/rrsp-meltdown.js';
import { lineIncome } from '../withdrawals/draw-lines.js';
import { planYearShare, planStartMonthOf, rowHasMonths, stubReturn } from '../../../shared/core/income/year-share.js';
import { basisAfterPartYear } from '../../../shared/core/withdrawals/taxable-basis.js';
import { preStartTaxPaid, preStartAmount } from '../income/pre-start.js';

  // The projection engine, one year at a time, for both the standard projection and the
  // historical/Monte Carlo backtest. Everything that is the same lives here; the two
  // differences are injected:
  //  - `source` supplies each year's stock return, bond return, bond interest yield and
  //    inflation factor (standardYearSource: constant plan assumptions; historicalYearSource:
  //    a row of the 1928-2025 dataset or a bootstrapped path);
  //  - `mode` selects the withdrawal strategy and the explicit capability switches below
  //    (STANDARD_MODE / BUCKET_MODE).
  // Called thousands of times per render (comparison lines, each Monte Carlo path, each
  // sensitivity sweep), so it must stay cheap.
  // `ctx` is the run context (src/shared/core/projection/run-context.js); the Canada year loop reads its inputs from `ctx.inputs` and passes `ctx` to the tax, benefit and withdrawal functions; it has no plan, so it never reads `ctx.plan` or `ctx.planMode`.
  export function runProjection(ctx, { mode, source, retireAgeA, retireAgeB }) {
    const inputs = ctx.inputs;
    const singlePerson = !!inputs.singlePerson;
    if (singlePerson) retireAgeB = retireAgeA;
    // Only the historical source reports a start year; it and the scenario source add cumFactor to each row.
    const isHistorical = source.startYear !== undefined;
    // A historical or scenario source reports a factor path: its rows carry cumFactor.
    const rowFactor = isHistorical || source.pathFactor === true;
    const hysa = pct(inputs.hysaRate),
      wageGrowth = pct(inputs.incomeGrowth),
      homeGrowth = pct(inputs.homeGrowth);
    let futureBuy = inputs.tenure === 'rentThenBuy' ? futureHomePurchase(ctx, homeGrowth) : null;
    const opening = openingRegistered(inputs);
    const bal = {
      taxable: inputs.taxable,
      taxableBasis: inputs.taxable * pct(inputs.basisRatio),
      bondTaxable: 0,
      bondTaxableBasis: 0,
      bondTraditional: 0,
      bondRoth: 0,
      bridgeBonds: 0,
      traditional: opening.rrspA + opening.rrspB,
      roth: opening.tfsaA + opening.tfsaB,
      cash: inputs.cash,
      home: inputs.tenure === 'own' ? inputs.homeValue : 0,
      mortgage: inputs.tenure === 'own' ? inputs.mortgage : 0,
      fhsa: inputs.fhsa,
    };
    // Accounts per partner (partner-accounts.js): Partner A's share of the RRSP and TFSA pools, each account's unused room, and each
    // partner's minimum tax carryover.
    let rrspShareA = openingShareA(opening.rrspA, opening.rrspB, singlePerson),
      tfsaShareA = openingShareA(opening.tfsaA, opening.tfsaB, singlePerson);
    const room = { rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0 },
      amtLotsA = [],
      amtLotsB = [],
      amtLotsQA = [], // (Quebec's own)
      amtLotsQB = [];
    // Locked-in accounts (locked-in.js): each partner's own balance beside the pool, or null without any.
    const locked = newLockedRun(inputs);
    // The children's education savings (resp.js) and the spousal RRSP contributions (spousal.js), or null without any.
    const resp = newRespRun(inputs),
      spousal = newSpousalRun(inputs);
    let fhsaUsedA = 0,
      fhsaUsedB = 0;
    const schedule = mortgageSchedule(ctx),
      loans = loanSchedules(ctx),
      rows = [],
      magiHistory = [];
    let depletedAge = null,
      homeDrawAge = null, // the first age that drew more than $1 from home equity (null: never), as in the US engine
      firstWithdrawal = 0;
    // Guyton-Klinger guardrails (simplified, opt-in): once the first
    // portfolio withdrawal occurs, that year's draw as a fraction of the
    // portfolio value just before it is taken becomes the "initial
    // withdrawal rate" baseline. In later withdrawal years, if the prior
    // year's rate ran materially above that baseline (capital-preservation
    // rule) or below it (prosperity rule), household discretionary spending
    // is nudged down or up by 10% (persisting until the next trigger, capped
    // to a 0.5x-1.5x band) — a lagged proxy, since this year's own
    // withdrawal need can't be known before this year's spending is set.
    const guardrails = newGuardrails();
    // Survivor modeling (simplified, opt-in): from the chosen partner's
    // death age onward, the household switches to single filing, the
    // survivor has their own CPP and the CPP survivor's pension
    // (survivorCppYearly) and their own OAS (never inherited), the
    // deceased partner's pension/LTC/healthcare share drops out, the full
    // RRSP/RRIF balance consolidates under the survivor's own minimum-
    // withdrawal schedule, pension income splitting disables itself (it
    // needs two living spouses), household spending is cut to a
    // configurable percentage, and any "other loans" balance is paid off
    // as a lump sum in the year of death (approximating debts settled
    // through probate before the estate passes to the survivor) — the
    // mortgage is untouched since it's secured by jointly-titled real
    // estate. Only meaningful once both partners are otherwise retired.
    const deceasedIsA = inputs.survivorEnabled && !singlePerson && inputs.survivorPartner === 'A',
      deceasedIsB = inputs.survivorEnabled && !singlePerson && inputs.survivorPartner === 'B',
      deathYear = deceasedIsA
        ? inputs.survivorDeathAge - inputs.ageA
        : deceasedIsB
          ? inputs.survivorDeathAge - inputs.ageB
          : Infinity;
    // A partner who dies before their retirement age stops working at death (E1b): every rule keyed on the
    // retirement age (wages, contributions, health premiums, the both-retired year, the bond ladder) follows.
    if (deceasedIsA) retireAgeA = Math.min(retireAgeA, inputs.survivorDeathAge);
    if (deceasedIsB) retireAgeB = Math.min(retireAgeB, inputs.survivorDeathAge);
    const retirementYear = singlePerson
      ? Math.max(0, retireAgeA - inputs.ageA)
      : Math.max(0, retireAgeA - inputs.ageA, retireAgeB - inputs.ageB);
    // Months PR 1: a stub year 0 records no baseline (guardrail, firstWithdrawal): a plan retired now records year 1.
    // The first retired year is the first year the loop below counts as not working (rows carry whole years: a retirement at 5.5
    // works year 5 and first draws in year 6). It counts the ages up as the loop does, not Math.ceil(retirementYear): with a
    // fractional current age the subtraction can land just above a whole number (32.2 - 20.2 is 12.000000000000004).
    // Fractional-age PR 2: the reserve's and the FIRE number's sizing (planBondLadder's sizeFrom, retirementExpense) and the first
    // maintained year (maintainFrom) read it too: the per-year tables hold whole years only. Equal to retirementYear at a whole age.
    let retiredFrom = 0;
    for (let a = inputs.ageA; retiredFrom <= retirementYear + 1 && (a < retireAgeA || (!singlePerson && inputs.ageB + retiredFrom < retireAgeB)); a++) retiredFrom++;
    const firstYear = retiredFrom === 0 && planYearShare(inputs, 0) !== 1 ? 1 : retiredFrom;
    const bondYears = getBondYears(ctx.inputs);
    // The pre-retirement ladder is sized once from the plan's assumed inflation (not the path's) and the plan-priced futureBuy
    // (the year loop re-prices a purchase to the path),
    // in both engines; it also feeds currentExpense/retirementExpense/ladderTarget. It counts the Loans list's scheduled payments
    // (`loans`) and leaves out the purchase's cash.
    // PR 6: a loan that starts later is re-priced to the run's price level in its start year (in the year loop, as the purchase);
    // the plan-time figures keep the plan-priced schedules (a copy of the list), and the rows carry the run's ratios (null
    // until a loan is re-priced; loanRatios[i] is row i's ratio, 1 for the rest) so the Sankey can rebuild the same schedule.
    const loanFuture = loans.some((l) => l.startYear > 0);
    let loanRatios = null;
    // Moving house: the plan-priced homes (never changed) and this run's (null without a move).
    const homesPlanned = planHomes(ctx),
      homeRun = newHomeRun(ctx, homesPlanned);
    const projectedExpense = makeProjectedExpense(ctx, { homes: homesPlanned, infl: source.inflation, wageGrowth, schedule, futureBuy, loans: loanFuture ? loans.slice() : loans, singlePerson, retireAgeA, retireAgeB });
    // A reserve held from the start (bondStart 'held', opt-in): the opening balances are relabelled into bonds before year 0's
    // growth (no sale, no tax), and the build window never runs (rotateIntoBondLadder is skipped). 'build' (the default) builds
    // it over the window, a plan that retires in year 0 included.
    const heldStart = inputs.bondStart === 'held',
      tradShare = inputs.bondTradPct / 100, // the reserve's RRSP share (0-100); a move stays inside its account, so no partner's share changes
      owned = heldStart || !(bondYears > 0) ? null : ownedBonds(inputs, bal); // { trad, roth, taxable } dollars, or null when every slider is 0
    // The reserve's sizing (net: spending less the CPP, OAS and pensions of each of the reserve's years) and its cap (a share of the
    // savings at the year's start, on the maintained target only; 0 off). Under net sizing the build's tranches are each year's projected
    // spending less that year's guaranteed income at the plan's prices, floored at 0; from a modeled death on the projected base
    // spending is cut to the survivor's share, as the year loop cuts it. The same rules as the US engine's.
    const sizeNet = bondYears > 0 && bondSizingNet(inputs),
      capF = bondYears > 0 ? getBondCapPct(inputs) / 100 : 0,
      survivorCut = sizeNet ? pct(inputs.survivorSpendingPct) : 1;
    const ladder = planBondLadder({
      retirementYear, sizeFrom: retiredFrom, bondYears, held: heldStart, projectedExpense,
      reserveExpense: sizeNet
        ? (y) => {
            const f = Math.pow(1 + source.inflation, y),
              g = guaranteedIncomeAt(ctx, y, inputs.ageA + y, inputs.ageB + y, f, singlePerson, deathYear, deceasedIsA);
            return y >= deathYear
              ? Math.max(0, projectedExpense(y) - (1 - survivorCut) * baseSpendingNominal(ctx, inputs.ageA + y, y, f, f) - g)
              : Math.max(0, projectedExpense(y) - g);
          }
        : projectedExpense,
    });
    // The net target's window, filled at each year top by fillReserveWindow: per run, allocated once, only under net sizing.
    const reserveG = sizeNet ? new Float64Array(16) : null,
      reserveF = sizeNet ? new Float64Array(16) : null;
    // Fractional-age PR 2: the first maintained year, the first retired year once the build is over (a whole R >= 1: R; at 5.5 the
    // build ends with year 4 and year 5 is still working, a gap year with no maintained rule: 6; at R = 0 the build's end + 1).
    const maintainFrom = Math.max(Math.floor(ladder.rotationEndYear) + 1, retiredFrom);
    // The capped size in the first maintained year, when the cap binds in it (else null), for the readout.
    let reserveCappedAt = null;
    // The glide to stocks: from the first maintained year the target falls evenly to 0 over glideYears years; 0 is off.
    const glideYears = bondYears > 0 ? getBondGlideYears(inputs) : 0;
    // The bucket mode's down-market threshold (0: a year is down when its own stock return is below 0) and the real level of the run's
    // stock series, which the year end advances.
    const ddX = mode.bucketStrategy ? getBondDrawdownPct(inputs) / 100 : 0;
    let mktLevel = 1, mktPeak = 1;
    if (heldStart && bondYears > 0) placeHeldReserve(bal, { target: ladder.ladderTarget, tradShare });
    // The bonds owned now count from day one, up to the target in today's dollars (a plan retiring this year: the nominal target, which
    // its ramp fills); what lies above counts as stocks. Unlike the US, a plan retiring now has no day-one purchase: the ramp over its
    // first retired years buys the rest.
    const reserveDefl = retirementYear < 1 ? 1 : Math.pow(1 + source.inflation, retiredFrom),
      ownedPlace = owned !== null ? placeOwnedReserve(bal, { target: ladder.ladderTarget / reserveDefl, tradShare, owned }) : null;
    // When a Build plan retiring in year 1 or later buys (bondBuyStart, bondBuyYears; 0 is the reserve's length, so the defaults keep
    // `ladder` itself). 'retire': the last buyYears years before retirement, toward the nominal target. 'now': from year 0 over buyLen
    // years, toward the target in the prices of the window's last year; then nothing until the last working year (lastBuy), which tops
    // the reserve up to the nominal target. The US engine's rule (docs/architecture/engine.md, "When a Build plan buys").
    const buyCustom = !heldStart && retirementYear >= 1 && bondYears > 0 && (inputs.bondBuyStart === 'now' || inputs.bondBuyYears > 0),
      buyNow = buyCustom && inputs.bondBuyStart === 'now',
      lastBuy = Math.floor(ladder.rotationEndYear),
      buyYears = buyCustom ? (inputs.bondBuyYears > 0 ? Math.max(1, Math.round(inputs.bondBuyYears)) : Math.ceil(bondYears)) : 0,
      buyLen = buyNow ? Math.min(buyYears, lastBuy + 1) : 0,
      buyWindow = !buyCustom
        ? ladder
        : buyNow
          ? { ladderTarget: ladder.ladderTarget / Math.pow(1 + source.inflation, lastBuy + 1 - buyLen), bridgeTarget: 0, rotationStartYear: 0, rotationEndYear: buyLen - 1 }
          : { ladderTarget: ladder.ladderTarget, bridgeTarget: 0, rotationStartYear: Math.max(0, retirementYear - buyYears), rotationEndYear: ladder.rotationEndYear },
      buyTopUp = buyNow ? { ladderTarget: ladder.ladderTarget, bridgeTarget: 0, rotationStartYear: lastBuy, rotationEndYear: lastBuy } : null;
    // The RRSP share, in whole percent, the reserve held at the fill (a held plan: right after the placement; a build plan: in lastBuy).
    const heldSplitPct = (b) => (b.bondTraditional + b.bondRoth > 0 ? Math.round((100 * b.bondTraditional) / (b.bondTraditional + b.bondRoth)) : null);
    let bondSplitHeld = heldStart && bondYears > 0 ? heldSplitPct(bal) : null;
    const projectionYears = singlePerson
      ? Math.max(0, inputs.lifeExpectancyA - inputs.ageA)
      : Math.max(0, inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    let lastGains = 0; // the last year's realized gains, for the after-tax estate
    let lastOas = 0; // and its OAS before any is paid back, both partners'
    // The other assets' run state (null without any), whether an income change carries months, and the withdrawal timing (0: 'end').
    const assetRun = newAssetRun(inputs),
      chgMonths = Array.isArray(inputs.incomeChanges) && inputs.incomeChanges.some(rowHasMonths),
      timingF = withdrawalTimingFraction(inputs.withdrawalTiming),
      startMonth = planStartMonthOf(inputs);
    for (let age = inputs.ageA, year = 0; year <= projectionYears; age++, year++) {
      const { stockReturn: stockReturn0, bondReturn: bondReturn0, bondYield, factor, limitFactor, yearInflation } = source.yearInputs(year);
      // Months PR 1: the year's share of a year (below 1 only in a stub year 0, from the start month to December). The recurring
      // flows are that share of a whole year's; the one-time items and the RRIF minimum stay whole. Every growth read uses the
      // stub's returns (stubReturn: the yearly return compounded over the share; the return itself at share 1); only
      // investmentIncomeCA reads the raw yield and HYSA rate (then times the share).
      const share = planYearShare(inputs, year),
        stub = share !== 1,
        stockReturn = stub ? stubReturn(stockReturn0, share) : stockReturn0,
        bondReturn = stub ? stubReturn(bondReturn0, share) : bondReturn0,
        hysaY = stub ? stubReturn(hysa, share) : hysa;
      // The year is down when stocks ended last year more than ddX below their real peak since the plan start (no peek at this year's
      // return); with the trigger off, when the year's own return is below 0.
      const bucketDown = ddX > 0 ? 1 - mktLevel / mktPeak > ddX : stockReturn < 0;
      // The home follows this run's inflation (a path year with the plan's own inflation gives homeGrowth itself); a purchase this
      // year is priced at the path's price level.
      const homeGrowthYear = stub ? stubReturn(homeGrowthForYear(homeGrowth, yearInflation, source.inflation), share) : homeGrowthForYear(homeGrowth, yearInflation, source.inflation);
      if (futureBuy !== null && year === futureBuy.buyYear) {
        // On a historical path at exactly the plan's inflation, cumFactor differs from Math.pow by a few ulps, so the ratio can be 1 ± ε
        // and the purchase moves in the last bit: expected and harmless.
        const priceRatio = factor / Math.pow(1 + source.inflation, year);
        if (priceRatio !== 1) futureBuy = futureHomePurchase(ctx, homeGrowth, priceRatio);
      }
      if (loanFuture && year > 0) {
        const loanRatio = factor / Math.pow(1 + source.inflation, year);
        if (loanRatio !== 1)
          for (let i = 0; i < loans.length; i++) {
            if (loans[i].startYear !== year) continue;
            if (loanRatios === null) loanRatios = loans.map(() => 1);
            loanRatios[i] = loanRatio;
            loans[i] = loanSchedule(ctx, i, loanHorizon(ctx), loanRatio);
          }
      }
      if (homeRun !== null) homeYearTop(ctx, homeRun, { year, bal, factor, growth: homeGrowthYear, futureBuy, death: false });
      // At a death an asset passes to the surviving spouse at its cost (the spousal rollover: no step-up), so no partner's share of the
      // basis is reset (the two false flags).
      if (assetRun !== null) assetYearTop(ctx, assetRun, year, factor, loans, deathYear, false, false);
      const ageB = singlePerson ? null : inputs.ageB + year,
        workingA = age < retireAgeA,
        workingB = !singlePerson && ageB < retireAgeB,
        working = workingA || workingB,
        isSurvivorPeriod = year >= deathYear;
      // True when the net target's window holds a benefit or a modeled death; false (gross sizing included): the gross target.
      const windowG = sizeNet && fillReserveWindow(ctx, reserveG, reserveF, year, bondYears, age, ageB, factor, singlePerson, deathYear, deceasedIsA);
      const incomeFactor = Math.pow(1 + wageGrowth, year);
      const deadA = deceasedIsA && isSurvivorPeriod,
        deadB = deceasedIsB && isSurvivorPeriod;
      // The income change active for each working partner (null: the base pay). An Unemployed change pays 0 and ends the job's health
      // premium; a year a month-dated change starts or ends in is weighted by month (basePayMonths).
      const chgA = workingA ? activeIncomeChange(inputs, 'A', age) : null,
        chgB = workingB ? activeIncomeChange(inputs, 'B', ageB) : null,
        bA = workingA && chgMonths && incomeChangeBoundary(inputs, 'A', age),
        bB = workingB && chgMonths && incomeChangeBoundary(inputs, 'B', ageB),
        jobA = workingA && (chgA === null || !chgA.unemployed),
        jobB = workingB && (chgB === null || !chgB.unemployed);
      // Months PR 1: wageFullA/B are the whole year's pay (the contributions are priced on it); wageA/B the stub's share of it.
      const wageFullA = workingA ? (bA ? basePayMonths(inputs, 'A', age, 1) : chgA === null ? inputs.incomeA : chgA.unemployed ? 0 : chgA.amount) * incomeFactor : 0,
        wageFullB = workingB ? (bB ? basePayMonths(inputs, 'B', ageB, 1) : chgB === null ? inputs.incomeB : chgB.unemployed ? 0 : chgB.amount) * incomeFactor : 0,
        wageA = stub ? (bA ? basePayMonths(inputs, 'A', age, startMonth) * incomeFactor : wageFullA * share) : wageFullA,
        wageB = stub ? (bB ? basePayMonths(inputs, 'B', ageB, startMonth) * incomeFactor : wageFullB * share) : wageFullB,
        // EI regular benefits (the row's weekly amount and weeks): taxable, no payroll items.
        eiA = workingA ? unemploymentBenefitAt(inputs, 'A', age, stub ? startMonth : 0) * factor : 0,
        eiB = workingB ? unemploymentBenefitAt(inputs, 'B', ageB, stub ? startMonth : 0) * factor : 0,
        matchA = workingA && age <= RRSP_LAST_AGE ? wageA * pct(inputs.matchA) : 0,
        matchB = workingB && ageB <= RRSP_LAST_AGE ? wageB * pct(inputs.matchB) : 0,
        employerMatch = matchA + matchB;
      const { extraIncome, streams, lumps, oneTimeAmount, extraExpense, lumpExpense: lumpExpenseList, extraExpenseFull } = listAmountsForYear(ctx, {
        age, ageB, year, factor, incomeFactor, single: singlePerson, deadA, deadB, assets: assetRun, share, startMonth: stub ? startMonth : 0, timingF, rollover: true,
      });
      // This year's taxable one-time income (LUMP_OUT and STREAM_OUT are scratch objects: read here). Half of a capital gain is
      // income, on its owner's return; the rest of the gain joins the reported income only.
      const lumpFlow = lumps.flowTotal,
        lumpYear = lumpFlow > 0,
        lumpGains = lumps.gainA + lumps.gainB,
        stMonthCash = streams.monthCash,
        stMonthTimed = streams.monthTimed;
      // The employment and other income each partner's return carries beside the main pay: the streams (a stub year 0: the whole
      // year's), the taxable one-time income and the EI benefits.
      const earnMoreA = (stub ? streams.preWagesA : streams.wagesA) + lumps.wagesA,
        earnMoreB = (stub ? streams.preWagesB : streams.wagesB) + lumps.wagesB,
        otherMoreA = (stub ? streams.preOtherA : streams.otherA) + lumps.otherA + lumps.gainA * 0.5 + eiA,
        otherMoreB = (stub ? streams.preOtherB : streams.otherB) + lumps.otherB + lumps.gainB * 0.5 + eiB,
        // Net self-employment income: earned income with both halves of the CPP (the year's on the return, as the other streams).
        selfA = stub ? streams.preSelfA : streams.selfA,
        selfB = stub ? streams.preSelfB : streams.selfB,
        heldWagesA = stub ? streams.preWholeWagesA * (1 - share) + streams.heldWagesA : 0,
        heldWagesB = stub ? streams.preWholeWagesB * (1 - share) + streams.heldWagesB : 0;
      const paychecks = paychecksPerYear[inputs.payFrequency] || 26;
      const healthPremiumFullA = jobA ? inputs.healthPremiumA * paychecks * factor * medicalGrowth(ctx, year) : 0,
        healthPremiumFullB = !singlePerson && jobB ? inputs.healthPremiumB * paychecks * factor * medicalGrowth(ctx, year) : 0,
        healthPremiumA = stub ? healthPremiumFullA * share : healthPremiumFullA,
        healthPremiumB = stub ? healthPremiumFullB * share : healthPremiumFullB;
      let wages =
        wageA + wageB + extraIncome - healthPremiumA - healthPremiumB;
      if (lumpYear) wages += lumpFlow;
      if (eiA + eiB > 0) wages += eiA + eiB;
      // An RESP: the contributions are spending that sizes no reserve, as a one-time expense; the payments are the student's income, so no tax here.
      if (resp !== null) {
        respYear(resp, ctx.taxYear + year, stockReturn, share);
        wages += resp.paid;
      }
      const listLumps = resp === null ? lumpExpenseList : lumpExpenseList + resp.contrib,
        lumpExpense = homeRun === null ? listLumps : listLumps + homeRun.expense; // what a new home costs beyond the sale
      // Months PR 1 ("Decisions"): a stub year contributes its share of what the whole year's pay contributes.
      let { rrspContribA, rrspContribB, fhsaContribA, fhsaContribB, fhsaContrib, tfsaContribA, tfsaContribB, traditionalContrib, rothContrib } =
        retirementContributions(ctx, { wageA: wageFullA, wageB: wageFullB, year, limitFactor, futureBuy, fhsaUsedA, fhsaUsedB, room, matchA: matchA / share, matchB: matchB / share, moreEarnedA: earnMoreA + selfA, moreEarnedB: earnMoreB + selfB, age, ageB, factor, share });
      if (stub) {
        rrspContribA *= share; rrspContribB *= share; fhsaContribA *= share; fhsaContribB *= share;
        tfsaContribA *= share; tfsaContribB *= share; fhsaContrib *= share; traditionalContrib *= share; rothContrib *= share;
      }
      fhsaUsedA += fhsaContribA;
      fhsaUsedB += fhsaContribB;
      const { cppA: cppFullA, cppB: cppFullB, oasGrossA: oasFullA, oasGrossB: oasFullB } =
        cppAndOasIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA, year });
      const { pensionA: pensionFullA, pensionB: pensionFullB, pension } =
        pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA });
      // Months PR 1 ("Decisions"): a pension is the whole year's on the return only when paid before the start (its start age below
      // the partner's current age), else the stub's share; the cash flow and the row read the stub's share. CPP and OAS are the
      // whole year's on the return only when collected
      // before the start (Canada has no collecting box: a start age below the partner's current age), else the stub's share as in
      // the cash. The cash is the stub's share either way. Each flag reads its own partner's inputs: a survivor run never remaps
      // `inputs`, and these slots are the partners' own until buildTaxProfile moves a survivor into slot A. In a year-0 death the
      // survivor's own start age decides (the US reads the survivor's own collecting box: ssCollectedBefore).
      const cppColA = stub && inputs.cppStartAgeA < inputs.ageA,
        cppColB = stub && !singlePerson && inputs.cppStartAgeB < inputs.ageB,
        oasColA = stub && inputs.oasStartAgeA < inputs.ageA,
        oasColB = stub && !singlePerson && inputs.oasStartAgeB < inputs.ageB,
        pensionPreA = stub ? pensionPaidBefore(ctx, 'A', pensionFullA, age, ageB, factor, isSurvivorPeriod, deceasedIsA) : 0,
        pensionPreB = stub && !singlePerson ? pensionPaidBefore(ctx, 'B', pensionFullB, age, ageB, factor, isSurvivorPeriod, deceasedIsA) : 0;
      const pensionA = stub ? pensionPreA + (pensionFullA - pensionPreA) * share : pensionFullA,
        pensionB = stub ? pensionPreB + (pensionFullB - pensionPreB) * share : pensionFullB;
      // A widowed person's survivor's pension was paid before the start too, though their own may start with the plan.
      const cppBeforeA = stub && !cppColA && isWidowed(inputs) ? widowedCppYearly(inputs, age, false, ctx.taxYear) * benefitPrices(ctx, year, factor) : 0;
      const cppA = stub && !cppColA ? cppFullA * share + cppBeforeA * (1 - share) : cppFullA,
        cppB = stub && !cppColB ? cppFullB * share : cppFullB,
        oasGrossA = stub && !oasColA ? oasFullA * share : oasFullA,
        oasGrossB = stub && !oasColB ? oasFullB * share : oasFullB;
      const cppCashA = stub ? cppFullA * share : cppFullA,
        cppCashB = stub ? cppFullB * share : cppFullB,
        oasCashA = stub ? oasFullA * share : oasFullA,
        oasCashB = stub ? oasFullB * share : oasFullB,
        pensionCash = stub ? pension * share : pension;
      // A LIF's year: the freed share joins its owner's RRSP, then the minimum and the maximum are set.
      if (locked !== null) {
        lockedYearTop(locked, inputs, { age, ageB, ympe: figures(ctx).ympe * factor, lifRate: figures(ctx).lifRate, qcLifRate: figures(ctx).qcLifRate, isSurvivorPeriod, deceasedIsA, rrifMinPct });
        const freed = locked.freedA + locked.freedB;
        if (freed > 0) {
          if (!singlePerson && !isSurvivorPeriod) rrspShareA = shareAfter(rrspShareA, bal.traditional + bal.bondTraditional, locked.freedA, locked.freedB);
          bal.traditional += freed;
        }
      }
      const { traditionalBeforeRmd, rrifA, rrifB, rmd: rmdRrsp } = requiredDistributions({
        traditional: bal.traditional,
        bondTraditional: bal.bondTraditional,
        age,
        ageB,
        singlePerson,
        isSurvivorPeriod,
        deceasedIsA,
        shareA: rrspShareA,
      });
      // The year's forced payments: the RRIF minimum and the LIFs' own.
      const lifMin = locked === null ? 0 : locked.minA + locked.minB,
        rmd = locked === null ? rmdRrsp : rmdRrsp + lifMin;
      // Months PR 1: in a stub year `housing` is the cash (the stub's share; the schedules' own stub payments) and the return's
      // values stay a whole year's; housingFull (the reserve sizing) is the whole year's cash.
      const housingYear = housingForYear(ctx, year, factor, schedule, futureBuy, bal.fhsa, false, share, homeRun === null ? null : homeRun.homes);
      const housing = housingYear.housing,
        housingFull = stub ? housingForYear(ctx, year, factor, schedule, futureBuy, bal.fhsa, true, 1, homeRun === null ? null : homeRun.homes).housing : housing;
      if (housingYear.mortgage !== null) bal.mortgage = housingYear.mortgage;
      if (housingYear.homeValue !== null) bal.home = housingYear.homeValue;
      // The buy year's purchase cash in `housing` (net of the FHSA it used: fhsaToRoth is set only in the buy year), left out of the
      // standard mode's maintained reserve below.
      const homePurchase = housingYear.fhsaToRoth !== null ? futureBuy.purchaseCash - (bal.fhsa - housingYear.fhsaToRoth) : 0;
      if (housingYear.fhsaToRoth !== null) {
        if (!singlePerson) tfsaShareA = shareAfter(tfsaShareA, bal.roth + bal.bondRoth, housingYear.fhsaToRoth / 2, housingYear.fhsaToRoth / 2);
        bal.roth += housingYear.fhsaToRoth;
        bal.fhsa = 0;
      }
      const { loanPayment, loanCash, loanPaymentFull } = loanPaymentForYear(ctx, { year, deathYear, isSurvivorPeriod, loans, stub });
      // Dividends/interest earned this year on start-of-year balances, taxed
      // now. A couple is assumed to hold the taxable account jointly, so the
      // income splits evenly; a household that is effectively single puts it
      // all on the surviving partner's return (the B slot when Partner A is
      // the deceased, matching how the profile below is remapped).
      const inv = investmentIncomeCA(ctx, bal.taxable, bal.bondTaxable, bal.cash, bondYield, hysa);
      // Months PR 1: a stub year earns its share of the year's dividends and interest (priced on the raw yield and HYSA rate).
      if (stub) {
        inv.ordinary *= share; inv.eligGrossed *= share; inv.divTotal *= share; inv.bondInterest *= share;
      }
      // Healthcare and long-term care are worked out first: together they are the year's eligible medical expenses.
      const { healthcare, ltc, healthcareFull, ltcFull } = healthcareCost(ctx, { workingA: jobA, workingB: jobB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, factor, year, age, ageB, share });
      // Months PR 1 (Task 5): in a stub year 0 the return carries the whole year's income: the streams' whole year (earnMore,
      // otherMore) and the before-start income a partner
      // entered (preStartIncomeX: employment on the wage side, so the payroll items count it; 'other' on the slot). A dead
      // partner's entry and Partner B's in a single-person plan are dropped. The cash keeps the stub's share.
      let preWageA = 0, preWageB = 0, preOtherA = 0, preOtherB = 0, preTax = 0;
      if (stub) {
        const amtA = deadA ? 0 : preStartAmount(inputs.preStartIncomeA),
          amtB = singlePerson || deadB ? 0 : preStartAmount(inputs.preStartIncomeB);
        if (inputs.preStartKindA === 'other') preOtherA = amtA; else preWageA = amtA;
        if (inputs.preStartKindB === 'other') preOtherB = amtB; else preWageB = amtB;
        // The tax already withheld on the money earned before the start (the flow adds it back).
        preTax = preStartTaxPaid(ctx, {
          year, share, age, ageB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, deadA, deadB,
          cppA: cppColA ? cppA : cppBeforeA, cppB: cppColB ? cppB : 0, oasA: oasColA ? oasGrossA : 0, oasB: oasColB ? oasGrossB : 0,
          pensionA: pensionPreA, pensionB: pensionPreB, heldWagesA, heldWagesB,
        });
      }
      preWageA += earnMoreA;
      preWageB += earnMoreB;
      const { aliveA, aliveB, totalA, totalB, profile, split: splitNow } = buildTaxProfile(ctx, {
        wageA,
        wageB,
        rrspContribA,
        rrspContribB,
        fhsaContribA,
        fhsaContribB,
        healthPremiumA,
        healthPremiumB,
        pensionA,
        pensionB,
        rrifA: locked === null ? rrifA : rrifA + locked.minA,
        rrifB: locked === null ? rrifB : rrifB + locked.minB,
        extraIncome: deadA ? otherMoreB : otherMoreA, // (the household's other income sits in slot A's total, a surviving B's in B's)
        cppA,
        cppB,
        oasGrossA,
        oasGrossB,
        age,
        ageB,
        year,
        singlePerson,
        isSurvivorPeriod,
        deceasedIsA,
        deceasedIsB,
        inv,
        rentPaid: housingYear.rentPaid,
        propertyTaxPaid: housingYear.propertyTaxPaid,
        homeBuyer: inputs.tenure === 'rentThenBuy' && housingYear.homeValue !== null,
        medical: healthcare + ltc,
        preWageA,
        preWageB,
        preOtherA,
        preOtherB: deadA ? preOtherB : otherMoreB + preOtherB,
        selfA,
        selfB,
        amtCarryA: amtLotsA.length > 0 ? amtCarryAt(amtLotsA, year) : 0,
        amtCarryB: amtLotsB.length > 0 ? amtCarryAt(amtLotsB, year) : 0,
        amtCarryQA: amtLotsQA.length > 0 ? amtCarryAt(amtLotsQA, year) : 0,
        amtCarryQB: amtLotsQB.length > 0 ? amtCarryAt(amtLotsQB, year) : 0,
        // (from a home move on, its value without any last-resort draw)
        homeAssessed: homeRun !== null && homeInYear(homeRun.homes, year) !== null ? homeRun.value : bal.home,
        gainHalfA: lumps.gainA * 0.5,
        gainHalfB: lumps.gainB * 0.5,
      });
      if (spousal !== null) spousalYearTop(spousal, inputs, profile, { rrspContribA, rrspContribB, age, ageB });
      let meltdownAmount = 0,
        meltA = 0, // (slot A: the survivor's after a death)
        meltB = 0;
      // The year's draw order, income line and meltdown: a yearly plan's (inputs.drawPlan, by Partner A's age) or the settings'.
      const planned = inputs.drawPlan ? inputs.drawPlan.years[age] : undefined,
        drawOrder = planned && planned.order !== undefined ? planned.order : inputs.drawOrder,
        drawLine = lineIncome(ctx, planned && planned.line !== undefined ? planned.line : inputs.drawLine, year),
        meltPlanned = planned !== undefined && planned.melt !== undefined,
        meltTarget = meltPlanned && planned.melt !== 'none' ? lineIncome(ctx, planned.melt, year) : null;
      if (meltPlanned ? planned.melt !== 'none' : inputs.meltdownEnabled && age >= inputs.meltdownStartAge && age <= inputs.meltdownEndAge) {
        // Each partner fills their own bracket from their own RRSP, after their RRIF minimum. The balances grow before the money
        // moves, so a losing year offers only what will be left.
        const left = Math.min(1, 1 + stockReturn, 1 + bondReturn);
        if (profile.singlePerson) meltA = solveMeltdown(ctx, profile.otherA, traditionalBeforeRmd * left - rmdRrsp, year, meltTarget);
        else {
          meltA = solveMeltdown(ctx, profile.otherA, traditionalBeforeRmd * rrspShareA * left - rrifA, year, meltTarget);
          meltB = solveMeltdown(ctx, profile.otherB, traditionalBeforeRmd * (1 - rrspShareA) * left - rrifB, year, meltTarget);
          if (spousal !== null) {
            meltA = meltAfterRule(meltA, profile.attrToB);
            meltB = meltAfterRule(meltB, profile.attrToA);
          }
          profile.meltA = meltA;
          profile.meltB = meltB;
        }
        meltdownAmount = meltA + meltB;
      }
      // The OAS recovery tax is part of `tax` (taxFor charges it on each return's full income, draws
      // included); the year's cash flow therefore starts from gross OAS.
      const baseSpendFull =
        baseSpendingNominal(ctx, age, year, factor, incomeFactor) *
        guardrailSpendingMultiplier(ctx, guardrails, working) *
        (isSurvivorPeriod ? pct(inputs.survivorSpendingPct) : 1);
      const baseSpend = stub ? baseSpendFull * share : baseSpendFull; // Months PR 1: the stub's share
      // Months PR 1 ("Decisions"): the payroll cost counts the employment income earned before the start too (preStartTaxPaid
      // pays back its withheld part).
      const cppTax = payrollTax(ctx, { wageA: wageA + preWageA, wageB: wageB + preWageB, healthPremiumA, healthPremiumB, year, age, ageB, selfA, selfB });
      // Pension splitting sees the meltdown here and the draws below (split-after-draws.js). Not in a short first year: its benefits are
      // shared out from the tax before the draws.
      const split = stub || ctx.test.splitStep === 'off' ? null : splitNow;
      if (split !== null && meltdownAmount > 0) splitWithMeltdown(ctx, split, profile, meltdownAmount);
      const tax = taxFor(ctx, profile, 0, meltdownAmount) + cppTax;
      // Months PR 1 ("Decisions"): the income-tested benefits are paid monthly, so a stub year's cash keeps its share of the
      // year's (taxFor just left them in BEN; the return's tax is unchanged). The flow takes off the rest.
      const benLost = stub ? (1 - share) * BEN.total : 0;
      // The OAS recovery tax inside the tax just computed (taxFor leaves it in OAS_RECOVERY); each place
      // totalTax is recomputed below refreshes it, so the row reports the recovery at the final income.
      let oasRecoveryNow = OAS_RECOVERY.a + OAS_RECOVERY.b;
      // The minimum tax charged and the carryover used, by return, refreshed at the same places.
      let amtAddA = AMT_OUT.addA, amtAddB = AMT_OUT.addB, amtUsedA = AMT_OUT.usedA, amtUsedB = AMT_OUT.usedB;
      let amtAddQA = AMT_OUT.addQA, amtAddQB = AMT_OUT.addQB, amtUsedQA = AMT_OUT.usedQA, amtUsedQB = AMT_OUT.usedQB;
      // `tax` above only covers wages/CPP/OAS/pension/RRIF/meltdown income
      // and is what the cash-flow waterfall below uses to size withdrawals.
      // Once taxable-brokerage gains and RRSP withdrawals are known (after
      // the withdrawal waterfall runs), `totalTax` is corrected to include
      // the tax those withdrawals themselves generate; it's `tax` unchanged
      // in a no-withdrawal (contributing) year.
      let totalTax = tax;
      // Same idea for income: starts as the pre-withdrawal gross income and
      // is corrected after the waterfall to include realized RRSP
      // withdrawals and taxable-brokerage gains.
      let totalIncome = totalA + totalB + meltdownAmount;
      if (lumpGains > 0) totalIncome += lumpGains * 0.5; // the untaxed half: the reported income carries a gain in full
      const expenses = baseSpend + healthcare + ltc + housing + loanPayment + extraExpense + lumpExpense;
      // Months PR 1 ("Decisions"): the reserves are sized on a whole year's spending (a stub year's whole-year values).
      const expensesFull = stub ? baseSpendFull + healthcareFull + ltcFull + housingFull + loanPaymentFull + extraExpenseFull + lumpExpense : expenses;
      // The glide's share of the reserve this year (1 up to the first maintained year; 0 from glideYears later on), and the survivor's cut
      // of this year's base spending, which the net window's years from a death on take off.
      const glideF = glideYears > 0 && year > maintainFrom ? Math.max(0, 1 - (year - maintainFrom) / glideYears) : 1,
        reserveCutD = windowG ? baseSpendFull * (1 - survivorCut) : 0;
      let bondTarget = null;
      if (mode.bucketStrategy) {
        bondTarget = windowG ? netReserveTarget(reserveG, reserveF, expensesFull - lumpExpense, reserveCutD, bondYears) : (expensesFull - lumpExpense) * bondYears;
        if (glideYears > 0) bondTarget *= glideF;
      }
      // The standard mode's maintained reserve (Batch 5 step 5b): after the ladder build, the same target, held by a trim
      // before the withdrawal, a refill after it (withdrawal years) and the surplus (surplus years). Null: no reserve to hold.
      // The year's spending it is sized on leaves out the one-off outlays: the lump expenses, as the bucket mode does, and the
      // buy year's purchase cash (homePurchase), or the buy year's target and refill would be years of the house price.
      const reserveSpend = expensesFull - lumpExpense - homePurchase;
      let stdBondTarget = null;
      if (!mode.bucketStrategy && bondYears > 0 && year >= maintainFrom) {
        stdBondTarget = windowG ? netReserveTarget(reserveG, reserveF, reserveSpend, reserveCutD, bondYears) : reserveSpend * bondYears;
        if (glideYears > 0) stdBondTarget *= glideF;
      }
      // The cap, from the first maintained year: at most capF of the savings at the year's start (the balances here are the opening ones;
      // the FHSA counts, as in the guardrails' portfolio). The build is not capped.
      if (capF > 0 && year >= maintainFrom) {
        const capNow = capF * (bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + bal.fhsa + lockedHeld(locked));
        let capped = false;
        if (bondTarget !== null && bondTarget > capNow) { bondTarget = capNow; capped = true; }
        if (stdBondTarget !== null && stdBondTarget > capNow) { stdBondTarget = capNow; capped = true; }
        if (capped && year === maintainFrom) reserveCappedAt = capNow;
      }
      // Cash flow after spending, tax and contributions. The two modes sum the same terms in a
      // different order. The results differ only by rounding, but the withdrawal bisection can
      // amplify that into visibly different numbers, so each keeps its own order until the
      // numerics are unified deliberately.
      // Months PR 1: the cash reads the stub's CPP, OAS and pension (cppCash..., pensionCash); a stub year also takes off the
      // benefits it does not receive (benLost) and adds back the tax withheld before the start (preTax), the year's own money.
      const flowOwn0 = mode.bucketStrategy
        ? wages + cppCashA + cppCashB + oasCashA + oasCashB + pensionCash + rmd - expenses - tax - traditionalContrib - rothContrib - fhsaContrib
        : wages +
          cppCashA +
          cppCashB +
          oasCashA +
          oasCashB +
          pensionCash +
          rmd -
          baseSpend -
          healthcare -
          ltc -
          housing -
          loanPayment -
          extraExpense -
          lumpExpense -
          tax -
          traditionalContrib -
          rothContrib -
          fhsaContrib;
      const flowOwn = stub ? flowOwn0 - benLost + preTax : flowOwn0;
      // PR 6: the cash a loan starting this year brings in is cash, not income: it pays for what it was borrowed for (a one-time
      // expense) before anything is drawn. The guardrail and first-withdrawal records read the flow before it (a loan is not a
      // yearly draw).
      const flow = loanCash > 0 ? flowOwn + loanCash : flowOwn;
      // What the records read as the year's draw: an RESP pays for four years only, so its money does not make the draw look small.
      const flowDraw = resp === null ? flowOwn : flowOwn - resp.paid;
      let attributed = 0; // draws taxed to the partner who contributed (a spousal RRSP)
      growBalances(ctx, bal, { stockReturn, bondReturn, hysa: hysaY, homeGrowth: homeGrowthYear, inv });
      if (stub) {
        bal.taxableBasis = basisAfterPartYear(bal.taxable, bal.taxableBasis, stockReturn0, pct(inputs.dividendYield));
        bal.bondTaxableBasis = basisAfterPartYear(bal.bondTaxable, bal.bondTaxableBasis, bondReturn0, bondYield);
      }
      if (locked !== null) growLocked(locked, stockReturn);
      // Each partner's RRIF minimum and meltdown leave their own RRSP; the meltdown goes to the same partner's TFSA while they have room.
      const couple = !profile.singlePerson;
      if (couple && rmdRrsp > 0) rrspShareA = shareAfter(rrspShareA, bal.traditional + bal.bondTraditional, -rrifA, -rrifB);
      const rmdFromStock = withdrawRequiredDistributions(bal, rmdRrsp);
      let meltToTfsa = 0,
        meltSpent = 0, // the part of the meltdown that pays for the year
        meltSpentStock = 0;
      if (meltdownAmount > 0) {
        const survivorB = isSurvivorPeriod && deceasedIsA,
          inA = Math.min(meltA, survivorB ? room.tfsaB : room.tfsaA),
          inB = Math.min(meltB, room.tfsaB);
        meltToTfsa = inA + inB;
        if (survivorB) room.tfsaB -= inA;
        else {
          room.tfsaA -= inA;
          room.tfsaB -= inB;
        }
        if (couple) {
          rrspShareA = shareAfter(rrspShareA, bal.traditional + bal.bondTraditional, -meltA, -meltB);
          tfsaShareA = shareAfter(tfsaShareA, bal.roth + bal.bondRoth, inA, inB);
        }
        // What the TFSA has no room for pays for the year before anything is sold; only the rest joins the non-registered account.
        if (flow < 0 && meltdownAmount > meltToTfsa) {
          const reservePays = mode.bucketStrategy && bucketDown;
          meltSpent = meltdownSpend(bal, meltdownAmount - meltToTfsa, -flow, reservePays);
          meltSpentStock = spendMeltdown(bal, meltSpent, reservePays);
        }
        applyRrspMeltdown(bal, meltdownAmount - meltSpent, meltToTfsa);
      }
      if (couple) profile.tradShareA = rrspShareA;
      bal.cash += oneTimeAmount;
      const reserveTarget = inputs.cashReserve * factor;
      sweepExcessCash(bal, reserveTarget);
      // Ramp linearly over whatever time is actually available before
      // retirement, so the full target is always reached by rotationEndYear
      // (retirement itself) regardless of how large bondYears is set.
      // A held reserve has no build window (a held reserve below the ramp in a down path is not rebuilt by a taxed sale).
      // buyWindow is `ladder` at the defaults; under 'now' lastBuy takes the top-up.
      const ladderGain = heldStart ? 0 : rotateIntoBondLadder(ctx, bal, { year, ...(buyTopUp !== null && year === lastBuy ? buyTopUp : buyWindow) }, profile, meltdownAmount, tradShare);
      if (!heldStart && bondYears > 0 && year === lastBuy) bondSplitHeld = heldSplitPct(bal);
      // The cash-flow chart (display only): the ladder sale's tax, and below the surplus's cash top-up, its reinvested part
      // and the bond-reserve part of that.
      const cfLadderTax = heldStart ? 0 : LADDER_OUT.saleTax;
      let cfCashTopUp = 0, cfReinvested = 0, cfToBonds = 0, cfToTaxable = 0, cfToTfsa = 0;
      if (stdBondTarget !== null) trimBondReserve(bal, stdBondTarget);
      // The bucket strategy trims in an up year, the mirror of its up-year refill (Batch 5 step 5b): a conversion or meltdown
      // of reserve money keeps it in bonds, so without the trim the reserve would grow past its target for good.
      // While gliding it trims in a down year too (the glide is a schedule).
      else if (mode.bucketStrategy && (!bucketDown || glideYears > 0) && bondYears > 0 && year >= maintainFrom) trimBondReserve(bal, bondTarget);
      const guardrailPortfolioNow =
        bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + bal.fhsa + lockedHeld(locked) + meltSpent;
      // A year with taxable one-time income is no yearly draw: it records none, and the year after holds.
      const noRecord = stub || lumpYear;
      if (lumpYear) guardrails.prevPortfolio = null;
      // What each partner's LIF may still pay is drawn with (and before) the RRSP: the year's draws are split by the two together.
      if (locked !== null) openLockedDraws(locked, profile, couple, rrspShareA, bal);
      const wd = newWithdrawal(ctx, { bal, profile, meltdownAmount, rmd, drawOrder, drawLine, locked });
      if (homeRun !== null) wd.homeHold = homeRun.expense;
      // Gain realized by selling taxable stock for the pre-retirement ladder (a last resort).
      wd.taxableGainGross = ladderGain;
      // The bucket strategy only steers new surplus into the bond reserve in an up year; the standard mode does in every
      // year it holds the reserve.
      // nowGap: a year in which the bucket mode buys no retirement bonds, neither from a surplus nor by the refill. It is every year
      // before retiredFrom, the first year by which every partner has reached their retirement age (a partly worked last year counts as
      // working; the age of a partner who dies before it is lowered to the death above, so the years after it wait for the survivor
      // only); under 'now' every year before the first maintained year. Only the build window buys before retirement. Test-only
      // ctx.test.workingYearBonds: the rule before, the 'now' part alone.
      const nowGap = (buyNow && year < maintainFrom) || (year < retiredFrom && ctx.test.workingYearBonds !== true);
      const surplusBondTarget = mode.bucketStrategy ? (!bucketDown && !nowGap ? bondTarget : null) : stdBondTarget;
      if (flow >= 0) {
        routeSurplus(bal, {
          flow,
          reserveTarget,
          bondTarget: surplusBondTarget,
          traditionalContrib,
          employerMatch,
          rothContrib,
          fhsaContrib,
        });
        cfCashTopUp = SURPLUS_OUT.cashTopUp;
        cfToBonds = SURPLUS_OUT.toBonds;
        cfToTaxable = SURPLUS_OUT.toTaxable;
        cfReinvested = SURPLUS_OUT.toBonds + SURPLUS_OUT.toTaxable;
        // Once nobody works, spare money goes to the TFSA while there is room (a working year's TFSA saving is the person's own setting).
        if (!working && cfToTaxable > 0) {
          const survivorB = isSurvivorPeriod && deceasedIsA,
            roomA = survivorB ? 0 : room.tfsaA,
            roomB = couple || survivorB ? room.tfsaB : 0;
          cfToTfsa = Math.min(cfToTaxable, roomA + roomB);
          if (cfToTfsa > 0) {
            const inA = (cfToTfsa * roomA) / (roomA + roomB);
            if (couple) tfsaShareA = shareAfter(tfsaShareA, bal.roth + bal.bondRoth, inA, cfToTfsa - inA);
            room.tfsaA -= inA;
            room.tfsaB -= cfToTfsa - inA;
            cfToTaxable -= cfToTfsa;
            surplusToTfsa(bal, cfToTfsa);
          }
        }
        // PR 6: a year whose own flow draws but a loan's cash covers records that draw, as the deficit branch does.
        if (flowDraw < 0) {
          if (!working && !noRecord && year === firstYear) firstWithdrawal = Math.max(0, -flowDraw - lumpExpense);
          if (!noRecord) recordGuardrailWithdrawal(ctx, guardrails, Math.max(0, -flowDraw - lumpExpense), guardrailPortfolioNow, working);
        }
        // A surplus year that holds the reserve refills it too, after the spare cash (Batch 5 step 5b fix): stocks move to
        // bonds inside the RRSP / RRIF, then the TFSA, never a taxable sale (no gain, no income). So a RRIF minimum drawn from
        // the reserve, or a bond loss, no longer leaves it decaying below target. A year routeSurplus already filled moves nothing.
        if (stdBondTarget !== null) refillBondReserve(wd, stdBondTarget, { maxMove: reserveSpend, taxable: false, tradShare });
        if (ladderGain > 0) {
          totalTax = cppTax + taxFor(ctx, profile, ladderGain, meltdownAmount);
          oasRecoveryNow = OAS_RECOVERY.a + OAS_RECOVERY.b;
          amtAddA = AMT_OUT.addA; amtAddB = AMT_OUT.addB; amtUsedA = AMT_OUT.usedA; amtUsedB = AMT_OUT.usedB; amtAddQA = AMT_OUT.addQA; amtAddQB = AMT_OUT.addQB; amtUsedQA = AMT_OUT.usedQA; amtUsedQB = AMT_OUT.usedQB;
          totalIncome += ladderGain;
        }
      } else {
        wd.need = -flow - meltSpent;
        if (!working && !noRecord && year === firstYear) firstWithdrawal = Math.max(0, -flowDraw - lumpExpense);
        if (!noRecord) recordGuardrailWithdrawal(ctx, guardrails, Math.max(0, -flowDraw - lumpExpense), guardrailPortfolioNow, working);
        // Months PR 1: the bucket refill's cap is the whole year's spending, as the standard mode's maxMove (reserveSpend).
        drawWithSplit(ctx, wd, {
          bucket: mode.bucketStrategy ? { yearReturn: stockReturn, down: bucketDown, bondTarget: nowGap ? 0 : bondTarget, refillCap: expensesFull - lumpExpense, tradShare } : null,
          refillTarget: stdBondTarget,
          refill: { maxMove: reserveSpend, tradShare },
        }, split, { melt: meltdownAmount, factor });
        cfCashTopUp += bankOvershoot(wd);
        if (locked !== null) {
          settleLocked(locked);
          if (couple) rrspShareA = locked.shareA;
        }
        if (wd.need > 1 && !depletedAge) depletedAge = age;
        if (wd.homeDrawn > 1 && homeDrawAge === null) homeDrawAge = age;
        totalTax = cppTax + taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross);
        oasRecoveryNow = OAS_RECOVERY.a + OAS_RECOVERY.b;
        amtAddA = AMT_OUT.addA; amtAddB = AMT_OUT.addB; amtUsedA = AMT_OUT.usedA; amtUsedB = AMT_OUT.usedB; amtAddQA = AMT_OUT.addQA; amtAddQB = AMT_OUT.addQB; amtUsedQA = AMT_OUT.usedQA; amtUsedQB = AMT_OUT.usedQB;
        totalIncome = totalA + totalB + wd.traditionalGross + wd.taxableGainGross;
        if (lumpGains > 0) totalIncome += lumpGains * 0.5;
        bal.traditional += traditionalContrib + employerMatch;
        bal.roth += rothContrib;
        bal.fhsa += fhsaContrib;
      }
      if (spousal !== null && couple) {
        const drew = wd.traditionalGross - meltdownAmount,
          drewA = profile.drawnA + (drew - profile.drawnAll) * profile.tradShareA;
        attributed = settleSpousal(spousal, meltA + drewA - (locked === null ? 0 : locked.lifA), meltB + drew - drewA - (locked === null ? 0 : locked.lifB));
      }
      if (couple) {
        const toSpouse = spousal === null ? 0 : spousal.toBNow - spousal.toANow; // (net, from A's account to B's)
        if (traditionalContrib + employerMatch > 0) rrspShareA = shareAfter(rrspShareA, bal.traditional + bal.bondTraditional - traditionalContrib - employerMatch, rrspContribA + matchA - toSpouse, rrspContribB + matchB + toSpouse);
        if (rothContrib > 0) tfsaShareA = shareAfter(tfsaShareA, bal.roth + bal.bondRoth - rothContrib, tfsaContribA, tfsaContribB);
      }
      // A TFSA withdrawal opens the same room again next year (all of it the survivor's after a death).
      if (wd.rothWithdrawn > 0) {
        const outA = couple ? wd.rothWithdrawn * tfsaShareA : isSurvivorPeriod && deceasedIsA ? 0 : wd.rothWithdrawn;
        room.tfsaA += outA;
        room.tfsaB += wd.rothWithdrawn - outA;
      }
      if (amtAddA + amtAddB + amtUsedA + amtUsedB > 0) {
        amtSettle(isSurvivorPeriod && deceasedIsA ? amtLotsB : amtLotsA, year, amtAddA, amtUsedA);
        if (couple) amtSettle(amtLotsB, year, amtAddB, amtUsedB);
      }
      if (amtAddQA + amtAddQB + amtUsedQA + amtUsedQB > 0) {
        amtSettle(isSurvivorPeriod && deceasedIsA ? amtLotsQB : amtLotsQA, year, amtAddQA, amtUsedQA);
        if (couple) amtSettle(amtLotsQB, year, amtAddQB, amtUsedQB);
      }
      // The year's income-tested benefits, at the final withdrawal. `totalTax` (and `tax` above) is net of
      // them, so the gross tax the rows report adds them back.
      const finalGains = flow >= 0 ? (ladderGain > 0 ? ladderGain : 0) : wd.taxableGainGross,
        finalTrad = flow >= 0 ? meltdownAmount : wd.traditionalGross;
      benefitsFor(ctx, profile, finalGains, finalTrad);
      const benefitsNow = BEN.total;
      // Months PR 1: a stub year receives its share of the final benefits. The flow (and so the draw sizing) took off the
      // pre-withdrawal benefits' rest (benLost), and each draw's taxFor already charged the benefits it lost in full; the
      // difference, (1 - share) of that loss, comes back to cash here (the draw was sized that much too large), so the year's
      // benefit cash is share x benefitsNow. The row reports it as the cash top-up, as the chart's balance needs.
      const benefitsCash = stub ? share * benefitsNow : benefitsNow;
      if (stub) {
        const benBack = benLost - (1 - share) * benefitsNow;
        if (benBack !== 0) {
          bal.cash += benBack;
          // More benefits than before the withdrawals: the part not received was never there to save, so it leaves the savings untaxed.
          if (bal.cash < 0) {
            const fromTaxable = Math.min(-bal.cash, bal.taxable),
              fromRoth = Math.min(-bal.cash - fromTaxable, bal.roth),
              fromTrad = Math.min(-bal.cash - fromTaxable - fromRoth, bal.traditional);
            if (fromTaxable > 0) {
              bal.taxableBasis *= 1 - fromTaxable / bal.taxable;
              bal.taxable -= fromTaxable;
            }
            bal.roth -= fromRoth;
            bal.traditional -= fromTrad;
            // The stocks are empty: a LIF pays what its room allows, then the bond reserve the rest.
            let rest = -bal.cash - fromTaxable - fromRoth - fromTrad;
            if (rest > 0 && locked !== null) rest -= payFromRoom(locked, rest);
            if (rest > 0) {
              const fromBondTaxable = Math.min(rest, bal.bondTaxable);
              if (fromBondTaxable > 0) {
                bal.bondTaxableBasis *= 1 - fromBondTaxable / bal.bondTaxable;
                bal.bondTaxable -= fromBondTaxable;
                rest -= fromBondTaxable;
              }
              const fromBondRoth = Math.min(rest, bal.bondRoth),
                fromBondTrad = Math.min(rest - fromBondRoth, bal.bondTraditional);
              bal.bondRoth -= fromBondRoth;
              bal.bondTraditional -= fromBondTrad;
              // (money still locked in: the rest is spending nothing could pay)
              const unpaid = rest - fromBondRoth - fromBondTrad;
              if (locked !== null && unpaid > 0) wd.need = Math.max(0, wd.need) + unpaid;
            }
            bal.cash = 0;
          }
          cfCashTopUp += benBack;
        }
      }
      // Withdrawal timing: applied once, after the year is settled, so it is not income or tax (balances.js). The surplus credits leave
      // out the share of the surplus the RRIF minimum paid (December money); the rest of the minimum paid for the year's spending
      // and is timed. A year with month-dated pay prices its deposits at their own fractions, as the US engine.
      let timingGrowth = 0,
        timingUnpaid = 0; // spending that only growth the money missed would have paid
      if (timingF !== 0) {
        let fA = timingF, fB = timingF, fSurplus = timingF;
        if (bA || bB || stMonthCash > 0) {
          const from = stub ? startMonth : 1,
            timedA = bA ? basePayTimed(inputs, 'A', age, from, timingF) * incomeFactor : wageA * timingF,
            timedB = bB ? basePayTimed(inputs, 'B', ageB, from, timingF) * incomeFactor : wageB * timingF,
            rest = extraIncome - stMonthCash + cppCashA + cppCashB + oasCashA + oasCashB + pensionCash + eiA + eiB + lumpFlow + loanCash + (resp === null ? 0 : resp.paid),
            all = wageA + wageB + stMonthCash + rest;
          if (bA && wageA > 0) fA = timedA / wageA;
          if (bB && wageB > 0) fB = timedB / wageB;
          if (all > 0) fSurplus = (timedA + timedB + stMonthTimed + rest * timingF) / all;
        }
        const surplusScale = flow > 0 ? Math.max(0, flow - rmd) / flow : 0,
          rmdOut = locked === null ? rmd : rmd + locked.taken, // (the LIFs' draws are timed on their own balances)
          spentShare = rmd > 0 ? (rmd - Math.min(rmd, Math.max(0, flow))) / rmd : 0;
        timingGrowth = applyWithdrawalTimingCA(wd, timingF, stockReturn, bondReturn, hysaY, rmdOut,
          rmdFromStock * spentShare + meltSpentStock, (rmdRrsp - rmdFromStock) * spentShare + meltSpent - meltSpentStock,
          (flow >= 0 ? SURPLUS_OUT.cashTopUp : 0) * surplusScale, cfToBonds * surplusScale, cfToTaxable * surplusScale,
          (rrspContribA + matchA) * fA + (rrspContribB + matchB) * fB, tfsaContribA * fA + tfsaContribB * fB + cfToTfsa * surplusScale * fSurplus, fhsaContribA * fA + fhsaContribB * fB, fSurplus);
        if (locked !== null) {
          timingGrowth -= locked.charged;
          timingGrowth += timeLocked(locked, stockReturn, timingF, spentShare);
          if (locked.short > 0) {
            const left = chargeTimingLoss(wd, locked.short, rmdOut, 0, chargeLocked);
            timingGrowth -= locked.short - left;
            wd.timingUnplaced += left;
          }
        }
        // No account holds the rest: the draws that took it are undone, then the home pays, and what is left goes unpaid.
        if (wd.timingUnplaced > 0) {
          const unpaid = uncountDraws(wd, wd.timingUnplaced, timingF, stockReturn, bondReturn, hysaY, rmdOut, 0),
            home = takeHomeEquity(wd, unpaid);
          timingGrowth -= unpaid;
          wd.homeDrawn += home;
          timingUnpaid = unpaid - home;
          if (wd.homeDrawn > 1 && homeDrawAge === null) homeDrawAge = age;
          if (Math.max(0, wd.need) + timingUnpaid > 1 && !depletedAge) depletedAge = age;
        }
      }
      const { traditionalWithdrawn, taxableWithdrawn } = wd;
      bal.mortgage = Math.max(0, bal.mortgage);
      // Survivor years: loanPaymentForYear pays every loan off in the death year, so nothing is owed from then on.
      const loanBalance = isSurvivorPeriod ? 0 : loans.reduce((sum, l) => sum + (l.balances[year] || 0), 0),
        bonds = bal.bondTaxable + bal.bondTraditional + bal.bondRoth,
        held = lockedHeld(locked),
        investable = bal.taxable + bonds + bal.traditional + bal.roth + bal.cash + bal.fhsa + held,
        homeEquity =
          inputs.tenure === 'own' || inputs.tenure === 'rentThenBuy'
            ? Math.max(0, bal.home - bal.mortgage)
            : 0,
        total = assetRun === null ? investable + homeEquity - loanBalance : investable + homeEquity - loanBalance + assetRun.held;
      const row = {
        age,
        ageB,
        year,
        taxable: bal.taxable,
        bonds,
        traditional: bal.traditional + held,
        roth: bal.roth,
        cash: bal.cash + bal.fhsa,
        homeEquity,
        loanBalance,
        loanRatios,
        investable,
        total,
        working,
        workingA,
        workingB,
        grossIncome: totalIncome,
        expenses,
        tax: totalTax + benefitsNow - oasRecoveryNow,
        oasClawback: oasRecoveryNow,
        benefits: benefitsCash,
        benefitGis: BEN.gis,
        benefitAllowance: BEN.allowance,
        benefitCcb: BEN.ccb,
        benefitCgeb: BEN.cgeb,
        benefitCwb: BEN.cwb,
        benefitProvChild: BEN.provChild,
        benefitProvSenior: BEN.provSenior,
        benefitProvCredit: BEN.provCredit,
        wages,
        ss: cppCashA + cppCashB + oasCashA + oasCashB - oasRecoveryNow,
        pension: pensionCash,
        rmd,
        traditionalWithdrawn: traditionalWithdrawn + meltSpent,
        taxableWithdrawn,
        housing,
        healthcare,
        ltc,
        loanPayment,
        extraExpense,
        lumpExpense,
        baseSpend,
        // The cash-flow chart (display only; spec 5.2): the cash, TFSA and home-equity draws, the one-time cash (credited to
        // cash outside the flow) and the surplus's top-up, where the surplus was reinvested, the employee contributions, the
        // tax part of the reserve sales, the need no account covered, and the meltdown (cashFlowParts' conversion).
        cashWithdrawn: wd.cashWithdrawn + Math.max(0, -(oneTimeAmount + cfCashTopUp)), // (a stub year's benefits can take cash back)
        homeWithdrawn: wd.homeDrawn,
        rothWithdrawn: wd.rothWithdrawn,
        cashTopUp: Math.max(0, oneTimeAmount + cfCashTopUp),
        reinvested: cfReinvested,
        toBondReserve: cfToBonds,
        contributions: traditionalContrib + rothContrib + fhsaContrib,
        // The Sankey redesign (display only; task 1): the contribution split, the employer's match and the payroll premiums.
        contribRrsp: traditionalContrib,
        contribTfsa: rothContrib,
        contribFhsa: fhsaContrib,
        employerContrib: matchA + matchB,
        payrollPremiums: healthPremiumA + healthPremiumB,
        oneTimeCash: oneTimeAmount,
        // PR 6: the cash the loans starting this year brought in (in the year's flow)
        loanCash,
        taxableSaleForTax: cfLadderTax + wd.saleForTax,
        shortfall: (flow < 0 && wd.need > 0 ? wd.need : 0) + timingUnpaid,
        meltdown: meltdownAmount,
      };
      // Historical and scenario rows also carry the running inflation factor (real-dollar charts divide by it).
      if (rowFactor) {
        row.cumFactor = factor;
        row.endFactor = factor * (1 + yearInflation); // the prices its year-end balances are read at
      }
      // Months PR 1: a stub year 0 carries its share of a year and the tax withheld before the start (only then: readers use
      // row.share ?? 1).
      if (stub) row.share = share;
      if (preTax > 0) row.preStartTaxPaid = preTax;
      if (eiA + eiB > 0) {
        row.unemploymentBenefit = eiA + eiB;
        row.unemploymentBenefitA = eiA;
        row.unemploymentBenefitB = eiB;
      }
      if (lumpYear) {
        row.lumpTaxable = lumpFlow;
        row.lumpGain = lumpGains;
      }
      if (meltSpent > 0) row.meltdownSpent = meltSpent; // (in traditionalWithdrawn)
      if (meltdownAmount - meltSpent - meltToTfsa > 0) row.meltdownToTaxable = meltdownAmount - meltSpent - meltToTfsa;
      if (cfToTfsa > 0) row.surplusToTfsa = cfToTfsa; // (in reinvested)
      // The locked-in part of `traditional`, what the LIFs paid (in rmd and traditionalWithdrawn) and what was unlocked.
      if (locked !== null) {
        row.locked = held;
        const wait = lockedWait(locked, inputs, age, ageB);
        if (wait !== null) row.lockedWait = wait;
        row.lifPaid = lifMin + locked.taken;
        row.lifMinimum = lifMin;
        if (locked.freedA + locked.freedB > 0) row.unlocked = locked.freedA + locked.freedB;
      }
      // The RESPs: the balance (the children's: in no total), the contributions (in lumpExpense), the grants and the payments (in wages).
      if (resp !== null) {
        row.resp = resp.held;
        row.respContrib = resp.contrib;
        row.respGrant = resp.grant;
        row.respPaid = resp.paid;
      }
      if (spousal !== null) {
        row.spousalContrib = spousal.toBNow + spousal.toANow;
        if (attributed > 0) row.spousalAttributed = attributed;
      }
      if (amtAddA + amtAddB + amtAddQA + amtAddQB > 0) row.amt = (amtAddA + amtAddB) * (inputs.province === 'qc' ? 0.835 : 1 + AMT_PROVINCE_RATE[inputs.province]) + amtAddQA + amtAddQB;
      if (amtUsedA + amtUsedB + amtUsedQA + amtUsedQB > 0) row.amtCredit = (amtUsedA + amtUsedB) * (inputs.province === 'qc' ? 0.835 : 1 + AMT_PROVINCE_RATE[inputs.province]) + amtUsedQA + amtUsedQB;
      if (homeRun !== null && homeRun.move !== null) row.homeMove = homeRun.move;
      if (assetRun !== null) {
        row.otherAssets = assetRun.held;
        row.assetBuy = assetRun.yearBuy;
        row.assetCarry = assetRun.yearCarry;
        row.assetSale = assetRun.yearSale;
        row.assetGain = assetRun.yearGain;
        if (assetRun.yearCosts > 0) row.assetCosts = assetRun.yearCosts;
        if (assetRun.yearPayoff > 0) row.loanPayoff = assetRun.yearPayoff;
        if (assetRun.yearSales !== null) row.assetSales = assetRun.yearSales;
      }
      if (timingF !== 0) row.timingGrowth = timingGrowth;
      lastGains = wd.taxableGainGross + lumpGains;
      lastOas = oasGrossA + oasGrossB;
      rows.push(row);
      // The real level advances by the return the balances grew at and the year's inflation over the same share (a stub's).
      if (ddX > 0) {
        mktLevel = (mktLevel * (1 + stockReturn)) / (1 + (stub ? stubReturn(yearInflation, share) : yearInflation));
        if (mktLevel > mktPeak) mktPeak = mktLevel;
      }
      source.endOfYear();
    }
    const result = {
      rows,
      depletedAge,
      homeDrawAge,
      firstWithdrawal,
      retirementYear,
      currentExpense: projectedExpense(0),
      retirementExpense: projectedExpense(retiredFrom),
      ladderTarget: ladder.ladderTarget,
      ...(isHistorical ? { startYear: source.startYear } : null),
      ...mortgageResultAges(ctx, futureBuy, schedule),
    };
    // The final balances, for the after-tax estate (N8): not enumerable, so the result's own fields and every snapshot stay as they were.
    Object.defineProperty(result, 'estate', {
      value: {
        traditional: bal.traditional + bal.bondTraditional + lockedHeld(locked),
        taxable: bal.taxable + bal.bondTaxable,
        taxableBasis: bal.taxableBasis + bal.bondTaxableBasis,
        roth: bal.roth + bal.bondRoth,
        cash: bal.cash + bal.fhsa,
        homeEquity: Math.max(0, bal.home - bal.mortgage),
        // The other assets still held, and the property's unrealized gain (the deemed disposition at the last death).
        otherAssets: assetRun === null ? 0 : assetRun.held,
        assetGains: assetRun === null ? 0 : heldAssetGains(assetRun),
        lastGains: lastGains,
        lastOas: lastOas,
        survivor: projectionYears >= deathYear, // the last year is the survivor's alone: all of its income is one person's
      },
    });
    // What the bond reserve's readouts show (not enumerable, as `estate`): the split held at the fill, the owned bonds above the target
    // (whole dollars, null with every slider at 0), whether those bonds set the split, one reserve year in today's dollars, and the
    // capped size in the first maintained year, in that year's and today's dollars (null when the cap does not bind in it).
    Object.defineProperty(result, 'reserve', {
      value: {
        splitHeld: bondSplitHeld,
        ownedAbove: ownedPlace !== null ? { trad: Math.round(ownedPlace.ownedAbove.trad), roth: Math.round(ownedPlace.ownedAbove.roth), taxable: Math.round(ownedPlace.ownedAbove.taxable) } : null,
        splitFromOwned: ownedPlace !== null && ownedPlace.splitFromOwned,
        yearToday: bondYears > 0 ? ladder.ladderTarget / reserveDefl / bondYears : 0,
        cappedAt: reserveCappedAt,
        cappedToday: reserveCappedAt === null ? null : reserveCappedAt / Math.pow(1 + source.inflation, maintainFrom),
      },
    });
    return result;
  }
