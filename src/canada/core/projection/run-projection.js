// runProjection: the Canada year-by-year drawdown and compounding engine

import { BEN, benefitsFor } from '../benefits/benefits.js';
import { investmentIncomeCA, OAS_RECOVERY } from '../tax/rules.js';
import { payrollTax, taxFor } from '../tax/tax.js';
import { growBalances, withdrawRequiredDistributions } from './balances.js';
import { cppAndOasIncome, housingForYear, requiredDistributions, retirementContributions, listAmountsForYear, buildTaxProfile, healthcareCost } from '../income/year-stages.js';
import { newWithdrawal } from '../withdrawals/draws.js';
import { withdrawStandard } from '../withdrawals/strategies.js';
import { routeSurplus, SURPLUS_OUT } from './year-modes.js';
import { paychecksPerYear, pct } from '../../../shared/core/format/numbers.js';
import { makeProjectedExpense } from '../../../shared/core/income/projected-expense.js';
import { planBondLadder, placeHeldReserve, rotateIntoBondLadder, refillBondReserve, trimBondReserve, LADDER_OUT } from '../../../shared/core/withdrawals/bond-ladder.js';
import { withdrawBucket } from '../../../shared/core/withdrawals/bucket-order.js';
import { loanPaymentForYear, baseSpendingNominal, futureHomePurchase, loanSchedules, loanSchedule, loanHorizon, mortgageSchedule, mortgageResultAges } from '../../../shared/core/income/spending-and-loans.js';
import { guardrailSpendingMultiplier, newGuardrails, recordGuardrailWithdrawal } from '../../../shared/core/projection/guardrails.js';
import { pensionIncome } from '../../../shared/core/income/pension-income.js';
import { sweepExcessCash } from '../../../shared/core/withdrawals/draws.js';
import { getBondYears, medicalGrowth, homeGrowthForYear } from '../../../shared/core/projection/year-factors.js';
import { solveMeltdown, applyRrspMeltdown } from '../withdrawals/rrsp-meltdown.js';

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
    const bal = {
      taxable: inputs.taxable,
      taxableBasis: inputs.taxable * pct(inputs.basisRatio),
      bondTaxable: 0,
      bondTaxableBasis: 0,
      bondTraditional: 0,
      bondRoth: 0,
      bridgeBonds: 0,
      traditional: inputs.traditional,
      roth: inputs.roth,
      cash: inputs.cash,
      home: inputs.tenure === 'own' ? inputs.homeValue : 0,
      mortgage: inputs.tenure === 'own' ? inputs.mortgage : 0,
      fhsa: inputs.fhsa,
    };
    let fhsaUsedA = 0,
      fhsaUsedB = 0;
    const schedule = mortgageSchedule(ctx),
      loans = loanSchedules(ctx),
      rows = [],
      magiHistory = [];
    let depletedAge = null,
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
    // survivor keeps the greater of the two CPP benefits (a simplified
    // survivor-benefit swap) and their own OAS (never inherited), the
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
    const projectedExpense = makeProjectedExpense(ctx, { infl: source.inflation, wageGrowth, schedule, futureBuy, loans: loanFuture ? loans.slice() : loans, singlePerson, retireAgeA, retireAgeB });
    // A reserve held from the start (bondStart 'held', opt-in): the opening balances are relabelled into bonds before year 0's
    // growth (no sale, no tax), and the build window never runs (rotateIntoBondLadder is skipped). 'build' (the default) builds
    // it over the window, a plan that retires in year 0 included.
    const heldStart = inputs.bondStart === 'held';
    const ladder = planBondLadder({ retirementYear, bondYears, held: heldStart, projectedExpense });
    if (heldStart && bondYears > 0) placeHeldReserve(bal, { target: ladder.ladderTarget });
    const projectionYears = singlePerson
      ? Math.max(0, inputs.lifeExpectancyA - inputs.ageA)
      : Math.max(0, inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    let lastGains = 0; // the last year's realized gains, for the after-tax estate
    for (let age = inputs.ageA, year = 0; year <= projectionYears; age++, year++) {
      const { stockReturn, bondReturn, bondYield, factor, limitFactor, yearInflation } = source.yearInputs(year);
      // The home follows this run's inflation (a path year with the plan's own inflation gives homeGrowth itself); a purchase this
      // year is priced at the path's price level.
      const homeGrowthYear = homeGrowthForYear(homeGrowth, yearInflation, source.inflation);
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
      const ageB = singlePerson ? null : inputs.ageB + year,
        workingA = age < retireAgeA,
        workingB = !singlePerson && ageB < retireAgeB,
        working = workingA || workingB,
        isSurvivorPeriod = year >= deathYear;
      const incomeFactor = Math.pow(1 + wageGrowth, year);
      const wageA = workingA ? inputs.incomeA * incomeFactor : 0,
        wageB = workingB ? inputs.incomeB * incomeFactor : 0,
        matchA = workingA ? wageA * pct(inputs.matchA) : 0,
        matchB = workingB ? wageB * pct(inputs.matchB) : 0,
        employerMatch = matchA + matchB;
      const { extraIncome, oneTimeAmount, extraExpense, lumpExpense } = listAmountsForYear(ctx, { age, year, factor, incomeFactor });
      const paychecks = paychecksPerYear[inputs.payFrequency] || 26;
      const healthPremiumA = workingA ? inputs.healthPremiumA * paychecks * factor * medicalGrowth(ctx, year) : 0,
        healthPremiumB = !singlePerson && workingB ? inputs.healthPremiumB * paychecks * factor * medicalGrowth(ctx, year) : 0;
      const wages =
        wageA + wageB + extraIncome - healthPremiumA - healthPremiumB;
      const { rrspContribA, rrspContribB, fhsaContribA, fhsaContribB, fhsaContrib, traditionalContrib, rothContrib } =
        retirementContributions(ctx, { wageA, wageB, year, limitFactor, futureBuy, fhsaUsedA, fhsaUsedB });
      fhsaUsedA += fhsaContribA;
      fhsaUsedB += fhsaContribB;
      const { cppA, cppB, oasGrossA, oasGrossB } =
        cppAndOasIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA });
      const { pensionA, pensionB, pension } =
        pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA });
      const { traditionalBeforeRmd, rrifA, rrifB, rmd } = requiredDistributions({
        traditional: bal.traditional,
        bondTraditional: bal.bondTraditional,
        age,
        ageB,
        singlePerson,
        isSurvivorPeriod,
        deceasedIsA,
      });
      const housingYear = housingForYear(ctx, year, factor, schedule, futureBuy, bal.fhsa);
      const housing = housingYear.housing;
      if (housingYear.mortgage !== null) bal.mortgage = housingYear.mortgage;
      if (housingYear.homeValue !== null) bal.home = housingYear.homeValue;
      // The buy year's purchase cash in `housing` (net of the FHSA it used: fhsaToRoth is set only in the buy year), left out of the
      // standard mode's maintained reserve below.
      const homePurchase = housingYear.fhsaToRoth !== null ? futureBuy.purchaseCash - (bal.fhsa - housingYear.fhsaToRoth) : 0;
      if (housingYear.fhsaToRoth !== null) {
        bal.roth += housingYear.fhsaToRoth;
        bal.fhsa = 0;
      }
      const { loanPayment, loanCash } = loanPaymentForYear(ctx, { year, deathYear, isSurvivorPeriod, loans });
      // Dividends/interest earned this year on start-of-year balances, taxed
      // now. A couple is assumed to hold the taxable account jointly, so the
      // income splits evenly; a household that is effectively single puts it
      // all on the surviving partner's return (the B slot when Partner A is
      // the deceased, matching how the profile below is remapped).
      const inv = investmentIncomeCA(ctx, bal.taxable, bal.bondTaxable, bal.cash, bondYield, hysa);
      // Healthcare and long-term care are worked out first: together they are the year's eligible medical expenses.
      const { healthcare, ltc } = healthcareCost(ctx, { workingA, workingB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, factor, year, age, ageB });
      const { aliveA, aliveB, totalA, totalB, splitA, splitB, profile } = buildTaxProfile(ctx, {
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
        rrifA,
        rrifB,
        extraIncome,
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
      });
      let meltdownAmount = 0;
      if (inputs.meltdownEnabled && age >= inputs.meltdownStartAge && age <= inputs.meltdownEndAge) {
        meltdownAmount = solveMeltdown(
          ctx,
          profile.otherA,
          Math.max(0, traditionalBeforeRmd - rmd),
          year,
        );
      }
      // The OAS recovery tax is part of `tax` (taxFor charges it on each return's full income, draws
      // included); the year's cash flow therefore starts from gross OAS.
      const baseSpend =
        baseSpendingNominal(ctx, age, year, factor, incomeFactor) *
        guardrailSpendingMultiplier(ctx, guardrails, working) *
        (isSurvivorPeriod ? pct(inputs.survivorSpendingPct) : 1);
      const cppTax = payrollTax(ctx, { wageA, wageB, healthPremiumA, healthPremiumB, year });
      const tax = taxFor(ctx, profile, 0, meltdownAmount) + cppTax;
      // The OAS recovery tax inside the tax just computed (taxFor leaves it in OAS_RECOVERY); each place
      // totalTax is recomputed below refreshes it, so the row reports the recovery at the final income.
      let oasRecoveryNow = OAS_RECOVERY.a + OAS_RECOVERY.b;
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
      const expenses = baseSpend + healthcare + ltc + housing + loanPayment + extraExpense + lumpExpense;
      const bondTarget = mode.bucketStrategy ? (expenses - lumpExpense) * bondYears : null;
      // The standard mode's maintained reserve (Batch 5 step 5b): after the ladder build, the same target, held by a trim
      // before the withdrawal, a refill after it (withdrawal years) and the surplus (surplus years). Null: no reserve to hold.
      // The year's spending it is sized on leaves out the one-off outlays: the lump expenses, as the bucket mode does, and the
      // buy year's purchase cash (homePurchase), or the buy year's target and refill would be years of the house price.
      const reserveSpend = expenses - lumpExpense - homePurchase;
      const stdBondTarget = !mode.bucketStrategy && bondYears > 0 && year > ladder.rotationEndYear ? reserveSpend * bondYears : null;
      // Cash flow after spending, tax and contributions. The two modes sum the same terms in a
      // different order. The results differ only by rounding, but the withdrawal bisection can
      // amplify that into visibly different numbers, so each keeps its own order until the
      // numerics are unified deliberately.
      const flowOwn = mode.bucketStrategy
        ? wages + cppA + cppB + oasGrossA + oasGrossB + pension + rmd - expenses - tax - traditionalContrib - rothContrib - fhsaContrib
        : wages +
          cppA +
          cppB +
          oasGrossA +
          oasGrossB +
          pension +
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
      // PR 6: the cash a loan starting this year brings in is cash, not income: it pays for what it was borrowed for (a one-time
      // expense) before anything is drawn. The guardrail and first-withdrawal records read the flow before it (a loan is not a
      // yearly draw).
      const flow = loanCash > 0 ? flowOwn + loanCash : flowOwn;
      growBalances(ctx, bal, { stockReturn, bondReturn, hysa, homeGrowth: homeGrowthYear, inv });
      withdrawRequiredDistributions(bal, rmd);
      applyRrspMeltdown(bal, meltdownAmount);
      bal.cash += oneTimeAmount;
      const reserveTarget = inputs.cashReserve * factor;
      sweepExcessCash(bal, reserveTarget);
      // Ramp linearly over whatever time is actually available before
      // retirement, so the full target is always reached by rotationEndYear
      // (retirement itself) regardless of how large bondYears is set.
      // A held reserve has no build window (a held reserve below the ramp in a down path is not rebuilt by a taxed sale).
      const ladderGain = heldStart ? 0 : rotateIntoBondLadder(ctx, bal, { year, ...ladder }, profile, meltdownAmount);
      // The cash-flow chart (display only): the ladder sale's tax, and below the surplus's cash top-up, its reinvested part
      // and the bond-reserve part of that.
      const cfLadderTax = heldStart ? 0 : LADDER_OUT.saleTax;
      let cfCashTopUp = 0, cfReinvested = 0, cfToBonds = 0;
      if (stdBondTarget !== null) trimBondReserve(bal, stdBondTarget);
      // The bucket strategy trims in an up year, the mirror of its up-year refill (Batch 5 step 5b): a conversion or meltdown
      // of reserve money keeps it in bonds, so without the trim the reserve would grow past its target for good.
      else if (mode.bucketStrategy && stockReturn >= 0 && bondYears > 0 && year > ladder.rotationEndYear) trimBondReserve(bal, bondTarget);
      const guardrailPortfolioNow =
        bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + bal.fhsa;
      const wd = newWithdrawal(ctx, { bal, profile, meltdownAmount, rmd });
      // Gain realized by selling taxable stock for the pre-retirement ladder (a last resort).
      wd.taxableGainGross = ladderGain;
      // The bucket strategy only steers new surplus into the bond reserve in an up year; the standard mode does in every
      // year it holds the reserve.
      const surplusBondTarget = mode.bucketStrategy ? (stockReturn >= 0 ? bondTarget : null) : stdBondTarget;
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
        cfReinvested = SURPLUS_OUT.toBonds + SURPLUS_OUT.toTaxable;
        // PR 6: a year whose own flow draws but a loan's cash covers records that draw, as the deficit branch does.
        if (flowOwn < 0) {
          if (!working && year === retirementYear) firstWithdrawal = Math.max(0, -flowOwn - lumpExpense);
          recordGuardrailWithdrawal(ctx, guardrails, Math.max(0, -flowOwn - lumpExpense), guardrailPortfolioNow, working);
        }
        // A surplus year that holds the reserve refills it too, after the spare cash (Batch 5 step 5b fix): stocks move to
        // bonds inside the RRSP / RRIF, then the TFSA, never a taxable sale (no gain, no income). So a RRIF minimum drawn from
        // the reserve, or a bond loss, no longer leaves it decaying below target. A year routeSurplus already filled moves nothing.
        if (stdBondTarget !== null) refillBondReserve(wd, stdBondTarget, { maxMove: reserveSpend, taxable: false });
        if (ladderGain > 0) {
          totalTax = cppTax + taxFor(ctx, profile, ladderGain, meltdownAmount);
          oasRecoveryNow = OAS_RECOVERY.a + OAS_RECOVERY.b;
          totalIncome += ladderGain;
        }
      } else {
        wd.need = -flow;
        if (!working && year === retirementYear) firstWithdrawal = Math.max(0, -flowOwn - lumpExpense);
        recordGuardrailWithdrawal(ctx, guardrails, Math.max(0, -flowOwn - lumpExpense), guardrailPortfolioNow, working);
        if (mode.bucketStrategy) withdrawBucket(wd, { yearReturn: stockReturn, bondTarget, refillCap: expenses - lumpExpense });
        else {
          withdrawStandard(wd);
          // The bucket mode's refill (its own call, inside withdrawBucket).
          if (stdBondTarget !== null) refillBondReserve(wd, stdBondTarget, { maxMove: reserveSpend });
        }
        if (wd.need > 1 && !depletedAge) depletedAge = age;
        totalTax = cppTax + taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross);
        oasRecoveryNow = OAS_RECOVERY.a + OAS_RECOVERY.b;
        totalIncome = totalA + totalB + wd.traditionalGross + wd.taxableGainGross;
        bal.traditional += traditionalContrib + employerMatch;
        bal.roth += rothContrib;
        bal.fhsa += fhsaContrib;
      }
      // The year's income-tested benefits, at the final withdrawal. `totalTax` (and `tax` above) is net of
      // them, so the gross tax the rows report adds them back.
      const finalGains = flow >= 0 ? (ladderGain > 0 ? ladderGain : 0) : wd.taxableGainGross,
        finalTrad = flow >= 0 ? meltdownAmount : wd.traditionalGross;
      benefitsFor(ctx, profile, finalGains, finalTrad);
      const benefitsNow = BEN.total;
      const { traditionalWithdrawn, taxableWithdrawn } = wd;
      bal.mortgage = Math.max(0, bal.mortgage);
      // Survivor years: loanPaymentForYear pays every loan off in the death year, so nothing is owed from then on.
      const loanBalance = isSurvivorPeriod ? 0 : loans.reduce((sum, l) => sum + (l.balances[year] || 0), 0),
        bonds = bal.bondTaxable + bal.bondTraditional + bal.bondRoth,
        investable = bal.taxable + bonds + bal.traditional + bal.roth + bal.cash + bal.fhsa,
        homeEquity =
          inputs.tenure === 'own' || inputs.tenure === 'rentThenBuy'
            ? Math.max(0, bal.home - bal.mortgage)
            : 0,
        total = investable + homeEquity - loanBalance;
      const row = {
        age,
        ageB,
        year,
        taxable: bal.taxable,
        bonds,
        traditional: bal.traditional,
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
        benefits: benefitsNow,
        benefitGis: BEN.gis,
        benefitAllowance: BEN.allowance,
        benefitCcb: BEN.ccb,
        benefitCgeb: BEN.cgeb,
        benefitProvChild: BEN.provChild,
        benefitProvSenior: BEN.provSenior,
        benefitProvCredit: BEN.provCredit,
        wages,
        ss: cppA + cppB + oasGrossA + oasGrossB - oasRecoveryNow,
        pension,
        rmd,
        traditionalWithdrawn,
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
        cashWithdrawn: wd.cashWithdrawn,
        homeWithdrawn: wd.homeDrawn,
        rothWithdrawn: wd.rothWithdrawn,
        cashTopUp: oneTimeAmount + cfCashTopUp,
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
        shortfall: flow < 0 && wd.need > 0 ? wd.need : 0,
        meltdown: meltdownAmount,
      };
      // Historical and scenario rows also carry the running inflation factor (real-dollar charts divide by it).
      if (rowFactor) row.cumFactor = factor;
      lastGains = wd.taxableGainGross;
      rows.push(row);
      source.endOfYear();
    }
    const result = {
      rows,
      depletedAge,
      firstWithdrawal,
      retirementYear,
      currentExpense: projectedExpense(0),
      retirementExpense: projectedExpense(retirementYear),
      ladderTarget: ladder.ladderTarget,
      ...(isHistorical ? { startYear: source.startYear } : null),
      ...mortgageResultAges(ctx, futureBuy, schedule),
    };
    // The final balances, for the after-tax estate (N8): not enumerable, so the result's own fields and every snapshot stay as they were.
    Object.defineProperty(result, 'estate', {
      value: {
        traditional: bal.traditional + bal.bondTraditional,
        taxable: bal.taxable + bal.bondTaxable,
        taxableBasis: bal.taxableBasis + bal.bondTaxableBasis,
        roth: bal.roth + bal.bondRoth,
        cash: bal.cash + bal.fhsa,
        homeEquity: Math.max(0, bal.home - bal.mortgage),
        lastGains: lastGains,
        survivor: projectionYears >= deathYear, // the last year is the survivor's alone: all of its income is one person's
      },
    });
    return result;
  }
