// runProjection: the US engine, with the cliff plan computation

import { paychecksPerYear, pct } from '../../../shared/core/format/numbers.js';
import { makeProjectedExpense } from '../../../shared/core/income/projected-expense.js';
import { planBondLadder, reserveReadoutYear, placeHeldReserve, placeOwnedReserve, ownedBonds, bridgeHeld, rotateIntoBondLadder, endBridge, refillBondReserve, trimBondReserve, LADDER_OUT } from '../../../shared/core/withdrawals/bond-ladder.js';
import { withdrawBucket } from '../../../shared/core/withdrawals/bucket-order.js';
import { homeYearTop, newHomeRun, planHomes } from '../../../shared/core/income/home-moves.js';
import { homeSaleTax } from '../tax/home-sale.js';
import { loanPaymentForYear, baseSpendingNominal, futureHomePurchase, loanSchedules, loanSchedule, loanHorizon, mortgageSchedule, mortgageResultAges } from '../../../shared/core/income/spending-and-loans.js';
import { guardrailSpendingMultiplier, newGuardrails, recordGuardrailWithdrawal } from '../../../shared/core/projection/guardrails.js';
import { pensionIncome, pensionPaidBefore } from '../../../shared/core/income/pension-income.js';
import { sweepExcessCash, takeHomeEquity } from '../../../shared/core/withdrawals/draws.js';
import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { getBondYears, getBondGlideYears, getBondDrawdownPct, getBondCapPct, bondSizingNet, getBridgeYears, bridgeOverAt, medicalGrowth, homeGrowthForYear, priceRatioFor } from '../../../shared/core/projection/year-factors.js';
import { guaranteedIncomeAt } from '../withdrawals/reserve-size.js';
import { fillReserveWindow, netReserveTarget } from '../../../shared/core/withdrawals/reserve-window.js';
import { runSourceFor, pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { MAGI_ITER_MAX, MAGI_ITER_TOL, PREMIUM_SAME_TOL } from './engine-state.js';
import { afterTaxValue, fillEligible, fillPlanOf, lineFamily, nextIrmaaTier, NO_PLAN, NO_PLANS, planMet, underEligible, underPlanOf, yearPlanCandidates, planCandidateBetter, heirsCheckTakes, bracketCandidateBetter, greedyAccepts, refineTargets, keptBracketOf, leverPlanStands, leverPassStands, userBracketStands, samePlanShape, storedPlanVerdict, historyPlanVerdict, NO_THRESHOLDS, REACH_GROSS_UP, magiThresholds, lambdaEstimate, bridgeNeed } from '../cliff-plan/solver.js';
import { spendFloorOf, spendsUnder } from '../../../shared/core/analysis/spend-floor.js';
import { historyPlanFingerprint } from '../cliff-plan/plan-fingerprint.js';
import { BRACKET_CANDIDATES, HISTORY_OBJECTIVE_IDS, PLAN_LEVERS, PLAN_LINE_IDS, lineNameOf, makePlan, orderPhasesOf, phaseOf } from '../cliff-plan/plan-shape.js';
import { filingRow, taxYearOf } from '../tax/federal-rules.js';
import { freeTraditionalFills, newWithdrawal, fillTraditional } from '../withdrawals/draws.js';
import { growBalances, withdrawRequiredDistributions, applyWithdrawalTiming } from './balances.js';
import { chargeTimingLoss, uncountDraws } from '../../../shared/core/withdrawals/timing-loss.js';
import { basisAfterMissedGrowth, basisAfterPartYear } from '../../../shared/core/withdrawals/taxable-basis.js';
import { withdrawalTimingFraction } from '../../../shared/core/projection/withdrawal-timing.js';
import { planStartMonthOf, planYearShare, rowHasMonths, stubReturn } from '../../../shared/core/income/year-share.js';
import { COVER_CTX, listAmountsForYear, streamCoverBits } from '../../../shared/core/income/streams-and-lumps.js';
import { irmaaAppealKind, irmaaAppealTable, returnMagis, irmaaSurcharge, irmaaSurchargeAhead, irmaaMagiOf } from '../healthcare/irmaa.js';
import { investmentIncome, filingStatusFor, SE_OUT, payrollTax, selfEmploymentTax, taxFor } from '../tax/federal-tax.js';
import { retirementContributions } from '../income/contributions.js';
import { premiumBeforeCredit } from '../healthcare/premium-by-age.js';
import { SE_HEALTH, seHealthDeduction, acaEligibility, healthcareCost, ltcCostFor, medicaidYear, onMedicare, ACA_KIND } from '../healthcare/aca.js';
import { hsaContributions, hsaMayContribute, hsaYear, HSA_CONTRIB_IN, HSA_CONTRIB_OUT, HSA_YEAR_IN, HSA_YEAR_OUT } from '../accounts/hsa.js';
import { figures } from '../tax/year-tables.js';
import { medicalCareAt } from '../../../shared/core/income/medical-care.js';
import { solveRothConversion, solveRothConversionTop, convBracketFor, applyRothConversion, conversionMagiCeiling, CEIL_OUT } from '../withdrawals/roth-conversion.js';
import { resolveConvTarget, convLineTargets, convScore, pickConvTarget, bridgeShort, convOffered } from '../../../shared/core/withdrawals/conversion-targets.js';
import { INH_DECEDENT } from '../tax/state-rules.js';
import { hasPenalizedMoney, penaltyFreeMoney, tradGroup } from '../accounts/penalty-status.js';
import { withdrawBucketPenaltyAware, withdrawStandard } from '../withdrawals/strategies.js';
import { accountBalances, accountsClone, accountsContribute, accountsConvertPreview, accountsDraw, accountsDrawSlots, accountsNew, accountsOwnerShareA, accountsRestore, accountStatuses, openingAccounts, sumSlots } from '../accounts/account-ledger.js';
import { routeSurplus, SURPLUS_OUT } from './year-modes.js';
import { inheritedLedger, INH_OUT, INH_CTX, inheritedYear, inheritedApply, inheritedClone, inheritedRestore, inheritedTimingLoss, inheritedCharge } from '../income/inherited.js';
import { returnStatusA, irmaaSsOf } from '../tax/social-security-tax.js';
import { marriedAtYear, socialSecurityIncome, ssCollectedBefore } from '../income/social-security.js';
import { activeIncomeChange, basePayMonths, basePayTimed, incomeChangeBoundary, unemploymentBenefitAt } from '../../../shared/core/income/income-changes.js';
import { newAssetRun, assetYearTop } from '../../../shared/core/income/other-assets.js';
import { requiredDistributions } from '../income/distributions.js';
import { housingForYear, buildTaxProfile, k401Fractions, stateReadsK401, stateTaxedContributions } from '../income/year-stages.js';
import { preStartTaxPaid, preStartAmount } from '../income/pre-start.js';
import { iraDeductionLimit, iraRange, rothIraRange } from '../income/ira-deduction.js';
import { iraBasisOpening, iraBasisRatios, conversionTaxable, conversionGross, backdoorMove } from '../accounts/ira-basis.js';
import { stateRuleForYear } from '../tax/state-tax.js';
import { stateCodeAt } from '../tax/resident-state.js';
import { rothAccountsNew, rothAccountsSeason, rothAccountsClone, rothAccountsRestore, rothAccountsContribute } from '../accounts/roth-ledger.js';
import { US_OBJECTIVES, objectiveById } from '../optimizer/objectives.js';

  // The year's guardrail record (and the retirement year's firstWithdrawal), decided and sized from the flow before the 162(l)
  // carry (flowOwn, spec 6.5) whichever cash branch runs: a carry can tip a year across zero, and it is not a yearly draw.
  // flowOwn < 0 records the need (as the draw branch always has); flowOwn >= 0 records only on the inherited path (a surplus the
  // scheduled draw created). Returns the recorded amount, or -1 when the year records nothing. With no carry flowOwn is the
  // flow, so the records are the same doubles.
  function recordOwnNeed(ctx, guardrails, flowOwn, lumpYear, lumpExpense, inhNeedAdj, portfolioNow, working) {
    // E1d decision 7: a year with a taxable lump records no guardrail withdrawal and no firstWithdrawal.
    if (lumpYear) return -1;
    let recorded;
    if (flowOwn < 0) recorded = inhNeedAdj !== 0 ? Math.max(0, -flowOwn - lumpExpense + inhNeedAdj) : Math.max(0, -flowOwn - lumpExpense);
    // E1e: a surplus the scheduled draw created still records the household's need as if the inheritance were not there.
    else if (inhNeedAdj > 0 && -flowOwn + inhNeedAdj > 0) recorded = Math.max(0, -flowOwn - lumpExpense + inhNeedAdj);
    else return -1;
    recordGuardrailWithdrawal(ctx, guardrails, recorded, portfolioNow, working);
    return recorded;
  }
  // PR 2 (IRA basis, Form 8606): the year end of the basis ledger `iraBasis` ([A, B]), before the year's contributions. In a year
  // that started with basis (`ratio` the year's [A, B] ratio, else null) each partner's basis drops by the ratio times the IRA
  // dollars that left this year, the grown dollars (`grown`, per slot) less the dollars now (`shares` times the pool `pool`):
  // the draws, the RMD, the 72(t) payments and the Roth conversion (Task 5b: its tax-free part is the ratio times its IRA
  // dollars, as applyRothConversion's free ledger entries). It never resets to the ratio times the balance, so basis above a
  // fallen balance carries forward (8606 line 14). Then the year's nondeductible contributions (`ndA`, `ndB`) are added.
  // Returns the basis recovered.
  function iraBasisYearEnd(iraBasis, ratio, grown, shares, pool, ndA, ndB) {
    let recovered = 0;
    if (ratio !== null) {
      const rA = ratio[0] * Math.max(0, grown[0] - shares[0] * pool),
        rB = ratio[1] * Math.max(0, grown[2] - shares[2] * pool);
      iraBasis[0] = Math.max(0, iraBasis[0] - rA);
      iraBasis[1] = Math.max(0, iraBasis[1] - rB);
      recovered = rA + rB;
    }
    if (ndA > 0) iraBasis[0] += ndA;
    if (ndB > 0) iraBasis[1] += ndB;
    return recovered;
  }
  // The whole-run sizing pass's run budget (Batch 5 step 5b piece 3, revision 2, spec B0.11.3): at most this many `apply` runs per
  // planning (computeCliffPlan; ctx.test.convRunBudget overrides it in Vitest).
  const CONV_RUN_BUDGET = 24;
  // The conversion refinement sweep (plan 2026-12-16-conversion-refine-sweep.md): at most this many `apply` runs per sweep
  // (ctx.test.refineRunBudget overrides it in Vitest); whether it runs by default with a Quick / Thorough start search (computeCliffPlan's
  // `refine` option, null: these).
  const REFINE_RUN_BUDGET = 128;
  const REFINE_QUICK = false;
  const REFINE_THOROUGH = true;
  // Conversion start search (plan 2026-11-08-conversion-start-search.md): Thorough tries at most this many start ages in all.
  const START_CAP = 16;
  // load-time: a frozen literal object (Object.freeze copies nothing it reads).
  // Bond reserve Step 4: the owned bonds of a plan with every bondNow slider at 0 (placeOwnedReserve's `owned` for a retire-now buy).
  const NO_OWNED = Object.freeze({ trad: 0, roth: 0, taxable: 0 });
  // Batch 5 step 5b piece 3 (spec B0.2, builder's call C8): an age whose conversion is not sized: one the yardstick's amount map
  // (ctx.overrides.rothAmountByAge, absent from the store's overrides literal) or the flat-bracket card's bracket map
  // (ctx.overrides.rothBracketByAge) sets.
  export function convExempt(ctx, age) {
    const byAge = ctx.overrides.rothBracketByAge,
      amountByAge = ctx.overrides.rothAmountByAge;
    return (byAge != null && byAge.has(age)) || (amountByAge != null && amountByAge.has(age));
  }
  // A sized year's row label when the year could not carry its target and converted the bracket fill (the refinement sweep reads it).
  const CONV_FELL_CHOICE = 'the bracket conversion (target not reachable this year)';
  // Whether a conversion trial's own run left a line target of its `conv` unreachable (plan 2026-12-17-no-fallen-line-targets.md):
  // some row's age holds a line (`{ id, ret, side }`) and the row's convChoice is CONV_FELL_CHOICE (its kept pass converted the
  // plain bracket fill). Such a trial is never accepted (the pass's walk, its all-none candidate and the refinement sweep's trialAt),
  // so no returned plan names a line its year does not follow; dropping the entry afterwards would not do: a fallen year is not the
  // plain year (the per-pass resolution converges at another MAGI point), so the plan's measure would change. No run: reads the rows.
  // `skip(age, target)` (Search deeper; null: none) exempts a year.
  export function lineFell(conv, sim, skip = null) {
    for (const r of sim.rows) {
      const t = conv[r.age];
      if (t != null && typeof t === 'object' && r.convChoice === CONV_FELL_CHOICE && (skip === null || !skip(r.age, t))) return true;
    }
    return false;
  }
  // Batch 5 step 5b piece 3: a sized year's row label for its conversion target ('none', 'b10'..'b35' or a line { id, ret, side }).
  function convChoiceOf(target) {
    if (target === 'none') return 'no conversion (tax-aware)';
    if (typeof target === 'string') return `the top of the ${target.slice(1)}% bracket`;
    return `${target.side === 'under' ? 'just under' : 'just over'} ${lineNameOf(target.id)}${target.ret === 'H' ? '' : ` (Partner ${target.ret}'s return)`}`;
  }
  // B5 (spec 6.3, decision 5): the settled return's choice among its candidate deductions: the index of the lowest of
  // sums[0..n) (each candidate's tax plus premium), the lowest index on an exact tie. The candidates are listed with section
  // 5.02's first (A-major), so a tie takes 5.02's, the documented method. Pure.
  export function settleChoice(sums, n) {
    let best = 0;
    for (let i = 1; i < n; i++) if (sums[i] < sums[best]) best = i;
    return best;
  }
  // B5 (spec 6.3): the settled return's candidate combinations, in the order they are priced (A-major, 5.02's first in each
  // part), each { a, b, partsA, partsB } (the deduction pair and what each part claims). A part with a consistent deduction has
  // that one; otherwise 5.02's when it passes the legal bound, then the left end lo. One return has one part, the household's
  // pair (consA / ok502A / fixA,B / d502A,B / loA,B; partsB repeats partsA; consB and ok502B are not read). No search result
  // (found false: a step-1 deduction of 0 at the return's price) is the single pair 0, 'none'. Pure.
  export function settleCombos(found, twoReturns, consA, ok502A, fixA, d502A, loA, consB, ok502B, fixB, d502B, loB) {
    if (!found) return [{ a: 0, b: 0, partsA: 'none', partsB: 'none' }];
    if (!twoReturns) {
      if (consA) return [{ a: fixA, b: fixB, partsA: 'consistent', partsB: 'consistent' }];
      const lo = { a: loA, b: loB, partsA: 'lo', partsB: 'lo' };
      return ok502A ? [{ a: d502A, b: d502B, partsA: '502', partsB: '502' }, lo] : [lo];
    }
    const part = (cons, ok502, fix, d502, lo) => (cons ? [[fix, 'consistent']] : ok502 ? [[d502, '502'], [lo, 'lo']] : [[lo, 'lo']]);
    const la = part(consA, ok502A, fixA, d502A, loA),
      lb = part(consB, ok502B, fixB, d502B, loB),
      out = [];
    for (const [a, partsA] of la) for (const [b, partsB] of lb) out.push({ a, b, partsA, partsB });
    return out;
  }
  // The chosen combination: the only one, else the lowest of the priced sums (settleChoice: the lowest index on a tie). Pure.
  export function settleDecide(combos, sums) {
    return combos.length > 1 ? combos[settleChoice(sums, combos.length)] : combos[0];
  }
  // Cliff plan: a phase's score at its end, the after-tax value of its end balances less the IRMAA it priced (`irmaa`, the
  // caller's irmaaAt at the settled pair when the phase is settled) plus, for a settled phase (B5, spec 6.7), the settlement
  // at face value. Pure.
  // Test-only (Batch 5 follow-ups S1, Task 2f; ctx.test.replayCheck, tests/replay_check.js): one comparison of a replayed, forced or
  // seeded pass against its source, with Object.is so Infinity and NaN compare exactly. A difference counts in the hooks stats
  // (replayMismatch) and is kept as the last one; a context without stats counts nothing.
  function replayCompare(hooks, kind, year, what, got, want) {
    if (!hooks || Object.is(got, want)) return;
    hooks.replayMismatch++;
    hooks.replayMismatchLast = { kind, year, what, got, want };
  }
  function phaseScore(bal, lam, seSettled, seSettle, irmaa) {
    return seSettled ? afterTaxValue(bal, lam.lambda, lam.tauGain) + seSettle - irmaa : afterTaxValue(bal, lam.lambda, lam.tauGain) - irmaa;
  }
  // Batch 5 step 4d (D5): Partner p's penalty-free traditional dollars at the withdrawal's start (tradGroup limited to p's
  // accounts, then reset). It allocates (tradGroup), so it is read only when a split can be (the lever or a split intent).
  function freeOf(wd, p) {
    wd.onlyPartner = p;
    const share = tradGroup(wd, false).share;
    wd.onlyPartner = -1;
    return share * (wd.bal.traditional + wd.bal.bondTraditional);
  }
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
  // The run context `ctx` (src/shared/core/projection/run-context.js) carries the plan, the tax year, the test switches and
  // the stats sinks. Cliff plan: `ctx.planMode` is 'off' (no steering), 'choose' (the phased year: converge the natural year,
  // try each candidate plan as its own converged iteration, keep the winner and record its intent; deterministic run only,
  // refreshCliffPlan) or 'apply' (follow `ctx.plan.intents`). The engine never plans: the caller's context brings the plan
  // (storeContext plans with planForState, src/us/core/cliff-plan/planning.js).
  export function runProjection(ctx, { mode, source, retireAgeA, retireAgeB, trace = null, planTrace = null, accountLog = null }) {
    const plan = ctx.plan,
      planMode = ctx.planMode,
      magiStats = ctx.stats.magi,
      planStats = ctx.stats.plan,
      hookStats = ctx.stats.hooks,
      testCtl = ctx.test,
      // Task 2f, test-only: the IRMAA holds off (the conversion ceiling as before them; the gate test)
      holdOff = testCtl.irmaaHoldOff === true,
      // S3 Task 8d, test-only: the ACA probe off (the ceiling always gets acaShown 3: S3's behaviour; the exactness test)
      probeOff = testCtl.acaProbeOff === true,
      // S3 Task 8f (rulings 25-27), the planless brake: with the cliff guard off (the user's runs, their cycles, Optimize's trials of
      // such a state; the planner never runs with the guard off) the ceiling gets acaShown 0 on every pass and the probe flags read
      // false, so the ACA line caps every marketplace year's conversion as before S3 (a year over the line converts 0). Not
      // `ctx.plan === null`: the planning's own runs at the user's bracket are planless with the guard on. Test-only
      // ctx.test.acaBrakeOff: the guard-off run as S3 left it (the planning's planless run).
      acaBrake = !ctx.inputs.cliffGuardEnabled && testCtl.acaBrakeOff !== true,
      // The ACA retry (the under-the-line try, at the pass's end below): off with the guard off (the brake) and, test-only, with the
      // probe off (S3's doubles) or ctx.test.acaRetryMode 'off'; 'dry' runs every try and then fails it (the restore's test).
      acaRetryOn = !acaBrake && !probeOff && testCtl.acaRetryMode !== 'off',
      acaRetryDry = testCtl.acaRetryMode === 'dry';
    const phased = planMode === 'choose' || planMode === 'apply',
      intents = planMode === 'choose' ? {} : null,
      // Task 2g: per year the intent `choose` would hold if every met trial counted (the winner, else the `ok` trial with the
      // lowest cliff cost), a superset of `intents`; computeCliffPlan's stage 0 measures it as one more whole-run candidate.
      altIntents = planMode === 'choose' ? {} : null,
      // Batch 5 step 4c: the order lever (choose with `plan.levers.order`) tries a traditional-first phase in each orderable
      // year and records the kept ones (`orderIntents`, by Partner A's age); apply follows `plan.orders`.
      orderLever = planMode === 'choose' && plan !== null && plan.levers != null && plan.levers.order === true,
      orderIntents = orderLever ? {} : null,
      planOrders = planMode === 'apply' && plan !== null && plan.orders != null ? plan.orders : null,
      // Batch 5 step 4d: the split lever (choose with `plan.levers.split`) tries A-first and B-first in each splittable year and
      // records the kept split (`splitIntents`, by Partner A's age, 'A' | 'B'); apply follows `plan.splits`.
      splitLever = planMode === 'choose' && plan !== null && plan.levers != null && plan.levers.split === true,
      splitIntents = splitLever ? {} : null,
      cliffMissed = planMode === 'apply' && plan && plan.intents ? {} : null, // the planned years not carried out (display only)
      planSplits = planMode === 'apply' && plan !== null && plan.splits != null ? plan.splits : null,
      // Batch 5 step 5b piece 3 (spec B6): apply follows `plan.conv` (the conversion targets by Partner A's age) unless the test
      // switch turns sizing off (C6: the run is then today's). Like `plan.bracket` (solveRothConversion), the targets are honoured
      // only for the bracket setting the plan was made for (`bracketFrom`): a variant at another setting (the flat-bracket card's
      // trials) is never overridden by them (spec A4, R5 I-1). choose needs no such gate: computeCliffPlan builds its plans for the
      // setting (`bracketFrom: from`).
      planConv = planMode === 'apply' && plan !== null && plan.conv != null && plan.bracketFrom === ctx.inputs.rothConvBracket && !testCtl.convSizingOff ? plan.conv : null,
      // Batch 5 step 5b piece 3 (spec B0.3, B5): choose with a non-null `plan.conv` (the sentinel `{}`) sizes each conversion year
      // at its bracket phase's end and records the targets that are not the bracket (`convIntents`, by Partner A's age), unless the
      // test switch turns sizing off.
      convChooseOn = planMode === 'choose' && plan !== null && plan.conv != null && !testCtl.convSizingOff,
      convIntents = convChooseOn ? {} : null,
      // Revision 2 (spec B0.11.2): the same runs also record each priced year's shortlist entry (`convShortlist`, by Partner A's
      // age), the proposal computeCliffPlan's whole-run pass walks.
      convShortlist = convChooseOn ? {} : null,
      // S2 (Batch 5 follow-ups, spec 4.2): the same runs also record the priced years whose winner is `none` (it beat the bracket
      // target by more than $1, pickConvTarget), by Partner A's age; returned as an ascending array (cliffConvNone), the second
      // list the whole-run pass walks after the shortlist.
      convNone = convChooseOn ? {} : null;
    const inputs = ctx.inputs;
    const singlePerson = !!inputs.singlePerson;
    if (singlePerson) retireAgeB = retireAgeA;
    // Only the historical source reports a start year; it and the scenario source add cumFactor to each row.
    const isHistorical = source.startYear !== undefined;
    // A historical or scenario source reports a factor path: its rows carry cumFactor.
    const rowFactor = isHistorical || source.pathFactor === true;
    // Partner A's share of the pooled traditional balance (normalizeState
    // already clamps this to 0-100) — see traditionalShareA/B below.
    const opening = openingAccounts(ctx.inputs);
    // Withdrawal timing: the fraction of a year of growth a withdrawn dollar misses (0 at 'end': nothing runs; the default 'mid' is 0.5).
    const timingF = withdrawalTimingFraction(inputs.withdrawalTiming);
    // HSA and medical care (docs/superpowers/specs/2026-12-26-hsa-medical-care-design.md): whether the run has either. Every term of
    // both is skipped without it, so such a run keeps its doubles.
    const hsaOn = inputs.hsaEnabled === true,
      careOn = inputs.medicalCare > 0 || (inputs.medicalChanges !== undefined && inputs.medicalChanges.some((r) => r.amount > 0));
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
      traditional: sumSlots(opening.trad),
      roth: sumSlots(opening.roth),
      cash: inputs.cash,
      home: inputs.tenure === 'own' ? inputs.homeValue : 0,
      mortgage: inputs.tenure === 'own' ? inputs.mortgage : 0,
      // E1e: the open inherited accounts (sums of the ledger; always present so the shape is fixed).
      inheritedTrad: 0,
      inheritedRoth: 0,
      // The health savings accounts, one per partner (0 without one): in no pool and no share ledger.
      hsaA: hsaOn ? inputs.hsaBalanceA : 0,
      hsaB: hsaOn && !singlePerson ? inputs.hsaBalanceB : 0,
    };
    const schedule = mortgageSchedule(ctx),
      loans = loanSchedules(ctx),
      rows = [],
      // Cliff plan (apply): the IRMAA stay-unders kept on a household return, checked after the loop (planStats).
      irmaaChecks = [],
      // IRMAA's lookback: each year's Medicare MAGI (irmaaMagiOf: only the taxable part of Social Security).
      irmaaMagiHistory = [],
      // Two-return years (an unmarried couple, or before a marry-later wedding): each partner's own MAGI (the ACA
      // definition, rows' magiA / magiB) and its Medicare MAGI, and which years had two returns, for the per-person
      // IRMAA lookback.
      magiHistoryA = [],
      magiHistoryB = [],
      irmaaMagiHistoryA = [],
      irmaaMagiHistoryB = [],
      twoReturnHistory = [],
      // E3: each year's filing status, the IRMAA lookback's tier table (spec 5.1).
      irmaaFilingHistory = [];
    // Year 0's one-time gains, left out where year 0's MAGI stands in for the two returns before the plan (irmaaLookbackMagi). Written once, at
    // the top of year 0, before the passes.
    let irmaaOneTime = null;
    // Per-account Roth contribution/conversion ledgers (see rothAccountsNew).
    const rothAccts = rothAccountsNew(ctx.inputs);
    // Per-account shares of the traditional and Roth pools (see accountsNew).
    const accts = accountsNew(ctx.inputs);
    // PR 2: traditional IRA after-tax basis per partner ([A, B], Form 8606), against the ledger's IRA slots (iraBasisOpening).
    // A year that starts with basis (basisOn) fixes each partner's ratio on the grown IRA (iraRatio, deviation 4; iraDollars is
    // its scratch, the grown dollars per slot) and recovers basis pro rata on every outflow; the year end subtracts what was
    // recovered and adds the year's nondeductible contributions. Mutated in the year body: in scalarSnapshot.
    // A state that taxes pre-tax contributions (base.taxedContributions): what each partner has paid state tax on and not yet drawn, from
    // the plan's start. Read at the year's top, written once after the year has settled, so no pass rewinds it.
    const stateBasis = [0, 0];
    const iraBasis = iraBasisOpening(ctx.inputs),
      iraRatio = [0, 0],
      iraDollars = [0, 0, 0, 0],
      // Task 5b: the slot dollars a conversion year converts out of (after growth, the 72(t) payments and the RMD; the year's
      // conversion pricing reads them with the 72(t) slots excluded), set once a year before the passes
      convDollars = [0, 0, 0, 0];
    let depletedAge = null,
      homeDrawAge = null, // the first age whose kept pass drew more than $1 from home equity (spec A4), null if never
      firstWithdrawal = 0;
    let endTax = null;
    // Last year's realized discretionary income, used only to SEED each year's
    // MAGI estimate (estTrad/estGain in the year loop): traditional withdrawals
    // (excluding the Roth conversion, which is sized separately each year) and
    // taxable-brokerage gains. The year body is re-run from a snapshot until
    // the estimate matches this year's realized amounts, so ACA/IRMAA MAGI
    // reflects this year's own withdrawals, not last year's.
    let prevDiscTraditional = 0,
      prevSeHealthA = 0,
      prevSeHealthB = 0,
      // E1e: the previous year's realized last-resort inherited draws by slot (seeds the fourth estimate).
      prevInhA = 0,
      prevInhB = 0,
      prevTaxableGainGross = 0;
    // B5 (spec 6.5): the outgoing 162(l) carry of the year just finished (a refund > 0, a balance due < 0): read and cleared at
    // the start of the next year, written once at the year end; the last year's goes to the estate's cash. Not mutated inside a
    // year body, so it needs no snapshot entry.
    let seCarry = 0;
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
    // death age onward, the household files jointly for the death year and single after it, the
    // survivor keeps the higher of their own Social Security benefit and the
    // survivor benefit (SSA's survivor rules when the deceased's amount is entered
    // at full retirement age, else the greater of the two benefits as entered),
    // the deceased partner's pension/LTC/healthcare share drops out, the
    // full traditional balance consolidates under the survivor's own RMD
    // schedule (spousal rollover), household spending is cut to a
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
    // E3 (spec 5.1): whether the couple was married when a partner died (the lookback reads joint tiers for entered returns from
    // before the death). False without a death, in single-person mode, or for an unmarried couple.
    const marriedAtDeath = deathYear < Infinity && marriedAtYear(ctx, deathYear);
    // E1e: the inherited accounts of this run (null for every state without an inherited row).
    const inh = inheritedLedger(inputs.oneTimeIncome, { ageA: inputs.ageA, ageB: inputs.ageB, single: singlePerson, taxYear: ctx.taxYear, deathYear, deceasedIsA, deceasedIsB });
    if (inh !== null) {
      for (let i = 0; i < inh.n; i++) if (inh.open[i] === 1) { if (inh.roth[i]) bal.inheritedRoth += inh.bal[i]; else bal.inheritedTrad += inh.bal[i]; }
    }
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
    // PR 7: a loan named by an asset bought this year borrows in year 0 (startYear 0, borrowed > 0), and is re-priced then too.
    const loanFuture = loans.some((l) => l.startYear > 0 || l.borrowed > 0);
    let loanRatios = null;
    // PR 7: the run's other assets (null with no rows): this year's values, the basis and the named loans' payoffs, filled at the
    // year top (after the loan re-pricing, before the passes: written only there, so no snapshot entry).
    const assetRun = newAssetRun(inputs);
    // Moving house: the plan-priced homes (never changed) and this run's (null without a move).
    const homesPlanned = planHomes(ctx),
      homeRun = newHomeRun(ctx, homesPlanned);
    const projectedExpense = makeProjectedExpense(ctx, { homes: homesPlanned, infl: source.inflation, wageGrowth, schedule, futureBuy, loans: loanFuture ? loans.slice() : loans, singlePerson, retireAgeA, retireAgeB });
    // A reserve held from the start (bondStart 'held', opt-in): the opening balances are relabelled into bonds before year 0's
    // growth (no sale, no tax), and the build window never runs (rotateIntoBondLadder is skipped). 'build' (the default) builds
    // it over the window before retirement (a plan retiring now: Step 4, below).
    const heldStart = inputs.bondStart === 'held',
      tradShare = inputs.bondTradPct / 100; // the retirement reserve's traditional share (bondTradPct, 0-100)
    // A bridge already over at retirement (every living partner 59 and a half or more) is not bought, and it does not widen the build
    // window either: it is as if the size were 0 (the run reads bridgeYears for every bridge decision below).
    const bridgeYearsSet = getBridgeYears(ctx.inputs),
      bridgeYears = bridgeYearsSet > 0 && bridgeOverAt(ctx.inputs, { year: retiredFrom, singlePerson, deceasedIsA, deceasedIsB, deathYear }) ? 0 : bridgeYearsSet;
    // Bond reserve Step 4 (US): a 'build' plan that retires in year 0 has no build window: its reserve is bought on day one inside
    // the retirement accounts (a swap, no tax), never in brokerage, and the bonds the user owns now (the three bondNow sliders) are
    // counted from day one. retirementYear < 1 is planBondLadder's own retire-now test (a retirement age may be fractional).
    // Test-only ctx.test.retireNowBuild: the pre-Step 4 retire-now ramp (the suites picked at it).
    const retireNowBuy = !heldStart && retirementYear < 1 && ctx.test.retireNowBuild !== true,
      owned = heldStart ? null : ownedBonds(inputs, bal); // { trad, roth, taxable } dollars, or null when every slider is 0
    // Bond reserve Step 5: the reserve's sizing (net: spending less the Social Security and pensions of each of the reserve's years) and
    // its cap (a share of the investable portfolio at the year's start, maintained target only; 0 off).
    const sizeNet = bondYears > 0 && bondSizingNet(ctx.inputs),
      capF = bondYears > 0 ? getBondCapPct(ctx.inputs) / 100 : 0;
    // Under net sizing the build's tranches are each year's projected spending less that year's Social Security and pensions at the
    // plan's projected price level, floored at 0; from a modeled death on the projected base spending is cut to the survivor's share
    // (the engine cuts the base spending only; baseSpendingNominal with projectedExpense's own arguments). The bridge's stay gross.
    // A single person's inputs.ageB + y is a number the single branch never reads. Built once per run (not on the hot path).
    const survivorCut = sizeNet ? pct(inputs.survivorSpendingPct) : 1;
    const ladder = planBondLadder({
      retirementYear, sizeFrom: retiredFrom, bondYears, bridgeYears, held: heldStart || retireNowBuy, projectedExpense,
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
    // The window of the net target (G: each window year's Social Security and pensions at this year's price level; F: the survivor
    // mask, 1 for a window year from a modeled death on while this year is before it, else 0; the cut's amount is the year's
    // reserveCutD), filled at each year top by fillReserveWindow: per run, allocated once, only under net sizing.
    const reserveG = sizeNet ? new Float64Array(16) : null,
      reserveF = sizeNet ? new Float64Array(16) : null;
    // The first maintained year (the cap's first year): the readout's capped size (reserveCappedAt) is that year's capped target
    // when the cap binds in it, else null. A let written in the year body: in scalarSnapshot.
    // Fractional-age PR 2: the first maintained year, maintainFrom, is the first retired year once the build is over (at a whole
    // retirement year R >= 1 both are R; at 5.5 the build ends with year 4 and year 5 is still working, a gap year with no maintained
    // rule: 6; at R = 0 it is the build's end + 1, 0 for a reserve placed on day one). Every maintained rule (the trims, the standard
    // target, the cap, the bridge's surplus top-up) runs from it.
    const maintainFrom = Math.max(Math.floor(ladder.rotationEndYear) + 1, retiredFrom);
    const capFirstYear = maintainFrom;
    let reserveCappedAt = null;
    // Bond reserve Step 2: the retirement reserve's glide to stocks. From the first maintained year (G0, the year after the build,
    // or year 0 for a held plan or, Step 4, a build plan retiring now) its target falls evenly to 0 over glideYears years; 0 is off (a lifelong reserve).
    const glideYears = bondYears > 0 ? getBondGlideYears(ctx.inputs) : 0,
      glideStart = maintainFrom;
    // Bond reserve Step 3: the bucket mode's down-market threshold (0: off, a year is down when its own stock return is below 0) and
    // the real level of the run's stock series, which the year end advances after the passes (never inside them: no snapshot entry).
    const ddX = mode.bucketStrategy ? getBondDrawdownPct(ctx.inputs) / 100 : 0;
    let mktLevel = 1, mktPeak = 1;
    if (heldStart && (bondYears > 0 || bridgeYears > 0)) placeHeldReserve(bal, { target: ladder.ladderTarget, tradShare, bridgeTarget: ladder.bridgeTarget, cashFree: Math.max(0, inputs.cash - inputs.cashReserve) });
    // Step 4: the owned bonds and the retire-now purchase (placeOwnedReserve), before year 0's growth like the held placement (no
    // snapshot entry). What it reports, in whole dollars, for the note and the readout (consts: never written in the year body):
    // the retirement reserve a retire-now plan could not buy inside its retirement accounts, the spare cash put into its bridge, and
    // the owned bonds above the targets (counted as stocks), by kind. 0 when the placement does not run; ownedAbove null then and
    // with every slider at 0 (so a retire-now build plan without sliders reports what a held plan reports).
    // N1 (owner, Task 4a): the owned bonds are capped in today's dollars, the targets deflated from retirement to today at the plan's
    // inflation (source.inflation, every year source's). A retire-now plan divides by exactly 1 (retirementOnly is only true
    // then, so the day-one purchase fills the nominal target, as placeHeldReserve does; the reserve note and the bridge shortfall
    // compare against the nominal targets, so a retirement within the year, at a fractional age, must not deflate them either). Owned bonds at the cap then earn the bond
    // return until retirement, ahead of the nominal target: the ramp buys nothing while they are ahead, and the first maintained year
    // trims the excess back to stocks (bridge bonds above the bridge target stay until 59 1/2).
    // Fractional-age PR 2: a later retiree's from the sizing year, retiredFrom (the targets are priced from it).
    const defl = retireNowBuy ? 1 : Math.pow(1 + source.inflation, retiredFrom);
    const ownedPlace = !heldStart && (bondYears > 0 || bridgeYears > 0) && (retireNowBuy || owned !== null)
      ? placeOwnedReserve(bal, { target: ladder.ladderTarget / defl, tradShare, bridgeTarget: ladder.bridgeTarget / defl, owned: owned ?? NO_OWNED, retirementOnly: retireNowBuy, cashFree: Math.max(0, inputs.cash - inputs.cashReserve) })
      : null;
    const reserveShortNow = ownedPlace !== null ? Math.round(ownedPlace.reserveShort) : 0,
      bridgeFromCash = ownedPlace !== null ? Math.round(ownedPlace.bridgeFromCash) : 0,
      ownedAbove = ownedPlace !== null && owned !== null ? { trad: Math.round(ownedPlace.ownedAbove.trad), roth: Math.round(ownedPlace.ownedAbove.roth), taxable: Math.round(ownedPlace.ownedAbove.taxable) } : null,
      // What the retire-now purchase bought on day one (whole dollars; 0 when nothing ran) and whether the owned relabel alone set the
      // reserve's split (the split note's wording).
      reserveBoughtNow = ownedPlace !== null ? Math.round(ownedPlace.bought) : 0,
      splitFromOwned = ownedPlace !== null && ownedPlace.splitFromOwned,
      // One year of the reserve in the cap's unit (today's dollars; a bridge-only plan, the bridge's year): the sliders' readout
      // divides by it, so a slider at the reserve's years shows exactly that many and nothing above. 0 with neither.
      reserveYearToday = bondYears > 0 ? ladder.ladderTarget / defl / bondYears : bridgeYears > 0 ? ladder.bridgeTarget / defl / bridgeYears : 0;
    // A plan placed on day one (held, or a retire-now build) reports its fill right after the placement; a build plan with a window,
    // at the window's end (the year body).
    const placedNow = heldStart || retireNowBuy;
    // Step 4 (H14-H17): when a Build plan retiring in year 1 or later buys (bondBuyStart, bondBuyYears X; 0 is the reserve's length,
    // today's window, so the defaults keep `ladder` itself and every run is bit-identical). The windows are passed to the unchanged
    // rotateIntoBondLadder; rotationEndYear stays the ladder's (no maintained rule before retirement). lastBuy is the ramp's last
    // year (R - 1 for a whole-year retirement; the last year at or before rotationEndYear).
    //  - 'retire' with X: the X years before retirement, toward the nominal targets.
    //  - 'now' (buyNow): from year 0 over buyLen = min(X, lastBuy + 1) years toward the targets in the prices of the window's end
    //    (H16 option (b), owner 2026-12-13: the nominal targets deflated by nowDefl, the plan's inflation over the lastBuy + 1 - buyLen
    //    whole years from the window's last year to lastBuy), so the reserve is full, in that year's prices, when the window ends;
    //    then nothing until lastBuy (H17: in the bucket mode the surplus routing and the refill are off too), and in lastBuy a top-up
    //    to the nominal targets (H16: progress 1, buying only what is missing: $0 when the bonds earned at least the inflation, as at
    //    the default rates; in history it buys when bonds lost to inflation), also when the buy window reaches lastBuy (X >= R).
    //    The exponent counts from lastBuy, not from retirementYear, because the ramp's own convention ('retire' and the top-up) holds
    //    the nominal (retirement-priced) targets at the end of lastBuy: it is R - buyLen for a whole-year retirement, and for a
    //    fractional one (R = 10.5: lastBuy 9) it is floor(R) - buyLen, so bonds earning exactly the inflation reach the nominal
    //    targets at lastBuy and the top-up buys nothing (R - buyLen would leave half a year's inflation to it every time). It is a
    //    whole number and never negative (buyLen <= lastBuy + 1); 0 when X >= R, so 'now' with X >= R is 'retire' with X = R for a
    //    whole-year retirement (the window's targets are the nominal ones and its last year is the top-up's).
    // Built once before the loop (consts: no snapshot entry); the year body picks one per year.
    const buyCustom = !placedNow && retirementYear >= 1 && (bondYears > 0 || bridgeYears > 0) && (inputs.bondBuyStart === 'now' || inputs.bondBuyYears > 0),
      buyNow = buyCustom && inputs.bondBuyStart === 'now',
      lastBuy = Math.floor(ladder.rotationEndYear),
      buyYears = buyCustom ? (inputs.bondBuyYears > 0 ? Math.max(1, Math.round(inputs.bondBuyYears)) : Math.max(Math.max(0, Math.ceil(bondYears)), Math.max(0, Math.ceil(bridgeYears)))) : 0,
      buyLen = buyNow ? Math.min(buyYears, lastBuy + 1) : 0,
      nowDefl = buyNow ? Math.pow(1 + source.inflation, lastBuy + 1 - buyLen) : 1,
      buyWindow = !buyCustom
        ? ladder
        : buyNow
          ? { ladderTarget: ladder.ladderTarget / nowDefl, bridgeTarget: ladder.bridgeTarget / nowDefl, rotationStartYear: 0, rotationEndYear: buyLen - 1 }
          : { ladderTarget: ladder.ladderTarget, bridgeTarget: ladder.bridgeTarget, rotationStartYear: Math.max(0, retirementYear - buyYears), rotationEndYear: ladder.rotationEndYear },
      buyTopUp = buyNow ? { ladderTarget: ladder.ladderTarget, bridgeTarget: ladder.bridgeTarget, rotationStartYear: lastBuy, rotationEndYear: lastBuy } : null;
    // What the bridge held at the fill (before any draw) and what it fell short of its target, in whole dollars (lets, written in the
    // year body for a build plan: in scalarSnapshot). 0 with no bridge.
    // The bridge's bonds at the end of the year the results readout reads its bond row in (reserveReadoutYear: floor(retirementYear) - 1,
    // or year 0 for a plan retiring now): the readout subtracts them, so the funded-years figure counts the retirement reserve alone. In
    // scalarSnapshot.
    let bridgeAtRetirement = 0;
    const bondReadoutYear = reserveReadoutYear(retirementYear);
    let bridgeFilled = placedNow && ladder.bridgeTarget > 0 ? Math.round(bridgeHeld(bal)) : 0,
      bridgeShortfall = placedNow && ladder.bridgeTarget > 0 ? Math.round(Math.max(0, ladder.bridgeTarget - bridgeHeld(bal))) : 0;
    // The traditional share, in whole percent, the retirement reserve actually held at the fill (before any draw): a held plan right
    // after the placement, a build plan in year rotationEndYear (a let, written in the year body: in scalarSnapshot). null with no
    // reserve or nothing in the retirement part.
    const heldSplitPct = (b) => (b.bondTraditional + b.bondRoth > 0 ? Math.round((100 * b.bondTraditional) / (b.bondTraditional + b.bondRoth)) : null);
    let bondSplitHeld = placedNow && bondYears > 0 ? heldSplitPct(bal) : null;
    const projectionYears = singlePerson
      ? Math.max(0, inputs.lifeExpectancyA - inputs.ageA)
      : Math.max(0, inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    // E3 (spec 5.2): the IRMAA appeal events of this run (null for most runs). Built after the death clamp of retireAgeA/B.
    const appeal = irmaaAppealTable(ctx, { singlePerson, retireAgeA, retireAgeB, deathYear, deceasedIsA, deceasedIsB, projectionYears });
    // Cliff plan: growth of the IRMAA tiers over the two-year lookback, at the plan's assumed inflation.
    const irmaaGrowth2 = (1 + source.inflation) * (1 + source.inflation);
    // Months PR 1: the plan start month (0: none, a whole year 0).
    const startMonth = planStartMonthOf(inputs);
    // Months PR 2: whether any income change has a start or end month (false: every year takes the whole-year pay path).
    const chgMonths = inputs.incomeChanges !== undefined && inputs.incomeChanges.some(rowHasMonths);
    for (let age = inputs.ageA, year = 0; year <= projectionYears; age++, year++) {
      const { stockReturn: stockReturn0, bondReturn: bondReturn0, bondYield, factor, limitFactor, yearInflation } = source.yearInputs(year);
      // Months PR 1: the year's share of a year (below 1 only in a stub year 0, from the start month to December). The recurring
      // flows are that share of a whole year's; the one-time items and the RMD stay whole. Every growth read uses the stub's
      // returns (stubReturn: the yearly return compounded over the share; the return itself at share 1); only investmentIncome
      // reads the raw yield and HYSA rate (then times the share).
      const share = planYearShare(inputs, year),
        stub = share !== 1,
        stockReturn = stub ? stubReturn(stockReturn0, share) : stockReturn0,
        bondReturn = stub ? stubReturn(bondReturn0, share) : bondReturn0,
        hysaY = stub ? stubReturn(hysa, share) : hysa;
      // Step 3: the year is down when stocks ended last year more than ddX below their real peak since the plan start (no peek at
      // this year's return); with the trigger off, when the year's own return is below 0 (today's test).
      const bucketDown = ddX > 0 ? 1 - mktLevel / mktPeak > ddX : stockReturn < 0;
      // The home follows this run's inflation (a path year with the plan's own inflation gives homeGrowth itself); a purchase this
      // year is priced at the path's price level. Both are fixed here, before the MAGI passes.
      const homeGrowthYear = stub ? stubReturn(homeGrowthForYear(homeGrowth, yearInflation, source.inflation), share) : homeGrowthForYear(homeGrowth, yearInflation, source.inflation);
      if (futureBuy !== null && year === futureBuy.buyYear) {
        // On a historical path at exactly the plan's inflation, cumFactor differs from Math.pow by a few ulps, so the ratio can be 1 ± ε
        // and the purchase moves in the last bit: expected and harmless.
        const priceRatio = factor / Math.pow(1 + source.inflation, year);
        if (priceRatio !== 1) futureBuy = futureHomePurchase(ctx, homeGrowth, priceRatio);
      }
      if (loanFuture) {
        const loanRatio = factor / Math.pow(1 + source.inflation, year);
        if (loanRatio !== 1)
          for (let i = 0; i < loans.length; i++) {
            if (loans[i].startYear !== year || (year === 0 && !(loans[i].borrowed > 0))) continue;
            if (loanRatios === null) loanRatios = loans.map(() => 1);
            loanRatios[i] = loanRatio;
            loans[i] = loanSchedule(ctx, i, loanHorizon(ctx), loanRatio);
          }
      }
      if (homeRun !== null) homeYearTop(ctx, homeRun, { year, bal, factor, growth: homeGrowthYear, futureBuy, death: year === deathYear });
      if (assetRun !== null) assetYearTop(ctx, assetRun, year, factor, loans, deathYear, deceasedIsA, deceasedIsB);
      const ageB = singlePerson ? null : inputs.ageB + year,
        workingA = age < retireAgeA,
        workingB = !singlePerson && ageB < retireAgeB,
        working = workingA || workingB,
        isSurvivorPeriod = year >= deathYear;
      // The survivor takes the HSA over at the top of the death year (before the year's snapshot; nothing is left to move later).
      if (hsaOn && isSurvivorPeriod) {
        if (deceasedIsA) { bal.hsaB += bal.hsaA; bal.hsaA = 0; }
        else { bal.hsaA += bal.hsaB; bal.hsaB = 0; }
      }
      // The bridge reserve is over this year (every living partner 59 and a half or more); false with no bridge, which nothing reads then.
      const bridgeOver = bridgeYears > 0 && bridgeOverAt(ctx.inputs, { year, singlePerson, deceasedIsA, deceasedIsB, deathYear });
      // Step 5: the net target's window for this year (a year-top const every pass reads: not pass-dependent, no snapshot entry).
      // True when a window year has a benefit or a modeled death; false (gross sizing, or nothing in the window): the gross target.
      const windowG = sizeNet && fillReserveWindow(ctx, reserveG, reserveF, year, bondYears, age, ageB, factor, singlePerson, deathYear, deceasedIsA);
      // Pay and the housing costs grow at typed nominal rates: on a path with other prices than the plan's they move with it.
      const priceRatio = priceRatioFor(factor, source.inflation, year),
        incomeFactor = Math.pow(1 + wageGrowth, year) * priceRatio;
      // PR 5: the income change active for each working partner (null with no rows: the pay is then incomeX * incomeFactor, the
      // same operation as before). An Unemployed change pays 0 and ends the job's coverage; a $0 change without the box keeps it.
      const chgA = workingA ? activeIncomeChange(inputs, 'A', age) : null,
        chgB = workingB ? activeIncomeChange(inputs, 'B', ageB) : null;
      // Months PR 1: payFullA/B are the whole year's pay (the contributions are priced on it); payA/B the stub's share of it.
      // Months PR 2: in a year a month-dated change of the partner starts or ends (bA/bB: incomeChangeBoundary) the pay is
      // weighted by month (basePayMonths: the whole year's from January, the stub's from the start month); chgA/chgB stay the
      // year's change (the job, its premium and coverage). Fixed before the MAGI passes: no snapshot or estimate.
      const bA = workingA && chgMonths && incomeChangeBoundary(inputs, 'A', age),
        bB = workingB && chgMonths && incomeChangeBoundary(inputs, 'B', ageB);
      const payFullA = workingA ? (bA ? basePayMonths(inputs, 'A', age, 1) : chgA === null ? inputs.incomeA : chgA.unemployed ? 0 : chgA.amount) * incomeFactor : 0,
        payFullB = workingB ? (bB ? basePayMonths(inputs, 'B', ageB, 1) : chgB === null ? inputs.incomeB : chgB.unemployed ? 0 : chgB.amount) * incomeFactor : 0,
        payA = stub ? (bA ? basePayMonths(inputs, 'A', age, startMonth) * incomeFactor : payFullA * share) : payFullA,
        payB = stub ? (bB ? basePayMonths(inputs, 'B', ageB, startMonth) * incomeFactor : payFullB * share) : payFullB;
      // E1c: a self-employed partner's main income is business profit, not wages.
      const seMainA = inputs.incomeKindA === 'self' ? payA : 0,
        seMainB = inputs.incomeKindB === 'self' ? payB : 0;
      const wageA = inputs.incomeKindA !== 'self' ? payA : 0,
        wageB = inputs.incomeKindB !== 'self' ? payB : 0;
      // PR 5: a W-2 main job this year (the job's premium and employer coverage), and the unemployment benefit, paid in the
      // Unemployed change's start year (and the next, for weeks spilling past December) and only while working (under the death-clamped retirement age); not-earned income.
      const jobA = workingA && inputs.incomeKindA !== 'self' && (chgA === null || !chgA.unemployed),
        jobB = workingB && inputs.incomeKindB !== 'self' && (chgB === null || !chgB.unemployed);
      // Months PR 2: the benefit runs from its row's start month, spills into the next year, and in a stub year 0 loses the weeks
      // before the plan start (unemploymentBenefitAt; Months PR 1's uiWeeksAfterStart for a row without months).
      const uiA = workingA ? unemploymentBenefitAt(inputs, 'A', age, stub ? startMonth : 0) * factor : 0,
        uiB = workingB ? unemploymentBenefitAt(inputs, 'B', ageB, stub ? startMonth : 0) * factor : 0;
      const { extraIncome, streams, lumps, oneTimeAmount, extraExpense, lumpExpense: listExpense, extraExpenseFull } = listAmountsForYear(ctx, {
        age, ageB, year, factor, incomeFactor, single: singlePerson,
        deadA: deceasedIsA && year >= deathYear, deadB: deceasedIsB && year >= deathYear, assets: assetRun, share,
        startMonth: stub ? startMonth : 0, timingF,
      });
      // Months PR 2 (deposit timing): the month-dated streams' timing sums, read once from the scratch (all 0 at timingF 0);
      // extraIncome is streams.total.
      const stMonthCash = streams.monthCash, stMonthTimed = streams.monthTimed,
        stMonthContribCashA = streams.monthContribCashA, stMonthContribCashB = streams.monthContribCashB,
        stMonthContribTimedA = streams.monthContribTimedA, stMonthContribTimedB = streams.monthContribTimedB,
        stContribCashA = streams.contribCashA, stContribCashB = streams.contribCashB;
      // E1d: this year's taxable one-time income (LUMP_OUT is a scratch object; the guardrail skip and row.income read
      // these late in the year body).
      // Moving house: what a purchase costs beyond the sale is a one-time expense; the taxable gain joins the lump gains below, once the
      // filing status is known (it is no cash: homeYearTop placed the money).
      const lumpExpense = homeRun === null ? listExpense : listExpense + homeRun.expense;
      let lumpYear = lumps.flowTotal > 0,
        lumpGainA = lumps.gainA, lumpGainB = lumps.gainB;
      const lumpFlow = lumps.flowTotal,
        lumpWagesA = lumps.wagesA, lumpWagesB = lumps.wagesB,
        lumpOtherA = lumps.otherA, lumpOtherB = lumps.otherB,
        lumpNoNiitA = lumps.gainNoNiitA, lumpNoNiitB = lumps.gainNoNiitB;
      // The not-earned stream income on each slot before the unemployment benefit (PR 5 appends the benefit to it).
      // Months PR 1 (Task 4): in a stub year 0 the return carries the whole year's income: the streams' whole-year amounts
      // (STREAM_OUT.pre*: every row active in year 0 ran before the start) and the before-start income a partner entered
      // (preStartIncomeX: kind wages on the wage side, so payroll tax and the wage base count it; 'other' on the not-earned
      // slot). A dead partner's entry and Partner B's in a single-person plan are dropped. The cash keeps the stub's share
      // (`wages` reads the unprefixed stream fields). These are constants fixed before the MAGI passes: no snapshot or estimate.
      let preWageA = 0, preWageB = 0, preOtherA = 0, preOtherB = 0;
      if (stub) {
        const amtA = deceasedIsA && year >= deathYear ? 0 : preStartAmount(inputs.preStartIncomeA),
          amtB = singlePerson || (deceasedIsB && year >= deathYear) ? 0 : preStartAmount(inputs.preStartIncomeB);
        if (inputs.preStartKindA === 'other') preOtherA = amtA; else preWageA = amtA;
        if (inputs.preStartKindB === 'other') preOtherB = amtB; else preWageB = amtB;
      }
      const streamOtherA0 = stub
          ? (lumpYear ? streams.preOtherA + lumpOtherA : streams.preOtherA) + preOtherA
          : lumpYear ? streams.otherA + lumpOtherA : streams.otherA,
        streamOtherB0 = stub
          ? (lumpYear ? streams.preOtherB + lumpOtherB : streams.preOtherB) + preOtherB
          : lumpYear ? streams.otherB + lumpOtherB : streams.otherB;
      // E1e: this year's scheduled inherited draws (pre-remap slots) and Roth payout; known now, so per-year constants like the RMD.
      let inhDraw = 0, inhDrawA = 0, inhDrawB = 0, inhRothPayout = 0;
      if (inh !== null) {
        INH_CTX.collapse = singlePerson || isSurvivorPeriod;
        INH_CTX.year = year; INH_CTX.stockReturn = stockReturn; INH_CTX.deadA = deceasedIsA && year >= deathYear; INH_CTX.deadB = deceasedIsB && year >= deathYear;
        inheritedYear(inh, INH_CTX, INH_OUT);
        if (testCtl.inhForce !== null && testCtl.inhForce.year === year) {
          inh.draw[testCtl.inhForce.slot] += testCtl.inhForce.x;
          if (inh.slot[testCtl.inhForce.slot] === 0) INH_OUT.drawA += testCtl.inhForce.x;
          else INH_OUT.drawB += testCtl.inhForce.x;
        }
        inhDrawA = INH_OUT.drawA; inhDrawB = INH_OUT.drawB; inhDraw = inhDrawA + inhDrawB; inhRothPayout = INH_OUT.rothPayout;
      }
      // E1d: Social Security wages for the wage base, payroll tax and the profile (a wages lump has no premium, no
      // contribution and no coverage, so it never touches `streams`).
      // Months PR 1 (Task 4): a stub year's return-side wages (the wage base, payroll tax, the profile) add the wage streams'
      // months before the start and the entered before-start wages; their premiums (retPremiumA/B) are the whole year's too.
      const ssWagesA = stub
          ? (lumpYear ? streams.preWagesA + lumpWagesA : streams.preWagesA) + preWageA
          : lumpYear ? streams.wagesA + lumpWagesA : streams.wagesA,
        ssWagesB = stub
          ? (lumpYear ? streams.preWagesB + lumpWagesB : streams.preWagesB) + preWageB
          : lumpYear ? streams.wagesB + lumpWagesB : streams.wagesB,
        retPremiumA = stub ? streams.prePremiumA : streams.premiumA,
        retPremiumB = stub ? streams.prePremiumB : streams.premiumB;
      const paychecks = paychecksPerYear[inputs.payFrequency] || 26;
      // Months PR 1: the stub's share of the year's premiums (healthPremiumFullA/B: the whole year's, for the contributions' SE pricing).
      const healthPremiumFullA = jobA ? inputs.healthPremiumA * paychecks * factor * medicalGrowth(ctx, year) : 0,
        healthPremiumFullB = jobB ? inputs.healthPremiumB * paychecks * factor * medicalGrowth(ctx, year) : 0,
        healthPremiumA = stub ? healthPremiumFullA * share : healthPremiumFullA,
        healthPremiumB = stub ? healthPremiumFullB * share : healthPremiumFullB;
      const { ssA: ssFullA, ssB: ssFullB, ss: ssFull } =
        socialSecurityIncome(ctx, { year, age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA, deathYear });
      const { filing } = filingStatusFor(ctx, { age, singlePerson, isSurvivorPeriod, year, deathYear });
      const jointYear = filingRow(filing).joint && !singlePerson && !isSurvivorPeriod;
      const homeSale =
        homeRun === null || homeRun.move === null
          ? null
          : homeSaleTax(ctx, homeRun.move, {
              year, filing, ageA: age, ageB, onePerson: singlePerson || isSurvivorPeriod, joint: jointYear, yearsSinceDeath: year - deathYear, survivorIsB: isSurvivorPeriod && deceasedIsA,
              wasMarried: isSurvivorPeriod && filingRow(filingStatusFor(ctx, { age: inputs.ageA + deathYear - 1, singlePerson, isSurvivorPeriod: false, year: deathYear - 1, deathYear }).filing).joint,
            });
      if (homeSale !== null && homeSale.gainA + homeSale.gainB > 0) {
        lumpYear = true;
        lumpGainA += homeSale.gainA;
        lumpGainB += homeSale.gainB;
      }
      if (year === 0 && lumpYear && lumpGainA + lumpGainB > 0 && !inputs.irmaaPriorKnown) irmaaOneTime = { a: lumpGainA, b: lumpGainB };
      // E1c: self-employment profit per person (main income plus self streams), SE tax, its deductible half and the net
      // earnings that carry the Additional Medicare Tax. Social Security wages (net of the premium) use up the wage base.
      // Months PR 1 (Task 4): a stub year's self streams carry their months before the start on the return (whole-year SE tax).
      const seA = seMainA + (stub ? streams.preSelfA : streams.selfA),
        seB = seMainB + (stub ? streams.preSelfB : streams.selfB);
      let seTaxA = 0, halfA = 0, seNeA = 0, seTaxB = 0, halfB = 0, seNeB = 0;
      let wageFullA = wageA, wageFullB = wageB, seMainFullA = seMainA, seMainFullB = seMainB, seFullA = seA, seFullB = seB,
        halfFullA = 0, halfFullB = 0, streamWagesFullA = streams.wagesA, streamWagesFullB = streams.wagesB;
      let traditionalContribA, traditionalContribB, traditionalContrib, rothContrib, acctContrib,
        employerMatch, streamWageCutA, streamWageCutB, soloPlanCutA, soloPlanCutB, soloIraCutA, soloIraCutB,
        coveredA, coveredB, iraTradA, iraTradB, iraLimitA, iraLimitB;
      // The year's HSA contributions (own, employer), fixed here: they don't depend on the year's income tax. Own money of a W-2
      // main job is pre-tax pay as the premium is (pretaxA/B goes wherever the premium's tax or cash does); a self-employed owner's
      // (hsaSeA/B) comes out of the business net on the return, not out of the self-employment tax.
      let hsaOwnA = 0, hsaOwnB = 0, hsaErA = 0, hsaErB = 0, hsaSeA = 0, hsaSeB = 0,
        pretaxA = healthPremiumA, pretaxB = healthPremiumB;
      // One pass, except when a W-2 owner with own HSA money also has self-employment: that money leaves the Social Security wages,
      // so the SE tax and the Solo contributions are priced again with it. The HSA room itself is the same in both passes (the
      // salary's traditional contributions read the pay alone, and a self-employed owner's HSA money is outside the SE tax).
      let hsaRepass = false;
      do {
        if (seA > 0) {
          selfEmploymentTax(ctx, seA, Math.max(0, wageA - pretaxA) + Math.max(0, ssWagesA - retPremiumA), year, SE_OUT);
          seTaxA = SE_OUT.tax; halfA = SE_OUT.half; seNeA = SE_OUT.ne;
        }
        if (seB > 0) {
          selfEmploymentTax(ctx, seB, Math.max(0, wageB - pretaxB) + Math.max(0, ssWagesB - retPremiumB), year, SE_OUT);
          seTaxB = SE_OUT.tax; halfB = SE_OUT.half; seNeB = SE_OUT.ne;
        }
        // Months PR 1 ("Decisions"): a stub year's contributions are priced on the whole year's pay (wages, self-employment profit
        // and its SE tax half, the streams' whole-year amounts), then prorated below; with no stub these are the year's own.
        halfFullA = halfA; halfFullB = halfB;
        if (stub) {
          // Months PR 2: month-dated pay (bA/bB) is priced on the stub's pay annualized (payA / share), not the year's blend.
          const payAnnA = bA ? payA / share : payFullA,
            payAnnB = bB ? payB / share : payFullB;
          wageFullA = inputs.incomeKindA !== 'self' ? payAnnA : 0;
          wageFullB = inputs.incomeKindB !== 'self' ? payAnnB : 0;
          seMainFullA = inputs.incomeKindA === 'self' ? payAnnA : 0;
          seMainFullB = inputs.incomeKindB === 'self' ? payAnnB : 0;
          // Months PR 2: the streams on the items' basis (contrib*: a month-dated row's stub amount annualized, PR 1's whole year
          // for the rest), so the Solo 401(k)'s per-stream shares and the W-2 rooms read one basis; the return keeps pre*.
          seFullA = seMainFullA + streams.contribSelfA;
          seFullB = seMainFullB + streams.contribSelfB;
          streamWagesFullA = streams.contribWagesA;
          streamWagesFullB = streams.contribWagesB;
          halfFullA = 0;
          halfFullB = 0;
          // the whole year's pre-tax pay: the premium and, as the stub's share of the HSA money is, its amount over the share
          const pretaxFullA = hsaOwnA > hsaSeA ? healthPremiumFullA + hsaOwnA / share : healthPremiumFullA,
            pretaxFullB = hsaOwnB > hsaSeB ? healthPremiumFullB + hsaOwnB / share : healthPremiumFullB;
          if (seFullA > 0) {
            selfEmploymentTax(ctx, seFullA, Math.max(0, wageFullA - pretaxFullA) + Math.max(0, streamWagesFullA + lumpWagesA - streams.contribPremiumA), year, SE_OUT);
            halfFullA = SE_OUT.half;
          }
          if (seFullB > 0) {
            selfEmploymentTax(ctx, seFullB, Math.max(0, wageFullB - pretaxFullB) + Math.max(0, streamWagesFullB + lumpWagesB - streams.contribPremiumB), year, SE_OUT);
            halfFullB = SE_OUT.half;
          }
        }
        ({
          traditionalContribA, traditionalContribB, traditionalContrib, rothContrib, acct: acctContrib,
          employerContrib: employerMatch, streamWageCutA, streamWageCutB, soloPlanCutA, soloPlanCutB, soloIraCutA, soloIraCutB,
          coveredA, coveredB, iraTradA, iraTradB, iraLimitA, iraLimitB,
        } = retirementContributions(ctx, {
          wageA: wageFullA, wageB: wageFullB, age, ageB, singlePerson, limitFactor,
          streamList: streams.contrib, streamWagesA: streamWagesFullA, streamWagesB: streamWagesFullB,
          seA: seFullA, seB: seFullB, seMainA: seMainFullA, seMainB: seMainFullB, halfA: halfFullA, halfB: halfFullB,
        }));
        // Months PR 1: a stub year contributes its share of the whole year's money (the coverage and the IRA limits are the year's).
        if (stub) {
          traditionalContribA *= share; traditionalContribB *= share; traditionalContrib *= share; rothContrib *= share;
          for (let i = 0; i < 4; i++) { acctContrib.trad[i] *= share; acctContrib.roth[i] *= share; }
          employerMatch *= share; streamWageCutA *= share; streamWageCutB *= share;
          soloPlanCutA *= share; soloPlanCutB *= share; soloIraCutA *= share; soloIraCutB *= share;
          iraTradA *= share; iraTradB *= share;
        }
        const hsaFirst = hsaOn && !hsaRepass;
        hsaRepass = false;
        if (hsaFirst) {
          const p = HSA_CONTRIB_IN, selfA = inputs.incomeKindA === 'self', selfB = inputs.incomeKindB === 'self';
          p.inputs = inputs; p.limits = figures(ctx).hsa; p.limitFactor = limitFactor; p.share = share; p.age = age; p.ageB = ageB; p.joint = jointYear;
          p.okA = hsaMayContribute(chgA !== null && chgA.unemployed ? 0 : payA, age, jobA || streams.coverA, ssFullA > 0);
          p.okB = hsaMayContribute(chgB !== null && chgB.unemployed ? 0 : payB, ageB, jobB || streams.coverB, ssFullB > 0);
          // The pay the return has left for it: a deduction above that would be lost at the floors of buildTaxProfile.
          p.payRoomA = selfA ? seA - halfA - soloPlanCutA - soloIraCutA : payA - healthPremiumA - traditionalContribA;
          p.payRoomB = selfB ? seB - halfB - soloPlanCutB - soloIraCutB : payB - healthPremiumB - traditionalContribB;
          hsaContributions(p, HSA_CONTRIB_OUT);
          hsaOwnA = HSA_CONTRIB_OUT.ownA; hsaOwnB = HSA_CONTRIB_OUT.ownB; hsaErA = HSA_CONTRIB_OUT.employerA; hsaErB = HSA_CONTRIB_OUT.employerB;
          if (selfA) hsaSeA = hsaOwnA; else pretaxA += hsaOwnA;
          if (selfB) hsaSeB = hsaOwnB; else pretaxB += hsaOwnB;
          hsaRepass = (seA > 0 && hsaOwnA > hsaSeA) || (seB > 0 && hsaOwnB > hsaSeB);
        }
      } while (hsaRepass);
      // E1c: employer health coverage this year: a W-2 main job while working, or a W-2 stream with a premium. It replaces
      // "working" in every health-insurance rule (marketplace eligibility, Medicare, IRMAA); `workingX` keeps its meaning
      // for pay, contributions and account statuses.
      const employerA = jobA || streams.coverA,
        employerB = jobB || streams.coverB;
      let wages =
        wageA + wageB + extraIncome - pretaxA - pretaxB - streams.premiumA - streams.premiumB + seMainA + seMainB;
      // E1d: the taxable part of the year's one-time income enters the cash flow (appended: the old sum order is unchanged).
      if (lumpYear) wages += lumpFlow;
      // PR 5: the unemployment benefit (appended: a year without it keeps the old sum).
      if (uiA + uiB > 0) wages += uiA + uiB;
      // A self-employed owner's HSA contribution leaves the cash too.
      if (hsaSeA + hsaSeB > 0) wages -= hsaSeA + hsaSeB;
      const { pensionA: pensionFullA, pensionB: pensionFullB, pension } =
        pensionIncome(ctx, { age, ageB, singlePerson, factor, isSurvivorPeriod, deceasedIsA });
      // Months PR 1 ("Decisions"): a pension is the whole year's on the return and in the MAGI only when it was paid before the
      // start (its start age below the partner's current age, as CPP/OAS in Canada); one that starts at the current age starts
      // at the plan start and carries the stub there, as in the cash. The cash flow and the row read the stub's share either way.
      // Social Security is the whole year's on the return and in the MAGI only for a
      // partner who collected it before the start (ssCollectedBefore: the collecting boxes); one who
      // starts in year 0 carries the stub there too (Task 4 fix 1). The cash is the stub's share of the whole year either way.
      const pensionPreA = stub ? pensionPaidBefore(ctx, 'A', pensionFullA, age, ageB, factor, isSurvivorPeriod, deceasedIsA) : 0,
        pensionPreB = stub && !singlePerson ? pensionPaidBefore(ctx, 'B', pensionFullB, age, ageB, factor, isSurvivorPeriod, deceasedIsA) : 0,
        pensionA = stub ? pensionPreA + (pensionFullA - pensionPreA) * share : pensionFullA,
        pensionB = stub ? pensionPreB + (pensionFullB - pensionPreB) * share : pensionFullB;
      const ssColA = stub && ssCollectedBefore(inputs, 'A', singlePerson),
        ssColB = stub && ssCollectedBefore(inputs, 'B', singlePerson),
        ssA = stub && !ssColA ? ssFullA * share : ssFullA,
        ssB = stub && !ssColB ? ssFullB * share : ssFullB,
        ss = stub && !(ssColA && ssColB) ? ssA + ssB : ssFull;
      const ssCash = stub ? ssFull * share : ssFull,
        pensionCash = stub ? pension * share : pension;
      const { traditionalBeforeRmd, rmdA, rmdB, rmd, sepp72A, sepp72B, seppSlots, seppActive, seppLocked } = requiredDistributions(ctx, {
        traditional: bal.traditional,
        bondTraditional: bal.bondTraditional,
        age,
        ageB,
        singlePerson,
        isSurvivorPeriod,
        deceasedIsA,
        ownerShareA: accountsOwnerShareA(accts.trad),
        accountDollars: accountBalances(accts.trad, bal.traditional + bal.bondTraditional),
        workingA,
        workingB,
        retireAgeA,
        retireAgeB,
      });
      // Months PR 1: in a stub year `housing` is the cash (the stub's share; the schedules' own stub payments) and the return's
      // values stay a whole year's; housingFull (the reserve sizing) is the whole year's cash.
      const housingYear = housingForYear(ctx, year, factor, schedule, futureBuy, share, false, priceRatio, homeRun === null ? null : homeRun.homes);
      const housing = housingYear.housing,
        housingFull = stub ? housingForYear(ctx, year, factor, schedule, futureBuy, 1, true, priceRatio, homeRun === null ? null : homeRun.homes).housing : housing;
      if (housingYear.mortgage !== null) bal.mortgage = housingYear.mortgage;
      if (housingYear.homeValue !== null) bal.home = housingYear.homeValue;
      const { loanPayment, loanCash, loanPaymentFull } = loanPaymentForYear(ctx, { year, deathYear, isSurvivorPeriod, loans, stub });
      // Months PR 1 (Task 4): the tax already withheld on the stub year's money earned before the start (preStartTaxPaid); the
      // flow adds it back. A constant fixed before the MAGI passes: no snapshot or estimate.
      const preTax = stub
        ? preStartTaxPaid(ctx, {
            year, share, age, ageB, filing, singlePerson, isSurvivorPeriod, deceasedIsA,
            deadA: deceasedIsA && year >= deathYear, deadB: deceasedIsB && year >= deathYear,
            ssA: ssColA ? ssA : 0, ssB: ssColB ? ssB : 0, pensionA: pensionPreA, pensionB: pensionPreB,
            streamWholeWagesA: streams.preWholeWagesA, streamWholeWagesB: streams.preWholeWagesB,
            streamWholePremiumA: streams.preWholePremiumA, streamWholePremiumB: streams.preWholePremiumB,
            streamHeldWagesA: streams.heldWagesA, streamHeldWagesB: streams.heldWagesB,
            streamHeldPremiumA: streams.heldPremiumA, streamHeldPremiumB: streams.heldPremiumB,
          })
        : 0;
      // E1c: 162(l) is barred in a year the person has employer coverage, or could join a spouse's employer plan (an
      // unticked box means no affordable offer; an unmarried partner's employer never bars it).
      const seAllowA = seA > 0 && !employerA && !(jointYear && employerB && inputs.employerCoversSpouseB),
        seAllowB = seB > 0 && !employerB && !(jointYear && employerA && inputs.employerCoversSpouseA);
      // Dividends and interest earned this year on start-of-year balances;
      // taxed now (via profile.invOrd/invQual) and counted in MAGI.
      const inv = investmentIncome(ctx, bal.taxable, bal.bondTaxable, bal.cash, bondYield, hysa);
      // Months PR 1: a stub year earns its share of the year's dividends and interest (priced on the raw yield and HYSA rate).
      if (stub) {
        inv.ordinary *= share; inv.qualified *= share; inv.divTotal *= share; inv.bondInterest *= share;
      }
      // PR 2 (IRA basis): a year that starts with basis fixes each partner's ratio on the grown IRA (the ledger's start-of-year
      // shares times the grown pool, as growBalances will grow it; deviation 4) and recovers basis pro rata on each outflow.
      // The RMD's tax-free part per partner is the ratio times the IRA dollars in that partner's draw, replaying the ledger's
      // steps below (growth, each 72(t) payment out of its own account, then the RMD: pro rata over the partner's own accounts
      // for a couple (accountsDraw), over the whole pool for a single person or a survivor). The taxable part (rmdTaxA/B) is the
      // return's; the gross rmd stays the cash and the pool's drop. Without basis rmdTaxA/B are rmdA/B and nothing runs.
      const basisOn = iraBasis[0] + iraBasis[1] > 0;
      let rmdTaxA = rmdA,
        rmdTaxB = rmdB;
      if (basisOn) {
        const grownPool = bal.traditional * (1 + stockReturn) + bal.bondTraditional * (1 + bondReturn);
        for (let i = 0; i < 4; i++) iraDollars[i] = accts.trad[i] * grownPool;
        iraBasisRatios(iraBasis, iraDollars, iraRatio);
        if (rmd > 0) {
          // each IRA's 72(t) payment (accountsDrawSlots: at most the account) and the dollars left in each account after them
          const sA = Math.min(seppSlots[0], iraDollars[0]),
            sB = Math.min(seppSlots[2], iraDollars[2]),
            a0 = iraDollars[0] - sA,
            a1 = iraDollars[1] - Math.min(seppSlots[1], iraDollars[1]),
            a2 = iraDollars[2] - sB,
            a3 = iraDollars[3] - Math.min(seppSlots[3], iraDollars[3]),
            seppPaid = seppSlots[0] + seppSlots[1] + seppSlots[2] + seppSlots[3];
          let freeA = iraRatio[0] * sA,
            freeB = iraRatio[1] * sB;
          if (!singlePerson && !isSurvivorPeriod) {
            if (rmd > seppPaid) {
              const rA = rmdA - sepp72A,
                rB = rmdB - sepp72B,
                ownA = a0 + a1,
                ownB = a2 + a3;
              if (ownA > 0) freeA += iraRatio[0] * ((Math.min(rA, ownA) * a0) / ownA);
              if (ownB > 0) freeB += iraRatio[1] * ((Math.min(rB, ownB) * a2) / ownB);
            }
            rmdTaxA = rmdA - freeA;
            rmdTaxB = rmdB - freeB;
          } else {
            // one owner: every RMD dollar after the 72(t) payments comes out of the whole pool pro rata; the survivor's slot holds it
            const left = a0 + a1 + a2 + a3,
              rest = Math.max(0, rmd - seppPaid);
            let free = freeA + freeB;
            if (left > 0 && rest > 0) free += rest * ((iraRatio[0] * a0 + iraRatio[1] * a2) / left);
            if (isSurvivorPeriod && deceasedIsA) rmdTaxB = rmdB - free;
            else rmdTaxA = rmdA - free;
          }
        }
      }
      // The year's convertible balance (the conversion block's cap and the held-kind tests read it): the start balance less the
      // RMD and the 72(t)-locked dollars. PR 2 (Task 5b): in a basis year a conversion amount is taxable dollars (the one rule:
      // conversionAmount is the taxable conversion, conversionGross the dollars moved), so every comparison of a conversion with
      // the convertible balance reads its taxable part, convertibleT (conversionTaxable on convDollars: the slot dollars at the
      // moment of conversion, the ledger steps accountsConvertPreview replays with a conversion of 0). Without basis, or outside
      // the conversion window, convertibleT is convertible and nothing runs.
      // A conversion moves the balance after the year's return, so in a year the balance falls the cap is what is left then (the
      // locked dollars falling with it): more would tax, and move, dollars that are gone.
      let convertible = Math.max(0, traditionalBeforeRmd - rmd - seppLocked);
      if (convertible > 0 && (stockReturn < 0 || bondReturn < 0)) {
        const left = bal.traditional * (1 + stockReturn) + bal.bondTraditional * (1 + bondReturn);
        if (left < traditionalBeforeRmd) convertible = Math.min(convertible, Math.max(0, left - rmd - (seppLocked * left) / traditionalBeforeRmd));
      }
      let convertibleT = convertible;
      const basisConv = basisOn && inputs.rothConvEnabled && age >= inputs.rothConvStartAge && age <= inputs.rothConvEndAge;
      if (basisConv) {
        const tGrown = bal.traditional * (1 + stockReturn),
          bGrown = bal.bondTraditional * (1 + bondReturn),
          seppPaid0 = seppSlots[0] + seppSlots[1] + seppSlots[2] + seppSlots[3],
          rmdFromTrad = Math.min(tGrown, rmd),
          convPool = Math.max(0, tGrown - rmdFromTrad) + Math.max(0, bGrown - (rmd - rmdFromTrad)),
          cp = accountsConvertPreview(accts.trad, tGrown + bGrown, seppSlots, rmd > seppPaid0 && !singlePerson && !isSurvivorPeriod, rmdA - sepp72A, rmdB - sepp72B, convPool, 0, seppActive);
        for (let i = 0; i < 4; i++) convDollars[i] = cp.shares[i] * convPool;
        convertibleT = conversionTaxable(iraRatio, convDollars, seppActive, convertible);
      }
      const { otherA, otherB, profile, wageA0, wageB0, otherA0, otherB0, rmdA0, rmdB0 } = buildTaxProfile(ctx, {
        wageA,
        wageB,
        traditionalContribA,
        traditionalContribB,
        healthPremiumA: pretaxA, // the premium and the HSA money taken from pay
        healthPremiumB: pretaxB,
        pensionA,
        pensionB,
        rmdA: rmdTaxA, // the taxable RMD (PR 2: the gross without IRA basis)
        rmdB: rmdTaxB,
        streamWagesA: ssWagesA,
        streamWagesB: ssWagesB,
        streamOtherA: uiA > 0 ? streamOtherA0 + uiA : streamOtherA0,
        streamOtherB: uiB > 0 ? streamOtherB0 + uiB : streamOtherB0,
        streamWageCutA,
        streamWageCutB,
        streamPremiumA: retPremiumA,
        streamPremiumB: retPremiumB,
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
        propertyTax: housingYear.propertyTax,
        rent: housingYear.rent,
        ownerShareA: accountsOwnerShareA(accts.trad),
        mortgageInterest: housingYear.mortgageInterest,
        tradShares: accts.trad,
        workingA,
        workingB,
        seA,
        seB,
        halfA,
        halfB,
        soloPlanCutA,
        soloPlanCutB,
        soloIraCutA: hsaSeA > 0 ? soloIraCutA + hsaSeA : soloIraCutA, // both off the income only, not off the plan's net earnings
        soloIraCutB: hsaSeB > 0 ? soloIraCutB + hsaSeB : soloIraCutB,
        seAllowA,
        seAllowB,
        lumpOn: lumpYear,
        lumpGainA,
        lumpGainB,
        lumpNoNiitA,
        lumpNoNiitB,
        inhOn: inh !== null,
        inheritedA: inhDrawA,
        inheritedB: inhDrawB,
      });
      if (homeSale !== null && homeSale.skipA + homeSale.skipB > 0) {
        profile.homeOn = true;
        profile.homeGainSkipA = homeSale.skipA;
        profile.homeGainSkipB = homeSale.skipB;
        profile.homeStateTaxA = homeSale.taxA;
        profile.homeStateTaxB = homeSale.taxB;
      }
      // Contributions the state taxes, and their basis (slot A on a one-person return holds both partners').
      // A new state gives no credit for contributions an earlier one taxed. Before the passes, so no snapshot entry.
      if (year > 0 && stateCodeAt(inputs, year) !== stateCodeAt(inputs, year - 1)) stateBasis[0] = stateBasis[1] = 0;
      const stateYearRule = stateRuleForYear(ctx, year),
        stateTaxed = stateYearRule ? stateYearRule.taxedContributions : null,
        onePerson = singlePerson || isSurvivorPeriod;
      let stateAddA = 0, stateAddB = 0;
      if (stateTaxed !== null) {
        stateAddA = stateTaxedContributions(stateTaxed, traditionalContribA + streamWageCutA, iraTradA, soloPlanCutA, soloIraCutA);
        stateAddB = stateTaxedContributions(stateTaxed, traditionalContribB + streamWageCutB, iraTradB, soloPlanCutB, soloIraCutB);
        if (stateAddA + stateAddB + stateBasis[0] + stateBasis[1] > 0) {
          profile.stateAddOn = true;
          profile.stateAddA = onePerson ? stateAddA + stateAddB : stateAddA;
          profile.stateAddB = onePerson ? 0 : stateAddB;
          profile.stateBasisA = onePerson ? stateBasis[0] + stateBasis[1] : stateBasis[0];
          profile.stateBasisB = onePerson ? 0 : stateBasis[1];
        }
      }
      // The year's medical care (nominal: prices and the extra healthcare growth; a couple's halves after a death, as the premiums do)
      // and what the HSA pays, all fixed before the MAGI passes: long-term care and the standard Part B read no income.
      let careFull = 0, care = 0, hsaPaid = 0, hsaPaidFull = 0, hsaEndA = 0, hsaEndB = 0, medAdj = 0;
      if (careOn) {
        careFull = medicalCareAt(inputs, age) * factor * medicalGrowth(ctx, year) * (isSurvivorPeriod ? 0.5 : 1);
        care = stub ? careFull * share : careFull;
        medAdj = care;
      }
      if (hsaOn) {
        const p = HSA_YEAR_IN,
          goneA = isSurvivorPeriod && deceasedIsA,
          goneB = singlePerson || (isSurvivorPeriod && deceasedIsB),
          ltcOn = inputs.ltcEnabled,
          pooled = onePerson || jointYear;
        p.balA = bal.hsaA; p.balB = bal.hsaB; p.r = stockReturn; p.f = timingF; p.inA = hsaOwnA + hsaErA; p.inB = hsaOwnB + hsaErB;
        p.pays = !working || inputs.hsaUse !== 'retired';
        p.pooled = pooled;
        p.careA = pooled ? care : care / 2; p.careB = pooled ? 0 : care / 2;
        p.ltcA = ltcOn ? ltcCostFor(ctx, inputs.ltcYearlyA, inputs.ltcAgeA, age, goneA, factor, year) * share : 0;
        p.ltcB = ltcOn ? ltcCostFor(ctx, inputs.ltcYearlyB, inputs.ltcAgeB, ageB, goneB, factor, year) * share : 0;
        // The standard Part B premium, at most the partner's part of the entered Medicare cost; none in a year a 162(l) deduction is
        // open (the same dollar can't be deducted twice).
        const partB = seAllowA || seAllowB ? 0 : Math.min(figures(ctx).partB * 12, singlePerson ? inputs.medicareYearly : inputs.medicareYearly / 2) * factor * medicalGrowth(ctx, year) * share;
        p.partBA = onMedicare(age, employerA, goneA) ? partB : 0;
        p.partBB = onMedicare(ageB, employerB, goneB) ? partB : 0;
        p.owner65A = age >= 65; p.owner65B = ageB !== null && ageB >= 65;
        hsaYear(p, HSA_YEAR_OUT);
        hsaPaid = HSA_YEAR_OUT.paidA + HSA_YEAR_OUT.paidB;
        hsaEndA = HSA_YEAR_OUT.endA; hsaEndB = HSA_YEAR_OUT.endB;
        hsaPaidFull = stub ? hsaPaid / share : hsaPaid;
        // the medical expense deduction leaves out what the HSA paid
        medAdj = care - hsaPaid;
        if (stateYearRule && stateYearRule.hsaTaxed) {
          const y = Math.max(0, pct(inputs.dividendYield)) * share,
            taxedA = p.inA + bal.hsaA * y,
            taxedB = p.inB + bal.hsaB * y;
          profile.stateHsaA = onePerson ? taxedA + taxedB : taxedA;
          profile.stateHsaB = onePerson ? 0 : taxedB;
          // the dividends in them: not pay (New Jersey's pay test)
          profile.stateHsaDivA = onePerson ? bal.hsaA * y + bal.hsaB * y : bal.hsaA * y;
          profile.stateHsaDivB = onePerson ? 0 : bal.hsaB * y;
        }
      }
      // E1e: New York's decedent room (spec 6.4): per post-remap slot, the sum over the traditional rows of min(the row's draw, the cap), set once a
      // year; the pass-top base the last resort (Task 6) adds to.
      let inhExclBaseA = 0, inhExclBaseB = 0;
      if (inh !== null && inhDraw > 0) {
        const yr = stateRuleForYear(ctx, year);
        if (yr && yr.inhKind === INH_DECEDENT) {
          for (let i = 0; i < inh.n; i++) {
            if (inh.roth[i] || !(inh.draw[i] > 0)) continue;
            const room = Math.min(inh.draw[i], yr.inhCap);
            if (singlePerson || isSurvivorPeriod || inh.slot[i] === 0) inhExclBaseA += room;
            else inhExclBaseB += room;
          }
          profile.inhExclA = inhExclBaseA;
          profile.inhExclB = inhExclBaseB;
        }
      }
      // Two returns this year: ACA per tax household, IRMAA per person (never in the survivor period or
      // single-person mode, whose profile is a one-person return).
      const twoReturns = !profile.singlePerson && !filingRow(filing).joint;
      // IRC 219(g) (PR 2): a traditional IRA contribution year with someone covered by a workplace plan limits the deduction by
      // the 219(g) MAGI; each partner's range (null: not limited) is fixed for the year. iraNdA/B (each partner's nondeductible
      // dollars) and iraAdd (the IRA dollars added back to income: the nondeductible contributions and the backdoor's taxable
      // part; in the profile and in magiBase) are set at each pass start (a pure function of the pass's estimates); iraMagi is
      // the pass's 219(g) MAGI (the household's, or A's on two returns). Test-only ctx.test.iraPhaseoutOff: the deduction never
      // limited (the comparison run).
      const iraOn = iraTradA + iraTradB > 0 && (coveredA || coveredB) && testCtl.iraPhaseoutOff !== true;
      let iraRangeA = null, iraRangeB = null;
      if (iraOn) {
        if (iraTradA > 0) iraRangeA = iraRange(ctx, filing, coveredA, coveredB, twoReturns, limitFactor);
        if (iraTradB > 0) iraRangeB = iraRange(ctx, filing, coveredB, coveredA, twoReturns, limitFactor);
      }
      const iraLimited = iraRangeA !== null || iraRangeB !== null;
      // IRC 408A(c)(3): the Roth IRA dollars asked for (rothAskA/B, the contributions' Roth IRA slots) are held to the income limit
      // by the pass's MAGI. rothOverA/B, per pass like iraNdA/B, is the part over it: through the backdoor with the partner's box
      // on, else not contributed (it stays in the year's cash flow). The contribution totals and the ledger slots of the pass are
      // rebuilt at each pass start from the *Full values.
      const rothAskA = acctContrib.roth[0], rothAskB = acctContrib.roth[2],
        rothOn = rothAskA + rothAskB > 0 && testCtl.rothLimitOff !== true,
        rothRange = rothOn ? rothIraRange(ctx, filing, twoReturns, limitFactor) : null,
        traditionalContribFull = traditionalContrib, rothContribFull = rothContrib,
        iraPass = iraOn || rothOn;
      let rothOverA = 0, rothOverB = 0, rothMagi = 0;
      // The update's secant pair for a year whose over-limit money stays in the flow (below): the last updating pass's estimated and
      // realized draw plus gains and its phasePass. Read only by the phase's next pass, so a phase start needs no reset.
      let rothSecEst = 0, rothSecReal = 0, rothSecPass = -1;
      let iraNdA = 0, iraNdB = 0, iraAdd = 0, iraMagi = 0;
      // PR 3 (backdoor Roth): a partner whose box is ticked converts the year's nondeductible contribution (bdA/B, per pass) to
      // the Roth IRA at the year end, taxed pro rata (bdTaxA/B, per pass) by Form 8606 lines 6-9: the basis at the year's start
      // plus the pass's nondeductible dollars, over the IRA's grown dollars plus the whole contribution (bdDA/B, a year
      // constant). A 72(t) IRA never converts (it would break the plan): its nondeductible dollars stay as basis. With both
      // boxes off nothing runs.
      // A Roth IRA contribution over its income limit takes the same road: rothOver_p goes in as a nondeductible traditional
      // contribution (joining the basis and the IRA's dollars) and is converted.
      const bdOnA = inputs.iraBackdoorA === true && !seppActive[0] && ((iraOn && iraTradA > 0) || (rothOn && rothAskA > 0)),
        bdOnB = inputs.iraBackdoorB === true && !seppActive[2] && ((iraOn && iraTradB > 0) || (rothOn && rothAskB > 0)),
        bdOn = bdOnA || bdOnB;
      let bdDA = 0, bdDB = 0, bdA = 0, bdB = 0, bdTaxA = 0, bdTaxB = 0;
      if (bdOn) {
        const grownPool = bal.traditional * (1 + stockReturn) + bal.bondTraditional * (1 + bondReturn);
        if (bdOnA) bdDA = accts.trad[0] * grownPool + iraTradA;
        if (bdOnB) bdDB = accts.trad[2] * grownPool + iraTradB;
      }
      irmaaFilingHistory[year] = filing; // E3: once per year, before any healthcareCost call (spec 5.1, round 1 M2)
      const [acaEligibleA, acaEligibleB] = acaEligibility(ctx, {
        age,
        ageB,
        workingA: employerA,
        workingB: employerB,
        singlePerson,
        isSurvivorPeriod,
        deceasedIsA,
        deceasedIsB,
      });
      // otherA/B (buildTaxProfile) already carry the wages and ordinary lumps (through streamWagesA/B and streamOtherA/B);
      // E1d appends the year's lump gains (skipped outside a lump year, so the old sum is unchanged).
      const magiBase0 = lumpYear
        ? otherA + otherB + ss + inv.ordinary + inv.qualified + (lumpGainA + lumpGainB)
        : otherA + otherB + ss + inv.ordinary + inv.qualified;
      // The pass's MAGI base: magiBase0 less the pass's 162(l) estimate (E1c; set at the top of each pass).
      let magiBase = magiBase0;
      // E1c: false when this year has no self-employment and no deduction carried in from last year: every 162(l) term below is
      // then an exact zero and is skipped, not added (a household without self-employment pays one test per pass).
      const seLive = profile.seOn === true || prevSeHealthA !== 0 || prevSeHealthB !== 0;
      // MAGI iteration: estTrad/estGain are the discretionary traditional
      // withdrawals / taxable gains assumed when sizing ACA, IRMAA-tier and
      // conversion headroom; estUsed records whether this year's result
      // depended on them at all (no ACA premium, no finite MAGI ceiling), in
      // which case a single pass is already exact. estSeA/estSeB are the
      // self-employed health insurance deductions (E1c) the pass's MAGI
      // assumes; they converge with the other two. If the iteration does not
      // converge in a year with a deduction allowed, the year holds the consistent
      // deduction when one exists (decision 10, a bisection), else switches to
      // Rev. Proc. 2014-41's alternative calculation (seHeld, decision 9): the
      // deduction is computed once and held, and only the draws iterate on.
      let estTrad = prevDiscTraditional,
        estGain = prevTaxableGainGross,
        estSeA = prevSeHealthA,
        estSeB = prevSeHealthB,
        // E1e: the fourth estimate: the pass's last-resort inherited draws per post-remap slot (0 without a ledger).
        estInhA = prevInhA,
        estInhB = prevInhB,
        estUsed = false,
        // Batch 5 follow-ups S1 (spec 4.1): whether this pass's conversion was resolved from estTrad (the sized path, or the
        // plain / fallback fill under the estUsed condition below); reset at each pass start.
        convReadEst = false,
        // Task 2f, rule 0 (the gate): whether this pass's conversion is solved under the MAGI ceiling (the plain fill, or the sized
        // path's fallback); only then do the IRMAA holds act. Reset at each pass start.
        ceilRead = false;
        // Everything this year's body mutates, so the MAGI iteration below can rewind and re-run it.
        const balSnapshot = { ...bal };
        // (PR 2: the IRA basis pair, which the year end updates, is in it too)
        const scalarSnapshot = { depletedAge, homeDrawAge, firstWithdrawal, bondSplitHeld, bridgeFilled, bridgeShortfall, bridgeAtRetirement, reserveCappedAt, iraBasisA: iraBasis[0], iraBasisB: iraBasis[1] };
        const guardrailSnapshot = { ...guardrails };
        const ledgerSnapshot = rothAccountsClone(rothAccts);
        const acctSnapshot = accountsClone(accts);
        if (inh !== null) inheritedClone(inh);
        // Passes of this year that priced the premium off an estimate: what each estimated, what it was charged and what the
        // realized MAGI would have cost (the cost steps DOWN at the Medicaid and 100%-of-FPL lines, so there may be no fixed point).
        const passLog = [];
        // Batch 5 follow-ups S1 (spec 4.1, the secant step): the previous pass's estTrad, realized draw and charged healthcare cost
        // in a year whose fill reads the draw (NaN: none; secHc is read only with a pair). Iteration bookkeeping like passLog, reset
        // wherever it is: not year state, so not in scalarSnapshot (rewinding them each pass would lose the pair the step needs).
        let secEst = NaN,
          secReal = NaN,
          secHc = NaN;
        // Batch 5 follow-ups S1, Task 2f (spec 4.1, "The IRMAA tier within a year"; docs/architecture/magi-iteration.md): the IRMAA
        // holds, the lowest IRMAA line (engine MAGI) a pass of this phase read for the conversion ceiling, household and per return
        // (Infinity: none); the ceiling caps at min(line, hold) on a pass whose fill reads it (ceilRead). A pass that converted nothing
        // and realized a MAGI above the held line releases it (the probe release, at the update). Iteration bookkeeping like secEst,
        // so not in scalarSnapshot (a rewind each pass would erase the line the previous pass found); but an input to the pass, so
        // carried everywhere estTrad goes (the records, the forced pick, the replays and the phase seeds: the site table, guarded by
        // tests/estimate_sites.js). secHold / secHoldA / secHoldB: the holds of the secant pair's pass (pair bookkeeping like secHc):
        // the pair is used only while the holds are the same, so a release or a down-move drops it.
        // S3 Task 8d (ruling 19, the ruling-11 probe): acaShown, whether a pass of this phase converting nothing showed the year over
        // its ACA 400% line (bit 1: the household's line, or return A's on two returns; bit 2: return B's; 0: not shown). The ceiling
        // keeps the ACA cap over the line while the bit is clear (conversionMagiCeiling), so a year over the line only because it
        // converts keeps the cap and the credit. Carried like the holds (the site table; tests/estimate_sites.js's HOLDS), not in
        // scalarSnapshot. secKept: the secant pair's pass kept the cap over its line with the bit clear (CEIL_OUT's acaProbe flags);
        // the pair is not used then (a later shown pass can pay the full premium too: a secant across a change of the cap).
        // S3 Task 8f: with the guard off (acaBrake) acaShown stays 0 all year (the ceiling call passes 0, the probe never sets a bit),
        // so every record carries 0 and every replay restores 0: no new carried value.
        let irmaaHold = Infinity,
          irmaaHoldA = Infinity,
          irmaaHoldB = Infinity,
          acaShown = 0,
          // The ACA retry: this phase's try (0 none yet, 1 running, 2 done: kept or failed) and the state it restores when it fails.
          // Not carried by the records: a record holds the kept pass's estimates and acaShown, a replay never tries, and every phase
          // starts at 0.
          acaRetry = 0,
          underSaved = null,
          secHold = NaN,
          secHoldA = NaN,
          secHoldB = NaN,
          secKept = false,
          // test-only (the trace): the year's releases, and those on a pass that had converged
          holdReleases = 0,
          holdReleasesConverged = 0,
          // test-only (the trace, S3 Task 8d): the year's probe passes (every phase), and the secant pairs secKept dropped
          acaProbes = 0,
          secKeptDrops = 0,
          // test-only (the trace): the year's under-the-line tries, those that failed, and the passes the failed ones added
          acaTries = 0,
          acaTryFails = 0,
          acaTryPasses = 0;
        let forcedPass = false;
        let forcedPick = null; // the passLog entry the forced pick re-ran (test-only: the trace's `picked` index)
        // Batch 5 follow-ups S2, Task 4b (the cap pick): a pass re-run at the cap of a year whose fill read the draw and that priced no
        // premium off an estimate (convReadEst && !usesMagiEstimate): the logged pass with the smallest drift. A distinct flag so
        // magiStats.forced keeps its meaning; carried and restored as forcedPass is (the records' `capPicked`), never snapshotted.
        let capPass = false;
        let capPick = null; // the passLog entry the cap pick re-ran (the replay check; the trace's `picked` index); with forcedPick, reset at each phase start
        // Task 2f, the replay check (test-only reads: ctx.test.replayCheck): the record a replayed pass repeats (set at each replay
        // site R2-R6, cleared where `replaying` is; the forced pass reads forcedPick) and its counter key in the hooks stats.
        let replayRec = null,
          replayKey = '',
          // a seeded phase's counter key (null: none) and the holds its first pass must enter with
          seedKey = null,
          seedHold = Infinity,
          seedHoldA = Infinity,
          seedHoldB = Infinity,
          seedShown = 0; // S3 Task 8d: the acaShown a seeded phase's first pass must enter with
        let seHeld = false; // E1c decisions 9 and 10: the held deduction (the consistent one, else the alternative calculation's), kept for the rest of the phase
        let seKind = 0; // which one is held: 1 the consistent deduction, 2 the alternative calculation's (counted for the kept phase only, with forced / unresolved)
        // Cliff plan, phased year (choose / apply; spec 13.5-13.7 of the 3C design, 8a): the year runs in phases, all of whose
        // state lives here, outside the MAGI restore.
        // - natural: no plan (exactly the `off` year), iterated until it converges or ends in its forced pass;
        // - trials: if the natural year has a withdrawal and a line is in reach of its MAGI, each candidate plan
        //   (yearPlanCandidates: up to two stay-unders at real cliffs and a fill) is a fresh converged iteration from the
        //   year's snapshot with the plan held, seeded from the natural year's realized draw and gains, with its own
        //   MAGI_ITER_MAX budget;
        // - each is scored by afterTaxValue at the end of its year less the IRMAA it sets, and carries its cliffCost (the
        //   healthcare it charges, after the forced-pass refund, plus that IRMAA). A trial wins only if it met its plan,
        //   left no need unmet, lowers the cliffCost by more than $1 against the natural year (13.7 B: lambda alone never
        //   wins a year) and beats the natural score by more than $1 (or the best earlier such trial); if the winner is
        //   not the phase that ran last, its final pass is replayed (same plan, same estimates, so the same pass) and the
        //   row comes from it.
        // - order (Batch 5 step 4c; choose with the order lever, or apply with an order intent at this age): between the
        //   natural year and the trials, in a year whose natural pass is orderable (wd.orderable) and converted nothing (A15
        //   (a)), a fresh converged iteration with the draw traditional-first (yearOrder), seeded as a trial is. choose keeps it
        //   only if it drew, left no need unmet, drew no more home equity than the natural year and beats the natural score by
        //   more than $1 (A4); apply keeps it always. A kept order phase is the year's natural record (naturalRec.order
        //   'traditional'): the lines, the eligibility and the trials are built from it, and it seeds the next year (A3). A
        //   rejected one restores the natural record and its trials (or replays the natural year's final pass).
        // - split (Batch 5 step 4d; choose with the split lever, or apply with a split intent at this age): after the order
        //   phase and before the trials, in a two-return year whose starting record (the natural year, a kept order phase, or
        //   the natural year restored after a rejected order) converted nothing, drew discretionary traditional money and
        //   found both partners holding penalty-free traditional money (canSplit), a fresh converged iteration per first
        //   partner (yearSplit: A's or B's traditional accounts first, wd.splitFirst), seeded as a trial is, with its own
        //   share estimate (estShareA, D2). Each builds its own lines and (choose) trials at its realized share (R2 (a)).
        //   choose runs A then B and keeps one only on a strict score win with a draw, no unmet need and no extra home draw
        //   (D7); apply keeps its one phase. A kept split is the year's natural record (naturalRec.split).
        // magiStats count the kept phase only. With no phases (off) phasePass is the pass index. lambda (yearLambda) is
        // computed once, on first use (choose only), and held.
        let yearPlan = NO_PLAN,
          intentMiss = '', // display only (sim.cliffMissed): why the plan's intent was not carried out; written after convergence, read only when the row is made
          yearLambda = null,
          yearLambdaNeed = null, // test-only: the need passed to lambdaEstimate (planTr.lambdaNeed)
          phasePass = -1,
          phaseUnresolved = false,
          replaying = false,
          naturalRec = null,
          trials = NO_PLANS,
          trialIdx = -1,
          trialRecs = null,
          planTr = null,
          // the order phase (above): the draw order of the running phase, whether the order phase started / ended, and
          // (choose) the natural year's record and trials, saved while it runs
          yearOrder = null,
          orderRun = false,
          orderNat = null,
          // the split stage (4d; see the phase notes above the loop): the running phase's first partner (null: pro rata, 0 A,
          // 1 B), the pass's estimate of the realized share of the year's traditional income (D2), which split phase runs (0
          // none, 1 A or apply's intent partner, 2 B), the stage's starting record and trials (saved at its start) and, in
          // choose, A's record while B runs
          yearSplit = null,
          estShareA = 0,
          splitRun = 0,
          splitNat = null,
          splitRecA = null,
          // Batch 5 step 5b piece 3 (spec B6): the year's conversion target (null: not sized), set at the year's start in apply and
          // held for the year (no phase record predates it, so none restores it); whether this pass could not carry it and
          // converted the user's bracket instead (reset at each pass start); and whether choose has made the year's choice (Task 2).
          convTarget = null,
          convFell = false,
          convDone = false;
        if (planConv !== null && planConv[age] != null && inputs.rothConvEnabled && age >= inputs.rothConvStartAge && age <= inputs.rothConvEndAge && !convExempt(ctx, age))
          convTarget = planConv[age];
        // choose: the year makes the choice at its bracket phase's end (Task 2: a conversion year inside the window, not exempt).
        const convChoose = convChooseOn && inputs.rothConvEnabled && age >= inputs.rothConvStartAge && age <= inputs.rothConvEndAge && !convExempt(ctx, age);
        const ownerShareA0 = profile.ownerShareA;
        let cover2 = 0;
        if (inputs.incomeSources.length > 0) {
          COVER_CTX.ageA = age + 2; COVER_CTX.ageB = singlePerson ? null : ageB + 2; COVER_CTX.single = singlePerson;
          COVER_CTX.deadA = deceasedIsA && year + 2 >= deathYear; COVER_CTX.deadB = deceasedIsB && year + 2 >= deathYear;
          cover2 = streamCoverBits(inputs.incomeSources, COVER_CTX);
        }
        // B5 (spec 6.5): last year's 162(l) carry, fixed for the whole year (every pass and every cliff-plan phase).
        const seCarryIn = seCarry;
        seCarry = 0;
        for (let iter = 0; ; iter++) {
          if (iter > 0) {
            Object.assign(bal, balSnapshot);
            ({ depletedAge, homeDrawAge, firstWithdrawal, bondSplitHeld, bridgeFilled, bridgeShortfall, bridgeAtRetirement, reserveCappedAt } = scalarSnapshot);
            iraBasis[0] = scalarSnapshot.iraBasisA;
            iraBasis[1] = scalarSnapshot.iraBasisB;
            Object.assign(guardrails, guardrailSnapshot);
            rothAccountsRestore(rothAccts, ledgerSnapshot);
            accountsRestore(accts, acctSnapshot);
            if (inh !== null) inheritedRestore(inh);
          }
          // 4d (D2): a split pass starts at its estimate of the realized share (the pass prices each return before it draws)
          profile.ownerShareA = yearSplit === null ? ownerShareA0 : estShareA;
          profile.conv = 0;
          profile.convK401FracA = 0;
          profile.convK401FracB = 0;
          profile.k401DrawFracA = profile.k401FracA;
          profile.k401DrawFracB = profile.k401FracB;
          profile.seHealthA = estSeA;
          profile.seHealthB = estSeB;
          magiBase = seLive ? magiBase0 - estSeA - estSeB : magiBase0;
          if (inh !== null) {
            // E1e: the last-resort draws are rebuilt each pass (not in the snapshot); the profile starts the pass at the scheduled-draw state.
            inh.lastResort.fill(0);
            profile.inhExtraA = 0;
            profile.inhExtraB = 0;
            // Decision 18: the Roth bracket fill sees the pass's last-resort estimate (post-remap slots, as estInhA/B).
            profile.inhEstA = estInhA;
            profile.inhEstB = estInhB;
            profile.inhExclA = inhExclBaseA;
            profile.inhExclB = inhExclBaseB;
            magiBase += estInhA + estInhB;
          }
          phasePass++;
          estUsed = false;
          convReadEst = false;
          ceilRead = false;
          convFell = false;
          if (iraPass) {
            // IRC 219(g): the pass's 219(g) MAGI (magiBase before the add-back, plus the IRA contributions and the pass's estimated
            // draw and gains; the conversion is left out, deviation 1), each partner's own on two returns.
            let mA, mB;
            if (twoReturns) {
              profile.otherA = otherA0;
              profile.otherB = otherB0;
              const m = returnMagis(profile, estTrad, estGain, estInhA, estInhB);
              mA = m[0] + iraTradA;
              mB = m[1] + iraTradB;
            } else mA = mB = magiBase + iraTradA + iraTradB + estTrad + estGain;
            iraNdA = iraRangeA === null ? 0 : iraTradA - Math.min(iraTradA, iraDeductionLimit(iraLimitA, mA, iraRangeA[0], iraRangeA[1]));
            iraNdB = iraRangeB === null ? 0 : iraTradB - Math.min(iraTradB, iraDeductionLimit(iraLimitB, mB, iraRangeB[0], iraRangeB[1]));
            iraMagi = mA;
            if (rothOn) {
              // IRC 408A(c)(3)(B): the same MAGI, conversions left out by the statute. The planner's MAGI counts all Social Security;
              // at these incomes exactly 85% of it is taxable, so the other 15% comes off.
              const rA = mA - 0.15 * (twoReturns ? profile.ssA : ss),
                rB = mB - 0.15 * (twoReturns ? profile.ssB : ss);
              rothOverA = rothAskA > 0 ? rothAskA - Math.min(rothAskA, iraDeductionLimit(iraLimitA, rA, rothRange[0], rothRange[1])) : 0;
              rothOverB = rothAskB > 0 ? rothAskB - Math.min(rothAskB, iraDeductionLimit(iraLimitB, rB, rothRange[0], rothRange[1])) : 0;
              rothMagi = rothAskA > 0 ? rA : rB;
              const viaA = bdOnA ? rothOverA : 0,
                viaB = bdOnB ? rothOverB : 0;
              acctContrib.roth[0] = rothAskA - rothOverA;
              acctContrib.roth[2] = rothAskB - rothOverB;
              acctContrib.trad[0] = iraTradA + viaA;
              acctContrib.trad[2] = iraTradB + viaB;
              rothContrib = rothContribFull - (rothOverA + rothOverB);
              traditionalContrib = traditionalContribFull + (viaA + viaB);
            }
            // The nondeductible dollars join the wages below: the state's own add-back holds only the deducted ones.
            if (stateTaxed !== null && stateTaxed.ira) {
              profile.stateAddA = onePerson ? stateAddA + stateAddB - iraNdA - iraNdB : stateAddA - iraNdA;
              profile.stateAddB = onePerson ? 0 : stateAddB - iraNdB;
            }
            if (!bdOn) {
              iraAdd = iraNdA + iraNdB;
              // The nondeductible dollars are the partner's wages again (federal, state and the bracket fill); a survivor's on slot A.
              if (isSurvivorPeriod && deceasedIsA) {
                profile.wageA = wageA0 + iraNdB;
                profile.otherA = otherA0 + iraNdB;
              } else {
                profile.wageA = wageA0 + iraNdA;
                profile.otherA = otherA0 + iraNdA;
                profile.wageB = wageB0 + iraNdB;
                profile.otherB = otherB0 + iraNdB;
              }
            } else {
              // PR 3: the backdoor converts the pass's nondeductible dollars; its taxable part is income taxed like the partner's
              // RMD (deviation 2), rebuilt from the *0 values each pass, so a pass never adds it twice. It is added after the
              // 219(g) MAGI above, which leaves conversions out (deviation 1).
              // (one of iraNd_p and rothOver_p is 0: a partner's IRA money is all traditional or all Roth)
              if (bdOnA) {
                bdA = iraNdA + rothOverA;
                bdTaxA = bdA > 0 ? bdA * (1 - Math.min(1, (iraBasis[0] + bdA) / (bdDA + rothOverA))) : 0;
              }
              if (bdOnB) {
                bdB = iraNdB + rothOverB;
                bdTaxB = bdB > 0 ? bdB * (1 - Math.min(1, (iraBasis[1] + bdB) / (bdDB + rothOverB))) : 0;
              }
              iraAdd = iraNdA + iraNdB + bdTaxA + bdTaxB;
              if (isSurvivorPeriod && deceasedIsA) {
                profile.wageA = wageA0 + iraNdB;
                profile.otherA = otherA0 + iraNdB + bdTaxB;
                profile.rmdA = rmdA0 + bdTaxB;
              } else {
                profile.wageA = wageA0 + iraNdA;
                profile.otherA = otherA0 + iraNdA + bdTaxA;
                profile.rmdA = rmdA0 + bdTaxA;
                profile.wageB = wageB0 + iraNdB;
                profile.otherB = otherB0 + iraNdB + bdTaxB;
                profile.rmdB = rmdB0 + bdTaxB;
              }
            }
            magiBase += iraAdd;
            // the deduction and the Roth limit read the estimates: the pass must converge on them
            if (iraLimited || rothOn) estUsed = true;
          }
          // Task 2f, the replay check (test-only): a replayed or forced pass enters with its record's holds, a seeded phase's first
          // pass with its seed's.
          if (testCtl.replayCheck && hookStats) {
            if (replaying && replayRec !== null) {
              replayCompare(hookStats, replayKey, year, 'irmaaHold', irmaaHold, replayRec.irmaaHold);
              replayCompare(hookStats, replayKey, year, 'irmaaHoldA', irmaaHoldA, replayRec.irmaaHoldA);
              replayCompare(hookStats, replayKey, year, 'irmaaHoldB', irmaaHoldB, replayRec.irmaaHoldB);
              replayCompare(hookStats, replayKey, year, 'acaShown', acaShown, replayRec.acaShown);
            } else if (forcedPass && !replaying && forcedPick !== null) {
              replayCompare(hookStats, 'forced', year, 'irmaaHold', irmaaHold, forcedPick.irmaaHold);
              replayCompare(hookStats, 'forced', year, 'irmaaHoldA', irmaaHoldA, forcedPick.irmaaHoldA);
              replayCompare(hookStats, 'forced', year, 'irmaaHoldB', irmaaHoldB, forcedPick.irmaaHoldB);
              replayCompare(hookStats, 'forced', year, 'acaShown', acaShown, forcedPick.acaShown);
            } else if (capPass && !replaying && capPick !== null) {
              replayCompare(hookStats, 'capPick', year, 'irmaaHold', irmaaHold, capPick.irmaaHold);
              replayCompare(hookStats, 'capPick', year, 'irmaaHoldA', irmaaHoldA, capPick.irmaaHoldA);
              replayCompare(hookStats, 'capPick', year, 'irmaaHoldB', irmaaHoldB, capPick.irmaaHoldB);
              replayCompare(hookStats, 'capPick', year, 'acaShown', acaShown, capPick.acaShown);
            }
            if (seedKey !== null) {
              hookStats[seedKey]++;
              replayCompare(hookStats, seedKey, year, 'irmaaHold', irmaaHold, seedHold);
              replayCompare(hookStats, seedKey, year, 'irmaaHoldA', irmaaHoldA, seedHoldA);
              replayCompare(hookStats, seedKey, year, 'irmaaHoldB', irmaaHoldB, seedHoldB);
              replayCompare(hookStats, seedKey, year, 'acaShown', acaShown, seedShown);
              seedKey = null;
            }
          }
        rothAccountsSeason(rothAccts, year);
        let conversionAmount = 0;
        // PR 2 (Task 5b): the conversion's gross, the dollars moved to Roth (applyRothConversion, the row's conversionGross). It is
        // conversionAmount without basis; in a basis year conversionGross() of the taxable conversion, set after the phased cap.
        let convGross = 0;
        // Test-only (the `trace` record): the pass's convertible balance, a scalar (0 in a pass that does not convert; the
        // taxable convertibleT in a basis year).
        let convertibleTr = 0;
        // S4 Task 10 (rulings 1-5; card-only, no engine path reads them): which limit held this pass's conversion below the bracket
        // fill ('': none; the row's convHeldBy), whether the pass converts in a year over an ACA 400% line before its conversion (the
        // row's convOverAca), and whether a phased fill year's natural cap lowered the conversion (case (c)). Per pass, decided in
        // the conversion block where the fill's own inputs are live (profile.seHealthA/B are rewritten after it), copied at the row.
        // The schedule-why plan, revision 2 (R2-2; card-only too): why a window year converts under $1 when nothing held it ('': not
        // decided; the row's convZeroBy): 'full', the bracket fill is under conversion + 1 (the complement of the held test: no room
        // left in the bracket), 'locked', nothing convertible although there is money beyond the RMD (the 72(t) lock takes all of
        // it), or 'empty', nothing convertible otherwise (the balance gone). 'full' is never set at an amount-map age (test-only: its
        // conversion is the map's amount, not the fill, so it says nothing about the room).
        // Decided with no new fill call. (Not named convNone: that is S2's map above, which a local here would shadow.)
        let heldKind = '',
          zeroKind = '',
          overAca = false,
          natCapped = false;
        // The safe-MAGI room left under this year's ceiling before the conversion: it bounds the
        // conversion only (the conversion cap below); the withdrawals do not read it.
        let magiSafeRoom = Infinity;
        const convertsThisYear =
          inputs.rothConvEnabled && age >= inputs.rothConvStartAge && age <= inputs.rothConvEndAge && yearSplit === null; // 4d (D3): a split phase converts nothing
        // The ceiling is computed every year: it sizes a conversion.
        // Uses this year's estimated discretionary income (estTrad/estGain), same
        // as magiProxy below — see the iteration note in the year loop.
        const preConvMagi = magiBase + estTrad + estGain;
        let preMagiA = 0,
          preMagiB = 0;
        if (twoReturns) [preMagiA, preMagiB] = returnMagis(profile, estTrad, estGain, estInhA, estInhB);
        // Task 2f, rule 0: the plain fill solves under the ceiling (the condition the conversion block below reads); a sized year
        // solves under it only in its fallback (amount < 0, known after the ceiling), so the holds are passed in every sized pass
        // too: there the held ceiling is read only by the fallback (magiSafeRoom), and estUsed is set by the sized path already.
        // Every other pass gets Infinity: the very doubles of the ceiling before the holds.
        const convFill = convertsThisYear && !(phased && yearPlan.kind === 'under');
        if (convFill && convTarget === null) {
          const amountMap = ctx.overrides.rothAmountByAge;
          ceilRead = convertibleT > 0 && convBracketFor(ctx, age) !== 0 && !(amountMap && amountMap.has(age));
        }
        const holdsIn = ceilRead || (convFill && convTarget !== null);
        const magiCeiling = conversionMagiCeiling(ctx, {
          acaEligibleA,
          acaEligibleB,
          singlePerson,
          isSurvivorPeriod,
          deceasedIsA,
          deceasedIsB,
          workingA: employerA,
          workingB: employerB,
          age,
          ageB,
          preConvMagi,
          filing,
          year,
          twoReturns,
          preMagiA,
          preMagiB,
          shareA: profile.ownerShareA,
          profile,
          irmaaHold: holdsIn ? irmaaHold : Infinity,
          irmaaHoldA: holdsIn ? irmaaHoldA : Infinity,
          irmaaHoldB: holdsIn ? irmaaHoldB : Infinity,
          // S3 Task 8d: the probe's signal behind the holds' gate (rule 0); every other pass (and the probe off) gets 3, S3's doubles;
          // S3 Task 8f: with the guard off every pass gets 0 (the brake: the ACA line caps whatever the year's MAGI)
          acaShown: acaBrake ? 0 : holdsIn && !probeOff ? acaShown : 3,
        });
        // the lines the call computed (CEIL_OUT is a scratch: read here), for rule 1, and whether each hold set the ceiling, for
        // the release (Task 2g)
        const ceilLine = CEIL_OUT.line,
          ceilLineA = CEIL_OUT.lineA,
          ceilLineB = CEIL_OUT.lineB,
          ceilHeld = CEIL_OUT.held,
          ceilHeldA = CEIL_OUT.heldA,
          ceilHeldB = CEIL_OUT.heldB,
          // S3 Task 8d: the ACA line(s) and whether each capped only because its acaShown bit is clear (the probe, secKept); with
          // the brake (Task 8f) the flags read false, so neither the probe nor secKept fires (the cap is the brake, not a probe's)
          ceilAcaLine = CEIL_OUT.acaLine,
          ceilAcaLineA = CEIL_OUT.acaLineA,
          ceilAcaLineB = CEIL_OUT.acaLineB,
          ceilAcaProbe = !acaBrake && CEIL_OUT.acaProbe,
          ceilAcaProbeA = !acaBrake && CEIL_OUT.acaProbeA,
          ceilAcaProbeB = !acaBrake && CEIL_OUT.acaProbeB,
          // S4 Task 10 (ruling 3): which limit is the final ceiling ('aca' | 'irmaa' | ''), for the held kind (card-only)
          ceilKind = CEIL_OUT.kind;
        if (magiCeiling < Infinity) estUsed = true;
        magiSafeRoom = Math.max(0, magiCeiling - preConvMagi);
        // The healthcare arguments and costAt are built before the conversion, so a conversion chooser can price
        // candidates through costAt (Batch 5); the MAGI fields hold this pass's pre-conversion estimate until the conversion is
        // known, then the estimate including it (below, before healthcareCost runs).
        let magiProxy = preConvMagi,
          magiA = preMagiA,
          magiB = preMagiB;
        const irmaaSsH = irmaaSsOf(profile),
          irmaaStA = twoReturns ? returnStatusA(profile.dependents) : 'single';
        const hcArgs = {
          acaEligibleA,
          acaEligibleB,
          singlePerson,
          isSurvivorPeriod,
          deceasedIsA,
          deceasedIsB,
          workingA: employerA,
          workingB: employerB,
          factor,
          year,
          age,
          ageB,
          magiProxy,
          irmaaHistory: irmaaMagiHistory,
          irmaaOneTime,
          filing,
          twoReturns,
          magiA,
          magiB,
          irmaaHistoryA: irmaaMagiHistoryA,
          irmaaHistoryB: irmaaMagiHistoryB,
          twoReturnHistory,
          irmaaFilingHistory,
          deathYear,
          marriedAtDeath,
          appeal,
          irmaaSsH,
          ssA: profile.ssA || 0,
          ssB: profile.ssB || 0,
          irmaaStA,
          share, // Months PR 1: the stub's share of the year's costs (healthcareCost)
          // B5 (spec 6.2): the return's price. 0 in-year; the settlement captures the paid coverage kinds with -1, prices the
          // return with 1 (reconKindA: the household or A's return, reconKindB: B's), and resets it to 0.
          recon: 0,
          reconKindA: 0,
          reconKindB: 0,
        };
        // The cost at another (discretionary traditional + conversion, gains) pair and a 162(l) deduction pair (E1c; the
        // pass's estimate unless given): the forced pass prices the realized one, and 3C's solver prices its candidates.
        let lastCost = null;
        // E1c decisions 9, 10 and 12: the search for the deduction to hold (below the convergence test), built on first use in this pass, so a
        // pass that never searches allocates nothing. Results in seFixA / seFixB / seNeedAlt. B5 (spec 6.3): in settle mode it also
        // records each part's left end of the bisection (seLoA / seLoB, kept on a miss), whether the part has a consistent
        // deduction (seConsA / seConsB) and section 5.02's deduction (se502A / se502B), for the settlement, and the step-1 deduction
        // (seD1A / seD1B, for the trace).
        let seSearch = null,
          seFixA = 0,
          seFixB = 0,
          seNeedAlt = false,
          seLoA = 0,
          seLoB = 0,
          seConsA = false,
          seConsB = false,
          se502A = 0,
          se502B = 0,
          seD1A = 0,
          seD1B = 0,
          seLoLast = 0,
          // B5 (spec 6.4): year 0 without entered prior MAGIs, inside the settlement only: IRMAA's lookback stand-in is the year's own
          // MAGI, so each return pricing (costAt) first writes its MAGI to the year-0 histories.
          seStand0 = false;
        const costAt = (trad, gain, sa = estSeA, sb = estSeB, ia = estInhA, ib = estInhB) => {
          hcArgs.magiProxy = magiBase0 + iraAdd - sa - sb + trad + gain;
          if (inh !== null) hcArgs.magiProxy += ia + ib;
          if (twoReturns) {
            const ra = profile.seHealthA, rb = profile.seHealthB;
            profile.seHealthA = sa;
            profile.seHealthB = sb;
            [hcArgs.magiA, hcArgs.magiB] = returnMagis(profile, trad, gain, ia, ib);
            profile.seHealthA = ra;
            profile.seHealthB = rb;
          }
          if (seStand0) {
            irmaaMagiHistory[0] = irmaaMagiOf(hcArgs.magiProxy, irmaaSsH, filing);
            if (twoReturns) {
              magiHistoryA[0] = hcArgs.magiA;
              magiHistoryB[0] = hcArgs.magiB;
              irmaaMagiHistoryA[0] = irmaaMagiOf(hcArgs.magiA, profile.ssA || 0, irmaaStA);
              irmaaMagiHistoryB[0] = irmaaMagiOf(hcArgs.magiB, profile.ssB || 0, 'single');
            }
          }
          lastCost = healthcareCost(ctx, hcArgs);
          const c = lastCost.healthcare;
          hcArgs.magiProxy = magiProxy;
          hcArgs.magiA = magiA;
          hcArgs.magiB = magiB;
          return c;
        };
        // The IRMAA this year's MAGI sets is charged two years on (healthcareCost): to the partners on Medicare and alive
        // then, against that year's tiers (the filing status of this year's return, which SSA will read: E3); a two-return year is charged per person on the single tiers.
        // The solver prices its candidates on that year's tiers, estimated as this year's grown two years at the plan's
        // assumed inflation (a historical path's own future inflation is not known yet; scaling the tiers up equals scaling
        // the MAGI down). The IRMAA lines use the same estimate (magiThresholds, c.irmaaGrowth); the conversion ceiling keeps this year's edges
        // (the safe side, deliberate; Batch 5 revisits it).
        // The tier table is this year's return's filing status (E3, spec 5.1).
        const year2 = year + 2,
          survivor2 = year2 >= deathYear,
          medA = !(survivor2 && deceasedIsA) && age + 2 >= 65 && !((inputs.incomeKindA !== 'self' && age + 2 < retireAgeA && !activeIncomeChange(inputs, 'A', age + 2)?.unemployed) || (cover2 & 1) !== 0),
          medB = !singlePerson && !(survivor2 && deceasedIsB) && ageB + 2 >= 65 && !((inputs.incomeKindB !== 'self' && ageB + 2 < retireAgeB && !activeIncomeChange(inputs, 'B', ageB + 2)?.unemployed) || (cover2 & 2) !== 0);
        // Batch 5 step 5b piece 3: the lines a sized conversion resolves a line target against, at a pre-conversion MAGI (household,
        // A's, B's), above it and up to `hi` (apply's lookup passes Infinity, so a line beyond the convertible balance is found and the
        // resolver caps the conversion at that balance, B6; a choice offering candidates inside the reach passes preMagi plus the
        // convertible balance). Built only in a sized year. (The guard's call at the phase end reads the in-year appeal flags, known
        // only after the conversion: these lines use the two-year growth.) choose's bracket phase builds them too, for the choice.
        const convLinesAt = convTarget === null && !convChoose ? null : (preMagi, preA, preB, hi) => magiThresholds(ctx, { year, filing, twoReturns, profile, preMagi, preMagiA: preA, preMagiB: preB, acaEligibleA, acaEligibleB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, workingA: employerA, workingB: employerB, age, ageB, irmaa: { filing, a: medA, b: medB }, irmaaGrowth: irmaaGrowth2, irmaaGrowthA: irmaaGrowth2, irmaaGrowthB: irmaaGrowth2, lo: preMagi, hi });
        // B5 (spec 6.7): sa / sb, a 162(l) deduction pair (the pass's estimate unless given, as costAt): the phase-end block
        // prices a settled phase at its settled pair. At the estimate the expressions are the in-year ones, the same doubles.
        // The surcharge in this year's money (irmaaSurcharge is at 2026 prices).
        const irmaaPrice = medA || medB ? factor * medicalGrowth(ctx, year) : 0;
        const irmaaAt = (trad, gain, ia = estInhA, ib = estInhB, sa = estSeA, sb = estSeB) => {
          if (!medA && !medB) return 0;
          if (twoReturns) {
            // E1c: priced on the pass's 162(l) estimate, as costAt.
            const ra = profile.seHealthA, rb = profile.seHealthB;
            profile.seHealthA = sa;
            profile.seHealthB = sb;
            const [ma, mb] = returnMagis(profile, trad, gain, ia, ib);
            profile.seHealthA = ra;
            profile.seHealthB = rb;
            return (
              ((medA ? irmaaSurchargeAhead(ctx, irmaaMagiOf(ma, profile.ssA || 0, irmaaStA), 'single', year, irmaaGrowth2) : 0) +
                (medB ? irmaaSurchargeAhead(ctx, irmaaMagiOf(mb, profile.ssB || 0, 'single'), 'single', year, irmaaGrowth2) : 0)) *
              irmaaPrice
            );
          }
          let m;
          if (sa === estSeA && sb === estSeB) m = inh === null ? magiBase + trad + gain : magiBase - estInhA - estInhB + ia + ib + trad + gain;
          else {
            // the settled return's MAGI: the estimate replaced by the pair, as costAt builds it
            m = magiBase0 + iraAdd - sa - sb + trad + gain;
            if (inh !== null) m += ia + ib;
          }
          const s = irmaaSurchargeAhead(ctx, irmaaMagiOf(m, irmaaSsH, filing), filing, year, irmaaGrowth2) * irmaaPrice;
          return (medA ? s : 0) + (medB ? s : 0);
        };
        // lambda for the year, from the start-of-year traditional pool; computed once (on first use) and held. Its pool
        // walk is net of the traditional share (of investable money at the start of the year) of this year's need,
        // leaving out this year's lump expenses (spec 13.1, 13.2). Only called from the withdrawal plan, after `flow` is known.
        // B5 (spec 6.5): the need is the flow before the 162(l) carry (flowOwn): the carry is not a yearly draw.
        // E1e decisions 15, 16: this pass's scheduled inherited draw net of its own tax and premium credit (0 without a draw); assigned
        // after `tax` below, read by the guardrail records and lambda.
        let inhNeedAdj = 0;
        const lambdaOf = () => {
          if (yearLambda) return yearLambda;
          const b = balSnapshot,
            tradNow = b.traditional + b.bondTraditional,
            inv = b.taxable + b.bondTaxable + tradNow + b.roth + b.bondRoth + b.cash;
          // E1d decision 12: one-time income, like a one-time expense, is not part of the yearly draw the walk assumes (it
          // overstates the need by the lump's own tax and any premium its MAGI raises, both already in `flow`)
          const lambdaNeed = inhNeedAdj !== 0
            ? Math.max(0, (lumpYear ? -flowOwn - lumpExpense + lumpFlow : -flowOwn - lumpExpense) + inhNeedAdj)
            : Math.max(0, lumpYear ? -flowOwn - lumpExpense + lumpFlow : -flowOwn - lumpExpense);
          yearLambdaNeed = lambdaNeed;
          // 4a: the plan's per-phase multiplier (choose only; this runs once a year, the result is held)
          const mult = planMode === 'choose' && plan && plan.mult ? plan.mult[phaseOf(ctx, age)] : 1;
          return (yearLambda = lambdaEstimate({ tradPool: tradNow, year, singlePerson, isSurvivorPeriod, deceasedIsA, deathYear, factor, need: lambdaNeed, tradShare: inv > 0 ? tradNow / inv : 0, mult, ctx }));
        };
        // Phased year: a stay-under plan converts nothing; a fill keeps the natural year's conversion, never more than this
        // pass's ceiling allows (spec 13.5).
        if (convertsThisYear && !(phased && yearPlan.kind === 'under')) {
          // Test-only: an age the yardstick's amount map covers (ctx.overrides.rothAmountByAge, solveRothConversion) is not held
          // under the MAGI ceiling.
          const amountByAge = ctx.overrides.rothAmountByAge;
          if (convTarget !== null) {
            // Batch 5 step 5b piece 3 (spec B6): a sized year resolves its target on every pass from the pass's estimates (a line
            // target against the pass's lines); one it cannot carry converts the user's bracket under today's ceiling.
            estUsed = true;
            convReadEst = true;
            const amount = resolveConvTarget(convTarget, {
              lines: typeof convTarget === 'object' ? convLinesAt(preConvMagi, preMagiA, preMagiB, Infinity) : NO_THRESHOLDS,
              preMagi: preConvMagi,
              preMagiA,
              preMagiB,
              shareA: profile.ownerShareA,
              convertible: convertibleT,
              bracketTop: (b) => solveRothConversionTop(ctx, profile, convertibleT, year, b, estTrad, estGain),
            });
            if (amount < 0) {
              // Batch 5 follow-ups S1 (spec 4.1): the fallback fill counts the pass's draw too (estUsed is already set above).
              conversionAmount = solveRothConversion(ctx, profile, Math.min(convertibleT, magiSafeRoom), year, age, estTrad, estGain);
              convFell = true;
              ceilRead = true; // Task 2f, rule 0: the fallback solves under the ceiling
            } else conversionAmount = amount;
          } else {
            // (an amount-map year's cap is the gross balance: its map value is the gross, PR 2 Task 5b)
            const mapYear = amountByAge && amountByAge.has(age),
              conversionCap = Math.min(mapYear ? convertible : convertibleT, mapYear ? Infinity : magiSafeRoom);
            // Batch 5 follow-ups S1 (spec 4.1): the fill sits on the pass's draw estimate, so the year iterates whenever the fill
            // runs (a non-zero bracket, something to convert), whatever estTrad is: the first retired year starts at estTrad 0.
            // A test-only amount-map year (the yardstick's rothAmountByAge) ignores the draw, so it neither iterates for it nor reads it.
            // (ceilRead, set before the ceiling call: convertible > 0, a non-zero bracket and no amount-map age.)
            if (ceilRead) {
              estUsed = true;
              convReadEst = true;
            }
            conversionAmount = solveRothConversion(ctx, profile, conversionCap, year, age, estTrad, estGain);
            // PR 2 (Task 5b): an amount-map year in a basis year takes its gross directly and taxes its taxable part
            if (mapYear && basisOn) {
              convGross = conversionAmount;
              conversionAmount = conversionTaxable(iraRatio, convDollars, seppActive, convGross);
            }
          }
          // Task 2f, rule 1: a pass whose conversion read the ceiling holds the lowest line it computed (a down-move is always taken;
          // a NaN line, none applied, compares false).
          if (ceilRead && !holdOff) {
            if (ceilLine < irmaaHold) irmaaHold = ceilLine;
            if (ceilLineA < irmaaHoldA) irmaaHoldA = ceilLineA;
            if (ceilLineB < irmaaHoldB) irmaaHoldB = ceilLineB;
          }
          convertibleTr = convertibleT;
          if (phased && yearPlan.kind === 'fill' && conversionAmount > naturalRec.conversion) {
            conversionAmount = naturalRec.conversion;
            natCapped = true;
          }
          // PR 2 (Task 5b): the gross the taxable conversion moves (an all-basis IRA segment converts whole, even at a taxable 0);
          // an uncapped amount-map year already holds its map gross
          if (!basisOn) convGross = conversionAmount;
          else if (!(amountByAge && amountByAge.has(age)) || natCapped) convGross = conversionGross(iraRatio, convDollars, seppActive, conversionAmount);
          // S4 Task 10 (rulings 1, 2): the limit that held the conversion below the bracket fill F (not an amount-map age). One fill
          // call at most, only in a gated pass: a sized year that carried its target, a phased fill year the natural cap lowered, or
          // a year whose conversion is within $1 of its ceiling room below the balance. "Is F at least x?" is the fill capped at x
          // returning x, x = min(convertible, conversion + 1): at conversion + 1 the first matching premise of (b)-(d) names the
          // limit; at the balance (the conversion within $1 of it) the balance held (e). A plain year whose cap is the balance and
          // whose fill returned it is (e) with no call.
          if (!(amountByAge && amountByAge.has(age))) {
            const sized = convTarget !== null && !convFell,
              roomHeld = magiSafeRoom < convertibleT && Math.abs(conversionAmount - Math.min(convertibleT, magiSafeRoom)) <= 1;
            if (sized || natCapped || roomHeld) {
              const x = Math.min(convertibleT, conversionAmount + 1);
              if (x > 0) {
                hookStats.heldFills++;
                if (solveRothConversionTop(ctx, profile, x, year, convBracketFor(ctx, age), estTrad, estGain) === x) {
                  if (x === conversionAmount + 1) heldKind = sized ? 'sized' : natCapped ? 'plan' : ceilKind;
                  else if (convertibleT >= 1) heldKind = 'balance';
                }
              }
            } else if (conversionAmount === convertibleT && convertibleT >= 1) heldKind = 'balance';
            // R2-2 'full': under $1 and nothing held it (so F < conversion + 1 < $2: in a gated pass the capped fill fell short of x,
            // in a plain pass the conversion is the fill itself), something to convert, not a sized year that carried its target (its
            // convChoice says why; a convFell year is the plain fill and can be 'full'), and not a pinned 0% bracket (no fill at all).
            // PR 2 (Task 6): never on a year that moved $1 or more of gross (an all-basis segment converts at a taxable 0).
            if (conversionAmount < 1 && convGross < 1 && heldKind === '' && convertibleT >= 1 && !(convTarget !== null && !convFell) && convBracketFor(ctx, age) !== 0)
              zeroKind = 'full';
          }
          // S4 Task 10 (ruling 4): a conversion of at least $1 in a year whose pre-conversion MAGI is over an ACA 400% line the
          // ceiling computed (NaN: none, enhanced ACA included, compares false)
          if (conversionAmount >= 1)
            overAca = twoReturns
              ? (preMagiA > ceilAcaLineA && profile.ownerShareA > 0) || (preMagiB > ceilAcaLineB && 1 - profile.ownerShareA > 0)
              : preConvMagi > ceilAcaLine;
          // The state taxes read the conversion apart from the draws (RI and PA, see taxFor).
          profile.conv = conversionAmount;
          if (convGross > 0 && stateReadsK401(ctx, year)) {
            // Where the conversion comes from (IRAs first) and the 401(k) share of the draws after it, for the states that
            // read them: this pass's ledger steps below (growth, the 72(t) payments, the RMDs, applyRothConversion) replayed
            // on a copy of the shares, with the gross conversion. Keep the replay in step with those lines.
            const tGrown = bal.traditional * (1 + stockReturn),
              bGrown = bal.bondTraditional * (1 + bondReturn),
              seppPaid0 = seppSlots[0] + seppSlots[1] + seppSlots[2] + seppSlots[3],
              rmdFromTrad = Math.min(tGrown, rmd),
              cp = accountsConvertPreview(
                accts.trad,
                tGrown + bGrown,
                seppSlots,
                rmd > seppPaid0 && !singlePerson && !isSurvivorPeriod,
                rmdA - sepp72A,
                rmdB - sepp72B,
                Math.max(0, tGrown - rmdFromTrad) + Math.max(0, bGrown - (rmd - rmdFromTrad)),
                convGross,
                seppActive,
              ),
              tk = cp.taken,
              all = tk[0] + tk[1] + tk[2] + tk[3];
            // One 401(k) share for the whole conversion (each partner's part of it follows ownerShareA, as the draw does), so the
            // household's converted 401(k) dollars are the ledger's.
            profile.convK401FracA = all > 0 ? (tk[1] + tk[3]) / all : 0;
            profile.convK401FracB = singlePerson || isSurvivorPeriod ? 0 : profile.convK401FracA;
            k401Fractions(ctx, cp.shares, year, singlePerson, isSurvivorPeriod, deceasedIsA, workingA, workingB, cp.drawFrac);
            profile.k401DrawFracA = cp.drawFrac[0];
            profile.k401DrawFracB = cp.drawFrac[1];
          }
        } else if (convertsThisYear && convertibleT >= 1 && !(ctx.overrides.rothAmountByAge && ctx.overrides.rothAmountByAge.has(age))) {
          // S4 Task 10 (ruling 1 (a)): a phased stay-under year converts nothing by the plan; the plan held it when the bracket fill
          // F is at least $1 (one fill call, capped at $1; the fill's inputs are still the pass's own here).
          hookStats.heldFills++;
          const bracketNow = convBracketFor(ctx, age);
          if (solveRothConversionTop(ctx, profile, 1, year, bracketNow, estTrad, estGain) === 1) heldKind = 'stayUnder';
          else if (bracketNow !== 0) zeroKind = 'full'; // R2-2: the same call, exact at x = 1: no room left in the bracket
        }
        // R2-2 'empty' / 'locked': a window year (not an amount-map age) under $1 that nothing held and that had nothing to convert;
        // 'locked' when the 72(t) lock took a balance beyond the RMD of $1 or more (the owner, 2026-11-03: "Name the 72(t)")
        // PR 2 (Task 6): and no gross moved (an all-basis conversion is taxable 0 with a gross of $1 or more)
        if (
          convertsThisYear && conversionAmount < 1 && convGross < 1 && heldKind === '' && zeroKind === '' && convertibleT < 1 &&
          !(ctx.overrides.rothAmountByAge && ctx.overrides.rothAmountByAge.has(age))
        )
          zeroKind = seppLocked >= 1 && traditionalBeforeRmd - rmd >= 1 ? 'locked' : 'empty';
        magiProxy = magiBase + conversionAmount + estTrad + estGain;
        // Provisional (this pass's estimate); overwritten with the realized MAGI at
        // the end of the year. Only the plan's first-year IRMAA stand-in reads it: in a held phase
        // the settlement has rewritten it with the settled MAGI before the plan screens its
        // candidates, so a settled year is screened on its return (decision 4).
        irmaaMagiHistory[year] = irmaaMagiOf(magiProxy, irmaaSsH, filing);
        twoReturnHistory[year] = twoReturns;
        magiA = 0;
        magiB = 0;
        if (twoReturns) {
          [magiA, magiB] = returnMagis(profile, conversionAmount + estTrad, estGain, estInhA, estInhB);
          magiHistoryA[year] = magiA;
          magiHistoryB[year] = magiB;
          irmaaMagiHistoryA[year] = irmaaMagiOf(magiA, profile.ssA || 0, irmaaStA);
          irmaaMagiHistoryB[year] = irmaaMagiOf(magiB, profile.ssB || 0, 'single');
        }
        // Display-only running total: like totalTax below, this starts as the
        // pre-withdrawal MAGI proxy and is corrected after the withdrawal
        // waterfall runs to also include realized traditional withdrawals and
        // taxable-brokerage gains, so it does not understate income in years
        // funded mostly by withdrawals.
        let totalIncome = otherA + otherB + ss + inv.ordinary + inv.qualified + conversionAmount;
        if (lumpYear) totalIncome += lumpGainA + lumpGainB; // E1d: the year's lump gains (appended)
        if (iraPass) totalIncome += iraAdd; // the IRA dollars added back to income: the nondeductible contributions and the backdoor's taxable part (appended)
        const baseSpendFull =
          baseSpendingNominal(ctx, age, year, factor, incomeFactor) *
          guardrailSpendingMultiplier(ctx, guardrails, working) *
          (isSurvivorPeriod ? pct(inputs.survivorSpendingPct) : 1);
        const baseSpend = stub ? baseSpendFull * share : baseSpendFull; // Months PR 1: the stub's share
        if (lumpYear) guardrails.prevPortfolio = null; // E1d decision 11: the year after a lump year holds
        // acaEligibleA/B (computed above, before the Roth-conversion guard) say
        // which partners are on the individual market this year.
        hcArgs.magiProxy = magiProxy;
        hcArgs.magiA = magiA;
        hcArgs.magiB = magiB;
        const hcOut = healthcareCost(ctx, hcArgs);
        let healthcare = hcOut.healthcare;
        const ltc = hcOut.ltc,
          usesMagiEstimate = hcOut.usesMagiEstimate;
        let medicarePaid = hcOut.medicare; // the Medicare and IRMAA in `healthcare` (reset with it after a forced pass)
        if (usesMagiEstimate) estUsed = true;
        // E3 (spec 5.5, 5.6): the year's appeal result for the row (reset after a forced pass, below; never read from lastCost,
        // which the plan's probes and the 162(l) search overwrite) and the in-year flags for the plan's lines (independent of
        // the pass's MAGI).
        let appealYrA = hcOut.appealA,
          appealYrB = hcOut.appealB;
        const inYrA = hcOut.inYearA,
          inYrB = hcOut.inYearB;
        // E1c: the 162(l) deduction this pass's premiums allow (taxFor reads it); its MAGI is checked at the convergence test.
        // Once the year has switched to a held deduction (seHeld, below the convergence test: the consistent one, else Rev. Proc. 2014-41's alternative calculation) the
        // deduction is held at the estimate it computed, so the realized pair is the held pair and only the draws iterate.
        let seRealA = 0,
          seRealB = 0;
        if (seHeld) {
          seRealA = estSeA;
          seRealB = estSeB;
        } else if (profile.seAllowA || profile.seAllowB) {
          seHealthDeduction(healthcare, hcOut.premA, hcOut.premB, twoReturns, profile, SE_HEALTH);
          seRealA = SE_HEALTH[0];
          seRealB = SE_HEALTH[1];
        }
        profile.seHealthA = seRealA;
        profile.seHealthB = seRealB;
        // The pass's MAGI used estSeA/estSeB: the convergence test must check them.
        if (seLive && (estSeA !== 0 || estSeB !== 0 || seRealA !== 0 || seRealB !== 0)) estUsed = true;
        // The year's medical expenses for the itemized deduction (O2): premiums, Medicare and the care itself, less the
        // premiums deducted under 162(l). Set every pass: it follows the premium, which follows this pass's MAGI estimate.
        profile.medicalExpense = seLive ? healthcare + ltc - (seRealA + seRealB) : healthcare + ltc;
        if (medAdj !== 0) profile.medicalExpense += medAdj;
        const ficaTax = payrollTax(ctx, { wageA, wageB, healthPremiumA: pretaxA, healthPremiumB: pretaxB, filing, year, streamWagesA: ssWagesA, streamWagesB: ssWagesB, streamPremiumA: retPremiumA, streamPremiumB: retPremiumB, seTaxA, seTaxB, seNeA, seNeB });
        const tax = taxFor(ctx, profile, 0, conversionAmount) + ficaTax;
        // E1e decisions 15, 16 (spec 6.7): the need as if the inheritance were not there: the scheduled draw net of its own tax and of
        // the premium credit it costs this year. One taxFor and one healthcareCost per pass, only in a draw year.
        if (inhDraw > 0 && !testCtl.inhNoNeedAdj) {
          hookStats.inhNoDrawCalls++;
          const oA = profile.otherA, oB = profile.otherB, iA = profile.inheritedA, iB = profile.inheritedB,
            on = profile.inhOn, eA = profile.inhExclA, eB = profile.inhExclB, med = profile.medicalExpense;
          // the premium at the pass's MAGI less the draw (each return less its own share in a two-return year)
          hcArgs.magiProxy = magiProxy - inhDraw;
          if (twoReturns) { hcArgs.magiA = magiA - iA; hcArgs.magiB = magiB - iB; }
          const hcNoDraw = healthcareCost(ctx, hcArgs).healthcare;
          hcArgs.magiProxy = magiProxy; hcArgs.magiA = magiA; hcArgs.magiB = magiB;
          profile.otherA = oA - iA; profile.otherB = oB - iB;
          profile.inheritedA = 0; profile.inheritedB = 0; profile.inhOn = false; profile.inhExclA = 0; profile.inhExclB = 0;
          profile.medicalExpense = seLive ? hcNoDraw + ltc - (seRealA + seRealB) : hcNoDraw + ltc;
          if (medAdj !== 0) profile.medicalExpense += medAdj;
          const taxNoDraw = taxFor(ctx, profile, 0, conversionAmount) + ficaTax;
          // restore from the saved doubles, never by adding the draw back ((x - d) + d !== x)
          profile.otherA = oA; profile.otherB = oB; profile.inheritedA = iA; profile.inheritedB = iB; profile.inhOn = on;
          profile.inhExclA = eA; profile.inhExclB = eB; profile.medicalExpense = med;
          inhNeedAdj = inhDraw - (tax - taxNoDraw) - (healthcare - hcNoDraw);
        }
        // `tax` above only covers wages/SS/pension/RMD/conversion income and
        // is what the cash-flow waterfall below uses to size withdrawals.
        // Once traditional withdrawals and further taxable-brokerage gains
        // are known (after the withdrawal waterfall runs), `totalTax` is
        // corrected to include the tax those withdrawals themselves
        // generate; it's `tax` unchanged in a no-withdrawal (contributing)
        // year.
        let totalTax = tax;
        let expenses = baseSpend + healthcare + ltc + housing + loanPayment + extraExpense + lumpExpense;
        if (care > 0) expenses += care;
        // Months PR 1 ("Decisions"): the reserves are sized on a whole year's spending (a stub year's whole-year values).
        let expensesFull = stub ? baseSpendFull + hcOut.healthcareFull + hcOut.ltcFull + housingFull + loanPaymentFull + extraExpenseFull + lumpExpense : expenses;
        if (stub && careFull > 0) expensesFull += careFull;
        // What the HSA pays needs no reserve.
        if (hsaPaidFull > 0) expensesFull -= hsaPaidFull;
        // The glide's share of the reserve this year (1 up to G0; 0 from G0 + glideYears on). A const per year: no snapshot entry.
        const glideF = glideYears > 0 && year > glideStart ? Math.max(0, 1 - (year - glideStart) / glideYears) : 1;
        // Step 5: under net sizing with a benefit or a death in the window, the window's sum of net draws (netReserveTarget); else
        // today's gross expression (bit-identical). The glide multiplies either, (S × N) × glideF as before. reserveCutD: the
        // survivor's cut of this year's base spending (baseSpendFull before a death is the uncut, guardrail-adjusted whole-year
        // base), subtracted in the window's years from the death on (reserveF's mask; 0 in the survivor period itself).
        const reserveCutD = windowG ? baseSpendFull * (1 - survivorCut) : 0;
        const bondBase = mode.bucketStrategy ? (windowG ? netReserveTarget(reserveG, reserveF, expensesFull - lumpExpense, reserveCutD, bondYears) : (expensesFull - lumpExpense) * bondYears) : 0;
        let bondTarget = mode.bucketStrategy ? (glideYears > 0 ? bondBase * glideF : bondBase) : null;
        // The standard mode's maintained reserve (Batch 5 step 5b): after the ladder build, the same target, held by a trim
        // before the withdrawal, a refill after it (withdrawal years) and the surplus (surplus years). Null: no reserve to hold.
        // The year's spending it is sized on leaves out the one-off outlays: the lump expenses, as the bucket mode does, and the
        // purchase cash of a future home in its buy year (in `housing`), or the buy year's target and refill would be years of
        // the house price.
        const reserveSpend = expensesFull - lumpExpense - (futureBuy !== null && year === futureBuy.buyYear ? futureBuy.purchaseCash : 0);
        const stdBase = !mode.bucketStrategy && bondYears > 0 && year >= maintainFrom ? (windowG ? netReserveTarget(reserveG, reserveF, reserveSpend, reserveCutD, bondYears) : reserveSpend * bondYears) : 0;
        let stdBondTarget = !mode.bucketStrategy && bondYears > 0 && year >= maintainFrom ? (glideYears > 0 ? stdBase * glideF : stdBase) : null;
        // Step 5: the cap, from the first maintained year: the target is at most capF of the investable portfolio at the year's start
        // (the balances here are the year's opening ones: the passes rewind bal). Per-pass lets, recomputed every pass (no snapshot).
        // The bridge's bonds are in the portfolio (bondTaxable), not in the reserve the capped target is compared with (the refill and
        // the trim count bondTaxable - bridgeHeld), so the bridge is never trimmed by the cap. The build (the ladder target) is uncapped.
        if (capF > 0 && year >= maintainFrom) {
          const capNow = capF * (bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + (inh === null ? 0 : bal.inheritedTrad + bal.inheritedRoth));
          let capped = false;
          if (bondTarget !== null && bondTarget > capNow) { bondTarget = capNow; capped = true; }
          if (stdBondTarget !== null && stdBondTarget > capNow) { stdBondTarget = capNow; capped = true; }
          if (capped && year === capFirstYear) reserveCappedAt = capNow;
        }
        // Cash flow after spending, tax and contributions. The two modes sum the same terms in a
        // different order. The results differ only by rounding, but the withdrawal bisection can
        // amplify that into visibly different numbers, so each keeps its own order until the
        // numerics are unified deliberately.
        let flow = mode.bucketStrategy
          ? wages + ssCash + pensionCash + rmd - expenses - tax - traditionalContrib - rothContrib
          : wages +
            ssCash +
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
            rothContrib;
        // Medical care (in `expenses`, so in the bucket mode's sum already) and what the HSA paid of the year's health costs.
        if (care > 0 && !mode.bucketStrategy) flow -= care;
        if (hsaPaid > 0) flow += hsaPaid;
        // E1e: the scheduled inherited traditional draw is cash (appended after both strategies' sums: a legacy year is unchanged).
        if (inhDraw > 0) flow += inhDraw;
        // Months PR 1 (Task 4): the tax withheld before the start is already paid; the year's own money, so in flowOwn too.
        if (preTax > 0) flow += preTax;
        // B5 (spec 6.5): the records read the flow before the carry (its own double, never derived by subtracting); the cash
        // mechanics (the branch, wd.need, the forced gate, the plan's gate and reach, the statistic) read the flow with it.
        // The carry is cash, not income: it never enters the MAGI.
        const flowOwn = flow;
        if (seCarryIn !== 0) flow += seCarryIn;
        // PR 6: the cash a loan starting this year brings in is cash too, like the carry (no MAGI, not a yearly draw for the
        // records): it pays for what it was borrowed for (a one-time expense) before anything is drawn.
        if (loanCash > 0) flow += loanCash;
        // The cash-flow chart's values of this pass (display only; set below, read by the row): the surplus's cash top-up, its
        // reinvested part and the bond-reserve part of that, the forced pass's cash credit, and the ladder sale's tax.
        let cfCashTopUp = 0, cfReinvested = 0, cfToBonds = 0, cfForcedCash = 0, cfLadderTax = 0, cfToTaxable = 0;
        growBalances(ctx, bal, { stockReturn, bondReturn, hysa: hysaY, homeGrowth: homeGrowthYear, inv });
        if (stub) {
          bal.taxableBasis = basisAfterPartYear(bal.taxable, bal.taxableBasis, stockReturn0, pct(inputs.dividendYield));
          bal.bondTaxableBasis = basisAfterPartYear(bal.bondTaxable, bal.bondTaxableBasis, bondReturn0, bondYield);
        }
        if (inh !== null) inheritedApply(inh, bal, stockReturn, factor, year);
        // The HSA's year end (its return, contributions, payment and their timing: hsaYear); in the pass, so a rewound pass sets it again.
        if (hsaOn) { bal.hsaA = hsaEndA; bal.hsaB = hsaEndB; }
        // A 72(t) payment comes out of its own account; each partner's RMD out of their own accounts
        // pro rata (a single person or the survivor owns everything, so that draw is pro rata and no
        // share moves).
        // (Three replays of these ledger steps must stay in step with them: accountsConvertPreview above, up to applyRothConversion;
        // the IRA basis RMD split before buildTaxProfile (rmdTaxA/B), up to the RMD; and the IRA basis conversion dollars before
        // buildTaxProfile (convDollars, accountsConvertPreview with a conversion of 0), up to applyRothConversion.)
        const seppPaid = seppSlots[0] + seppSlots[1] + seppSlots[2] + seppSlots[3];
        if (seppPaid > 0) accountsDrawSlots(accts.trad, bal.traditional + bal.bondTraditional, seppSlots);
        if (rmd > seppPaid && !singlePerson && !isSurvivorPeriod)
          accountsDraw(accts.trad, bal.traditional + bal.bondTraditional - seppPaid, [rmdA - sepp72A, rmdB - sepp72B]);
        const rmdFromStock = withdrawRequiredDistributions(bal, rmd); // withdrawal timing prices its spent part (pass body: no snapshot)
        // PR 2 (Task 5b): the gross moves; in a basis year each Roth IRA's ledger gets the taxable and the tax-free part
        applyRothConversion(bal, rothAccts, accts, convGross, year, seppActive, basisOn ? iraRatio : null);
        // PR 2: the basis this pass recovered (the row's iraBasisRecovered), set by the year end
        let iraRecovered = 0;
        bal.cash += oneTimeAmount;
        if (inhRothPayout > 0) bal.cash += inhRothPayout; // E1e: the inherited Roth payout is a transfer (no tax, no MAGI)
        const reserveTarget = inputs.cashReserve * factor;
        sweepExcessCash(bal, reserveTarget);
        // Ramp linearly over whatever time is actually available before
        // retirement, so the full target is always reached by rotationEndYear
        // (retirement itself) regardless of how large bondYears is set.
        // A held reserve has no build window (a held reserve below the ramp in a down path is not rebuilt by a taxed sale).
        // A bridge that is over this year is not bought any more (a build plan that reaches 59 and a half inside its window).
        // Step 4: a retire-now build plan (placedNow) bought its reserve on day one: no window, as held.
        // Step 4 (H14-H17): the year's window (buyWindow is `ladder` at the defaults; under 'now' lastBuy takes the top-up, and the
        // years between the buy window and lastBuy fall outside buyWindow: rotateIntoBondLadder buys nothing and zeroes saleTax).
        const buyStep = buyTopUp !== null && year === lastBuy ? buyTopUp : buyWindow;
        const ladderGain = placedNow ? 0 : rotateIntoBondLadder(ctx, bal, bridgeOver ? { year, ...buyStep, bridgeTarget: 0 } : { year, ...buyStep }, profile, conversionAmount, tradShare);
        cfLadderTax = placedNow ? 0 : LADDER_OUT.saleTax;
        // The fill is recorded in the ramp's last year, lastBuy (rotationEndYear's floor: a fractional retirement age's 4.5 is no year).
        if (!placedNow && bondYears > 0 && year === lastBuy) bondSplitHeld = heldSplitPct(bal);
        if (!placedNow && ladder.bridgeTarget > 0 && year === lastBuy && !bridgeOver) {
          bridgeFilled = Math.round(bridgeHeld(bal));
          bridgeShortfall = Math.round(Math.max(0, ladder.bridgeTarget - bridgeHeld(bal)));
        }
        // The first year every living partner is 59 and a half: the bridge's bonds move to the brokerage account (a relabel, no tax,
        // endBridge). A build plan that gets there inside its ramp reports what the counter holds (possibly 0) and how far that is under
        // the share the ramp had reached by last year's end (a well-funded bridge: none; a never-filled one: the gap).
        if (bridgeOver) {
          // Step 4: against the buy window (the defaults: the ladder's); under 'now' the share of the window's bridge target
          // the buy window had reached, gap years included (min(1, year / buyLen)).
          if (!placedNow && ladder.bridgeTarget > 0 && year <= ladder.rotationEndYear && year >= buyWindow.rotationStartYear && !(year > 0 && bridgeOverAt(ctx.inputs, { year: year - 1, singlePerson, deceasedIsA, deceasedIsB, deathYear }))) {
            const prevProgress = buyNow ? Math.min(1, year / buyLen) : (year - buyWindow.rotationStartYear) / (buyWindow.rotationEndYear - buyWindow.rotationStartYear + 1);
            bridgeFilled = Math.round(bridgeHeld(bal));
            bridgeShortfall = Math.round(Math.max(0, buyWindow.bridgeTarget * prevProgress - bridgeHeld(bal)));
          }
          endBridge(bal);
        }
        if (stdBondTarget !== null) trimBondReserve(bal, stdBondTarget);
        // The bucket strategy trims in an up year, the mirror of its up-year refill (Batch 5 step 5b): a conversion or meltdown
        // of reserve money keeps it in bonds, so without the trim the reserve would grow past its target for good.
        // Step 2: while gliding the bucket mode trims in a down year too (the glide is a schedule, spec G3).
        else if (mode.bucketStrategy && (!bucketDown || glideYears > 0) && bondYears > 0 && year >= maintainFrom) trimBondReserve(bal, bondTarget);
        const gpBase = bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash;
        // E1e: the portfolio the rate is measured on includes the open inherited accounts and the year's draw (the portfolio before it).
        const guardrailPortfolioNow = inh === null ? gpBase : gpBase + bal.inheritedTrad + bal.inheritedRoth + inhDraw;
        const wd = newWithdrawal(ctx, { bal, rothAccts, accts, seppActive, profile, conversionAmount, rmd, inh, inhRule: inh === null ? null : stateRuleForYear(ctx, year), iraRatio: basisOn ? iraRatio : null });
        if (homeRun !== null) wd.homeHold = homeRun.expense;
        // The phase's draw order (the order phase, a trial or replay from it: 'traditional'; otherwise null).
        wd.taxAwareOrder = yearOrder;
        // Gain realized by selling taxable stock for the pre-retirement ladder (a last resort).
        wd.taxableGainGross = ladderGain;
        // The bucket strategy only steers new surplus into the bond reserve in an up year; the standard mode does in every
        // year it holds the reserve.
        // nowGap: a year in which the bucket mode buys no retirement bonds, neither from a surplus nor by the withdrawal-year refill
        // (its target 0 moves nothing). It is every year before retiredFrom, the first year by which every partner has reached their
        // retirement age (a partly worked last year counts as working; the age of a partner who dies before it is lowered to the
        // death above, so the years after it wait for the survivor only); under 'now' (Step 4, H17) every year before the first
        // maintained year. Only the build window buys before retirement. Test-only ctx.test.workingYearBonds: the rule before, the
        // 'now' part alone.
        const nowGap = (buyNow && year < maintainFrom) || (year < retiredFrom && ctx.test.workingYearBonds !== true);
        const surplusBondTarget = mode.bucketStrategy ? (!bucketDown && !nowGap ? bondTarget : null) : stdBondTarget;
        if (flow >= 0) {
          if (basisOn || iraAdd > 0 || (bdOn && bdA + bdB > 0))
            iraRecovered = iraBasisYearEnd(iraBasis, basisOn ? iraRatio : null, iraDollars, accts.trad, bal.traditional + bal.bondTraditional, bdOnA ? bdA : iraNdA, bdOnB ? bdB : iraNdB);
          accountsContribute(accts.trad, bal.traditional + bal.bondTraditional, acctContrib.trad);
          accountsContribute(accts.roth, bal.roth + bal.bondRoth, acctContrib.roth);
          rothAccountsContribute(rothAccts, acctContrib.roth);
          routeSurplus(bal, {
            flow,
            reserveTarget,
            bondTarget: surplusBondTarget,
            // The bridge is topped up by a surplus from the retirement years on, while it is open (null: no top-up).
            bridgeTarget: !bridgeOver && year >= maintainFrom && bridgeYears > 0 ? reserveSpend * bridgeYears : null,
            traditionalContrib,
            employerMatch,
            rothContrib,
          });
          cfCashTopUp = SURPLUS_OUT.cashTopUp;
          cfToBonds = SURPLUS_OUT.toBonds;
          cfReinvested = SURPLUS_OUT.toBonds + SURPLUS_OUT.toTaxable;
          cfToTaxable = SURPLUS_OUT.toTaxable;
          // PR 3: the backdoor moves after the contributions land and before the reserve refill, which can empty bal.traditional
          if (bdOn && bdA + bdB > 0) iraRecovered += backdoorMove(accts, bal, rothAccts, iraBasis, bdA, bdB, bdTaxA, bdTaxB, year);
          // A surplus year that holds the reserve refills it too, after the spare cash (Batch 5 step 5b fix): stocks move to
          // bonds inside traditional, then Roth, never a taxable sale (no gain, no MAGI). So an RMD drawn from the reserve, or a
          // bond loss, no longer leaves it decaying below target. A year routeSurplus already filled moves nothing.
          if (stdBondTarget !== null) refillBondReserve(wd, stdBondTarget, { maxMove: reserveSpend, taxable: false, tradShare });
          if (ladderGain > 0) {
            totalTax = ficaTax + taxFor(ctx, profile, ladderGain, conversionAmount);
            totalIncome += ladderGain;
          }
          // The year's record, from the flow before the carry (recordOwnNeed).
          const recorded = recordOwnNeed(ctx, guardrails, flowOwn, lumpYear || stub, lumpExpense, inhNeedAdj, guardrailPortfolioNow, working);
          if (recorded >= 0 && !working && year === firstYear) firstWithdrawal = recorded;
        } else {
          wd.need = -flow;
          // The year's record, from the flow before the carry (recordOwnNeed).
          const recorded = recordOwnNeed(ctx, guardrails, flowOwn, lumpYear || stub, lumpExpense, inhNeedAdj, guardrailPortfolioNow, working);
          if (recorded >= 0 && !working && year === firstYear) firstWithdrawal = recorded;
          // Discretionary traditional / bondTraditional withdrawals (RMDs and 72(t) SEPP payments
          // are mandatory, handled above, and never penalized) owe the 10% early-withdrawal
          // penalty from an account unless its owner is 59.5+ or the account is a 401(k) covered
          // by Rule of 55; see accountStatuses.
          const statusCtx = { age, ageB, isSurvivorPeriod, deceasedIsA, workingA, workingB, retireAgeA, retireAgeB };
          wd.status = accountStatuses(ctx.inputs, statusCtx);
          wd.penaltyAware = hasPenalizedMoney(wd);
          if (splitLever || planSplits !== null) {
            // 4d (D5): both partners hold penalty-free traditional money at the withdrawal's start, in a two-return year that
            // converts nothing. Evaluated (freeOf allocates) only on a pass whose end canSplit can read: the natural phase's
            // and an order phase's passes at an age the lever or a split intent covers, never a split phase's, a trial's or a
            // replay's. A split pass (D1) draws yearSplit's accounts first and starts its draws at the pro-rata share: the draw
            // moves the share to the realized one.
            if (yearSplit === null) {
              if (trialIdx < 0 && !replaying && (splitLever || planSplits[age] != null)) {
                hookStats.splitCheckCalls++;
                wd.splittable = twoReturns && conversionAmount === 0 && freeOf(wd, 0) > 0 && freeOf(wd, 1) > 0;
              }
            } else {
              wd.splitFirst = yearSplit;
              profile.ownerShareA = ownerShareA0;
            }
          }
          // Months PR 1: the bucket refill's cap is the whole year's spending, as standard mode's maxMove (reserveSpend).
          // Step 4 (H11): a retire-now build plan's top-up never sells brokerage stock, for the plan's life (refillTaxable false: the
          // swap inside traditional and Roth only).
          const wopts = mode.bucketStrategy
            ? { yearReturn: stockReturn, down: bucketDown, bondTarget: nowGap ? 0 : bondTarget, refillCap: expensesFull - lumpExpense, age, tradShare, refillTaxable: !retireNowBuy }
            : { age, yearReturn: stockReturn };
          const runWithdraw = (w) => {
            if (mode.bucketStrategy) {
              // Test-only: the penalty-aware bucket draws (bond-held-now.test.js, H11 on that path).
              if (w.penaltyAware) hookStats.bucketPenaltyAwareCalls++;
              (w.penaltyAware ? withdrawBucketPenaltyAware : withdrawBucket)(w, wopts);
            }
            else {
              withdrawStandard(w, wopts);
              // The bucket mode's refill (its own call, inside withdrawBucket), so before the plan's fill step.
              if (stdBondTarget !== null) refillBondReserve(w, stdBondTarget, { maxMove: reserveSpend, taxable: !retireNowBuy, tradShare });
            }
          };
          // The phased year holds its plan (set at the end of a phase, below) on every pass: the cap at the line, or the fill
          // to the floor. With no plan ('off', the natural phase) the draw runs as it is.
          if (yearPlan.kind === 'under') wd.magiCap = { limit: yearPlan.magi - magiBase, off: false };
          runWithdraw(wd);
          if (yearPlan.kind === 'fill') {
            // (E1e: read through wd.: the realized pair is destructured below)
            const m = inh === null ? magiBase + wd.traditionalGross + wd.taxableGainGross : magiBase - estInhA - estInhB + wd.inheritedGrossA + wd.inheritedGrossB + wd.traditionalGross + wd.taxableGainGross;
            if (m < yearPlan.magi) fillTraditional(wd, yearPlan.magi - m);
          }
          if (wd.need > 1 && !depletedAge) depletedAge = age;
          if (wd.homeDrawn > 1 && homeDrawAge === null) homeDrawAge = age;
          totalTax = ficaTax + taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross) + wd.earlyPenalty;
          totalIncome =
            otherA + otherB + ss + inv.ordinary + inv.qualified + wd.traditionalGross + wd.taxableGainGross;
          if (lumpYear) totalIncome += lumpGainA + lumpGainB; // E1d: the year's lump gains (appended)
          if (inh !== null) totalIncome += wd.inheritedGrossA + wd.inheritedGrossB; // E1e: the last-resort draws (appended)
          if (iraPass) totalIncome += iraAdd; // the IRA dollars added back to income: the nondeductible contributions and the backdoor's taxable part (appended)
          if (basisOn || iraAdd > 0 || (bdOn && bdA + bdB > 0))
            iraRecovered = iraBasisYearEnd(iraBasis, basisOn ? iraRatio : null, iraDollars, accts.trad, bal.traditional + bal.bondTraditional, bdOnA ? bdA : iraNdA, bdOnB ? bdB : iraNdB);
          accountsContribute(accts.trad, bal.traditional + bal.bondTraditional, acctContrib.trad);
          accountsContribute(accts.roth, bal.roth + bal.bondRoth, acctContrib.roth);
          bal.traditional += traditionalContrib + employerMatch;
          bal.roth += rothContrib;
          // PR 3: a deficit year with a contribution still backs door
          if (bdOn && bdA + bdB > 0) iraRecovered += backdoorMove(accts, bal, rothAccts, iraBasis, bdA, bdB, bdTaxA, bdTaxB, year);
          rothAccountsContribute(rothAccts, acctContrib.roth);
        }
        // Realized totals for the MAGI convergence check, the next year's seed, and the row.
        const { traditionalGross, taxableGainGross, rothWithdrawn, earlyPenalty } = wd;
        const resolvedMixCandidate = wd.mixCandidate;
        // E1e: the realized last-resort draws of the pass (0 when nothing was drawn).
        const inhRealA = wd.inheritedGrossA, inhRealB = wd.inheritedGrossB;
        if (inh !== null && (estInhA !== 0 || estInhB !== 0 || inhRealA !== 0 || inhRealB !== 0)) estUsed = true;
        const realizedTrad = traditionalGross - conversionAmount;
        let drift = inh === null
          ? Math.abs(realizedTrad - estTrad) + Math.abs(taxableGainGross - estGain)
          : Math.abs(realizedTrad - estTrad) + Math.abs(taxableGainGross - estGain) + Math.abs(inhRealA - estInhA) + Math.abs(inhRealB - estInhB);
        // 4d (D2): a split pass also checks Partner A's traditional dollars against its estimate (the realized share is
        // profile.ownerShareA after the draw)
        if (yearSplit !== null) drift += Math.abs(realizedTrad * profile.ownerShareA - estTrad * estShareA);
        const unconverged = estUsed && (seLive ? drift + Math.abs(seRealA - estSeA) + Math.abs(seRealB - estSeB) : drift) > MAGI_ITER_TOL;
        // Task 2f: the pass's realized MAGI before the 162(l) settlement (the same terms as realizedMagi below, which a held
        // phase's settlement rewrites): a pass converting nothing realizes the year's no-conversion MAGI (the probe release, below).
        // Computed only where it is read: the passLog, the release and the replay check.
        let realizedPre = NaN;
        if (usesMagiEstimate || testCtl.replayCheck || (ceilRead && conversionAmount === 0)) {
          realizedPre = seLive ? magiBase0 + iraAdd - (seRealA + seRealB) + traditionalGross + taxableGainGross : magiBase0 + iraAdd + traditionalGross + taxableGainGross;
          if (inh !== null) realizedPre += inhRealA + inhRealB;
        }
        // A replayed pass (phased year, below) repeats a phase's final pass exactly: no convergence decisions.
        // Task 4b: a year whose fill read the draw logs its passes too (the cap pick, below, reads their drift); with no premium priced
        // off the estimate its realized cost is its charge (no costAt call). No other year logs (or allocates) anything.
        // usesMagiEstimate is fixed within a year (healthcareCost reads only year-fixed inputs for it: ACA eligibility, acaEnabled,
        // and an appeal window whose lookback is a finished year), so a year's log holds only ACA entries or only non-ACA ones and
        // the forced pick never sees an entry whose realized cost is its charge by construction. `released` (review I1): set below
        // when this pass releases a hold (rule 2); the cap pick skips such a pass. `preConv` (S3, read only by tests): the pass's
        // pre-conversion MAGI (preConvMagi), which says on which side of the ACA line the pass sat.
        const logged = (usesMagiEstimate || convReadEst) && !forcedPass && !capPass && !replaying;
        if (logged)
          passLog.push({ estTrad, preConv: preConvMagi, estGain, estSeA, estSeB, estInhA, estInhB, estShareA, charged: healthcare, realized: usesMagiEstimate ? costAt(traditionalGross, taxableGainGross, seRealA, seRealB, inhRealA, inhRealB) : healthcare,
            drift: seLive ? drift + Math.abs(seRealA - estSeA) + Math.abs(seRealB - estSeB) : drift, realizedTrad, conversion: conversionAmount, realizedPre, irmaaHold, irmaaHoldA, irmaaHoldB, acaShown, released: false });
        // Task 2f, rule 2 (the probe release): a pass that read the ceiling, converted nothing and was held below the line it
        // computed, the hold setting the ceiling (Task 2g, owner 2026-11-01: not a hold under a lower cap, the ACA 400% line or
        // the other return's room; CEIL_OUT's held flags), realized the year's no-conversion MAGI (realizedPre; per return,
        // returnMagis); above the held line the year sits in the higher tier, so the hold is released (Infinity: the next pass
        // reads its own line), and the pass takes the update below even when it converged, so the year converts to the higher
        // line instead of ending at 0. Never on the cap pass, a forced pass or a replay. (The later readers of `unconverged` are
        // skipped by the update's continue.)
        let released = false;
        if (ceilRead && conversionAmount === 0 && !forcedPass && !capPass && !replaying && phasePass < MAGI_ITER_MAX - 1) {
          if (ceilHeld && realizedPre > irmaaHold) {
            irmaaHold = Infinity;
            released = true;
          }
          if (ceilHeldA || ceilHeldB) {
            const [ma, mb] = returnMagis(profile, traditionalGross, taxableGainGross, inhRealA, inhRealB);
            if (ceilHeldA && ma > irmaaHoldA) {
              irmaaHoldA = Infinity;
              released = true;
            }
            if (ceilHeldB && mb > irmaaHoldB) {
              irmaaHoldB = Infinity;
              released = true;
            }
          }
        }
        if (released) {
          if (logged) passLog[passLog.length - 1].released = true;
          holdReleases++;
          if (!unconverged) holdReleasesConverged++;
        }
        // S3 Task 8d (ruling 19, the ruling-11 probe; docs/architecture/magi-iteration.md): a pass that read the ceiling, converted
        // nothing and was capped at an ACA line only because that line's acaShown bit is clear (CEIL_OUT's acaProbe flags: its MAGI
        // estimate over the line) realized the year's no-conversion MAGI (realizedPre; per return, returnMagis of the realized
        // draws, as the release). Over the line, the year (that return) is over without a conversion: the bit is set ("shown") and
        // the pass is a measurement: its passLog entry is popped, phasePass given back, and it continues before the update, so the
        // estimates and the secant pair are untouched and the next pass repeats it with the cap lifted (S3's doubles in a truly
        // over year, after one extra pass). The holds' rule-1 down-move on this pass needs no restore: the repeat computes the same
        // line from the same estimates, and min(line, min(hold, line)) = min(line, hold). At or under the line nothing is set: an
        // ordinary pass of the under regime. After the release (a releasing pass takes the update); never on the cap pass, a forced
        // pass or a replay. Unlike the release it may run on the phase's last pass (review M1): it gives phasePass back, so its repeat
        // runs at the same index inside the budget, and each probe sets a clear bit, so a phase probes at most twice. Where an IRMAA
        // hold sits under the ACA cap (a household of four or more at 63-64) the release has priority and the next pass probes.
        // With the guard off (the brake, Task 8f) the probe flags read false, so it never runs: the ACA line keeps its cap all year.
        // The ACA retry (docs/architecture/magi-iteration.md, "The under-the-line try"): near the line a year that converts nothing can
        // settle over it at the full premium and under it at the credited one. Where the engine would accept "over" (the probe about to
        // set the bit, or the phase about to end), the phase is run again once, seeded $2 under the line. canTryUnder: this pass
        // converted nothing, estimated and realized a MAGI over the household's line (the realized one by less than the healthcare
        // charged on a converged pass, by less than twice it on an unconverged one, whose draws still follow a far estimate: a bound that
        // saves time, found by measurement (a wider one changed no result); never bounded by the estimate, which a year after a large conversion starts far too high), and the gains and the traditional draw can carry the whole step down. tryOver: a try's pass converting nothing
        // realized a MAGI over the line: the try has failed (its first pass is priced just under the line, with the credit).
        const canTryUnder = acaRetryOn && acaRetry === 0 && usesMagiEstimate && conversionAmount === 0 && !released && !forcedPass && !capPass && !replaying && !seHeld && !twoReturns
            && preConvMagi > ceilAcaLine && realizedPre > ceilAcaLine && realizedPre - ceilAcaLine < (unconverged ? 2 : 1) * healthcare && estGain + estTrad >= preConvMagi - (ceilAcaLine - 2),
          tryOver = acaRetry === 1 && conversionAmount === 0 && realizedPre > ceilAcaLine;
        let tryUnder = false,
          probed = false;
        if (!tryOver && ceilRead && conversionAmount === 0 && !released && !forcedPass && !capPass && !replaying && (ceilAcaProbe || ceilAcaProbeA || ceilAcaProbeB)) {
          let shown = 0;
          if (ceilAcaProbe && realizedPre > ceilAcaLine) shown = 1;
          if (ceilAcaProbeA || ceilAcaProbeB) {
            const [ma, mb] = returnMagis(profile, traditionalGross, taxableGainGross, inhRealA, inhRealB);
            if (ceilAcaProbeA && ma > ceilAcaLineA) shown |= 1;
            if (ceilAcaProbeB && mb > ceilAcaLineB) shown |= 2;
          }
          if (shown !== 0) {
            acaShown |= shown;
            if (logged) passLog.pop();
            phasePass--;
            acaProbes++;
            if (!canTryUnder) continue;
            tryUnder = probed = true;
          }
        }
        if ((unconverged || released) && !tryUnder && !tryOver && !forcedPass && !capPass && !replaying && phasePass < MAGI_ITER_MAX - 1) {
          // Damp after a few passes so a step in the subsidy schedule near the
          // 400%-FPL cliff can't make the estimate flip-flop between two values; S3 Task 8c (ruling 17): not on a pass of a year whose
          // premium is priced off the estimate charged the same premium (within PREMIUM_SAME_TOL) as the pass before it (below).
          let w;
          if (convReadEst && !usesMagiEstimate) {
            // Batch 5 follow-ups S1 (spec 4.1, owner decision: option A): the fill reads the draw, so each plain step closes only
            // part of the gap. estTrad moves to the fixed point of the line through the last two (estimate, realized) pairs; with no
            // previous pass, a flat step or a slope above 1, the plain step. The other estimates take the plain step (weight 1): the
            // IRMAA tier the ceiling caps at is protected by the hold (Task 2f), not by damping the gains estimate. The pair is used
            // only while the holds are the pair pass's (rule 3: a release or a down-move moves the cap, and drops it).
            w = 1;
            let next = realizedTrad,
              kink = false;
            // S3 Task 8d: the pair is used only when its pass did not keep a cap over its line (secKept, ruling 19)
            const pairOk = secEst === secEst && Math.abs(estTrad - secEst) > 1e-9 && Object.is(secHold, irmaaHold) && Object.is(secHoldA, irmaaHoldA) && Object.is(secHoldB, irmaaHoldB);
            if (pairOk && secKept) secKeptDrops++;
            if (pairOk && !secKept) {
              const s = (realizedTrad - secReal) / (estTrad - secEst); // slope of realized against estimated draw
              if (Number.isFinite(s)) {
                // Task 2c: the line holds only while the conversion moves, between the estimate where it would reach 0 (hi: it
                // gives back at most a dollar per dollar of draw) and the one where it would reach the convertible balance (lo).
                // A unit slope (within 1e-3: the year's traditional total is fixed, so the draw takes back each dollar the fill
                // gives up) has no fixed point: the plain step crawls by the constant gap, and rounding put s just under 1 and
                // sent the step to 0 or to $1e8. Its answer, like a fixed point past hi or lo, is on the flat side: step to that
                // kink (at least the plain step; the MAGI estimate barely moves) and drop the pair, so the next pass takes the
                // plain step, exact there. A slope above 1 + 1e-3 (tiny noisy steps) keeps the plain step.
                const fix = s < 1 - 1e-3 ? (realizedTrad - s * estTrad) / (1 - s)
                    : s > 1 + 1e-3 ? realizedTrad : realizedTrad > estTrad ? Infinity : realizedTrad < estTrad ? -Infinity : realizedTrad,
                  hi = estTrad + conversionAmount,
                  lo = Math.max(0, estTrad - (convertibleTr - conversionAmount));
                if (fix > hi) {
                  next = Math.max(realizedTrad, hi);
                  kink = true;
                } else if (fix < lo) {
                  next = Math.min(realizedTrad, lo);
                  kink = true;
                } else next = fix; // the line's fixed point
              }
            }
            if (kink) {
              secEst = secReal = secHold = secHoldA = secHoldB = NaN;
              secKept = false;
            } else {
              secEst = estTrad;
              secReal = realizedTrad;
              secHc = healthcare;
              secHold = irmaaHold;
              secHoldA = irmaaHoldA;
              secHoldB = irmaaHoldB;
              secKept = ceilRead && (ceilAcaProbe || ceilAcaProbeA || ceilAcaProbeB);
            }
            estTrad = next;
          } else {
            // S3 Task 8c (ruling 17): "the same premium" is this pass's `healthcare` (the year's healthcare cost as the pass charged
            // it, the passLog's `charged`) within PREMIUM_SAME_TOL of the previous pass's. In a usesMagiEstimate year every pass that
            // takes this update is logged, so the log's last entry is this pass and the one before it the previous pass of the phase
            // (a phase start clears the log, so a pair never spans phases). Two passes charged the same premium crossed no step of
            // the ACA schedule between their estimates, so the cliff the damping guards against is not in play: the plain step.
            const samePremium = usesMagiEstimate && passLog.length >= 2 && Math.abs(healthcare - passLog[passLog.length - 2].charged) <= PREMIUM_SAME_TOL;
            w = phasePass >= 3 && !samePremium ? 0.5 : 1;
            // The Roth IRA limit with the box off: over-limit money stays in the flow and pays part of the draw, so a dollar more of
            // estimated MAGI can lower the realized one by over $2 (two partners inside the $10,000 joint range) and neither step above
            // settles. Both estimates move by the weight that reaches the fixed point of the line through the last two passes.
            if (rothOn && !convReadEst) {
              const est = estTrad + estGain,
                real = realizedTrad + taxableGainGross;
              if (rothSecPass === phasePass - 1 && Math.abs(est - rothSecEst) > 1e-9) {
                const slope = (real - rothSecReal) / (est - rothSecEst);
                if (slope < -0.5) w = 1 / (1 - slope);
              }
              rothSecEst = est;
              rothSecReal = real;
              rothSecPass = phasePass;
            }
            let next = estTrad + w * (realizedTrad - estTrad),
              kink = false;
            if (convReadEst) {
              // Task 2c, option Y (owner 2026-10-31): an ACA year whose fill reads the draw keeps the damped step, except (1) a unit
              // slope (within 1e-3) steps to the conversion's kink as above (the MAGI estimate does not move along it, so the
              // premium priced off it does not either), and (2) while the two paired passes were charged the same premium, the
              // clamped secant above: "the same premium" is `healthcare` (this year's healthcare cost as the pass charged it,
              // the passLog's `charged`) within PREMIUM_SAME_TOL of the paired pass's (secHc; S3 Task 8c, ruling 17: the damping skip
              // above reads the same test; a tolerance, not ===, because the fill's estTrad + conversion is the bracket top only to
              // rounding, so passes charged one premium differ in the last bits): then the estimates between them crossed no step of
              // the ACA schedule, so the cliff the damping guards against is not in play. Otherwise the damped step (or, with the
              // same premium, the plain step: w above).
              // A kink exit goes at least to the kink, never further than the damped step (`next` here; with the same premium, w
              // is 1 and `next` the plain step, ruling 17): a full plain step past the kink could carry the MAGI estimate across a
              // premium step. S3 Task 8d: not across a pass that kept a cap over its line (secKept, ruling 19).
              const pairOk = secEst === secEst && Math.abs(estTrad - secEst) > 1e-9 && Object.is(secHold, irmaaHold) && Object.is(secHoldA, irmaaHoldA) && Object.is(secHoldB, irmaaHoldB);
              if (pairOk && secKept) secKeptDrops++;
              if (pairOk && !secKept) {
                const s = (realizedTrad - secReal) / (estTrad - secEst),
                  hi = estTrad + conversionAmount,
                  lo = Math.max(0, estTrad - (convertibleTr - conversionAmount));
                if (Math.abs(s - 1) <= 1e-3 && realizedTrad !== estTrad) {
                  next = realizedTrad > estTrad ? Math.max(next, hi) : Math.min(next, lo);
                  kink = true;
                } else if (Math.abs(healthcare - secHc) <= PREMIUM_SAME_TOL && s < 1 - 1e-3) {
                  const fix = (realizedTrad - s * estTrad) / (1 - s);
                  // A kink already passed bounds nothing: with the conversion at 0 (or at the convertible balance) the line runs on
                  // the flat side, where the clamp would cut every step to the damped one and drop the pair each pass.
                  if (fix > hi && conversionAmount > 0) {
                    next = Math.max(next, hi);
                    kink = true;
                  } else if (fix < lo && conversionAmount < convertibleTr) {
                    next = Math.min(next, lo);
                    kink = true;
                  } else next = Math.max(0, fix);
                }
              }
              if (kink) {
                secEst = secReal = secHold = secHoldA = secHoldB = NaN;
                secKept = false;
              } else {
                secEst = estTrad;
                secReal = realizedTrad;
                secHc = healthcare;
                secHold = irmaaHold;
                secHoldA = irmaaHoldA;
                secHoldB = irmaaHoldB;
                secKept = ceilRead && (ceilAcaProbe || ceilAcaProbeA || ceilAcaProbeB);
              }
            } else {
              // a pass whose conversion did not read the draw leaves no pair for a later one
              secEst = secReal = secHold = secHoldA = secHoldB = NaN;
              secKept = false;
            }
            estTrad = next;
          }
          estGain += w * (taxableGainGross - estGain);
          estSeA += w * (seRealA - estSeA);
          estSeB += w * (seRealB - estSeB);
          if (inh !== null) {
            estInhA += w * (inhRealA - estInhA);
            estInhB += w * (inhRealB - estInhB);
          }
          if (yearSplit !== null) estShareA += w * (profile.ownerShareA - estShareA);
          continue;
        }
        if (acaRetry === 1) {
          // The try's end, before the 162(l) search and the forced pick can see its passes. Kept: it converged with a realized MAGI at or
          // under the line, or ran out of passes with the estimate there too (the forced pick below then takes the best pass of the
          // try's own log), unless that would start a 162(l) search. Failed: the state before the try, exactly; after a probe that is
          // the state the probe left, at a phase's end it is the last pass's inputs, and that pass repeats.
          if (!tryOver && !acaRetryDry && realizedPre <= ceilAcaLine && (!unconverged || (preConvMagi <= ceilAcaLine && !profile.seAllowA && !profile.seAllowB))) acaRetry = 2;
          else {
            const was = underSaved;
            estTrad = was.estTrad;
            estGain = was.estGain;
            estSeA = was.estSeA;
            estSeB = was.estSeB;
            estInhA = was.estInhA;
            estInhB = was.estInhB;
            estShareA = was.estShareA;
            irmaaHold = was.irmaaHold;
            irmaaHoldA = was.irmaaHoldA;
            irmaaHoldB = was.irmaaHoldB;
            acaShown = was.acaShown;
            ({ secEst, secReal, secHc, secHold, secHoldA, secHoldB, secKept, phasePass, holdReleases, holdReleasesConverged, acaProbes, secKeptDrops } = was);
            passLog.length = 0;
            for (const p of was.log) passLog.push(p);
            acaRetry = 2;
            acaTryFails++;
            acaTryPasses += iter - was.iter + was.repeat;
            continue;
          }
        } else if (canTryUnder && !tryUnder) {
          // the phase would end on this pass: a failed try repeats it, so it gives back its log entry and its index
          if (logged) passLog.pop();
          phasePass--;
          tryUnder = true;
        }
        if (tryUnder) {
          underSaved = { estTrad, estGain, estSeA, estSeB, estInhA, estInhB, estShareA, irmaaHold, irmaaHoldA, irmaaHoldB, acaShown, secEst, secReal, secHc, secHold, secHoldA, secHoldB,
            secKept, phasePass, holdReleases, holdReleasesConverged, acaProbes, secKeptDrops, log: passLog.slice(), iter, repeat: probed ? 0 : 1 };
          acaRetry = 1;
          acaTries++;
          // hold: kept (the IRMAA line a pass of this phase read still caps); the ACA bit is cleared: the try runs under the line
          const cut = preConvMagi - (ceilAcaLine - 2),
            gainCut = Math.min(estGain, cut);
          estGain -= gainCut;
          estTrad = Math.max(0, estTrad - (cut - gainCut));
          acaShown = 0;
          passLog.length = 0;
          secEst = secReal = secHold = secHoldA = secHoldB = NaN;
          secKept = false;
          phasePass = -1;
          continue;
        }
        // E1c decisions 9, 10 and 12: the 162(l) search is needed by an unconverged year that has not switched (a held year is not
        // re-checked). It runs at the draws it is handed (this pass's).
        // B5 (spec 6.3): a held pass builds it too, for the settlement at the phase's end (only a held year settles; a year that never
        // holds allocates nothing).
        if ((profile.seAllowA || profile.seAllowB) && seSearch === null && (seHeld ? !testCtl.seNoSettle : !forcedPass && !capPass && !replaying && unconverged)) {
          seSearch = (trad, gain, settle = false) => {
            // Step 1 of either method (Rev. Proc. 2014-41 section 5): the deduction at the full premiums (priced at a MAGI above
            // every line). Nothing to hold at a $0 deduction (the Solo plan took the whole net, no premium, no cap): the year
            // goes on as it did before the switch existed.
            // B5: step 1 is the premiums paid, so it never writes the year-0 IRMAA stand-in (seStand0): at its MAGI above every
            // line the stand-in would charge the top tier. It reads the pass's provisional stand-in, as the hold does.
            const stand0 = seStand0;
            seStand0 = false;
            costAt(trad, gain, -1e12, -1e12, inhRealA, inhRealB);
            seStand0 = stand0;
            seHealthDeduction(lastCost.healthcare, lastCost.premA, lastCost.premB, twoReturns, profile, SE_HEALTH);
            const d1A = SE_HEALTH[0],
              d1B = SE_HEALTH[1];
            seFixA = 0;
            seFixB = 0;
            seNeedAlt = false;
            if (settle) {
              seLoA = seLoB = 0;
              seConsA = seConsB = false;
              se502A = se502B = 0;
              seD1A = d1A;
              seD1B = d1B;
            }
            if (!(d1A + d1B > 0)) return false;
            // Decision 10: first the consistent deduction (D equal to the deduction the premium at D's MAGI allows, within $1), holding
            // these draws: the iterative method's own answer where it converges, and "another method that produces amounts that
            // satisfy applicable tax law" (section 5.01). The deduction the premium allows falls as D rises (D lowers the MAGI), so
            // g(D) = allowed(D) - D is decreasing and a bisection on [0, step-1 deduction] finds the one crossing. One return: one
            // search on the total (seHealthDeduction splits it, A first). Two returns: one per return (a return's premium reads only
            // its own MAGI). Where g is not monotone (below 100% of the poverty line in a non-expansion state, with
            // medicaidWhenEligible off, or from 2027 under the income Medicaid's work rule asks for, the premium rises as MAGI falls) the search may miss a consistent answer and the part takes the
            // alternative calculation: legal either way. A part with no consistent answer takes section 5.02's steps 2-3: the deduction
            // at the premium after the credit the step-1 MAGIs allow.
            const capA = profile.seAllowA ? profile.sePlanNetA || 0 : 0;
            let okA = false,
              okB = false;
            // The deduction the premium at the MAGI of the pair (sa, sb) allows: the total on one return (slot -1), else a return's slot.
            const allowedAt = (sa, sb, slot) => {
              costAt(trad, gain, sa, sb, inhRealA, inhRealB);
              seHealthDeduction(lastCost.healthcare, lastCost.premA, lastCost.premB, twoReturns, profile, SE_HEALTH);
              return slot < 0 ? SE_HEALTH[0] + SE_HEALTH[1] : SE_HEALTH[slot];
            };
            // The crossing of g on [0, top] (g(0) >= 0, g decreasing): the left end of the final bracket, or -1 when it is not within $1.
            // B5: the left end is also left in seLoLast, on a miss too (the settlement's lo candidate: allowed(lo) >= lo, so it is legal).
            const rootOf = (top, slot, otherSe) => {
              const probe = (d) => (slot < 0 ? allowedAt(Math.min(d, capA), d - Math.min(d, capA), -1) : slot === 0 ? allowedAt(d, otherSe, 0) : allowedAt(otherSe, d, 1)) - d;
              seLoLast = 0;
              if (!(top > 0)) return 0;
              if (probe(top) >= 0) return (seLoLast = top);
              let lo = 0,
                hi = top;
              for (let i = 0; i < 60 && hi - lo > 0.01; i++) {
                const mid = (lo + hi) / 2;
                if (probe(mid) >= 0) lo = mid;
                else hi = mid;
              }
              seLoLast = lo;
              return probe(lo) <= 1 ? lo : -1;
            };
            if (!twoReturns) {
              const t = rootOf(d1A + d1B, -1, 0);
              if (settle) {
                // the total's left end, split as the total is (A first, up to A's cap)
                seLoA = Math.min(seLoLast, capA);
                seLoB = seLoLast - seLoA;
              }
              if (t >= 0) {
                seFixA = Math.min(t, capA);
                seFixB = t - seFixA;
                okA = okB = true;
              } else seNeedAlt = true;
            } else {
              const ra = rootOf(d1A, 0, d1B);
              if (settle) seLoA = seLoLast;
              const rb = rootOf(d1B, 1, d1A);
              if (settle) seLoB = seLoLast;
              okA = ra >= 0;
              okB = rb >= 0;
              if (okA) seFixA = ra;
              if (okB) seFixB = rb;
              seNeedAlt = !okA || !okB;
            }
            if (seNeedAlt) {
              costAt(trad, gain, d1A, d1B, inhRealA, inhRealB);
              seHealthDeduction(lastCost.healthcare, lastCost.premA, lastCost.premB, twoReturns, profile, SE_HEALTH);
              if (!okA) seFixA = SE_HEALTH[0];
              if (!okB) seFixB = SE_HEALTH[1];
              if (settle) {
                se502A = SE_HEALTH[0];
                se502B = SE_HEALTH[1];
              }
            }
            if (settle) {
              seConsA = okA;
              seConsB = okB;
            }
            return true;
          };
        }
        if (unconverged && !forcedPass && !capPass && !replaying && !seHeld && (profile.seAllowA || profile.seAllowB)) {
          // E1c decisions 9, 10 and 12 (Rev. Proc. 2014-41 section 5): the damped iteration did not come within $1. Hold the consistent
          // deduction if there is one, else the alternative calculation's (seSearch); the year re-runs with it held, so the premium
          // charged is the one the recorded MAGI allows. Nothing is held at a $0 step-1 deduction: the pass falls through to the
          // forced pass below as it did before the switch (the step-1 costAt left lastCost changed; every reader of lastCost
          // below calls costAt first).
          if (seSearch(traditionalGross, taxableGainGross)) {
            estSeA = seFixA;
            estSeB = seFixB;
            seKind = seNeedAlt ? 2 : 1;
            estInhA = inhRealA;
            estInhB = inhRealB;
            if (testCtl.replayCheck) {
              seedKey = 'replayCheckedSeedS1';
              seedHold = irmaaHold;
              seedHoldA = irmaaHoldA;
              seedHoldB = irmaaHoldB;
              seedShown = acaShown;
            }
            // hold: kept (Task 2f: the switch continues the phase from realized values that include the conversion's tax; dropping
            // the hold here would re-open the tier crossing the hold closes)
            estTrad = realizedTrad;
            estGain = taxableGainGross;
            if (yearSplit !== null) estShareA = profile.ownerShareA;
            seHeld = true;
            passLog.length = 0;
            secEst = secReal = secHold = secHoldA = secHoldB = NaN;
            secKept = false;
            phasePass = -1;
            continue;
          }
        }
        if (unconverged && !forcedPass && !capPass && !replaying && usesMagiEstimate) {
          // No consistent answer (the cost steps down as MAGI rises past a Medicaid / 100% line): re-run the pass that overpaid the
          // least (its realized MAGI costs no more than it was charged), once. Its inputs are the logged estimate, so the pass
          // repeats exactly; the realized cost is charged below and the refund goes to cash.
          // B0.11.10: in a sized year (convTarget !== null) an overpay tie goes to the pass with the smallest drift, not the seed pass:
          // the conversion moves against the draw there, so the seed pass is the least consistent one. Batch 5 follow-ups S1 (spec 4.1,
          // review M3): every year whose conversion read estTrad (convReadEst: the plain or fallback fill too) breaks the tie the same
          // way; other years keep the first.
          let pick = null;
          for (const p of passLog)
            if (p.realized <= p.charged + 1e-9 && (pick === null || p.charged - p.realized < pick.charged - pick.realized
              || ((convTarget !== null || convReadEst) && p.charged - p.realized === pick.charged - pick.realized && p.drift < pick.drift))) pick = p;
          if (pick !== null) {
            estTrad = pick.estTrad;
            estGain = pick.estGain;
            estSeA = pick.estSeA;
            estSeB = pick.estSeB;
            estInhA = pick.estInhA;
            estInhB = pick.estInhB;
            estShareA = pick.estShareA;
            irmaaHold = pick.irmaaHold;
            irmaaHoldA = pick.irmaaHoldA;
            irmaaHoldB = pick.irmaaHoldB;
            acaShown = pick.acaShown;
            forcedPass = true;
            forcedPick = pick;
            continue;
          }
          // Only a real step (the last pass charged more than 5 off its own MAGI) counts as unresolved: a smooth year that
          // ends at the cap a couple of dollars off is the old slow convergence, not a cliff.
          const last = passLog[passLog.length - 1];
          if (last && Math.abs(last.charged - last.realized) > 5) phaseUnresolved = true;
        }
        // Batch 5 follow-ups S2, Task 4b (the cap pick; docs/architecture/magi-iteration.md): a year whose fill read the draw and that
        // priced no premium off an estimate (no forced pick: nothing to overpay), still unconverged at the cap, keeps its best pass,
        // not the last one: the logged pass with the smallest drift (the first logged on a tie) is re-run once with its estimates
        // and holds, so it repeats exactly. The re-run takes no convergence decision and charges what it computes (no refund: no
        // premium was estimated); it is counted as capPicked, never forced or unresolved. A pass that released a hold (rule 2,
        // `released`) is skipped: re-running it would bring back the held-at-0 conversion the release exists to undo (review I1).
        // The release never fires on the cap pass, so an unreleased entry always exists. The re-run happens even when the
        // pick is the last pass (review M1): one pass, and the replay check verifies every cap pick.
        if (unconverged && !forcedPass && !capPass && !replaying && convReadEst && !usesMagiEstimate) {
          let pick = null;
          for (const p of passLog) if (!p.released && (pick === null || p.drift < pick.drift)) pick = p;
          if (pick !== null) {
            estTrad = pick.estTrad;
            estGain = pick.estGain;
            estSeA = pick.estSeA;
            estSeB = pick.estSeB;
            estInhA = pick.estInhA;
            estInhB = pick.estInhB;
            estShareA = pick.estShareA;
            irmaaHold = pick.irmaaHold;
            irmaaHoldA = pick.irmaaHoldA;
            irmaaHoldB = pick.irmaaHoldB;
            acaShown = pick.acaShown;
            capPass = true;
            capPick = pick;
            continue;
          }
        }
        // A held deduction is not re-checked inside the year (decision 12): it is the year's working estimate, priced on the draws of
        // the pass that failed to converge, and the year runs on with it. The phase's return is settled at its final draws below
        // (B5, after realizedMagi), at the return's price, and the difference goes to next year's cash.
        let forcedRefund = 0; // the forced pass's refund (the trace reads it)
        if (forcedPass && flow < 0) {
          // Charge the cost at the realized MAGI, return the difference to cash, and re-price the tax (the medical deduction follows the
          // premium). The cash can only rise: the refund is larger than the tax the lower deduction adds (and a held 162(l)
          // deduction, below, is not re-priced at all).
          const realizedCost = costAt(traditionalGross, taxableGainGross, seRealA, seRealB, inhRealA, inhRealB),
            refund = healthcare - realizedCost;
          healthcare = realizedCost;
          medicarePaid = lastCost.medicare;
          forcedRefund = refund;
          appealYrA = lastCost.appealA; appealYrB = lastCost.appealB; // E3: the charge actually kept
          expenses -= refund;
          // E1c: the 162(l) deduction follows the premium actually charged (lastCost is the costAt call above), unless the
          // year holds its deduction (seHeld): its deduction is held, and only a trad/gain step is forced here.
          if (!seHeld && (profile.seAllowA || profile.seAllowB)) {
            seHealthDeduction(healthcare, lastCost.premA, lastCost.premB, twoReturns, profile, SE_HEALTH);
            seRealA = SE_HEALTH[0];
            seRealB = SE_HEALTH[1];
            profile.seHealthA = seRealA;
            profile.seHealthB = seRealB;
          }
          profile.medicalExpense = healthcare + ltc - (seRealA + seRealB);
          if (medAdj !== 0) profile.medicalExpense += medAdj;
          const taxAfter = ficaTax + taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross) + wd.earlyPenalty;
          cfForcedCash = refund + (totalTax - taxAfter);
          bal.cash += cfForcedCash;
          totalTax = taxAfter;
          // The guardrail and the first-withdrawal figure were recorded with the premium that was charged before the refund: record the
          // need net of it (the pass restarts the guardrail's last-year figures from their start-of-year values).
          // B5 (spec 6.5): only a year whose own flow (before the carry) draws; a balance due that made the cash draw records nothing,
          // as a surplus year does, unless the inherited path recorded (below).
          if (flowOwn < 0) {
            const needNet = -flowOwn - refund;
            const recordedNet = inhNeedAdj !== 0 ? Math.max(0, needNet - lumpExpense + inhNeedAdj) : Math.max(0, needNet - lumpExpense);
            if (!lumpYear && !stub && !working && year === firstYear) firstWithdrawal = recordedNet;
            guardrails.initialWR = guardrailSnapshot.initialWR;
            if (!lumpYear && !stub) recordGuardrailWithdrawal(ctx, guardrails, recordedNet, guardrailPortfolioNow, working); // E1d decision 7
          } else if (inhNeedAdj > 0 && -flowOwn + inhNeedAdj > 0) {
            // E1e: a balance-due carry tipped the year (flowOwn >= 0 > flow) and the inherited path recorded (recordOwnNeed's
            // test): re-record that need net of the refund, as above. Only reachable with a carry (without one flowOwn is the flow; a loan's cash only raises the flow).
            const recordedNet = Math.max(0, -flowOwn - refund - lumpExpense + inhNeedAdj);
            if (!lumpYear && !stub && !working && year === firstYear) firstWithdrawal = recordedNet;
            guardrails.initialWR = guardrailSnapshot.initialWR;
            if (!lumpYear && !stub) recordGuardrailWithdrawal(ctx, guardrails, recordedNet, guardrailPortfolioNow, working); // E1d decision 7
          }
        }
        // B5 (spec 6.4): the phase's return. healthcare is final only here (after the forced pass's refund). Outside a settled phase the
        // return is what the year paid: healthcareRet = healthcare, seSettle = 0 (the settlement below overwrites them).
        let seSettled = false,
          healthcareRet = healthcare,
          seSettle = 0,
          taxSettled = 0,
          seSettleTr = null;
        // The year's actual MAGI (all realized income, conversion and
        // withdrawals included): what the IRMAA lookback reads two years on.
        // E1c: net of the realized 162(l) deduction (also after a forced pass).
        let realizedMagi = seLive ? magiBase0 + iraAdd - (seRealA + seRealB) + traditionalGross + taxableGainGross : magiBase0 + iraAdd + traditionalGross + taxableGainGross;
        if (inh !== null) realizedMagi += inhRealA + inhRealB; // E1e: the last-resort draws (appended)
        // B5 (spec 6.1-6.4, decisions 1, 3 and 5): the settlement of a held phase. A phase whose final pass holds a 162(l) deduction
        // (forced afterwards or not; a replay recomputes it, the same doubles) files its return at its final draws: the consistent
        // deduction at those draws, else the better legal one by tax plus premium (section 5.02's, when it passes the legal bound,
        // or the search's left end), all priced at the return's price (the coverage the pass paid for, reconciled at the return's
        // MAGI). The year keeps its draws, its paid premium and its paid tax; the return's MAGI is recorded, and the difference
        // (seSettle: a refund > 0, a balance due < 0) is next year's cash (seCarry, at the year end). Runs before the phase-end block,
        // so every phase decision reads the settled return. An unheld phase never enters it.
        if (seHeld && !testCtl.seNoSettle) {
          // 1. The coverage kinds the pass paid for, from the very pricing it was charged (the forced pass: the realized cost; else
          // the pass's own estimate, which hcArgs still holds: costAt restores it). ACA_KIND is filled only on the ACA branch.
          ACA_KIND[0] = ACA_KIND[1] = 0;
          hcArgs.recon = -1;
          if (forcedPass && flow < 0) costAt(traditionalGross, taxableGainGross, seRealA, seRealB, inhRealA, inhRealB);
          else healthcareCost(ctx, hcArgs);
          hcArgs.reconKindA = ACA_KIND[0];
          hcArgs.reconKindB = ACA_KIND[1];
          // Every price below is the return's, until the reset at the end of the block.
          hcArgs.recon = 1;
          // The tax as the year's branch computed it (same arguments, same order): an unmoved deduction gives the same double.
          const taxAsPaid = () =>
            flow < 0
              ? ficaTax + taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross) + wd.earlyPenalty
              : ladderGain > 0
                ? ficaTax + taxFor(ctx, profile, ladderGain, conversionAmount)
                : taxFor(ctx, profile, 0, conversionAmount) + ficaTax;
          // Year 0 without entered prior MAGIs: IRMAA's lookback stand-in is this year's own MAGI (irmaaMagiHistory[0]), so every
          // return pricing below (the search's probes, the bound check, the candidates) prices IRMAA at its own MAGI, as the final
          // pricing does (otherwise a deduction judged at the paid stand-in can exceed the return's premium). The search's step 1
          // (the premiums paid) is not a return pricing: it reads the paid stand-in.
          seStand0 = year === 0 && !ctx.inputs.irmaaPriorKnown;
          // 2. The search at the final draws (a false return: a step-1 deduction of 0 at the return's price, e.g. Medicaid: the pair is 0).
          const found = seSearch(traditionalGross, taxableGainGross, true);
          // 3. The candidates per part: the consistent deduction alone; else section 5.02's (when it passes the legal bound: D at
          // most the deduction the return's premium at D's own MAGI allows, plus $1) and the left end lo (always legal). One return
          // has one part (the household's total, split A first); two returns one per return.
          const consA = twoReturns ? seConsA : seConsA && seConsB;
          let ok502A = false,
            ok502B = false;
          if (found && (twoReturns ? !seConsA || !seConsB : !consA)) {
            // one costAt prices both returns (a return's premium reads only its own MAGI)
            const ba = twoReturns && seConsA ? seFixA : se502A,
              bb = twoReturns && seConsB ? seFixB : se502B;
            costAt(traditionalGross, taxableGainGross, ba, bb, inhRealA, inhRealB);
            seHealthDeduction(lastCost.healthcare, lastCost.premA, lastCost.premB, twoReturns, profile, SE_HEALTH);
            if (twoReturns) {
              ok502A = !seConsA && se502A <= SE_HEALTH[0] + 1;
              ok502B = !seConsB && se502B <= SE_HEALTH[1] + 1;
            } else ok502A = se502A + se502B <= SE_HEALTH[0] + SE_HEALTH[1] + 1;
          }
          const combos = settleCombos(found, twoReturns, consA, ok502A, seFixA, se502A, seLoA, seConsB, ok502B, seFixB, se502B, seLoB);
          let sums = null;
          if (combos.length > 1) {
            // Each combination priced as its return would be: the return's premium at its MAGI plus the tax with its own medical
            // deduction.
            sums = [];
            for (const c of combos) {
              const h = costAt(traditionalGross, taxableGainGross, c.a, c.b, inhRealA, inhRealB);
              profile.seHealthA = c.a;
              profile.seHealthB = c.b;
              profile.medicalExpense = h + ltc - (c.a + c.b);
              if (medAdj !== 0) profile.medicalExpense += medAdj;
              sums.push(h + taxAsPaid());
            }
          }
          const chosen = settleDecide(combos, sums);
          seStand0 = false;
          const sdA = chosen.a,
            sdB = chosen.b;
          // 4. The settled MAGI (the pair on the profile, so returnMagis reads it), its histories written before the final pricing
          // (year 0's IRMAA stand-in is the return's MAGI), then the return's premium and its appeal fields.
          profile.seHealthA = sdA;
          profile.seHealthB = sdB;
          realizedMagi = magiBase0 + iraAdd - (sdA + sdB) + traditionalGross + taxableGainGross;
          if (inh !== null) realizedMagi += inhRealA + inhRealB;
          irmaaMagiHistory[year] = irmaaMagiOf(realizedMagi, irmaaSsH, filing);
          if (twoReturns) {
            [magiHistoryA[year], magiHistoryB[year]] = returnMagis(profile, traditionalGross, taxableGainGross, inhRealA, inhRealB);
            irmaaMagiHistoryA[year] = irmaaMagiOf(magiHistoryA[year], profile.ssA || 0, irmaaStA);
            irmaaMagiHistoryB[year] = irmaaMagiOf(magiHistoryB[year], profile.ssB || 0, 'single');
          }
          const healthcareSettled = costAt(traditionalGross, taxableGainGross, sdA, sdB, inhRealA, inhRealB);
          appealYrA = lastCost.appealA;
          appealYrB = lastCost.appealB;
          // 5. The settled tax, with the return's medical deduction.
          profile.medicalExpense = healthcareSettled + ltc - (sdA + sdB);
          if (medAdj !== 0) profile.medicalExpense += medAdj;
          taxSettled = taxAsPaid();
          // 6. The amount, and the settled pair as the year's.
          seSettle = (healthcare - healthcareSettled) + (totalTax - taxSettled);
          if (trace)
            seSettleTr = { kindA: hcArgs.reconKindA, kindB: hcArgs.reconKindB, partsA: chosen.partsA, partsB: chosen.partsB, d1A: seD1A, d1B: seD1B, d502A: se502A, d502B: se502B, loA: seLoA, loB: seLoB, sums: sums === null ? (found ? [healthcareSettled + taxSettled] : []) : sums, hist0: irmaaMagiHistory[0] };
          seRealA = sdA;
          seRealB = sdB;
          healthcareRet = healthcareSettled;
          seSettled = true;
          hcArgs.recon = 0;
        }
        // Task 2f, the replay check (test-only): a replayed pass repeats its record's conversion and settled MAGI; the forced pass
        // repeats its logged pass's conversion and pre-settlement MAGI. Here, after the settlement and before the phase-end block (a
        // replay of R2 clears `replaying` inside it).
        if (testCtl.replayCheck && hookStats) {
          if (replaying && replayRec !== null) {
            hookStats[replayKey]++;
            replayCompare(hookStats, replayKey, year, 'conversion', conversionAmount, replayRec.conversion);
            replayCompare(hookStats, replayKey, year, 'realized', realizedMagi, replayRec.realized);
          } else if (forcedPass && !replaying && forcedPick !== null) {
            hookStats.replayCheckedForced++;
            replayCompare(hookStats, 'forced', year, 'conversion', conversionAmount, forcedPick.conversion);
            replayCompare(hookStats, 'forced', year, 'realizedPre', realizedPre, forcedPick.realizedPre);
          } else if (capPass && !replaying && capPick !== null) {
            hookStats.replayCheckedCapPick++;
            replayCompare(hookStats, 'capPick', year, 'conversion', conversionAmount, capPick.conversion);
            replayCompare(hookStats, 'capPick', year, 'realizedPre', realizedPre, capPick.realizedPre);
          }
        }
        // Phased year, at the end of a phase (see the phase notes above the loop). A replay ends here only when it is apply's
        // return to the split stage's starting record (splitRun -1, below).
        if (phased && (!replaying || splitRun < 0)) {
          let next = -1;
          // B5 (spec 6.7, decision 4): a held phase is judged on its settled return. healthcareRet is the return's premium,
          // seSettle the settlement (owed to the household when > 0, at face value) and the pair the settled deduction; an
          // unheld phase reads what it paid (healthcareRet = healthcare) and the estimate (the in-year expressions, unchanged).
          const pairA = seSettled ? seRealA : estSeA,
            pairB = seSettled ? seRealB : estSeB;
          // The year's natural record: the inputs that replay its final pass, what the order phase and the trials start from,
          // its cliff cost and score (null when unscored) and its order (null for the natural year).
          // Task 2f: the record carries the IRMAA holds after its final pass (rule 1 ran: holdOut = min(holdIn, line)). A replay
          // computes the same line from the same estimates and caps at min(line, holdOut) = min(line, holdIn): the very cap of the
          // recorded pass. A releasing pass always takes the update, so it is never a phase's final pass, nor a record's.
          const natRec = (cliffCost, score, order) => ({ plan: NO_PLAN, estTrad, estGain, estSeA, estSeB, estInhA, estInhB, inhA: inhRealA, inhB: inhRealB, seA: seRealA, seB: seRealB, seHeld, seKind, forced: forcedPass, capPicked: capPass, unresolved: phaseUnresolved, realizedTrad, gain: taxableGainGross, conversion: conversionAmount, realized: realizedMagi, roth: rothWithdrawn, cliffCost, ok: true, score, order, homeDrawn: wd.homeDrawn, split: yearSplit, estShareA, irmaaHold, irmaaHoldA, irmaaHoldB, acaShown, shareA: profile.ownerShareA });
          if (trialIdx < 0 && convChoose && !convDone && !orderRun && splitRun === 0) {
            // Batch 5 step 5b piece 3 (spec B5.1-B5.4, B0.2, B0.3, B0.7): choose's conversion choice, once, at the bracket phase's end
            // (the natural year as today), before the order stage. Every target is priced at the phase's realized draws: the
            // year's return (taxFor, with its own conversion and medical deduction), the in-year premium (costAt) and the IRMAA two
            // years on (irmaaAt), scored against converting nothing. A target other than the bracket's re-runs the year as the sized
            // phase (below); the bracket's goes on as today.
            convDone = true;
            // (PR 2 Task 5b: the taxable convertible balance, as every candidate amount is taxable)
            if (convertsThisYear && convertibleT > 0) {
              if (planTrace && planTr === null) planTr = { year };
              const drawTrad = traditionalGross - conversionAmount,
                gain = taxableGainGross,
                // the realized pre-conversion MAGI (household, then each return's)
                preM = inh === null ? magiBase + drawTrad + gain : magiBase - estInhA - estInhB + inhRealA + inhRealB + drawTrad + gain;
              let preA = 0,
                preB = 0;
              if (twoReturns) [preA, preB] = returnMagis(profile, drawTrad, gain, inhRealA, inhRealB);
              const t = {
                lines: convLinesAt(preM, preA, preB, preM + convertibleT),
                preMagi: preM,
                preMagiA: preA,
                preMagiB: preB,
                shareA: profile.ownerShareA,
                convertible: convertibleT,
                bracketTop: (b) => solveRothConversionTop(ctx, profile, convertibleT, year, b, drawTrad, gain),
              };
              // Year 0 without entered prior MAGIs: each candidate's premium reads IRMAA's stand-in at its own MAGI (seStand0, as the
              // settlement prices), and the histories are restored after.
              const stand0 = year === 0 && !ctx.inputs.irmaaPriorKnown,
                h0 = irmaaMagiHistory[0],
                hA0 = magiHistoryA[0],
                hB0 = magiHistoryB[0],
                hiA0 = irmaaMagiHistoryA[0],
                hiB0 = irmaaMagiHistoryB[0],
                convSave = profile.conv,
                medSave = profile.medicalExpense;
              let pTax = 0,
                pPrem = 0,
                pIrm = 0;
              const priceConv = (c) => {
                if (stand0) seStand0 = true;
                pPrem = costAt(drawTrad + c, gain, pairA, pairB, inhRealA, inhRealB);
                if (stand0) {
                  seStand0 = false;
                  irmaaMagiHistory[0] = h0;
                  if (twoReturns) {
                    magiHistoryA[0] = hA0;
                    magiHistoryB[0] = hB0;
                    irmaaMagiHistoryA[0] = hiA0;
                    irmaaMagiHistoryB[0] = hiB0;
                  }
                }
                pIrm = irmaaAt(drawTrad + c, gain, inhRealA, inhRealB, pairA, pairB);
                profile.conv = c;
                profile.medicalExpense = seLive ? pPrem + ltc - (seRealA + seRealB) : pPrem + ltc;
                if (medAdj !== 0) profile.medicalExpense += medAdj;
                pTax = taxFor(ctx, profile, gain, drawTrad + c);
              };
              const lamConv = lambdaOf().lambda;
              priceConv(0);
              const tax0 = pTax,
                prem0 = pPrem,
                irm0 = pIrm,
                cands = [];
              // A candidate: its target (null: the bracket target), amount, score and total (tax + premium + IRMAA). The price stays in
              // pTax / pPrem / pIrm until the next priceConv. A target other than the bracket's within $1 of the bracket conversion is
              // not offered (convOffered: a near tie keeps the bracket, with no intent and no sized phase): false then, and not priced.
              const add = (target, c) => {
                if (target !== null && !convOffered(c, conversionAmount)) return false;
                priceConv(c);
                cands.push({ target, c, score: convScore(c, lamConv, pTax - tax0, pPrem - prem0, pIrm - irm0), dropped: false, total: pTax + pPrem + pIrm });
                return true;
              };
              add(null, conversionAmount);
              add('none', 0);
              // the bracket tops at distinct amounts (a top at 0 is none's; the bracket target and none are not tops)
              for (const b of BRACKET_CANDIDATES) {
                const c = resolveConvTarget('b' + b, t);
                let seen = c === 0;
                for (let i = 0; i < cands.length && !seen; i++) seen = cands[i].target !== null && cands[i].target !== 'none' && cands[i].c === c;
                if (!seen) add('b' + b, c);
              }
              for (const lt of convLineTargets(t.lines, PLAN_LINE_IDS)) {
                const c = resolveConvTarget(lt, t);
                // the premium plus IRMAA just under the line (at no conversion when the line cannot be kept under by converting)
                let costUnder = prem0 + irm0;
                if (c > 0) {
                  if (!add(lt, c)) priceConv(c);
                  costUnder = pPrem + pIrm;
                }
                if (lt.id === 'medicaid') {
                  // The Medicaid line is also a floor where crossing it lowers the premium plus IRMAA (yearPlanCandidates' reading).
                  const over = { id: lt.id, ret: lt.ret, side: 'over' },
                    co = resolveConvTarget(over, t);
                  if (co > 0) {
                    priceConv(co);
                    if (pPrem + pIrm < costUnder) add(over, co);
                  }
                }
              }
              profile.conv = convSave;
              profile.medicalExpense = medSave;
              // The scan order: by amount ascending, the bracket target first at an equal amount (a stable sort of a list it heads).
              cands.sort((a, b) => a.c - b.c);
              // The bridge (spec B0.7): while a living partner is under 59.5 next year, a candidate converting more than the bracket
              // target is dropped when the penalty-free money left after it cannot cover the next four years (bridgeShort: before the
              // conversion seasons; `late` is kept for the trace only).
              const aliveA = !(isSurvivorPeriod && deceasedIsA),
                aliveB = !singlePerson && !(isSurvivorPeriod && deceasedIsB),
                young = Math.min(aliveA ? age : Infinity, aliveB ? ageB : Infinity);
              let bridge = null;
              if (young + 1 < 59.5) {
                const fullPremium = inputs.healthcareMode === 'state' ? premiumBeforeCredit(ctx, acaEligibleA, acaEligibleB, age, ageB, year, singlePerson, factor * medicalGrowth(ctx, year) * share) : 0;
                const status = flow >= 0 ? accountStatuses(ctx.inputs, { age, ageB, isSurvivorPeriod, deceasedIsA, workingA, workingB, retireAgeA, retireAgeB }) : wd.status,
                  need = bridgeNeed(ctx, { year, age: aliveA ? age : null, ageB: aliveB ? ageB : null, singlePerson, factor, reserveSpend, wagesTo: { retireAgeA, retireAgeB }, covered: fullPremium > 0 ? { a: acaEligibleA, b: acaEligibleB, paid: Math.min(1, Math.max(0, healthcare - medicarePaid) / fullPremium) } : null }),
                  view = { bal, accts: wd.accts, rothAccts: wd.rothAccts, seppActive: wd.seppActive, onlyPartner: -1, status };
                bridge = { accessible: penaltyFreeMoney(wd, status), freeTradShare: tradGroup(view, false).share, early: need.early, late: need.late };
                let bracketTotal = 0;
                for (const k of cands) if (k.target === null) bracketTotal = k.total;
                for (const k of cands)
                  if (k.c > conversionAmount)
                    // (PR 2 Task 5b: the extra dollars moved out of the traditional accounts are gross in a basis year)
                    k.dropped = bridgeShort({ accessible: bridge.accessible, extra: basisOn ? conversionGross(iraRatio, convDollars, seppActive, k.c) - convGross : k.c - conversionAmount, freeTradShare: bridge.freeTradShare, taxIncrease: k.total - bracketTotal, early: bridge.early });
              }
              const won = cands[pickConvTarget(cands)];
              // The shortlist entry (spec B0.11.2): the best-scoring candidate neither the bracket target nor none that the bridge did
              // not drop, whatever wins the year (a tie keeps the earlier in the scan order); none when there is no such candidate.
              let short = null;
              for (const k of cands) if (!k.dropped && k.target !== null && k.target !== 'none' && (short === null || k.score > short.score)) short = k;
              if (short !== null) convShortlist[age] = short.target;
              if (won.target === 'none') convNone[age] = true;
              if (planTr) planTr.conv = { candidates: cands, winner: won.target, bracketConv: conversionAmount, lambda: lamConv, bridge };
              if (won.target !== null) {
                // The sized phase (spec B5.1 step 3): a fresh converged iteration from the year's snapshot with the target held, seeded
                // from the year's own start seeds, as apply's first phase is (so apply reproduces it pass for pass). Its end makes the
                // natural record and runs the order, split and trial stages as for any natural year. The year's lambda stays held.
                convTarget = won.target;
                convIntents[age] = won.target;
                estTrad = prevDiscTraditional;
                estGain = prevTaxableGainGross;
                estSeA = prevSeHealthA;
                estSeB = prevSeHealthB;
                estInhA = prevInhA;
                estInhB = prevInhB;
                estShareA = 0;
                // Task 2f: a fresh phase from the year's start seeds starts with no hold, as apply's first phase of a sized year does
                if (testCtl.replayCheck) {
                  seedKey = 'replayCheckedSeedP1';
                  seedHold = seedHoldA = seedHoldB = Infinity;
                  seedShown = 0;
                }
                irmaaHold = Infinity;
                irmaaHoldA = Infinity;
                irmaaHoldB = Infinity;
                acaShown = 0;
                seHeld = false;
                seKind = 0;
                forcedPass = false;
                capPass = false;
                forcedPick = null;
                capPick = null;
                phaseUnresolved = false;
                passLog.length = 0;
                acaRetry = 0;
                secEst = secReal = secHold = secHoldA = secHoldB = NaN;
                secKept = false;
                phasePass = -1;
                continue;
              }
            }
          }
          if (trialIdx < 0) {
            // The order phase (see the phase notes above the loop). `orderYear`: this pass's record is the year's natural record
            // and is built whatever the lines (choose at the natural end of a year that tries the order; both modes at the end
            // of a kept order phase). `block`: the natural-done block below runs on this pass.
            // 4d: `startSplit`: the split stage starts at this end (`orderYear` then also says the record is built whatever the
            // lines). `canSplit` (item 3): this phase's year can carry the split, read at the end of the phase the stage starts
            // from (the natural year when no order phase starts, a kept order phase; a rejected one restores orderNat's).
            let startOrder = false,
              orderYear = false,
              block = true,
              startSplit = false;
            const canSplit = (splitLever || planSplits !== null) && twoReturns && conversionAmount === 0 && flow < 0 && wd.traditionalWithdrawn - rmd > 0 && wd.splittable && (splitLever || planSplits[age] != null);
            if (splitRun < 0) {
              // 4d, apply: the stage's starting record replayed after a split pass that drew nothing (below). The year is not a
              // split year (the share is ownerShareA0, no drawSplit): its record is built and the block runs the year's intent
              // lookup over the starting record's lines, as it would have with no split intent at this age.
              splitRun = 0;
              replaying = false;
              replayRec = null;
              orderYear = true;
            } else if (splitRun > 0) {
              if (planMode === 'apply' && flow >= 0) {
                // 4d, apply: a split pass that draws nothing is not a split (choose never keeps one: D7's ok requires a draw).
                // Counted skipped; the stage's starting record's final pass is replayed, and its end (above) runs the block.
                planStats.splitSkipped++;
                const r = splitNat.naturalRec;
                yearSplit = null;
                estShareA = r.estShareA;
                irmaaHold = r.irmaaHold;
                irmaaHoldA = r.irmaaHoldA;
                irmaaHoldB = r.irmaaHoldB;
                acaShown = r.acaShown;
                yearOrder = r.order;
                estTrad = r.estTrad;
                estGain = r.estGain;
                estSeA = r.estSeA;
                estSeB = r.estSeB;
                estInhA = r.estInhA;
                estInhB = r.estInhB;
                seHeld = r.seHeld;
                seKind = r.seKind;
                forcedPass = r.forced;
                capPass = r.capPicked;
                phaseUnresolved = r.unresolved;
                splitRun = -1;
                replayRec = r;
                replayKey = 'replayCheckedR2';
                replaying = true;
                continue;
              }
              // A split phase has converged (or ended in its forced pass). Its record is built below whatever the lines, and the
              // block builds its own lines at its realized share (R2 (a)) and, in choose, its own trials (none until then); in
              // apply the block runs the year's intent lookup over them (skipped at the stage's start).
              orderYear = true;
              trials = NO_PLANS;
            } else if (!orderRun) {
              const hasOrder = planOrders !== null && planOrders[age] === 'traditional';
              startOrder = wd.orderable && conversionAmount === 0 && (orderLever || hasOrder);
              // apply (A7, A13): an intent the path's year cannot carry (no stock-step draw with taxable and penalty-free
              // traditional left, or a conversion year) keeps the natural year.
              if (hasOrder) {
                planStats.orderYears++;
                if (!startOrder) planStats.orderSkipped++;
              }
              if (startOrder) {
                if (planMode === 'choose') orderYear = true;
                else block = false;
              } else {
                // 4d: no order phase: the split stage starts from the natural year (apply: an intent the year cannot carry is
                // skipped, and the year goes on as today)
                if (planSplits !== null && planSplits[age] != null) {
                  planStats.splitYears++;
                  if (!canSplit) planStats.splitSkipped++;
                }
                if (canSplit) {
                  startSplit = true;
                  orderYear = true;
                  if (planMode === 'apply') block = false;
                }
              }
            } else {
              // The order phase has converged (or ended in its forced pass).
              let kept;
              if (planMode === 'choose') {
                // Scored as a cliff trial is; kept only on a strict win with a draw, no unmet need and no extra home draw (A4).
                const nat = orderNat.naturalRec,
                  lam = lambdaOf(),
                  score = phaseScore(bal, lam, seSettled, seSettle, seSettled ? irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB) : irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB)),
                  ok = flow < 0 && wd.orderable && wd.need <= 1 && wd.homeDrawn <= nat.homeDrawn + 1;
                kept = ok && score > nat.score + 1;
                if (kept) orderIntents[age] = 'traditional';
                if (planTr) {
                  planTr.order = { natScore: nat.score, score, ok, kept };
                  planTr.orderBal = { ...bal }; // test-only: the order phase's end balances
                }
              } else {
                kept = true;
                planStats.orderApplied++;
                if (planTr) planTr.order = { kept };
              }
              if (kept) {
                orderYear = true;
                trials = NO_PLANS; // the kept phase's own trials (the block below), not the natural year's
                // 4d: the split stage starts from the kept order phase
                if (planSplits !== null && planSplits[age] != null) {
                  planStats.splitYears++;
                  if (!canSplit) planStats.splitSkipped++;
                }
                if (canSplit) {
                  startSplit = true;
                  if (planMode === 'apply') block = false;
                }
              } else {
                // choose: back to the natural year, its record and its trials; the split stage starts from it if the natural
                // pass could carry one (4d, before its trials or replay); otherwise its trials run, or with none its final pass
                // is replayed.
                block = false;
                yearOrder = null;
                naturalRec = orderNat.naturalRec;
                trials = orderNat.trials;
                if (orderNat.canSplit) startSplit = true;
                else if (trials.length) {
                  trialRecs = [];
                  next = 0;
                } else {
                  estTrad = naturalRec.estTrad;
                  estGain = naturalRec.estGain;
                  estSeA = naturalRec.estSeA;
                  estSeB = naturalRec.estSeB;
                  estInhA = naturalRec.estInhA;
                  estInhB = naturalRec.estInhB;
                  seHeld = naturalRec.seHeld;
                  seKind = naturalRec.seKind;
                  forcedPass = naturalRec.forced;
                  capPass = naturalRec.capPicked;
                  phaseUnresolved = naturalRec.unresolved;
                  yearSplit = naturalRec.split;
                  estShareA = naturalRec.estShareA;
                  irmaaHold = naturalRec.irmaaHold;
                  irmaaHoldA = naturalRec.irmaaHoldA;
                  irmaaHoldB = naturalRec.irmaaHoldB;
                  acaShown = naturalRec.acaShown;
                  replayRec = naturalRec;
                  replayKey = 'replayCheckedR3';
                  replaying = true;
                  continue;
                }
              }
            }
            if (orderYear) {
              // The year's natural record in an order year, whatever the lines: the inputs that replay its final pass, its score
              // (choose) and what the order phase or the trials start from (yearOrder: null for the natural year, 'traditional'
              // for a kept order phase).
              const lam = planMode === 'choose' ? lambdaOf() : null;
              naturalRec = natRec(lam ? healthcareRet + irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB) : null, lam ? phaseScore(bal, lam, seSettled, seSettle, seSettled ? irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB) : irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB)) : null, yearOrder);
            }
            if (splitRun > 0) {
              // 4d: a split phase's record. choose (D7): it counts only if it drew, left no need unmet and drew no more home
              // equity than the stage's starting record; apply keeps its phase always.
              if (planMode === 'choose') naturalRec.ok = flow < 0 && wd.need <= 1 && wd.homeDrawn <= splitNat.naturalRec.homeDrawn + 1;
              else {
                planStats.splitApplied++;
                if (planTr) {
                  planTr.split = { kept: true };
                  planTr.shareA = naturalRec.shareA;
                }
              }
            }
            // The natural year (or a kept order phase) has converged (or ended in its forced pass). Lines in reach of its MAGI:
            // from the MAGI with no discretionary draw and no conversion to the MAGI with the conversion plus REACH_GROSS_UP x
            // the need.
            if (block && flow < 0) {
              // created once a year, at the natural phase's end (a kept order phase keeps it: planTr.order)
              if (planTrace && planTr === null) planTr = { year };
              const lo = magiBase + ladderGain,
                hi = lo + conversionAmount + REACH_GROSS_UP * -flow,
                convA = conversionAmount * profile.ownerShareA;
              const intent = planMode === 'apply' && plan && plan.intents ? plan.intents[age] : null;
              // apply builds the year's lines only in a year with an intent (choose always).
              const lines =
                planMode === 'choose' || intent
                  ? magiThresholds(ctx, { year, filing, twoReturns, profile, preMagi: preConvMagi + conversionAmount, preMagiA: preMagiA + convA, preMagiB: preMagiB + conversionAmount - convA, acaEligibleA, acaEligibleB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, workingA: employerA, workingB: employerB, age, ageB, irmaa: { filing, a: medA || inYrA, b: medB || inYrB }, irmaaGrowth: inYrA || inYrB ? 1 : irmaaGrowth2, irmaaGrowthA: inYrA ? 1 : irmaaGrowth2, irmaaGrowthB: inYrB ? 1 : irmaaGrowth2, lo, hi })
                  : NO_THRESHOLDS;
              // test-only: each split phase's line count (R2 (a): a split phase builds its own lines)
              if (planTr && splitRun > 0) (planTr.splitLines || (planTr.splitLines = [])).push(lines.length);
              // The converged natural year as the eligibility tests read it (underEligible / fillEligible), the same for both modes.
              const natOf = intent || (planMode === 'choose' && lines.length) ? () => ({ natMagi: realizedMagi, natConv: conversionAmount, natTrad: wd.cappableTraditional, natGain: wd.cappableGain, lo, hi, canFill: freeTraditionalFills(wd) }) : null;
              if (intent) {
                // apply (spec section 6): follow the plan literally. The intent's line is looked up by id and return among the very
                // lines choose builds (same call, same lo / hi from the converged natural year); a line that does not exist this
                // year, a natural MAGI already on the plan's side, or a plan the year cannot carry keeps the natural year. One
                // exception: an IRMAA stay-under whose tier is under the year's floor stays under the next tier in reach (nextIrmaaTier).
                planStats.intentYears++;
                let t = lines.find((l) => l.id === intent.line && l.ret === intent.ret);
                if (!t && intent.kind === 'under' && lineFamily(intent.line) === 'irmaa') {
                  t = nextIrmaaTier(lines, intent);
                  if (t) planStats.nextTier++;
                }
                const nat = t ? natOf() : null;
                let trial = null;
                intentMiss = 'missed';
                if (!t) {
                  planStats.absent++;
                  intentMiss = 'absent';
                } else if (intent.kind === 'under') {
                  if (t.magi > realizedMagi) {
                    planStats.skippedSide++;
                    intentMiss = 'side';
                  } else if (!underEligible(t, nat)) planStats.skippedIneligible++;
                  else trial = underPlanOf(t);
                } else {
                  if (t.magi <= realizedMagi) {
                    planStats.skippedSide++;
                    intentMiss = 'side';
                  } else if (!fillEligible(t, nat)) planStats.skippedIneligible++;
                  else trial = fillPlanOf(t);
                }
                if (trial) {
                  if (!orderYear) naturalRec = natRec(null, null, null);
                  trials = [trial];
                  trialRecs = [];
                  next = 0;
                }
              }
              if (planMode === 'choose' && lines.length) {
                trials = yearPlanCandidates({ thresholds: lines, ...natOf(), gain: taxableGainGross, magiBase, premiumAt: costAt, irmaaAt });
                if (planTr) {
                  // test-only: what the stay-under eligibility read (underEligible)
                  planTr.natTrad = wd.cappableTraditional;
                  planTr.natGain = wd.cappableGain;
                }
                // The natural year's record: the inputs that replay its final pass, its score and what the trials start from
                // (an order year built it above).
                if (!orderYear) {
                  const lam = trials.length ? lambdaOf() : null;
                  naturalRec = natRec(healthcareRet + irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB), lam ? phaseScore(bal, lam, seSettled, seSettle, seSettled ? irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB) : irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB)) : null, null);
                }
                if (trials.length) {
                  trialRecs = [];
                  next = 0;
                } else if (planTr) planTr.candidates = [{ kind: 'none', magi: realizedMagi, realized: realizedMagi, label: '', conversion: conversionAmount, cliffCost: naturalRec.cliffCost, score: null, ok: true }];
              }
            }
            if (splitRun > 0 && planMode === 'choose') {
              // 4d, choose: A-first's end starts B-first (seeded as A was); B-first's end keeps one of the stage's starting record,
              // A and B (D7: pro rata wins every tie, A beats B only by more than $0). A kept split is the year's natural record
              // (its trials run, it seeds the next year); the kept record's trials run, or with none its final pass is replayed
              // unless it is B's (the pass that just ran).
              const rec = naturalRec;
              rec.trials = trials;
              next = -1;
              if (splitRun === 1) {
                splitRecA = rec;
                naturalRec = splitNat.naturalRec;
                splitRun = 2;
                yearSplit = 1;
                estShareA = 0;
                yearOrder = naturalRec.order;
                estTrad = naturalRec.realizedTrad;
                estGain = naturalRec.gain;
                estSeA = naturalRec.seA;
                estSeB = naturalRec.seB;
                estInhA = naturalRec.inhA;
                estInhB = naturalRec.inhB;
                if (testCtl.replayCheck) {
                  seedKey = 'replayCheckedSeedP2';
                  seedHold = naturalRec.irmaaHold;
                  seedHoldA = naturalRec.irmaaHoldA;
                  seedHoldB = naturalRec.irmaaHoldB;
                  seedShown = naturalRec.acaShown;
                }
                irmaaHold = naturalRec.irmaaHold;
                irmaaHoldA = naturalRec.irmaaHoldA;
                irmaaHoldB = naturalRec.irmaaHoldB;
                acaShown = naturalRec.acaShown;
                seHeld = false;
                seKind = 0;
                forcedPass = false;
                capPass = false;
                forcedPick = null;
                capPick = null;
                phaseUnresolved = false;
                passLog.length = 0;
                acaRetry = 0;
                secEst = secReal = secHold = secHoldA = secHoldB = NaN;
                secKept = false;
                phasePass = -1;
                continue;
              }
              const nat = splitNat.naturalRec,
                recA = splitRecA;
              let best = nat;
              if (recA.ok && recA.score > best.score + 1) best = recA;
              if (rec.ok && rec.score > best.score + (best === nat ? 1 : 0)) best = rec;
              if (planTr) {
                planTr.split = { natScore: nat.score, scoreA: recA.score, scoreB: rec.score, okA: recA.ok, okB: rec.ok, kept: best !== nat };
                planTr.shareA = best.shareA;
              }
              naturalRec = best;
              trials = best === nat ? splitNat.trials : best.trials;
              if (best !== nat) splitIntents[age] = best === recA ? 'A' : 'B';
              if (trials.length) {
                trialRecs = [];
                next = 0;
              } else if (best !== rec) {
                yearSplit = best.split;
                estShareA = best.estShareA;
                irmaaHold = best.irmaaHold;
                irmaaHoldA = best.irmaaHoldA;
                irmaaHoldB = best.irmaaHoldB;
                acaShown = best.acaShown;
                yearOrder = best.order;
                estTrad = best.estTrad;
                estGain = best.estGain;
                estSeA = best.estSeA;
                estSeB = best.estSeB;
                estInhA = best.estInhA;
                estInhB = best.estInhB;
                seHeld = best.seHeld;
                seKind = best.seKind;
                forcedPass = best.forced;
                capPass = best.capPicked;
                phaseUnresolved = best.unresolved;
                replayRec = best;
                replayKey = 'replayCheckedR4';
                replaying = true;
                continue;
              }
            }
            if (startSplit) {
              // 4d: start the split stage: a fresh iteration from the year's snapshot, seeded from the starting record as a trial
              // is, its share estimate at the first partner's (1 for A, 0 for B). choose runs A first; apply its intent's
              // partner. The starting record and (choose) its trials are saved for the stage's end.
              if (planTrace && planTr === null) planTr = { year };
              splitNat = { naturalRec, trials: planMode === 'choose' ? trials : NO_PLANS };
              next = -1;
              splitRun = 1;
              yearSplit = planMode === 'choose' || planSplits[age] === 'A' ? 0 : 1;
              estShareA = yearSplit === 0 ? 1 : 0;
              yearOrder = naturalRec.order;
              estTrad = naturalRec.realizedTrad;
              estGain = naturalRec.gain;
              estSeA = naturalRec.seA;
              estSeB = naturalRec.seB;
              estInhA = naturalRec.inhA;
              estInhB = naturalRec.inhB;
              if (testCtl.replayCheck) {
                seedKey = 'replayCheckedSeedP3';
                seedHold = naturalRec.irmaaHold;
                seedHoldA = naturalRec.irmaaHoldA;
                seedHoldB = naturalRec.irmaaHoldB;
                seedShown = naturalRec.acaShown;
              }
              irmaaHold = naturalRec.irmaaHold;
              irmaaHoldA = naturalRec.irmaaHoldA;
              irmaaHoldB = naturalRec.irmaaHoldB;
              acaShown = naturalRec.acaShown;
              seHeld = false;
              seKind = 0;
              forcedPass = false;
              capPass = false;
              forcedPick = null;
              capPick = null;
              phaseUnresolved = false;
              passLog.length = 0;
              acaRetry = 0;
              secEst = secReal = secHold = secHoldA = secHoldB = NaN;
              secKept = false;
              phasePass = -1;
              continue;
            }
            if (startOrder) {
              // Start the order phase: a fresh iteration from the year's snapshot, the draw traditional-first, seeded from the
              // natural year as a trial is. choose saves the natural record and its trials (restored if the order is not kept).
              if (planMode === 'choose') {
                orderNat = { naturalRec, trials, canSplit };
                next = -1;
                if (planTr) planTr.natBal = { ...bal }; // test-only: the natural year's end balances
              } else if (planTrace) planTr = { year };
              orderRun = true;
              yearOrder = 'traditional';
              if (testCtl.replayCheck) {
                seedKey = 'replayCheckedSeedP4';
                seedHold = irmaaHold;
                seedHoldA = irmaaHoldA;
                seedHoldB = irmaaHoldB;
                seedShown = acaShown;
              }
              // hold: kept (Task 2f: in choose the live pass is the one naturalRec was just built from; in apply no naturalRec is
              // built here, so naturalRec's holds would be a stale record's)
              estTrad = realizedTrad;
              estGain = taxableGainGross;
              estSeA = seRealA;
              estSeB = seRealB;
              estInhA = inhRealA;
              estInhB = inhRealB;
              seHeld = false;
              seKind = 0;
              forcedPass = false;
              capPass = false;
              forcedPick = null;
              capPick = null;
              phaseUnresolved = false;
              passLog.length = 0;
              acaRetry = 0;
              secEst = secReal = secHold = secHoldA = secHoldB = NaN;
              secKept = false;
              phasePass = -1;
              continue;
            }
          } else if (planMode === 'apply') {
            // apply: the plan's trial is done. Kept if it met its plan and left no need unmet (no lambda, no score, no healthcare
            // test: spec section 6); otherwise the natural year's final pass is replayed, as choose replays a non-last winner.
            // met is choose's predicate (planMet, R1 (a)): a per-return intent is judged on its own return too.
            let met;
            if (twoReturns && yearPlan.ret !== 'H') {
              const [mA, mB] = returnMagis(profile, traditionalGross, taxableGainGross, inhRealA, inhRealB);
              met = planMet(yearPlan, realizedMagi, mA, mB);
            } else met = planMet(yearPlan, realizedMagi, 0, 0);
            if (met && wd.need <= 1) {
              planStats.applied++;
              if (yearPlan.kind === 'under') planStats.rothShift += rothWithdrawn - naturalRec.roth;
              if (yearPlan.kind === 'under' && lineFamily(yearPlan.id) === 'irmaa' && yearPlan.ret === 'H')
                irmaaChecks.push({ y: year + 2, filing, nat: irmaaMagiOf(naturalRec.realized, irmaaSsH, filing), trial: irmaaMagiOf(realizedMagi, irmaaSsH, filing) });
            } else {
              planStats.fallback++;
              yearPlan = NO_PLAN;
              estTrad = naturalRec.estTrad;
              estGain = naturalRec.estGain;
              estSeA = naturalRec.estSeA;
              estSeB = naturalRec.estSeB;
              estInhA = naturalRec.estInhA;
              estInhB = naturalRec.estInhB;
              seHeld = naturalRec.seHeld;
              seKind = naturalRec.seKind;
              forcedPass = naturalRec.forced;
              capPass = naturalRec.capPicked;
              phaseUnresolved = naturalRec.unresolved;
              yearOrder = naturalRec.order;
              yearSplit = naturalRec.split;
              estShareA = naturalRec.estShareA;
              irmaaHold = naturalRec.irmaaHold;
              irmaaHoldA = naturalRec.irmaaHoldA;
              irmaaHoldB = naturalRec.irmaaHoldB;
              acaShown = naturalRec.acaShown;
              replayRec = naturalRec;
              replayKey = 'replayCheckedR5';
              replaying = true;
              continue;
            }
          } else {
            // A trial's iteration is done: record it. It counts only if it met its plan (a cap limits penalty-free traditional draws
            // and stock-account taxable sales only, so the ladder gain, the bond reserve, the bond refill, early
            // Roth earnings and the release can carry MAGI over the line), left no need unmet and saves more than $1
            // of premium plus IRMAA against the natural year (13.7 B: a real cliff, not a bet on this year's tax rate).
            // met (R1 (a)): a per-return intent (ret A / B) is also judged on its own return's MAGI (planMet, as in apply).
            let met;
            if (twoReturns && yearPlan.ret !== 'H') {
              const [mA, mB] = returnMagis(profile, traditionalGross, taxableGainGross, inhRealA, inhRealB);
              met = planMet(yearPlan, realizedMagi, mA, mB);
            } else met = planMet(yearPlan, realizedMagi, 0, 0);
            const lam = lambdaOf(),
              cliffCost = healthcareRet + irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB);
            trialRecs.push({ plan: yearPlan, estTrad, estGain, estSeA, estSeB, estInhA, estInhB, inhA: inhRealA, inhB: inhRealB, seHeld, seKind, forced: forcedPass, capPicked: capPass, unresolved: phaseUnresolved, conversion: conversionAmount, realized: realizedMagi, roth: rothWithdrawn, cliffCost, order: yearOrder, ok: met && wd.need <= 1 && naturalRec.cliffCost - cliffCost > 1, score: phaseScore(bal, lam, seSettled, seSettle, seSettled ? irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB, pairA, pairB) : irmaaAt(traditionalGross, taxableGainGross, inhRealA, inhRealB)), split: yearSplit, estShareA, irmaaHold, irmaaHoldA, irmaaHoldB, acaShown, shareA: profile.ownerShareA });
            if (trialIdx + 1 < trials.length) next = trialIdx + 1;
            else {
              let best = naturalRec;
              for (const t of trialRecs) if (t.ok && t.score > best.score + (best === naturalRec ? 1 : 0)) best = t;
              if (planTr) {
                planTr.candidates = [naturalRec, ...trialRecs].map((t) => ({ kind: t.plan.kind, magi: t.plan.kind === 'none' ? t.realized : t.plan.magi, realized: t.realized, label: t.plan.label, conversion: t.conversion, cliffCost: t.cliffCost, score: t.score, ok: t.ok }));
                planTr.chosenScore = best.score;
              }
              // The winning intent, recorded once.
              if (best !== naturalRec) intents[age] = { kind: best.plan.kind, line: best.plan.id, ret: best.plan.ret };
              // Task 2g: the superset's intent (the winner, else the met trial that cuts premium plus IRMAA the most)
              let alt = best !== naturalRec ? best : null;
              if (alt === null) for (const t of trialRecs) if (t.ok && (alt === null || t.cliffCost < alt.cliffCost)) alt = t;
              if (alt !== null) altIntents[age] = { kind: alt.plan.kind, line: alt.plan.id, ret: alt.plan.ret };
              if (best !== trialRecs[trialRecs.length - 1]) {
                // Replay the winner's final pass from the snapshot: same plan, same estimates, same forced flag.
                yearPlan = best.plan;
                estTrad = best.estTrad;
                estGain = best.estGain;
                estSeA = best.estSeA;
                estSeB = best.estSeB;
                estInhA = best.estInhA;
                estInhB = best.estInhB;
                seHeld = best.seHeld;
                seKind = best.seKind;
                forcedPass = best.forced;
                capPass = best.capPicked;
                phaseUnresolved = best.unresolved;
                yearOrder = best.order;
                yearSplit = best.split;
                estShareA = best.estShareA;
                irmaaHold = best.irmaaHold;
                irmaaHoldA = best.irmaaHoldA;
                irmaaHoldB = best.irmaaHoldB;
                acaShown = best.acaShown;
                replayRec = best;
                replayKey = 'replayCheckedR6';
                replaying = true;
                continue;
              }
            }
          }
          if (next >= 0) {
            // Start a trial: a fresh iteration from the year's snapshot with the plan held, seeded from the natural year.
            trialIdx = next;
            yearPlan = trials[next];
            yearOrder = naturalRec.order;
            // 4d (item 6): a trial from a kept split draws its first partner first, its share estimate at the record's realized share
            yearSplit = naturalRec.split;
            estShareA = naturalRec.shareA;
            estTrad = naturalRec.realizedTrad;
            estGain = naturalRec.gain;
            estSeA = naturalRec.seA;
            estSeB = naturalRec.seB;
            estInhA = naturalRec.inhA;
            estInhB = naturalRec.inhB;
            if (testCtl.replayCheck) {
              seedKey = 'replayCheckedSeedP5';
              seedHold = naturalRec.irmaaHold;
              seedHoldA = naturalRec.irmaaHoldA;
              seedHoldB = naturalRec.irmaaHoldB;
              seedShown = naturalRec.acaShown;
            }
            irmaaHold = naturalRec.irmaaHold;
            irmaaHoldA = naturalRec.irmaaHoldA;
            irmaaHoldB = naturalRec.irmaaHoldB;
            acaShown = naturalRec.acaShown;
            seHeld = false;
            seKind = 0;
            forcedPass = false;
            capPass = false;
            forcedPick = null;
            capPick = null;
            phaseUnresolved = false;
            passLog.length = 0;
            acaRetry = 0;
            secEst = secReal = secHold = secHoldA = secHoldB = NaN;
            secKept = false;
            phasePass = -1;
            continue;
          }
        }
        // The kept phase's statistics only.
        if (forcedPass && flow < 0) magiStats.forced++;
        if (capPass) magiStats.capPicked++;
        if (phaseUnresolved) magiStats.unresolved++;
        if (seKind === 1) magiStats.seFixed++;
        else if (seKind === 2) magiStats.seAlternative++;
        // Batch 5 step 5b piece 3: a sized year, once, at its kept pass: carried, or converted the user's bracket instead.
        if (convTarget !== null) {
          planStats.convYears++;
          if (convFell) planStats.convFellBack++;
          else planStats.convApplied++;
        }
        // Next year's natural phase is seeded from this year's natural draw, as the `off` year would be; in a year whose order phase
        // was kept, the order phase is the natural record (A3).
        prevDiscTraditional = naturalRec ? naturalRec.realizedTrad : realizedTrad;
        prevTaxableGainGross = naturalRec ? naturalRec.gain : taxableGainGross;
        prevSeHealthA = naturalRec ? naturalRec.seA : seRealA;
        prevSeHealthB = naturalRec ? naturalRec.seB : seRealB;
        prevInhA = naturalRec ? naturalRec.inhA : inhRealA;
        prevInhB = naturalRec ? naturalRec.inhB : inhRealB;
        if (phased && planTr) {
          planTr.movedSample = yearLambda ? yearLambda.movedSample : false;
          planTr.lambdaNeed = yearLambda ? yearLambdaNeed : null;
          planTr.lambda = yearLambda ? yearLambda.lambda : null;
          planTr.tauGain = yearLambda ? yearLambda.tauGain : null; // test-only (the order phase's score, re-checked by hand)
          planTr.intent = (intents && intents[age]) || null;
          planTrace.push(planTr);
        }
        irmaaMagiHistory[year] = irmaaMagiOf(realizedMagi, irmaaSsH, filing);
        if (twoReturns) {
          [magiHistoryA[year], magiHistoryB[year]] = returnMagis(profile, traditionalGross, taxableGainGross, inhRealA, inhRealB);
          irmaaMagiHistoryA[year] = irmaaMagiOf(magiHistoryA[year], profile.ssA || 0, irmaaStA);
          irmaaMagiHistoryB[year] = irmaaMagiOf(magiHistoryB[year], profile.ssB || 0, 'single');
        }
        // Withdrawal timing (f > 0): applied once, after the year converged, so it is not income, tax or MAGI (balances.js). The
        // surplus credits leave out the share of the surplus the RMD and the scheduled inherited draw paid (December money). The rest
        // of that December money paid for the year's spending (income pays it first; a surplus is December money first), so it is
        // timed: `spentShare` of the RMD (by bucket) and of each inherited account's draw. It reads `flow`, not `flowOwn`: it is the
        // complement of surplusScale, which reads the flow with the carry (the flowOwn rule is for the guardrail and the records).
        // Months PR 2 (deposit timing): in a year with month-dated pay (a boundary year of a partner's main pay, or a month-dated
        // stream with cash) the deposits earn their own fractions: fContribA / fContribB over each partner's earned pay (the main
        // pay by runs of months, basePayTimed; the contributing streams) and fSurplus over the year's cash income. Every source
        // without months is f. Otherwise (every plan without row months) all three are timingF itself.
        let timingGrowth = 0,
          timingUnpaid = 0; // spending that only growth the money missed would have paid
        if (timingF !== 0) {
          let fContribA = timingF, fContribB = timingF, fSurplus = timingF;
          if (bA || bB || stMonthCash > 0) {
            const from = stub ? startMonth : 1,
              timedA = bA ? basePayTimed(inputs, 'A', age, from, timingF) * incomeFactor : payA * timingF,
              timedB = bB ? basePayTimed(inputs, 'B', ageB, from, timingF) * incomeFactor : payB * timingF;
            // a partner with no month-dated pay keeps timingF itself
            if (bA || stMonthContribCashA > 0) {
              const d = payA + stContribCashA;
              if (d !== 0) fContribA = (timedA + stMonthContribTimedA + (stContribCashA - stMonthContribCashA) * timingF) / d;
            }
            if (bB || stMonthContribCashB > 0) {
              const d = payB + stContribCashB;
              if (d !== 0) fContribB = (timedB + stMonthContribTimedB + (stContribCashB - stMonthContribCashB) * timingF) / d;
            }
            const other = extraIncome - stMonthCash + ssCash + pensionCash + uiA + uiB + lumpFlow + loanCash + inv.ordinary + inv.qualified,
              d = payA + payB + extraIncome + ssCash + pensionCash + uiA + uiB + lumpFlow + loanCash + inv.ordinary + inv.qualified;
            if (d !== 0) fSurplus = (timedA + timedB + stMonthTimed + other * timingF) / d;
          }
          const surplusScale = flow > 0 ? Math.max(0, flow - rmd - inhDraw) / flow : 0;
          const decMoney = rmd + inhDraw,
            spentShare = decMoney > 0 ? (decMoney - Math.min(decMoney, Math.max(0, flow))) / decMoney : 0;
          timingGrowth = applyWithdrawalTiming(wd, timingF, stockReturn, bondReturn, hysaY, rmd, inh === null ? 0 : wd.inheritedGrossA + wd.inheritedGrossB,
            cfCashTopUp * surplusScale, cfToBonds * surplusScale, cfToTaxable * surplusScale, acctContrib, bdOn ? bdA : 0, bdOn ? bdB : 0,
            rmdFromStock * spentShare, (rmd - rmdFromStock) * spentShare, fContribA, fContribB, fSurplus);
          if (inh !== null && inhDraw > 0 && spentShare > 0) {
            // A closed account (its deadline year) cannot take its part: that part comes out of taxable, where the lump went.
            const inhRate = stockReturn * timingF,
              placed = inheritedTimingLoss(inh, bal, spentShare, inhRate),
              unplaced = inhDraw * spentShare * inhRate + placed,
              taxable0 = bal.taxable;
            if (unplaced !== 0) {
              bal.taxable = Math.max(0, bal.taxable - unplaced);
              bal.taxableBasis = basisAfterMissedGrowth(taxable0, bal.taxable, bal.taxableBasis);
            }
            timingGrowth += placed + (bal.taxable - taxable0);
            // what taxable could not hold: the household's other accounts
            if (unplaced > taxable0) {
              const rest = unplaced - taxable0,
                left = chargeTimingLoss(wd, rest, rmd, wd.inheritedGrossA + wd.inheritedGrossB);
              timingGrowth -= rest - left;
              wd.timingUnplaced += left;
            }
          }
          // No account of the household holds the rest: the inherited accounts pay it, then the home, and what is left was not there to
          // spend (the withdrawals' own last steps).
          if (wd.timingUnplaced > 0) {
            let rest = wd.timingUnplaced;
            if (inh !== null) {
              const taken = inheritedCharge(inh, bal, rest);
              timingGrowth -= taken;
              rest -= taken;
            }
            if (rest > 0) {
              const unpaid = uncountDraws(wd, rest, timingF, stockReturn, bondReturn, hysaY, rmd, wd.inheritedGrossA + wd.inheritedGrossB),
                home = takeHomeEquity(wd, unpaid);
              timingGrowth -= unpaid;
              wd.homeDrawn += home;
              timingUnpaid = unpaid - home;
              if (wd.homeDrawn > 1 && homeDrawAge === null) homeDrawAge = age;
              if (Math.max(0, wd.need) + timingUnpaid > 1 && !depletedAge) depletedAge = age;
            }
          }
        }
        // The HSA's own timing is in its year end already (hsaYear): what its deposits and payments changed joins the total.
        if (hsaOn && timingF !== 0) timingGrowth += (hsaOwnA + hsaOwnB + hsaErA + hsaErB - hsaPaid) * stockReturn * timingF;
        bal.mortgage = Math.max(0, bal.mortgage);
        // Survivor years: loanPaymentForYear pays every loan off in the death year, so nothing is owed from then on.
        if (ladder.bridgeTarget > 0 && year === bondReadoutYear) bridgeAtRetirement = bridgeHeld(bal);
        const loanBalance = isSurvivorPeriod ? 0 : loans.reduce((sum, l) => sum + (l.balances[year] || 0), 0),
          bonds = bal.bondTaxable + bal.bondTraditional + bal.bondRoth,
          investableHousehold = bal.taxable + bonds + bal.traditional + bal.roth + bal.cash,
          // E1e: the open inherited accounts are investable (appended: a legacy year is the same double).
          investableBase = inh === null ? investableHousehold : investableHousehold + bal.inheritedTrad + bal.inheritedRoth,
          investable = hsaOn ? investableBase + (bal.hsaA + bal.hsaB) : investableBase,
          homeEquity =
            inputs.tenure === 'own' || inputs.tenure === 'rentThenBuy'
              ? Math.max(0, bal.home - bal.mortgage)
              : 0,
          // PR 7: the other assets held at the year's end count in net worth (appended, only in a run with assets)
          total = assetRun === null ? investable + homeEquity - loanBalance : investable + homeEquity - loanBalance + assetRun.held;
        // The state basis at the year end: the year's draws take it first (a conversion too, where the state taxes one), then the
        // year's taxed contributions join it.
        if (profile.stateAddOn) {
          const drawn = Math.max(0, traditionalGross - (stateYearRule.retirement.conversionExempt ? conversionAmount : 0)),
            shareA = onePerson ? 1 : profile.ownerShareA;
          stateBasis[0] = Math.max(0, profile.stateBasisA - Math.max(0, profile.rmdA) - drawn * shareA) + profile.stateAddA;
          stateBasis[1] = Math.max(0, profile.stateBasisB - Math.max(0, profile.rmdB) - drawn * (1 - shareA)) + profile.stateAddB;
        }
        const row = {
          age,
          ageB,
          year,
          taxable: bal.taxable,
          bonds,
          traditional: inh === null ? bal.traditional : bal.traditional + bal.inheritedTrad,
          roth: inh === null ? bal.roth : bal.roth + bal.inheritedRoth,
          cash: bal.cash,
          homeEquity,
          loanBalance,
          loanRatios,
          investable,
          total,
          working,
          workingA,
          workingB,
          conversionAmount,
          mixCandidate: resolvedMixCandidate,
          magiProxy: realizedMagi,
          expenses,
          tax: totalTax,
          income: totalIncome,
          wages,
          ss: ssCash,
          pension: pensionCash,
          rmd,
          sepp72: sepp72A + sepp72B,
          earlyPenalty,
          traditionalWithdrawn: wd.traditionalWithdrawn, // (read off wd: uncountDraws may have lowered them since the pass)
          taxableWithdrawn: wd.taxableWithdrawn,
          rothWithdrawn: wd.rothWithdrawn,
          housing,
          healthcare,
          ltc,
          loanPayment,
          extraExpense,
          lumpExpense,
          baseSpend,
          // The cash-flow chart (display only; spec 5.2): cash outside the flow (one-time cash, the inherited Roth payout), the
          // surplus's top-up or the deficit year's kept fill proceeds and forced refund, where the surplus was reinvested, the
          // employee contributions, the tax part of the reserve sales and the need no account covered.
          cashWithdrawn: wd.cashWithdrawn,
          homeWithdrawn: wd.homeDrawn,
          cashTopUp: oneTimeAmount + inhRothPayout + (flow >= 0 ? cfCashTopUp : wd.cashKept + cfForcedCash),
          reinvested: cfReinvested,
          toBondReserve: cfToBonds,
          contributions: traditionalContrib + rothContrib,
          // The Sankey redesign (display only; task 1): the contribution split, the employer's contribution and the payroll premiums.
          contribTraditional: traditionalContrib,
          contribRoth: rothContrib,
          employerContrib: employerMatch,
          payrollPremiums: healthPremiumA + healthPremiumB + streams.premiumA + streams.premiumB,
          oneTimeCash: oneTimeAmount,
          // PR 6: the cash the loans starting this year brought in (in the year's flow)
          loanCash,
          inheritedRothPayout: inhRothPayout,
          taxableSaleForTax: cfLadderTax + wd.saleForTax,
          shortfall: (flow < 0 && wd.need > 0 ? wd.need : 0) + timingUnpaid,
        };
        // PR 5: a year that pays an unemployment benefit carries it (household, A's, B's; in row.wages too). Only then: a key on
        // every row would change every row's shape.
        // Months PR 1: a stub year 0 carries its share of a year (only then: readers use row.share ?? 1).
        if (stub) row.share = share;
        if (preTax > 0) row.preStartTaxPaid = preTax;
        // A run with medical care costs carries the year's (in `expenses`); a run with an HSA its year-end balance, what it paid, the
        // own contributions (out of `wages`) and the employers'.
        if (careOn) row.medicalCare = care;
        if (hsaOn) {
          row.hsaBalance = bal.hsaA + bal.hsaB;
          row.hsaPaid = hsaPaid;
          row.hsaContrib = hsaOwnA + hsaOwnB;
          row.hsaEmployer = hsaErA + hsaErB;
        }
        if (uiA + uiB > 0) {
          row.unemploymentBenefit = uiA + uiB;
          row.unemploymentBenefitA = uiA;
          row.unemploymentBenefitB = uiB;
        }
        // PR 7: a run with assets carries their fields (the held values, the purchase, the carrying cost, the sale and its gain);
        // a year whose sale pays a named loan off carries the payoff, and a sale year the list of its sales (the Sankey's split).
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
        // E1e: a year with an open or paid-out inherited account carries its fields; the draw is also a traditional withdrawal.
        if (inh !== null && INH_OUT.any) {
          row.inheritedTrad = bal.inheritedTrad;
          row.inheritedRoth = bal.inheritedRoth;
          row.inheritedDraw = inhDraw;
          if (inhDraw > 0) row.traditionalWithdrawn += inhDraw;
        }
        // IRC 219(g): a traditional IRA contribution year carries the deduction it got, the nondeductible rest and (when the
        // deduction was limited) the final pass's 219(g) MAGI.
        if (iraTradA + iraTradB > 0) {
          row.iraDeducted = iraTradA + iraTradB - iraNdA - iraNdB;
          row.iraNondeductible = iraNdA + iraNdB;
          if (iraOn) row.iraMagi = iraMagi;
        }
        // PR 2: a year with IRA basis at its start, or that adds some, carries the basis at its end (A + B) and the basis its
        // outflows recovered (the tax-free dollars out); a basis year with an RMD carries the RMD's taxable part.
        if (basisOn || iraAdd > 0 || (bdOn && bdA + bdB > 0)) {
          row.iraBasis = iraBasis[0] + iraBasis[1];
          row.iraBasisRecovered = iraRecovered;
          if (basisOn && rmd > 0) row.rmdTaxable = rmdTaxA + rmdTaxB;
          // Task 5b: the conversion's gross (the dollars moved to Roth); conversionAmount is its taxable part
          if (basisOn) row.conversionGross = convGross;
        }
        // IRC 408A(c)(3): a year whose Roth IRA contribution is over the income limit carries the part over it (A + B, and each
        // partner's) and the MAGI the limit read (A's on two returns, when A contributes).
        if (rothOverA + rothOverB > 0) {
          row.rothIraOver = rothOverA + rothOverB;
          row.rothIraOverA = rothOverA;
          row.rothIraOverB = rothOverB;
          row.rothIraViaA = bdOnA ? rothOverA : 0; // through the backdoor, and the taxable part of it
          row.rothIraViaB = bdOnB ? rothOverB : 0;
          row.rothIraTaxedA = bdOnA && rothOverA > 0 ? bdTaxA : 0;
          row.rothIraTaxedB = bdOnB && rothOverB > 0 ? bdTaxB : 0;
          row.rothIraMagi = rothMagi;
        }
        // PR 3: a backdoor year carries the gross converted (A + B) and its taxable part; row.iraBasis above is after the move.
        if (bdOn && bdA + bdB > 0) {
          row.backdoor = bdA + bdB;
          row.backdoorTaxable = bdTaxA + bdTaxB;
        }
        // B5 (spec 6.5): the 162(l) carry the year received (only when non-zero).
        if (seCarryIn !== 0) row.seSettlementIn = seCarryIn;
        // B5 (spec 6.4): a settled year's return (flat scalars, only in those rows): the settled pair, the return's premium and tax,
        // and the settlement (next year's carry). healthcare and tax stay as paid.
        if (seSettled) {
          row.seDeductionA = seRealA;
          row.seDeductionB = seRealB;
          row.healthcareSettled = healthcareRet;
          row.taxSettled = taxSettled;
          row.seSettlement = seSettle;
        }
        // Historical and scenario rows also carry the running inflation factor (real-dollar charts divide by it).
        if (rowFactor) {
          row.cumFactor = factor;
          row.endFactor = factor * (1 + yearInflation); // the prices its year-end balances are read at
        }
        // Withdrawal timing: the year's growth change from it, on a row of a run with the setting on only (an 'end' run's rows are those of the code before the setting).
        if (timingF !== 0) row.timingGrowth = timingGrowth;
        if (twoReturns) {
          row.magiA = magiHistoryA[year];
          row.magiB = magiHistoryB[year];
        }
        // US V335 (display only): a year whose premium Medicaid covers ('income': its work rule met by the year's income), else absent.
        const medicaid = medicaidYear(ctx, acaEligibleA, acaEligibleB, singlePerson, isSurvivorPeriod, twoReturns, realizedMagi, magiHistoryA[year], magiHistoryB[year], year);
        if (medicaid !== '') row.medicaid = medicaid;
        // The estimated premium before any credit and what the plan pays of it (display only), for a whole year: on the rows of a plan that
        // estimates it, while somebody is on the market.
        if (inputs.healthcareMode === 'state' && (acaEligibleA || acaEligibleB)) {
          const price = factor * medicalGrowth(ctx, year);
          row.premiumFullA = premiumBeforeCredit(ctx, acaEligibleA, false, age, ageB, year, singlePerson, price);
          row.premiumFullB = premiumBeforeCredit(ctx, false, acaEligibleB, age, ageB, year, singlePerson, price);
          row.premiumFull = row.premiumFullA + row.premiumFullB;
          row.premiumPaid = Math.min(row.premiumFull, Math.max(0, healthcare - medicarePaid) / share);
        }
        // E3 (spec 5.6): a year whose IRMAA charge an appeal lowered (flat scalars, only in those rows: historical_parity
        // compares non-numbers with !==).
        if (appealYrA >= 0) {
          row.irmaaAppealYearA = taxYearOf(ctx, appealYrA);
          row.irmaaAppealKindA = irmaaAppealKind(appeal.eventA, year, appealYrA);
        }
        if (appealYrB >= 0) {
          row.irmaaAppealYearB = taxYearOf(ctx, appealYrB);
          row.irmaaAppealKindB = irmaaAppealKind(appeal.eventB, year, appealYrB);
        }
        if (yearPlan.kind !== 'none') {
          // Phased year: the label says only what happened: the kept pass's realized MAGI met the plan (a missed plan is counted).
          // planMet as choose and apply judge it; the return MAGIs were written above (an A / B plan exists only in a two-return year).
          if (yearPlan.ret === 'H' ? planMet(yearPlan, realizedMagi, 0, 0) : planMet(yearPlan, realizedMagi, magiHistoryA[year], magiHistoryB[year]))
            row.cliffChoice = (yearPlan.kind === 'under' ? 'stayed under ' : 'filled to ') + yearPlan.label;
          else magiStats.planMissed++;
        }
        // Display only (sim.cliffMissed): a year the plan names and the run did not carry out, by Partner A's age: 'side' (already on the plan's
        // side of the line, so nothing to do), 'missed' (the line was there and the year could not be put on its side) or 'absent' (no such
        // line that year, or a year that draws nothing, which has nothing to steer).
        if (cliffMissed !== null && row.cliffChoice === undefined && plan.intents[age]) cliffMissed[age] = intentMiss || 'absent';
        // Batch 5 step 5b piece 3 (review I-5): a sized year's target as the kept pass carried it (a stay-under trial that won
        // converts nothing and shows the target; cliffChoice says why), or the fallback.
        if (convTarget !== null) row.convChoice = convFell ? CONV_FELL_CHOICE : convChoiceOf(convTarget);
        // S4 Task 10 (rulings 1, 4, 5; card-only: no engine path reads them): the limit that held the kept pass's conversion below the
        // bracket fill, and a conversion in a year already over an ACA 400% line before it (both decided in the conversion block);
        // R2-2 (card-only too): why a window year that nothing held converts under $1 ('full' / 'locked' / 'empty').
        if (heldKind !== '') row.convHeldBy = heldKind;
        if (zeroKind !== '') row.convZeroBy = zeroKind;
        if (overAca) row.convOverAca = true;
        // Batch 5 step 4c: a year whose kept pass drew traditional-first (the order phase, a trial from it, or a replay of either).
        if (yearOrder !== null) row.drawOrder = yearOrder;
        // Batch 5 step 4d: a year whose kept pass drew one partner's traditional accounts first (a split phase, a trial or replay of it).
        if (yearSplit !== null) row.drawSplit = yearSplit === 0 ? 'A' : 'B';
        rows.push(row);
        // 4d (Fable review I1): the estate's end tax splits the traditional estate by the start-of-year ownership share, never a
        // split year's realized share (outside a split year the two are the same double).
        // (a home's gain in the last year is not what the traditional money left is priced on)
        if (year === projectionYears && homeSale !== null) Object.assign(profile, { homeOn: false, lumpGainA: profile.lumpGainA - (isSurvivorPeriod ? homeSale.gainA + homeSale.gainB : homeSale.gainA), lumpGainB: isSurvivorPeriod ? 0 : profile.lumpGainB - homeSale.gainB });
        if (year === projectionYears) endTax = { profile: { ...profile, ownerShareA: ownerShareA0 }, lastGain: wd.taxableGainGross, lastTrad: wd.traditionalGross };
        // The CSV export's per-account balances (opt-in, null on every other run): each slot's year-end dollars, bonds included.
        if (accountLog) accountLog.push({ trad: accountBalances(accts.trad, bal.traditional + bal.bondTraditional), roth: accountBalances(accts.roth, bal.roth + bal.bondRoth) });
        if (trace) {
          const tradPool = bal.traditional + bal.bondTraditional,
            rothPool = bal.roth + bal.bondRoth;
          trace.push({
            year,
            tradPool,
            rothPool,
            trad: accountBalances(accts.trad, tradPool),
            roth: accountBalances(accts.roth, rothPool),
            tradShares: accts.trad.slice(),
            rothShares: accts.roth.slice(),
            conversionAmount,
            profile: { ...profile },
            ficaTax,
            guardrails: { ...guardrails },
            firstWithdrawal,
            forcedPass,
            capPicked: capPass,
            medA,
            medB,
            rothBasis: rothAccts.map((L) => L.basis),
            rothConv: rothAccts.map((L) => L.conv.reduce((sum, c) => sum + c.amount, 0)),
            inherited: inh === null ? null : Array.from(inh.bal),
            inhNeedAdj,
            gpBase,
            inhLastResortA: inhRealA,
            inhLastResortB: inhRealB,
            passes: iter + 1,
            taxable: bal.taxable,
            taxableBasis: bal.taxableBasis,
            bondTaxable: bal.bondTaxable,
            bondTraditional: bal.bondTraditional,
            bondRoth: bal.bondRoth,
            bridgeBonds: bal.bridgeBonds,
            flowOwn,
            forcedRefund,
            seSettle: seSettleTr,
            // Batch 5 follow-ups S1: the kept pass's draw estimate and convertible balance (the fill's own inputs); Task 2f: its
            // gains estimate, its realized gains and the IRMAA holds after it (rule 1), and the year's hold releases (all, and those
            // on a pass that had converged).
            estTrad,
            estGain,
            gainRealized: taxableGainGross,
            irmaaHold,
            irmaaHoldA,
            irmaaHoldB,
            holdReleases,
            holdReleasesConverged,
            // S3 Task 8d: the kept pass's acaShown (its input), the year's probe passes (every phase) and the secant pairs secKept
            // dropped
            acaShown,
            acaProbes,
            secKeptDrops,
            // the ACA retry's counters (the under-the-line try)
            acaTries,
            acaTryFails,
            acaTryPasses,
            convertible: convertibleTr,
            // S4 Task 10: the kept pass's pre-conversion MAGI, its room under the conversion ceiling and its 162(l) estimates (the
            // fill's seHealthA / seHealthB in the conversion block; `profile` holds the settled ones): the held kind's inputs
            preConvMagi,
            magiSafeRoom,
            estSeA,
            estSeB,
            // Batch 5 follow-ups S1 (Task 3): the year's pass log (a copy) and the index of the forced pick (Task 4b: or the cap pick)
            // in it (-1: none, or a phase cleared the log after it).
            passLog: passLog.slice(),
            picked: forcedPass ? passLog.indexOf(forcedPick) : capPass ? passLog.indexOf(capPick) : -1,
          });
        }
        // B5 (spec 6.5): the kept phase's settlement is next year's carry (0 when the year did not settle).
        seCarry = seSettle;
        // Test only: an outgoing carry added to this year's (after the settlement's own assignment).
        if (testCtl.seCarryAt !== null && testCtl.seCarryAt.year === year) seCarry += testCtl.seCarryAt.amount;
        break;
      }
      // Step 3: the real level advances by the return the balances grew at and the year's inflation over the same share (a stub's).
      if (ddX > 0) {
        mktLevel = (mktLevel * (1 + stockReturn)) / (1 + (stub ? stubReturn(yearInflation, share) : yearInflation));
        if (mktLevel > mktPeak) mktPeak = mktLevel;
      }
      source.endOfYear();
    }
    const result = {
      rows,
      depletedAge,
      firstWithdrawal,
      retirementYear,
      currentExpense: projectedExpense(0),
      retirementExpense: projectedExpense(retiredFrom),
      ladderTarget: ladder.ladderTarget,
      bondSplitHeld,
      bridgeFilled,
      bridgeShortfall,
      bridgeAtRetirement,
      bridgeYearsEff: bridgeYears,
      // Step 4: the retire-now shortfall, the spare cash in the bridge and the owned bonds above the targets (null: no placement).
      reserveShortNow,
      bridgeFromCash,
      ownedAbove,
      // Task 4a: the day-one purchase, the split's cause and one reserve year in today's dollars (the readout's unit).
      reserveBoughtNow,
      splitFromOwned,
      reserveYearToday,
      // Step 5: the first maintained year's capped target, when the cap binds in it (else null), for the readout.
      reserveCappedAt,
      // The same figure in today's dollars (the engine's own price factor of that year), the readout's unit; null with it.
      reserveCappedToday: reserveCappedAt === null ? null : reserveCappedAt / Math.pow(1 + source.inflation, capFirstYear),
      ...(isHistorical ? { startYear: source.startYear } : null),
      ...mortgageResultAges(ctx, futureBuy, schedule),
    };
    // Cliff plan scan measure (spec 6, "Known, accepted"): a path stay-under under an IRMAA line saves nothing when the
    // path's own charged tier puts both MAGIs in the same tier.
    for (const c of irmaaChecks) {
      if (c.y > projectionYears) continue;
      planStats.irmaaStayUnders++;
      if (irmaaSurcharge(ctx, c.nat, c.filing, c.y) === irmaaSurcharge(ctx, c.trial, c.filing, c.y)) planStats.irmaaZeroSaving++;
    }
    // Cliff plan: the intents `choose` recorded, keyed by Partner A's age (not enumerable: the result's fields are unchanged).
    if (intents) Object.defineProperty(result, 'cliffIntents', { value: intents });
    // Task 2g: the superset of the met stay-unders (choose only), keyed the same way and not enumerable either.
    if (altIntents) Object.defineProperty(result, 'cliffAltIntents', { value: altIntents });
    // The order lever's kept orders (choose with plan.levers.order only), keyed the same way and not enumerable either.
    if (orderIntents) Object.defineProperty(result, 'orderIntents', { value: orderIntents });
    // The split lever's kept splits (choose with plan.levers.split only), keyed the same way ('A' | 'B'), not enumerable either.
    if (splitIntents) Object.defineProperty(result, 'splitIntents', { value: splitIntents });
    // Batch 5 step 5b piece 3: the conversion targets choose sized to (plan.conv non-null, sizing on), keyed the same way: only the
    // years whose winner is not the bracket target; not enumerable either.
    if (convIntents) Object.defineProperty(result, 'cliffConvIntents', { value: convIntents });
    // Revision 2 (spec B0.11.2): the same run's shortlist, every priced year with an entry, keyed the same way; not enumerable.
    if (convShortlist) Object.defineProperty(result, 'cliffConvShortlist', { value: convShortlist });
    // S2 (spec 4.2): the same run's `none` winners, Partner A's ages ascending (integer keys enumerate ascending); not enumerable.
    if (convNone) Object.defineProperty(result, 'cliffConvNone', { value: Object.keys(convNone).map(Number) });
    // The planned years apply did not carry out (above); apply only; not enumerable, so no row and no snapshot changes.
    if (cliffMissed) Object.defineProperty(result, 'cliffMissed', { value: cliffMissed });
    // The first home-equity draw age (Batch 5 step 3a, spec A4): not enumerable, so no row and no snapshot field changes.
    Object.defineProperty(result, 'homeDrawAge', { value: homeDrawAge });
    // The final balances and the last year's tax inputs, for afterTaxEndValueUS (cliff plan, spec section 5): not
    // enumerable, so the result's own fields and every snapshot stay as they were.
    // E1e: the open inherited balances are part of the estate (two additions, skipped when both are 0).
    let estateTrad = bal.traditional + bal.bondTraditional,
      estateRoth = bal.roth + bal.bondRoth;
    // PR 2: the traditional IRA basis the heirs get tax-free, each partner's capped at that partner's IRA dollars (the ledger's
    // slots of the final pool): basis carried above a fallen IRA never shelters 401(k) or inherited dollars. 0 without basis.
    let estateBasis = 0;
    if (iraBasis[0] + iraBasis[1] > 0) {
      const tradPool = bal.traditional + bal.bondTraditional;
      estateBasis = Math.min(iraBasis[0], accts.trad[0] * tradPool) + Math.min(iraBasis[1], accts.trad[2] * tradPool);
    }
    if (bal.inheritedTrad > 0) estateTrad += bal.inheritedTrad;
    if (bal.inheritedRoth > 0) estateRoth += bal.inheritedRoth;
    // An HSA left to anyone but a spouse is income to them, as traditional money is.
    if (hsaOn) estateTrad += bal.hsaA + bal.hsaB;
    // E3: the run's IRMAA appeal events (tests read the very table the run used); not enumerable, so the result's own
    // fields and every snapshot are unchanged.
    Object.defineProperty(result, 'irmaaAppeal', { value: appeal });
    Object.defineProperty(result, 'estate', {
      value: {
        traditional: estateTrad,
        // PR 2: the IRA basis left, capped per partner at the IRA (estateBasis): endTaxUS taxes only the traditional estate above it
        traditionalBasis: estateBasis,
        roth: estateRoth,
        taxable: bal.taxable + bal.bondTaxable,
        cash: seCarry !== 0 ? bal.cash + seCarry : bal.cash, // B5: the last year's 162(l) carry has no next year
        homeEquity: Math.max(0, bal.home - bal.mortgage),
        profile: endTax ? endTax.profile : null,
        lastGain: endTax ? endTax.lastGain : 0,
        lastTrad: endTax ? endTax.lastTrad : 0,
        // The Loans list's balances still owed in the last year (the row's loanBalance: 0 in survivor years); the end value subtracts them
        loans: rows.length ? rows[rows.length - 1].loanBalance : 0,
        // PR 7: the other assets held at the end (the last row's; 0 with no assets or rows), added untaxed by the end value
        otherAssets: assetRun !== null && rows.length ? rows[rows.length - 1].otherAssets : 0,
      },
    });
    return result;
  }
  export { BRACKET_CANDIDATES };
  // Whether the bracket search applies (spec A2): conversions and the guard on, at least one conversion age of Partner A inside
  // the plan, and the test switch not set (every state, RI and PA
  // included: owner decision 16). Otherwise the plan is today's, byte for byte.
  function bracketSearchApplies(ctx) {
    const inputs = ctx.inputs;
    if (!inputs.cliffGuardEnabled || ctx.test.bracketSearchOff) return false;
    return conversionsInPlan(inputs);
  }
  // Whether the plan converts at all: conversions on and at least one conversion age of Partner A inside the plan (the years
  // counted as the bracket search counts them: survivor years are keyed by A's age too). The stored plan's report reads it
  // (`stored.converts`), so a bracket clause is printed only when conversions apply.
  export function conversionsInPlan(inputs) {
    if (!inputs.rothConvEnabled) return false;
    const years = inputs.singlePerson ? Math.max(0, inputs.lifeExpectancyA - inputs.ageA) : Math.max(0, inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    return Math.max(inputs.rothConvStartAge, inputs.ageA) <= Math.min(inputs.rothConvEndAge, inputs.ageA + years);
  }
  // Whether the sized track applies (Batch 5 step 5b piece 3, spec B0.3, builder's call C8): the guard on, conversions in the plan,
  // the test switch not set, and at least one conversion age inside the plan that convExempt does not exempt. Its own test, not
  // bracketSearchApplies: a window the bracket map pins in part still sizes its other ages.
  function sizingApplies(ctx) {
    const inputs = ctx.inputs;
    if (!inputs.cliffGuardEnabled || ctx.test.convSizingOff || !conversionsInPlan(inputs)) return false;
    return sizedConvAges(ctx).length > 0;
  }
  // The conversion ages the plan can size: Partner A's ages from the window's start (not before today) to its end (not after
  // the plan's last year: survivor years are keyed by A's age too, so the plan runs to ageA + the longer life), less the ages
  // convExempt exempts (pinned by a bracket or amount override; `apply` leaves them alone). Ascending.
  function sizedConvAges(ctx) {
    const inputs = ctx.inputs,
      years = inputs.singlePerson ? Math.max(0, inputs.lifeExpectancyA - inputs.ageA) : Math.max(0, inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB),
      to = Math.min(inputs.rothConvEndAge, inputs.ageA + years),
      ages = [];
    for (let age = Math.max(inputs.rothConvStartAge, inputs.ageA); age <= to; age++) if (!convExempt(ctx, age)) ages.push(age);
    return ages;
  }
  // The plan for the context's inputs (ctx.inputs, ctx.taxYear, its overrides, sinks and test switches), touching no module
  // plan variable. Every candidate is a normal run through runSourceFor: standard mode with no tax factors (taxFactors: null), or under a market scenario its
  // mode and its own tax factors; planning never sees a historical path's tax factors; afterTaxEndValueUS prices each candidate under the same context. The engine reads
  // only the context (no store binding), so a nested plan at the start of a historical run needs no save / restore.
  // The bracket search (Batch 5 step 3a, spec A3): when it applies (A2) and `search` is set, the whole selection below runs once
  // per flat bracket of BRACKET_CANDIDATES (the user's first, as today's plan exactly, then the others ascending, each on plans
  // carrying `{ bracket, bracketFrom }`), and bracketCandidateBetter keeps one; the report's `candidates` / `kept` are the kept
  // bracket's, `brackets` lists every bracket's best plan, and `searched` says the plan is final (also set when the search
  // does not apply, so a light refresh's plan needs no full one).
  // Batch 5 step 4a (spec 4.5): `objective` is the registry id the selection ranks by (each measure's `score`: the value for
  // endValue, minus the cost for lifetimeCost, 0 for a cost of 0, never -0); `rankEvenly` keeps the bracket by bracketEvenBest
  // over every bracket's best (ties to `tieBracket`, else the lowest bracket) instead of the strict-win chaining from the
  // user's bracket; `offMemo`, a caller-owned Map keyed by bracket, holds each bracket's `off` measure (it depends on neither
  // `mult` nor the objective's ranking nor the levers) and is valid only for one working copy of the inputs. The defaults are today's plan.
  // Batch 5 step 4c (spec 7.3, A2, A11) and 4d (D9, D10): `levers` (null: the withdrawal toggle decides, PLAN_LEVERS when it is
  // on) turns on the levers when its `order` or its `split` is true; a levers option with both off is no lever at all (the plan
  // is byte-identical). With the levers, each bracket's selection is today's (stage 0, lever-free), then the lever's `choose` run
  // and its family subsets with every order and every split held (stage 1); at the kept bracket only (A11's fallback: a full
  // planning measured over 150 ms with stage 2 at every bracket), once the bracket search has ranked the stage-1 bests, the lever
  // run's best candidate (the top) with each phase's orders alone (two or more phases), with no orders (only when the top holds
  // orders) and with no splits, each try skipped when it would be `off` (stage 2). Every lever candidate replaces the running best only on
  // planCandidateBetter. A lever choose that records no order and no split adds nothing (stage 0 stands).
  // Last, the whole-plan check (A2, leverPlanStands): the lever plan's kept candidate stands only when it is toggle off's own
  // (the stage-0 bests ranked as today) or beats it by planCandidateBetter; otherwise the plan and report are toggle off's (with
  // `levers` set and the lever's report fields), so the plan never depletes or first draws on the house earlier than toggle off.
  // With both levers, the order-only floor (4d, Task 8) runs after it (below), so the plan never ends below the order lever's
  // alone.
  // The plan carries `levers` (a copy), the kept `orders`, `orderPhases` and `splits` (an empty map is null); the report's
  // `keptIndex` is the kept candidate's index in `candidates` (a family no longer names one candidate), and with the lever each
  // candidate has `orders` and `splits` (counts) and `orderPhases`, and the report `keptOrderPhases` and `keptSplits` (a count).
  // Batch 5 step 5b piece 3, revision 2 (spec B0.11.3, B0.11.4): `sizing` (default true) lets the whole-run sizing pass run (below,
  // with search set and sizingApplies); Optimize's mult trials pass false.
  // PR 1 (history ranking spec, Part 1): `noConvMemo` (default null: none), a caller-owned Map valid for one working copy of the
  // inputs (as `offMemo`), holds the sizing block's nested conversions-off plannings, keyed `${objective}|${levKey}` (`levKey`
  // '0' for no levers, else 'o' and / or 's'), each value computeCliffPlan's return.
  // The refinement sweep (plan 2026-12-16-conversion-refine-sweep.md): `refine` (default null: REFINE_QUICK with a Quick start
  // search, REFINE_THOROUGH with a Thorough one; tests pass true or false) runs the sweep at the end of the start search (below).
  // `spendFloor` (default: found here with one plan-off run at the user's settings; null with guardrails off): the lifetime spending a plan
  // must reach not to be marked `spendsLess` (spend-floor.js). Optimize and the nested plannings pass theirs, so all are held to one floor.
  export function computeCliffPlan(ctx, { search = true, mult = null, objective = 'endValue', rankEvenly = false, tieBracket = null, offMemo = null, levers = null, sizing = true, startSearch = null, noConvMemo = null, refine = null, spendFloor = undefined } = {}) {
    const inputs = ctx.inputs;
    if (!inputs.cliffGuardEnabled) return { plan: null, report: null };
    const lev = levers && (levers.order || levers.split) ? levers : levers === null && inputs.withdrawalMixEnabled ? PLAN_LEVERS : null;
    const byCost = objectiveById(objective) === US_OBJECTIVES.lifetimeCost;
    // `ins` (default: the inputs): the conversion start search's variant inputs ({ ...inputs, rothConvStartAge: k }), so every run of
    // the planning has one context construction site and one run choke point.
    const ctxFor = (planMode, plan, ins = inputs) => newRunContext({ inputs: ins, taxYear: ctx.taxYear, taxFactors: null, plan, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test }),
      // The standard runs' context with no plan: afterTaxEndValueUS prices each candidate's last year under it (the tax year; under a
      // market scenario the scenario's factor path, as every candidate run has it).
      runCtx = pricingContextFor(ctxFor('off', null)),
      run = (planMode, plan, ins = inputs) => {
        const r = runSourceFor(ctxFor(planMode, plan, ins));
        return runProjection(r.ctx, { mode: r.mode, source: r.source, retireAgeA: ins.retireAgeA, retireAgeB: ins.retireAgeB });
      };
    // The guardrails rule (spec 2026-12-24-guardrails-plan-spending-design.md); the floor's run serves the user bracket's `off` measure too.
    let offSim = null;
    const offRun = () => offSim || (offSim = run('off', null)),
      floor = spendFloor === undefined ? spendFloorOf(inputs, offRun) : spendFloor;
    // The cliff plan ranks and reports through the registry's endValue and lifetimeCost (priced with runCtx, as before). It names
    // endValue explicitly; step 4 passes the saved objective here.
    // cost: lifetime tax plus healthcare in today's dollars (the sum tests/solver_scan.js takes); a settled row adds its return's
    // figures (rowCost: taxSettled + healthcareSettled, B5 spec 6.7), the carry being only timing.
    // `orders` / `splits` (the levers): the candidate's held orders and splits, null for none (an empty map is null, Opus review
    // I1); `n` counts cliff intents, orders and splits alike, so on a tie the fewer-intents rule keeps the plan with fewer orders
    // and splits (a tie with the lever-free best keeps it). `conv` (Batch 5 step 5b piece 3): the sized track's conversion targets,
    // null for none; `n` counts them too (each recorded age once).
    const measure = (family, intents, sim, orders = null, splits = null, conv = null) => {
      const value = US_OBJECTIVES.endValue.value(runCtx, sim),
        cost = US_OBJECTIVES.lifetimeCost.value(runCtx, sim),
        ni = Object.keys(intents).length,
        no = orders ? Object.keys(orders).length : 0,
        ns = splits ? Object.keys(splits).length : 0,
        nc = conv ? Object.keys(conv).length : 0;
      const m = { family, intents, orders: no ? orders : null, orderPhases: no ? orderPhasesOf(ctx, orders) : null, splits: ns ? splits : null, conv: nc ? conv : null, ni, n: ni + no + ns + nc, depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, value, cost, score: byCost ? (cost === 0 ? 0 : -cost) : value };
      if (spendsUnder(inputs, sim, floor)) m.spendsLess = true; // absent otherwise, so nothing changes with guardrails off
      return m;
    };
    // Today's selection for one bracket: `held` is null for the user's bracket (today's runs: `choose` and `off` with no plan,
    // the family subsets through `apply` on a plan carrying the user's own bracket, which resolves to the setting, so every
    // `apply` plan has one shape), else the full plan (makePlan of `{ bracket, bracketFrom }`) every run's plan carries, so `choose`, the family subsets
    // through `apply` and `off` all convert at that bracket (an `off` run reads the plan's bracket too). Rule A (planCandidateBetter) keeps one
    // candidate, never one that depletes or first draws on home equity earlier than `off` (decision 9).
    const from = inputs.rothConvBracket;
    // 4a: a null or all-ones mult is today's plans; otherwise every `choose` run carries it (the user's bracket gets a plan of its own)
    const useMult = mult && !mult.every((m) => m === 1) ? mult : null;
    // The automatic planning (everything before the stored-plan guard) for the levers `lev` (null: none), the `off` memo
    // `offMemo` (null: none) and the stage-0 memo `stage0Memo` (null: none): the kept bracket and its selection, the kept best,
    // the reported candidates and bracket entries, and whether some bracket's lever `choose` recorded a split (`split`: the
    // order-only track runs only then, Task 8).
    // A report entry or a verdict's side copied from measure `m`, with its guardrails mark when it has one.
    const withMark = (m, e) => (m.spendsLess ? { ...e, spendsLess: true } : e);
    const automatic = (lev, offMemo, stage0Memo) => {
      let split = false;
      const select = (bracket, held) => {
        const base = held || { bracket: from, bracketFrom: from };
        // Stage 0 (lever-free): today's selection at this bracket. It reads neither `lev` nor the track, so with a stage0Memo
        // (Batch 5 step 5, Task 6: both tracks of one planning) a bracket's stage 0 runs once and the second track starts from
        // its best and a copy of its candidates (the measures are shared, never written).
        let s0 = stage0Memo ? stage0Memo.get(bracket) : undefined;
        if (s0 === undefined) {
          const chosen = run('choose', useMult ? makePlan({ ...base, mult: useMult }) : held),
            all = chosen.cliffIntents,
            pick = (fam) => Object.fromEntries(Object.entries(all).filter(([, i]) => lineFamily(i.line) === fam));
          const fams = new Set(Object.values(all).map((i) => lineFamily(i.line)));
          // A choose run that records no intent is the off run, row for row (pinned in tests/cliff_plan.js): reuse it. With an
          // offMemo, a bracket's off measure is computed once and reused.
          let off = offMemo ? offMemo.get(bracket) : undefined;
          if (off === undefined) {
            off = measure('none', {}, fams.size ? (held === null ? offRun() : run('off', held)) : chosen);
            if (offMemo) offMemo.set(bracket, off);
          }
          const c0 = [off];
          if (fams.size > 1)
            for (const fam of ['aca', 'irmaa']) {
              const sub = pick(fam);
              c0.push(measure(fam, sub, run('apply', makePlan({ ...base, intents: sub, family: fam }))));
            }
          if (fams.size) c0.push(measure('all', all, chosen));
          // Task 2g (the trace, task-2g-trace-report.md): `choose` judges each year's met trials against the natural year with
          // a lambda, and a near tie lost there can still carry the whole run further. When `choose` recorded a met trial it did
          // not keep (cliffAltIntents holds more intents than cliffIntents), the plan holding every met trial is one more `all`
          // candidate, measured through one `apply` run and kept only by planCandidateBetter, as every candidate is.
          const alt = chosen.cliffAltIntents;
          if (Object.keys(alt).length > Object.keys(all).length) c0.push(measure('all', alt, run('apply', makePlan({ ...base, intents: alt, family: 'all' }))));
          let b0 = c0[0];
          for (const c of c0.slice(1)) if (planCandidateBetter(c, b0)) b0 = c;
          s0 = { best: b0, cands: c0 };
          if (stage0Memo) stage0Memo.set(bracket, s0);
        }
        const cands = s0.cands.slice();
        let best = s0.best;
        if (!lev) return { best, cands };
        // The levers (4c, 4d). Stage 1: the lever's `choose` run and its family subsets, every candidate holding all its orders and
        // all its splits (null when it recorded none), chained from stage 0's best (A2); with no cliff intent, the run itself
        // (family none). A lever run that records no order and no split adds no candidate: stage 0's selection stands. `best0` /
        // `n0`: stage 0's best and candidate count (the whole-plan check).
        const best0 = best,
          n0 = cands.length,
          lv = run('choose', makePlan({ ...base, mult: useMult, levers: lev })),
          ords = lv.orderIntents && Object.keys(lv.orderIntents).length ? lv.orderIntents : null,
          spl = lv.splitIntents && Object.keys(lv.splitIntents).length ? lv.splitIntents : null;
        if (spl) split = true;
        if (!ords && !spl) return { best, cands, best0, n0 };
        const allL = lv.cliffIntents,
          famsL = new Set(Object.values(allL).map((i) => lineFamily(i.line))),
          lever = [];
        if (famsL.size > 1)
          for (const fam of ['aca', 'irmaa']) {
            const sub = Object.fromEntries(Object.entries(allL).filter(([, i]) => lineFamily(i.line) === fam));
            lever.push(measure(fam, sub, run('apply', makePlan({ ...base, intents: sub, family: fam, orders: ords, orderPhases: orderPhasesOf(ctx, ords), splits: spl })), ords, spl));
          }
        lever.push(famsL.size ? measure('all', allL, lv, ords, spl) : measure('none', {}, lv, ords, spl));
        for (const c of lever) {
          cands.push(c);
          if (planCandidateBetter(c, best)) best = c;
        }
        // Stage 2's inputs (run by stage2 at the kept bracket): the best lever candidate (whether or not it beat stage 0).
        let top = lever[0];
        for (const c of lever.slice(1)) if (planCandidateBetter(c, top)) top = c;
        return { best, cands, best0, n0, stage2: { base, top, ords } };
      };
      // Stage 2 (A11, D9) on one bracket's selection: the best lever candidate's (the top's) family and intents with each phase's
      // orders alone (two or more phases) and the top's splits, then (when the top holds orders) with no orders and the top's
      // splits, then (when the top holds splits) with the top's orders and no splits; a try that would be `off` (family none, no
      // orders, no splits) is skipped. Each replaces the selection's best only on planCandidateBetter.
      const stage2 = (sel) => {
        const { base, top, ords } = sel.stage2,
          phases = orderPhasesOf(ctx, ords),
          tries = [];
        if (phases !== null && phases.length > 1) for (const ph of phases) tries.push([Object.fromEntries(Object.entries(ords).filter(([a]) => phaseOf(ctx, Number(a)) === ph)), top.splits]);
        if ((top.family !== 'none' || top.splits) && top.orders) tries.push([null, top.splits]);
        if (top.splits && (top.family !== 'none' || top.orders)) tries.push([top.orders, null]);
        for (const [o, sp] of tries) {
          const c = measure(top.family, top.intents, run('apply', makePlan({ ...base, intents: top.intents, family: top.family, orders: o, orderPhases: orderPhasesOf(ctx, o), splits: sp })), o, sp);
          sel.cands.push(c);
          if (planCandidateBetter(c, sel.best)) sel.best = c;
        }
      };
      const entry = (bracket, s) => withMark(s.best, { bracket, family: s.best.family, intents: s.best.ni, depletedAge: s.best.depletedAge, homeDrawAge: s.best.homeDrawAge, value: s.best.value, cost: s.best.cost, score: s.best.score });
      // Candidate 0, the user's bracket, is today's plan; keptBracketOf keeps a bracket over every bracket's best (each other
      // bracket replacing the running best only on a strict win; with rankEvenly, bracketEvenBest once all are in).
      const sels = new Map([[from, select(from, null)]]);
      if (applies && search)
        for (const b of BRACKET_CANDIDATES) if (b !== from) sels.set(b, select(b, makePlan({ bracket: b, bracketFrom: from })));
      let brackets = [...sels].map(([b, sel]) => entry(b, sel));
      let kept = { bracket: keptBracketOf(brackets, rankEvenly, tieBracket) };
      kept.sel = sels.get(kept.bracket);
      // The levers' stage 2 at the kept bracket; its entry in `brackets` then shows the bracket's final best.
      if (kept.sel.stage2) {
        stage2(kept.sel);
        const i = brackets.findIndex((e) => e.bracket === kept.bracket);
        brackets[i] = entry(kept.bracket, kept.sel);
      }
      let best = kept.sel.best,
        cands = kept.sel.cands,
        keptLev = lev,
        off = null;
      // The whole-plan check (A2): toggle off's kept bracket and best, ranked as today over the stage-0 bests (no new run); the
      // lever plan stands only by leverPlanStands, else the plan and report are toggle off's. `off` (with the levers): toggle off's
      // kept selection (bracket, best, candidates, `brackets`), for the check after sizing (B0.11.9).
      if (lev) {
        const brackets0 = [...sels].map(([b, sel]) => entry(b, { best: sel.best0 })),
          b0 = keptBracketOf(brackets0, rankEvenly, tieBracket),
          sel0 = sels.get(b0);
        off = { bracket: b0, best: sel0.best0, cands: sel0.cands.slice(0, sel0.n0), brackets: brackets0 };
        if (!leverPlanStands(best, sel0.best0)) {
          kept = { bracket: b0, sel: sel0 };
          best = off.best;
          cands = off.cands;
          brackets = brackets0;
          keptLev = null;
        }
      }
      // `user`: the user bracket's stage-0 selection (lever-free: best0 and the stage-0 candidates with the levers), for the user
      // bracket's sized plan after sizing (bond reserve follow-ups PR B)
      const selU = sels.get(from),
        user = lev ? { best: selU.best0, cands: selU.cands.slice(0, selU.n0) } : { best: selU.best, cands: selU.cands };
      return { kept, best, cands, brackets, split, keptLev, entry, off, user };
    };
    const applies = bracketSearchApplies(ctx);
    // The order-only floor (Batch 5 step 4d, Task 8; owner, 2026-10-26): with both levers, a kept split displaces that year's
    // stay-under and changes the trajectory, so the joint planning can keep a plan below the order lever's alone. When some
    // bracket's lever choose recorded a split, the order-only track (4c's planning: its family subsets, bracket rank, stage 2
    // and A2 check) runs too, sharing the `off` measures (the caller's offMemo, else one Map for the pair), and the joint plan
    // stands only on a strict planCandidateBetter win over it (a tie, the same toggle-off candidate included, goes to the order
    // track: planCandidateBetter of a candidate against itself is false); otherwise the plan and report are the order-only
    // track's (`levers` still the caller's). `report.leverTrack` says which ('joint' | 'order'), only when both ran. No split recorded: one track, as before.
    // Both tracks share each bracket's stage 0 too (`s0memo`, this planning's own: stage 0 reads `mult` and the objective; Batch 5
    // step 5, Task 6, a pure speed-up: every plan and report identical; only the ctx.stats run counters count stage 0 once).
    const both = lev !== null && lev.order && lev.split,
      memo = both && offMemo === null ? new Map() : offMemo,
      s0memo = both ? new Map() : null;
    let auto = automatic(lev, memo, s0memo),
      track = null;
    if (both && auto.split) {
      ctx.stats.plan.orderTracks++;
      const ord = automatic({ order: true, split: false }, memo, s0memo);
      track = planCandidateBetter(auto.best, ord.best) ? 'joint' : 'order';
      if (track === 'order') auto = ord;
    }
    let keptBracket = auto.kept.bracket,
      { best, cands, brackets } = auto;
    // The whole-run sizing pass (Batch 5 step 5b piece 3, revision 2, spec B0.11.3; it replaces B0.3's sized track): after the
    // whole automatic selection, in the deferred pass only (search set), when sizing applies (sizingApplies) and the caller has not
    // turned it off (`sizing` false: Optimize's mult trials, B0.11.4); at the kept bracket, at toggle off's when its pass runs on its
    // own, and at the user's when toggle off's kept bracket is another (PR B, below). sizePass(bracket, base, pLev) is one pass (B0.11.9 step 1):
    // the proposal is one `choose` run at `bracket` with the levers `pLev` and `conv: {}`; its shortlist (cliffConvShortlist: each
    // priced year's best target other than the bracket and none) is walked by age ascending from `base` (`cur`: its guard intents,
    // family, orders and splits held throughout, conv empty). Each age adds its target to cur's conv for one `apply` run, at most
    // CONV_RUN_BUDGET runs (ctx.test.convRunBudget, a Vitest seam, when set), and the trial becomes cur only by greedyAccepts, never
    // when a line target of its conv fell back in its run (lineFell; the run still counts as tried). The
    // final cur stands, when it holds a target, only by bracketCandidateBetter over `base`, so the pass never depletes or first
    // draws on the house earlier. It returns the pass's final measure (`best`: cur when kept, else `base`) and its report: the
    // shortlist's size (`proposed`), the apply runs (`tried`), the ages accepted, whether the budget left ages untried, whether
    // cur stands, and the kept conv's count per kind (zero when not kept).
    // S2 (Batch 5 follow-ups, spec 4.2): after the shortlist, with the budget left (one `tried` count for both walks), the pass
    // walks the same proposal run's `none` winners (cliffConvNone, ages ascending), each adding 'none' at that age to cur's conv
    // for one `apply` run, accepted only by greedyAccepts; an age the first walk put in conv is skipped (not tried). Today's
    // proposals and their budget are untouched. The report adds `noneProposed` (the list's length) and `noneTried` (its apply
    // runs); `tried` and `accepted` count both walks, and `budgetHit` says the budget left an age of either list untried.
    // S3 Task 8e (ruling 24): after both walks, whether or not the budget was hit, the all-none candidate: cur's conv plus 'none' at
    // every age of the proposal's `none` list that conv does not hold (`rest`), one `apply` run outside the budget (not counted in
    // `tried` or `accepted`; `budgetHit` unchanged), tried when `rest` holds two or more ages, or one with the budget hit (a lone age
    // with the budget left is one the `none` walk tried and refused), and accepted only by greedyAccepts over cur. After the walks,
    // not first, so it only ever replaces the walk's final plan by a better one. The report adds `allNoneTried` and `allNoneAges`
    // (the candidate's ages, ascending, when accepted, else []); the keep rule is unchanged (bracketCandidateBetter over `base`),
    // and a pass whose walks accepted nothing stands on the candidate alone. It also returns `walkBest`, the pass's result before the
    // candidate (cur when the walk alone would be kept, else `base`; no run), for leverPassStands.
    // walk(bracket, sv, cur0, conv0) is the pass's two walks and its all-none candidate (conversion start search, plan
    // 2026-11-08-conversion-start-search.md: split out of sizePass so a start age reuses them): the proposal run `sv`'s shortlist
    // and `none` list walked from `cur0` with `conv0` held (sizePass: its base and {}), at `bracket`, exactly as above. It returns
    // the final `cur` and `conv`, `walkCur` (cur before the all-none candidate, which walkBest and leverPassStands read) and the
    // counts the report takes.
    const walk = (bracket, sv, cur0, conv0) => {
      const shortlist = sv.cliffConvShortlist,
        ages = Object.keys(shortlist),
        noneAges = sv.cliffConvNone,
        budget = ctx.test.convRunBudget == null ? CONV_RUN_BUDGET : ctx.test.convRunBudget;
      let cur = cur0,
        conv = conv0,
        tried = 0,
        noneTried = 0,
        accepted = 0,
        budgetHit = false;
      const trialMeasure = (trialConv) => {
        const sim = run('apply', makePlan({ bracket, bracketFrom: from, mult: useMult, intents: cur.intents, family: cur.family, orders: cur.orders, orderPhases: cur.orderPhases, splits: cur.splits, conv: trialConv }));
        return lineFell(trialConv, sim) ? null : measure(cur.family, cur.intents, sim, cur.orders, cur.splits, trialConv);
      };
      const attempt = (trialConv) => {
        const m = trialMeasure(trialConv);
        tried++;
        if (m !== null && greedyAccepts(m, cur)) {
          cur = m;
          conv = trialConv;
          accepted++;
        }
      };
      for (const age of ages) {
        // an age conv0 holds (a start's 'none' prefix) is never proposed again; a no-op for sizePass (conv0 {})
        if (age in conv) continue;
        if (tried === budget) {
          budgetHit = true;
          break;
        }
        attempt({ ...conv, [age]: shortlist[age] });
      }
      if (!budgetHit) {
        for (const age of noneAges) {
          if (age in conv) continue;
          if (tried === budget) {
            budgetHit = true;
            break;
          }
          noneTried++;
          attempt({ ...conv, [age]: 'none' });
        }
      }
      const walkCur = cur;
      const rest = noneAges.filter((a) => !(a in conv));
      let allNoneTried = false,
        allNoneAges = [];
      if (rest.length >= 2 || (rest.length === 1 && budgetHit)) {
        allNoneTried = true;
        const trial = { ...conv };
        for (const a of rest) trial[a] = 'none';
        const m = trialMeasure(trial);
        if (m !== null && greedyAccepts(m, cur)) {
          cur = m;
          conv = trial;
          allNoneAges = rest;
        }
      }
      return { cur, conv, walkCur, tried, noneTried, accepted, budgetHit, allNoneTried, allNoneAges };
    };
    const sizePass = (bracket, base, pLev) => {
      const sv = run('choose', makePlan({ bracket, bracketFrom: from, mult: useMult, levers: pLev, conv: {} })),
        wk = walk(bracket, sv, base, {});
      // the pass's result before the candidate (9fb1163's pass result: no run)
      const walkBest = wk.accepted > 0 && bracketCandidateBetter(wk.walkCur, base) ? wk.walkCur : base;
      const report = { proposed: Object.keys(sv.cliffConvShortlist).length, tried: wk.tried, accepted: wk.accepted, budgetHit: wk.budgetHit, kept: false, convIntents: { none: 0, bracket: 0, under: 0, over: 0 }, noneProposed: sv.cliffConvNone.length, noneTried: wk.noneTried, allNoneTried: wk.allNoneTried, allNoneAges: wk.allNoneAges };
      if (!((wk.accepted > 0 || wk.allNoneAges.length > 0) && bracketCandidateBetter(wk.cur, base))) return { best: base, report, walkBest };
      report.kept = true;
      // the kept conv's targets per kind (all zero when the pass is not kept, spec B0.11.3 step 6)
      for (const a of Object.keys(wk.conv)) {
        const t = wk.conv[a];
        if (t === 'none') report.convIntents.none++;
        else if (typeof t === 'string') report.convIntents.bracket++;
        else report.convIntents[t.side]++;
      }
      return { best: wk.cur, report, walkBest };
    };
    // The toggle's guarantee after sizing (B0.11.9): an order's value depends on the conversions, so the unsized whole-plan check
    // (A2) does not bound the sized plans. A kept plan with no orders and no splits proposes with no levers; one holding orders or
    // splits proposes with the kept track's levers. When the kept best is toggle off's own (auto.off.best, the same object: no
    // levers, or the unsized A2 revert), the one pass is toggle off's pass. Otherwise (with the levers, a kept best that is not
    // toggle off's: it holds orders or splits, or a different bracket, or, builder's finding, only the lever run's guard intents,
    // kept by stage 2's no-orders try; a best equal to toggle off's in value but not the same object only costs the second pass)
    // toggle off's kept selection (auto.off) gets its own pass (levers null), and the sized lever plan stands only by
    // leverPassStands(sizedOn, sizedOff, walkOn, walkOff) (S3 Task 8e, ruling 24: leverPlanStands(sizedOn, sizedOff), or the walk
    // plans' own leverPlanStands pick when toggle off's sized plan ends earlier than the lever walk plan, so the all-none candidate
    // never makes the pick end earlier than the walks'), else the plan and report are toggle off's sized ones (its bracket, candidates and
    // `brackets`; `levers` still the caller's), as the unsized A2 revert.
    // The user bracket's sized plan (bond reserve follow-ups PR B): the bracket search keeps a bracket on the stage-0 bests (lever-free,
    // unsized), and sizing can gain the user's bracket more than the kept one, so the search off plan (the user's bracket sized) could
    // last longer. After the pass at the kept bracket and toggle off's own pass, before leverPassStands, when toggle off's kept
    // bracket (`offSel`: auto.off with the levers, else the kept selection) is not the user's and the bracket rank is not rankEvenly
    // (Optimize's sized re-plannings rank evenly, so the user's bracket has no priority there), one more pass sizes the user
    // bracket's stage-0 best (auto.user, lever-free; levers null). Its plan replaces toggle off's sized plan only by
    // userBracketStands (toggle off's plan runs out or first draws on the house earlier, or bracketCandidateBetter): with the levers
    // it becomes toggle off's sized plan (offSized), which toggle on's lever pass is then judged against by leverPassStands (the
    // user bracket's own lever plan is not sized); with no levers, or a kept best that is toggle off's, it becomes the one pass and
    // the plan, bracket, candidates and `brackets` are the user bracket's. Either way `offSel` is then the user bracket's selection.
    // So toggle off's plan never runs out or first draws on the house earlier than the user's bracket sized, through the
    // no-conversion candidate (its floor below; with the levers toggle on is held against toggle off by B0.11.9); the start search is not covered by construction (it starts from toggle off's
    // bracket, search off from the user's) and stays held by the grid gate (tests/bracket_search.js). report.sized is the kept plan's pass report, plus
    // `offPass` ({ proposed, tried, accepted, kept, noneProposed, noneTried, allNoneTried, allNoneAges }, test and diagnosis only) when both passes ran (on the fallback report.sized is
    // toggle off's pass, so offPass repeats its figures; after the user bracket's plan replaced toggle off's, offPass is the user
    // pass's), then `userTried` (the user pass ran) and `userKept` (its plan replaced toggle off's sized plan), then `noConvTried` and `noConvKept` (the no-conversion candidate, below), then `starts` (the conversion start search, below). Not kept: the plan and report
    // are the base ones, with report.sized added. Kept: the pass's plan is appended to the candidates (keptIndex names it) and the
    // kept bracket's `brackets` entry shows it. The order-only floor above stays unsized (measured after sizing on the 768 grid
    // households: it never fails, docs/next-batches-plan.md).
    // computed once (Fable M-4): the pass's test and the light plan's `searched` both read it
    const sizes = sizingApplies(ctx);
    let sized = null;
    if (sizing && search && sizes) {
      let pass = sizePass(keptBracket, best, best.orders !== null || best.splits !== null ? auto.keptLev : null),
        offSized = null,
        // toggle off's selection (bracket, stage-0 best, candidates, `brackets`): auto.off with the levers, else the kept one
        offSel = auto.off !== null ? auto.off : { bracket: keptBracket, best, cands, brackets };
      if (auto.off !== null && best !== auto.off.best) offSized = sizePass(auto.off.bracket, auto.off.best, null);
      // The user bracket's sized plan (bond reserve follow-ups PR B, below), on toggle off's side, before the lever guard
      const userTried = !rankEvenly && offSel.bracket !== from;
      let userKept = false,
        uPass = null;
      if (userTried) {
        uPass = sizePass(from, auto.user.best, null);
        if (userBracketStands(uPass.best, (offSized !== null ? offSized : pass).best)) {
          userKept = true;
          offSel = { bracket: from, best: auto.user.best, cands: auto.user.cands, brackets: auto.off !== null ? auto.off.brackets : brackets };
          if (offSized !== null) offSized = uPass;
          else {
            pass = uPass;
            keptBracket = from;
            best = offSel.best;
            cands = offSel.cands;
            brackets = offSel.brackets;
          }
        }
      }
      if (offSized !== null) {
        const o = offSized.report,
          offPass = { proposed: o.proposed, tried: o.tried, accepted: o.accepted, kept: o.kept, noneProposed: o.noneProposed, noneTried: o.noneTried, allNoneTried: o.allNoneTried, allNoneAges: o.allNoneAges };
        if (!leverPassStands(pass.best, offSized.best, pass.walkBest, offSized.walkBest)) {
          pass = offSized;
          keptBracket = offSel.bracket;
          best = offSel.best;
          cands = offSel.cands;
          brackets = offSel.brackets;
        }
        pass.report.offPass = offPass;
      }
      // Conversion start search (plan 2026-11-08-conversion-start-search.md): its base, toggle off's selection after the user
      // bracket's check (lever-free in every case), so both toggle states run the same starts from the same base.
      const sBase = offSel.best,
        sBracket = offSel.bracket;
      sized = pass.report;
      sized.userTried = userTried;
      sized.userKept = userKept;
      // The no-conversion candidate (Found by S3, item 3; docs/superpowers/plans/2026-11-04-s3-no-conversion-candidate.md; PR 1,
      // history ranking spec Part 1): the household's own conversions-off planning, a nested computeCliffPlan on a shallow copy of
      // the inputs with conversions off and no stored plan (search, sizing and the start search off: none applies with conversions
      // off; no mult, offMemo or rankEvenly), whose plan (its family, stay-unders, orders, order phases and splits) is measured by
      // one `apply` run on these inputs with 'none' at every sizable conversion age (sizedConvAges) at the user's bracket (it
      // converts nothing, so the bracket does not change it; the plan then names no other bracket; `mult` is left out: only
      // `choose` reads it). The nested plannings are counted in ctx.stats as any planning, and with a noConvMemo each runs once
      // per objective and levers. `noConv`: the lever-free planning's measure (levers { order: false, split: false }), always
      // computed (the no-conversion floor and toggle off's chain in the start search read it); with the levers, the lever
      // planning's measure is the candidate when it stands against the lever-free one by leverPlanStands (as the A2 check holds
      // the lever plan), else the lever-free one is. A measure is `fin` itself, with no run, when its plan is fin's
      // (samePlanShape). The candidate replaces the final plan (the pass's when kept, else the automatic best) only by
      // bracketCandidateBetter, so no plan ends earlier or lower than without it; it is tried (`noConvTried`) unless the final
      // plan already is it. Why after the pass: tried at stage 0 (each bracket's `none` family with the proposal's 'none' ages,
      // the owner's alternative B) it changed the base the greedy pass starts from, and 4 grid rows ended earlier (measured). With
      // the levers the toggle's guarantee (B0.11.9) is held, as leverPassStands holds it, against toggle off's plan before the
      // candidate. report.sized gains `noConvTried` and `noConvKept`; `kept`, `convIntents` and the rest stay the pass's own figures.
      let final = sized.kept ? pass.best : null;
      const fin = final || best,
        sizable = sizedConvAges(ctx),
        noneAll = {};
      for (const a of sizable) noneAll[a] = 'none';
      const noConvRes = (levOpt) => {
        const key = `${objective}|${levOpt.order || levOpt.split ? (levOpt.order ? 'o' : '') + (levOpt.split ? 's' : '') : '0'}`;
        let res = noConvMemo ? noConvMemo.get(key) : undefined;
        if (res === undefined) {
          const offCtx = newRunContext({ inputs: { ...inputs, storedPlan: null, rothConvEnabled: false }, taxYear: ctx.taxYear, taxFactors: null, plan: null, planMode: 'off', overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
          res = computeCliffPlan(offCtx, { search: false, objective, levers: levOpt, sizing: false, startSearch: 'off', spendFloor: floor });
          if (noConvMemo) noConvMemo.set(key, res);
        }
        return res;
      };
      const noConvShape = (p) => ({ family: p.family, intents: p.intents, orders: p.orders, splits: p.splits, conv: noneAll });
      const noConvMeasure = (res) => {
        const p = res.plan,
          shape = noConvShape(p);
        if (samePlanShape(shape, fin)) return fin;
        return measure(p.family, p.intents, run('apply', makePlan({ intents: p.intents, family: p.family, bracket: from, bracketFrom: from, levers: p.levers, orders: p.orders, orderPhases: p.orderPhases, splits: p.splits, conv: noneAll })), p.orders, p.splits, noneAll);
      };
      // the no-conversion measure (lever-free), for the floor below and toggle off's end in the start search
      const noConvFree = noConvRes({ order: false, split: false }),
        noConv = noConvMeasure(noConvFree);
      let noConvCand = noConv;
      if (lev) {
        // a lever planning that ends on the lever-free plan's shape is the same plan: its measure is noConv's (no second run)
        const levRes = noConvRes(lev);
        if (!samePlanShape(noConvShape(levRes.plan), noConvShape(noConvFree.plan))) {
          const noConvLev = noConvMeasure(levRes);
          if (leverPlanStands(noConvLev, noConv)) noConvCand = noConvLev;
        }
      }
      sized.noConvTried = !samePlanShape(fin, noConvCand);
      sized.noConvKept = false;
      if (sized.noConvTried && bracketCandidateBetter(noConvCand, fin)) {
        final = noConvCand;
        keptBracket = from;
        sized.noConvKept = true;
      }
      // The no-conversion floor (bond reserve follow-ups PR B, review I1; no run): when the user pass ran and was not kept, search
      // off ends on the candidate whenever it beats the user's sized plan; so the candidate is kept here too when it does and the
      // plan the step ended on (`fin`, another bracket's) does not stand against it by userBracketStands. It applies whenever the
      // plan going into the step is toggle off's sized plan: the no-lever path (auto.off null, toggle off's own planning), and with
      // the levers when the one pass is toggle off's (offSized null: the kept best is auto.off.best, so the pass ran lever-free at
      // auto.off's bracket, as toggle off's planning runs it) or the lever pass fell back (pass === offSized), so toggle on then
      // ends as toggle off does (whole-branch review). With the levers and the lever pass standing, toggle on is held by B0.11.9
      // (leverPassStands against toggle off's plan before the candidate).
      if ((auto.off === null || offSized === null || pass === offSized) && userTried && !userKept && !sized.noConvKept && bracketCandidateBetter(noConv, uPass.best) && userBracketStands(noConv, fin)) {
        final = noConv;
        keptBracket = from;
        sized.noConvKept = true;
      }
      // Conversion start search (plan 2026-11-08-conversion-start-search.md), last in the sizing block, when rothConvStartSearch
      // (or the `startSearch` option, null: the input; Optimize's sized re-plannings pass 'off') is 'quick' or 'thorough'; any
      // other value is 'off' (builder's call). A wide window can hide a converting plan: the pass proposes on a path that converts
      // in years a later plan leaves alone (working years at the bracket's fill), and accepts one age at a time, so 'none' over a
      // run of years that pays only together with the later targets is never accepted. A start `k` re-runs the pass's walk with
      // the proposal a `choose` run (sBracket, no levers, conv {}) on a shallow copy of the inputs with rothConvStartAge k (through
      // runSourceFor, as every run), from a seed: one `apply` run of the base (sBase at sBracket: toggle off's stage-0 selection after
      // the user bracket's check above, so the user bracket's when its sized plan replaced toggle off's) with 'none' at every sizable age
      // before k (the prefix, held in conv throughout; an exempt age is never sizable, so never in the prefix and never a start),
      // with today's budget. A 'none' prefix year still sets estUsed and the basis figures, so the proposal (made on inputs with
      // no window before k) is not exactly the walked path: harmless, every walked plan is measured by its own `apply` run on the
      // real inputs. The start ages (`ages`): one `apply` run of the base, the sizable ages whose row converts (conversionAmount
      // > 0), ascending, without the first only when it is the window's first sizable age (a start there repeats the base's own
      // proposal; a first converting age after the window's start is kept: the pass's proposal priced it on the path its earlier
      // years' proposals left: a window beginning in working years missed the plan of the same window beginning at retirement, 2026-11-08). Quick: every third (indices 0, 3, 6,
      // ...), then the untried neighbours (index -1, then +1) of the best of those (bracketCandidateBetter chained from the first
      // tried). Thorough: Quick's exact sequence first (so it is no worse than Quick: the chain is transitive), then the other ages
      // ascending, at most START_CAP starts in all; when they do not fit, the untried ages at indices
      // Math.round(i * (ages.length - 1) / (n - 1)), i = 0 .. n - 1, for the n places left (builder's call: with one place left,
      // the middle index; Quick is never cut, so a window of more than about 40 converting ages tries more than START_CAP starts
      // with Quick, and Thorough then adds none). In the order tried, a start's final cur replaces the plan the block ends on with
      // 'off' only by bracketCandidateBetter, so the plan never ends earlier or lower than with 'off'; a kept start sets only
      // `final` and `keptBracket` (sBracket), and the block below appends it to the candidates and refreshes its `brackets` entry.
      // The toggle's guarantee (B0.11.9; with the levers): the same start measures (no new run) are chained from toggle off's end too
      // (offSized's best when toggle off's pass ran on its own and toggle on's stood, else the one pass's, which then is toggle off's:
      // the two chains are one; then the no-conversion measure when it beats it or by the no-conversion floor). When either chain kept a start and toggle on's
      // searched end does not stand by leverPlanStands(onEnd, offEnd), toggle on's start is dropped first: its 'off' end, which stood
      // by today's rules (leverPassStands's walk-plan clause included), stays, so the plan never ends earlier or lower than with
      // 'off'. Only when toggle off's chain kept a start and toggle on's 'off' end does not stand against toggle off's searched end
      // either (leverPlanStands(onOffEnd, offEnd)) are the plan, bracket, candidates, `brackets` and report.sized toggle off's
      // searched ones (as the pass's fallback above; review round 1, the controller's ruling). With no start kept on either chain the
      // plan is today's. report.sized.starts: { mode, ages, tried (in order), runs (every run of the search, the start ages'
      // run included), kept (an age or null) }; with 'off' { mode: 'off', ages: [], tried: [], runs: 0, kept: null }, and every
      // plan and report otherwise today's. ctx.stats.plan.startSearches counts the searches that run.
      const startMode = startSearch === null ? inputs.rothConvStartSearch : startSearch,
        sMode = startMode === 'quick' || startMode === 'thorough' ? startMode : 'off',
        starts = { mode: sMode, ages: [], tried: [], runs: 0, kept: null };
      sized.starts = starts;
      // The refinement sweep's report (below; this default when it does not run), right after `starts`
      const refined = { runs: 0, accepted: 0, kept: false, ages: [], budgetHit: false, via: 'none' };
      sized.refine = refined;
      if (sMode !== 'off') {
        ctx.stats.plan.startSearches++;
        const baseSim = run('apply', makePlan({ bracket: sBracket, bracketFrom: from, mult: useMult, intents: sBase.intents, family: sBase.family })),
          converting = new Set();
        starts.runs++;
        for (const row of baseSim.rows) if (row.conversionAmount > 0) converting.add(row.age);
        const convAges = sizable.filter((a) => converting.has(a)),
          K = convAges.length > 0 && convAges[0] === sizable[0] ? convAges.slice(1) : convAges;
        starts.ages = K;
        const ends = new Map(),
          startPass = (k) => {
            const proposal = run('choose', makePlan({ bracket: sBracket, bracketFrom: from, mult: useMult, conv: {} }), { ...inputs, rothConvStartAge: k }),
              prefix = {};
            for (const a of sizable) if (a < k) prefix[a] = 'none';
            const seed = measure(sBase.family, sBase.intents, run('apply', makePlan({ bracket: sBracket, bracketFrom: from, mult: useMult, intents: sBase.intents, family: sBase.family, conv: prefix })), null, null, prefix),
              wk = walk(sBracket, proposal, seed, prefix);
            starts.runs += 2 + wk.tried + (wk.allNoneTried ? 1 : 0);
            starts.tried.push(k);
            ends.set(k, wk.cur);
            return wk.cur;
          };
        let coarse = null,
          coarseI = -1;
        for (let i = 0; i < K.length; i += 3) {
          const c = startPass(K[i]);
          if (coarse === null || bracketCandidateBetter(c, coarse)) {
            coarse = c;
            coarseI = i;
          }
        }
        for (const j of [coarseI - 1, coarseI + 1]) if (j >= 0 && j < K.length && !ends.has(K[j])) startPass(K[j]);
        if (sMode === 'thorough') {
          const left = K.filter((a) => !ends.has(a)),
            room = START_CAP - starts.tried.length;
          let more = left;
          if (left.length > room) {
            const at = new Set();
            if (room === 1) at.add(Math.round((K.length - 1) / 2));
            else for (let i = 0; i < room; i++) at.add(Math.round((i * (K.length - 1)) / (room - 1)));
            more = K.filter((a, i) => at.has(i) && !ends.has(a));
          }
          for (const a of more) startPass(a);
        }
        // the chain from the plan the block ends on with 'off'
        const onOffEnd = final || best;
        let onEnd = onOffEnd,
          onK = null;
        for (const k of starts.tried) {
          const c = ends.get(k);
          if (bracketCandidateBetter(c, onEnd)) {
            onEnd = c;
            onK = k;
          }
        }
        // toggle off's end with 'off' (with the levers): its own pass (offSized when it ran on its own and toggle on's stood, else
        // the one pass, which then is toggle off's: its end is toggle on's 'off' end, the same object, so the two chains are one), then
        // the no-conversion measure when it beats it or by the no-conversion floor above (so the chain starts from toggle off's
        // planning's end with 'off'); then its chain over the same start measures
        let offEnd = null,
          offK = null,
          offRes = null,
          offNoConvKept = false;
        if (auto.off !== null) {
          offRes = offSized !== null && pass !== offSized ? offSized : pass;
          offEnd = offRes.best;
          if (bracketCandidateBetter(noConv, offEnd) || (userTried && !userKept && bracketCandidateBetter(noConv, uPass.best) && userBracketStands(noConv, offEnd))) {
            offEnd = noConv;
            offNoConvKept = true;
          }
          for (const k of starts.tried) {
            const c = ends.get(k);
            if (bracketCandidateBetter(c, offEnd)) {
              offEnd = c;
              offK = k;
            }
          }
        }
        // The toggle's check (review round 1, the controller's ruling): when toggle on's searched end does not stand against toggle
        // off's (leverPlanStands), toggle on's start is dropped first, so its 'off' end stays (it stood by today's rules); toggle off's
        // searched plan replaces it only when toggle off's chain kept a start and toggle on's 'off' end does not stand against toggle
        // off's searched end either. ctx.test.startCheck (Vitest only, null from the store) reaches both branches: 'drop' makes the
        // first check fail and the second stand, 'revert' makes both fail.
        const seam = ctx.test.startCheck;
        if (offEnd !== null && (onK !== null || offK !== null) && (seam === 'drop' || seam === 'revert' || !leverPlanStands(onEnd, offEnd))) {
          onK = null;
          onEnd = onOffEnd;
        }
        // toggle off's searched report, candidates and `brackets` (offSel's) become the plan's (the fallback below, and the refinement
        // sweep's 'off' pick): its pass report (offPass, userTried and userKept kept), as the pass's fallback above
        const toOffReport = () => {
          const rep = { ...offRes.report };
          delete rep.offPass;
          delete rep.userTried;
          delete rep.userKept;
          delete rep.noConvTried;
          delete rep.noConvKept;
          delete rep.starts;
          delete rep.refine;
          if (sized.offPass !== undefined) rep.offPass = sized.offPass;
          rep.userTried = userTried;
          rep.userKept = userKept;
          // (in this fallback the plan is toggle off's searched end, and its candidate is the lever-free noConv)
          rep.noConvTried = !samePlanShape(offRes.best, noConv);
          // a kept start converts: the no-conversion candidate is not the plan (cliffPlanSummary reads noConvKept first)
          rep.noConvKept = offNoConvKept && offK === null;
          rep.starts = starts;
          rep.refine = refined;
          sized = rep;
          best = offSel.best;
          cands = offSel.cands;
          brackets = offSel.brackets;
          starts.kept = offK;
        };
        // whether the fallback below ran (report.sized is then toggle off's report already)
        let fellBack = false;
        if (offEnd !== null && offK !== null && onK === null && seam !== 'drop' && (seam === 'revert' || !leverPlanStands(onOffEnd, offEnd))) {
          // toggle off's searched plan
          toOffReport();
          fellBack = true;
          keptBracket = sBracket;
          final = offEnd;
        } else if (onK !== null) {
          final = onEnd;
          keptBracket = sBracket;
          starts.kept = onK;
          sized.noConvKept = false;
        }
        // The refinement sweep (plan 2026-12-16-conversion-refine-sweep.md), when `refine` (null: REFINE_QUICK / REFINE_THOROUGH by
        // the start search's mode) is set: a coordinate sweep over the sizable ages of a plan the search ends on (refinePass(start,
        // bracket)). At each age, ascending, refineTargets' targets for its entry in conv (the bracket's ladder neighbours, 'none', the
        // plan's own line targets, and null: back to the plain bracket conversion) are tried, one `apply` run each (trialAt: the start's
        // guard intents, family, orders and splits held at the sweep's bracket, only conv changed), and the age's best trial by
        // greedyAccepts (chained from the plan the sweep holds) becomes it (a trial in which any line target of its conv fell back to the
        // bracket fill is never accepted: lineFell; review 2026-12-17, M1, and 2026-12-17-no-fallen-line-targets.md); at most REFINE_RUN_BUDGET runs a sweep
        // (ctx.test.refineRunBudget, a Vitest seam, when set). The swept plan is kept only by bracketCandidateBetter over the plan it
        // started from, so the plan never ends earlier or lower. When `final` is null the start may be a `choose`-measured best that
        // trialAt would not reproduce: harmless, each trial is measured by its own `apply` run and the keep rule compares against the
        // start's own measure. A kept sweep converts, so noConvKept is cleared on the report that is `sized`.
        // Without the levers (auto.off null): one sweep of final || best at keptBracket, the plan when kept (via 'on').
        // With the levers (B0.11.9 over "never earlier than refine false", as the fallback above): toggle on's end `onStart` (final ||
        // best) and toggle off's chain end `offEnd` (at offBracket: `from` when it is the no-conversion measure with no kept start, else
        // sBracket) are both swept, as one sweep when they are one object at one bracket (its one result serves both ends). When neither sweep kept a
        // plan, nothing else changes (no new toggle check: toggle on may stand only by leverPassStands' walk-plan clause). Else toggle
        // on's refined plan when kept and it stands against toggle off's refined end by leverPlanStands (via 'on'); else `onStart`
        // when toggle off's sweep kept nothing, or when onStart stands against toggle off's refined end (via 'unrefined'); else toggle
        // off's refined plan with toggle off's report (toOffReport, unless the fallback already made `sized` toggle off's) and
        // keptBracket offBracket (via 'off').
        // report.sized.refine (written last): { runs (every sweep's `apply` runs), accepted (the ages the final plan's sweep changed;
        // 0 unless that sweep was kept), kept, ages (those ages, ascending; [] unless kept), budgetHit (either sweep), via ('none':
        // nothing kept, 'on', 'off' or 'unrefined') }.
        const doRefine = refine === null ? (sMode === 'quick' ? REFINE_QUICK : sMode === 'thorough' && REFINE_THOROUGH) : refine;
        if (doRefine) {
          // One trial's measure, or null when a line target of `conv` (any, the start's own included: another age's change can make
          // it unreachable) fell back in the run (lineFell): that year converted the plain bracket fill, so the line would be kept for
          // a run that never followed it (and a historical or Monte Carlo path where the line exists would follow the line).
          const trialAt = (base, conv, bracket) => {
            const sim = run('apply', makePlan({ bracket, bracketFrom: from, mult: useMult, intents: base.intents, family: base.family, orders: base.orders, orderPhases: base.orderPhases, splits: base.splits, conv }));
            return lineFell(conv, sim) ? null : measure(base.family, base.intents, sim, base.orders, base.splits, conv);
          };
          // the distinct line targets of a conv map, in ascending age order of first use
          const linesOf = (conv) => {
            const seen = new Set(),
              lines = [];
            for (const a of Object.keys(conv).map(Number).sort((x, y) => x - y)) {
              const t = conv[a];
              if (typeof t !== 'object') continue;
              const key = JSON.stringify(t);
              if (!seen.has(key)) {
                seen.add(key);
                lines.push(t);
              }
            }
            return lines;
          };
          // the ages whose entries differ between two conv maps (null: empty), ascending
          const changedAges = (a, b) => {
            const x = a || {},
              y = b || {},
              ages = new Set([...Object.keys(x), ...Object.keys(y)].map(Number));
            return [...ages].filter((g) => JSON.stringify(x[g]) !== JSON.stringify(y[g])).sort((p, q) => p - q);
          };
          const refinePass = (start, bracket) => {
            let cur = start,
              conv = { ...(start.conv || {}) },
              runs = 0,
              accepted = 0,
              budgetHit = false;
            const budget = ctx.test.refineRunBudget == null ? REFINE_RUN_BUDGET : ctx.test.refineRunBudget;
            for (const a of sizable) {
              let bestAt = null,
                bestConv = null;
              for (const t of refineTargets(conv[a], bracket, linesOf(conv))) {
                if (runs === budget) {
                  budgetHit = true;
                  break;
                }
                const trial = { ...conv, [a]: t };
                // back to the plain bracket conversion
                if (t === null) delete trial[a];
                const m = trialAt(start, trial, bracket);
                runs++;
                if (m !== null && greedyAccepts(m, bestAt || cur)) {
                  bestAt = m;
                  bestConv = trial;
                }
              }
              if (bestAt) {
                cur = bestAt;
                conv = bestConv;
                accepted++;
              }
              if (budgetHit) break;
            }
            const kept = cur !== start && bracketCandidateBetter(cur, start);
            return { best: kept ? cur : start, kept, runs, accepted, budgetHit, ages: kept ? changedAges(start.conv, conv) : [] };
          };
          // the sweep whose plan is final (null: none), and the runs and budget of every sweep
          let pick = null;
          if (auto.off === null) {
            const r = refinePass(final || best, keptBracket);
            refined.runs = r.runs;
            refined.budgetHit = r.budgetHit;
            if (r.kept) {
              pick = r;
              refined.via = 'on';
            }
          } else {
            const onStart = final || best,
              offBracket = offNoConvKept && offK === null ? from : sBracket,
              onR = refinePass(onStart, keptBracket),
              offR = offEnd === onStart && keptBracket === offBracket ? onR : refinePass(offEnd, offBracket);
            refined.runs = onR === offR ? onR.runs : onR.runs + offR.runs;
            refined.budgetHit = onR.budgetHit || offR.budgetHit;
            // ctx.test.refineCheck (Vitest only, null from the store) reaches the two later branches once a sweep kept a plan:
            // 'unrefined' makes the 'on' check fail, 'off' makes it and the 'unrefined' stand check fail
            const rSeam = ctx.test.refineCheck;
            if (onR.kept || offR.kept) {
              if (onR.kept && rSeam !== 'unrefined' && rSeam !== 'off' && leverPlanStands(onR.best, offR.best)) {
                pick = onR;
                refined.via = 'on';
              } else if (!offR.kept || (rSeam !== 'off' && leverPlanStands(onStart, offR.best))) refined.via = 'unrefined';
              else {
                if (!fellBack) toOffReport();
                keptBracket = offBracket;
                pick = offR;
                refined.via = 'off';
              }
            }
          }
          if (pick !== null) {
            final = pick.best;
            sized.noConvKept = false;
            refined.accepted = pick.accepted;
            refined.kept = true;
            refined.ages = pick.ages;
          }
        }
      }
      if (final !== null) {
        best = final;
        cands = cands.concat([best]);
        brackets = brackets.slice();
        const i = brackets.findIndex((e) => e.bracket === keptBracket);
        brackets[i] = auto.entry(keptBracket, { best });
      }
    }
    const out = {
      plan: makePlan({ intents: best.intents, family: best.family, bracket: keptBracket, bracketFrom: from, mult: useMult, levers: lev ? { ...lev } : null, orders: best.orders, orderPhases: best.orderPhases, splits: best.splits, conv: best.conv }),
      report: {
        candidates: cands.map((c) => {
          const r = lev
            ? { family: c.family, intents: c.ni, orders: c.orders ? Object.keys(c.orders).length : 0, orderPhases: c.orderPhases, splits: c.splits ? Object.keys(c.splits).length : 0, depletedAge: c.depletedAge, homeDrawAge: c.homeDrawAge, value: c.value, cost: c.cost }
            : { family: c.family, intents: c.ni, depletedAge: c.depletedAge, homeDrawAge: c.homeDrawAge, value: c.value, cost: c.cost };
          if (c.conv) r.conv = Object.keys(c.conv).length;
          return r;
        }),
        kept: best.family,
        keptIndex: cands.indexOf(best),
        brackets,
        keptBracket,
        // Plan for heirs: the never-worse check (below) runs in the searched pass only, so a light plan is never final while the box is on.
        searched: search || (!applies && !sizes && !inputs.heirsEnabled),
      },
    };
    if (sized !== null) out.report.sized = sized;
    if (lev) {
      out.report.keptOrderPhases = best.orderPhases;
      out.report.keptSplits = best.splits ? Object.keys(best.splits).length : 0;
      if (track !== null) out.report.leverTrack = track;
    }
    // Plan for heirs, the never-worse check (plan 2026-12-24-heirs.md): the search is not exhaustive, so ranking at the heirs' rate can end
    // lower at that rate than the plan made with the box off. The automatic planning (never the light pass, Optimize's trials, which pass a
    // `mult`, [1, 1, 1] included, or the nested conversions-off planning, sizing false) also plans with the box off, measures that plan
    // here with one `apply` run, and takes it when this one runs out or first draws on the house earlier, or when that one does neither and
    // ends more than $1 higher. The report is then that planning's, copied, with its kept entries at this measure (keptMeasure reads
    // them) and `heirsCheck`. The other planning gets no memo of the caller's (they are per inputs) and no stored plan, so both guards
    // below judge against the final automatic plan.
    if (inputs.heirsEnabled && search && sizing && mult === null && objective === 'endValue') {
      ctx.stats.plan.heirsChecks++;
      const alt = computeCliffPlan(newRunContext({ inputs: { ...inputs, storedPlan: null, heirsEnabled: false }, taxYear: ctx.taxYear, taxFactors: null, plan: null, planMode: 'off', overrides: ctx.overrides, stats: ctx.stats, test: ctx.test }), { levers, startSearch, refine, spendFloor: floor }),
        p = alt.plan,
        m = measure(p.family, p.intents, run('apply', p), p.orders, p.splits, p.conv);
      if (heirsCheckTakes(m, best)) {
        const reprice = ({ spendsLess, ...e }) => withMark(m, { ...e, depletedAge: m.depletedAge, homeDrawAge: m.homeDrawAge, value: m.value, cost: m.cost }),
          r = alt.report;
        best = m;
        out.plan = p;
        out.report = {
          ...r,
          candidates: r.candidates.map((e, i) => (i === r.keptIndex ? reprice(e) : e)),
          brackets: r.brackets.map((e) => (e.bracket === r.keptBracket ? reprice(e) : e)),
          heirsCheck: { used: true },
        };
      }
    }
    // The stored plan as a guarded candidate (Batch 5 step 4a, spec 4.3): one `apply` run of it, measured as every candidate,
    // against the automatic best, both scored on the stored plan's own objective (the automatic best's score derived from its
    // measure, no rerun). The report's other fields stay the automatic plan's; `stored.used` says which plan runs. The guard
    // (normalizeState) has validated it, so the winner is the stored plan object itself.
    const sp = inputs.storedPlan;
    if (sp) {
      if (HISTORY_OBJECTIVE_IDS.includes(sp.objective)) {
        // A plan ranked on market history (D1, D4, D16): kept while fresh (the inputs' fingerprint and the tax year are what it was
        // made for) unless it depletes or draws on home equity earlier than the automatic plan; no score test. The fingerprint
        // (a stringify of the inputs) is computed only here, so an end-value plan pays nothing. A stale plan is not run at all.
        const fresh = sp.taxYear === ctx.taxYear && historyPlanFingerprint(inputs) === sp.madeFor;
        if (!fresh) {
          out.report.stored = { used: false, reason: 'stale', depletedAge: null, homeDrawAge: null, value: null, cost: null, bracketHonoured: sp.plan.bracketFrom === from, converts: conversionsInPlan(inputs) };
        } else {
          const mine = measure(sp.plan.family, sp.plan.intents, run('apply', sp.plan)),
            reason = historyPlanVerdict({ depletedAge: mine.depletedAge, homeDrawAge: mine.homeDrawAge }, { depletedAge: best.depletedAge, homeDrawAge: best.homeDrawAge }, true),
            used = reason === 'kept';
          out.report.stored = { used, reason, depletedAge: mine.depletedAge, homeDrawAge: mine.homeDrawAge, value: mine.value, cost: mine.cost, bracketHonoured: sp.plan.bracketFrom === from, converts: conversionsInPlan(inputs) };
          if (used) out.plan = sp.plan;
        }
        return out;
      }
      const spByCost = objectiveById(sp.objective) === US_OBJECTIVES.lifetimeCost,
        scoreOf = (m) => (spByCost ? (m.cost === 0 ? 0 : -m.cost) : m.value),
        mine = measure(sp.plan.family, sp.plan.intents, run('apply', sp.plan)),
        reason = storedPlanVerdict({ depletedAge: mine.depletedAge, homeDrawAge: mine.homeDrawAge, score: scoreOf(mine), spendsLess: mine.spendsLess }, { depletedAge: best.depletedAge, homeDrawAge: best.homeDrawAge, score: scoreOf(best), spendsLess: best.spendsLess }),
        used = reason === 'better' || reason === 'tie';
      out.report.stored = { used, reason, depletedAge: mine.depletedAge, homeDrawAge: mine.homeDrawAge, value: mine.value, cost: mine.cost, bracketHonoured: sp.plan.bracketFrom === from, converts: conversionsInPlan(inputs) };
      if (used) out.plan = sp.plan;
    }
    return out;
  }
