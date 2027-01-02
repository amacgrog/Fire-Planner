// simulate, simulateHistorical, historical cycles and Monte Carlo wrappers

import { HIST } from './historical-data.js';
import { state } from '../store.js';
import { withoutInertListKeys } from '../inputs/lists.js';
import { simulateHistoricalWith, simulateWith } from './runs.js';
import { newRunContext } from './run-context.js';
import { storeContext } from '#country/core/seam-storeContext';
import { pct } from '../format/numbers.js';
import { fnv1a32 } from '../format/hash.js';
import { monteCarloBands } from '../format/monte-carlo-bands.js';

  // Monte Carlo via block bootstrap: instead of drawing each year's return
  // independently (which has no memory of real market behavior — no mean
  // reversion, no regime clustering, no macro coherence between stocks,
  // bonds, and inflation), each simulated path is built by randomly
  // stitching together contiguous 5-year blocks of the actual 1928-2025
  // historical record. A block keeps its own years together; between blocks
  // the order is random and a calendar year can come up twice, so the worst
  // and best paths go beyond any real 30 years. The average return stays the
  // record's: lowerReturnSteps, below, is what tests a lower one.
  // The block draws are seeded from the inputs (monteCarloSeed), so the same
  // plan always gets the same paths and success rate.
  const MC_BLOCK_SIZE = 5;
  export { fnv1a32 };
  function mulberry32(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // The seed: a hash of the tax year, the path count and the inputs serialized with sorted keys (so key order never matters).
  // dismissedEstimates and dismissedUnusualAssumptions are left out: they only hide warnings in the UI and the engine never reads them.
  // storedPlan is left out by name too: the Monte Carlo paths never depend on the saved cliff plan, and a `storedPlan: null` key would change every US seed.
  // marketScenario is left out as well: the historical and Monte Carlo views run their own market paths and ignore the scenario.
  // rothConvStartSearch (US; plan 2026-11-08-conversion-start-search.md) is left out by name too: it only sets how hard the cliff
  // plan searches, never a market path, and the new key would change every US seed.
  // guidanceGoals (dashboard guidance PR 2) is left out by name too: it only filters the guidance card, and the new key
  // would change every seed.
  // ssLateStartEnabled (US, feedback B1) is left out by name too: it only sets the start ages' limit (the ages carry its whole
  // effect, and the engine never reads it), and the new key would change every US seed.
  // ssBenefitCutPct and ssBenefitCutStartYear (US, feedback B2) are left out by name too: the new keys would change every US seed,
  // and with a cut on, the same seed runs the same market paths with and without it, so the difference is the cut's alone.
  // So are benefitCutPct and benefitCutYear (Canada's CPP and OAS cut).
  // A fixed-term loan's revolving keys (feedback B3) are left out too (withoutInertListKeys): every save with a loan would get a new seed.
  // ssBenefitBasisA/B and ssCollectingA/B (US, SS claiming optimizer PR 1) are left out by name too: the new keys would change every
  // US seed, and with a basis switched the same seed runs the same market paths, so the difference is the basis's alone.
  // So are cppBenefitBasisA/B and oasBenefitBasisA/B, cppEarlyA/B and cppWorkAgeA/B (Canada), for the same reasons.
  // The widowed keys (US, SS claiming optimizer PR 2) are left out by name too, for the same reasons. So is ssSurvivorCoupleStartAge
  // (US, SS couple-survivor view PR B): the new key would change every US seed, and the same seed runs the same market paths.
  // So are cppWidowed and cppLateSpouseMonthly (Canada) and pensionSurvivorPctA/B (both): they change income, never a market path.
  // fedRateChangePct, fedRateChangeYear and fedRateChangeGains (US, feedback C2) are left out by name too: the new keys would change
  // every US seed, and with a rate change on, the same seed runs the same market paths, so the difference is the rates' alone.
  // buyPriceBasis (home growth PR 2) is left out by name too: the new key would change every seed, and with the budget basis the same seed
  // runs the same market paths, so the difference is the price's alone.
  // bondStart (bond reserve split PR 1) is left out by name too: the new key would change every seed, and with the reserve held the same seed
  // runs the same market paths, so the difference is the start's alone. bondTradPct (PR 2), bridgeBondYears (PR 3) and bondGlideYears (Step 2) and bondNowTradPct, bondNowRothPct and bondNowTaxablePct (Step 4, the bonds owned now) and bondBuyStart and bondBuyYears (Step 4, when a Build plan buys; US) and bondDrawdownPct (Step 3, the bucket strategy's down-market threshold; US) and bondSizing and bondCapPct (Step 5, the reserve's sizing and cap; US) are left out for the same reasons. withdrawalTiming is left out for the same reasons.
  // planStartMonth and the before-start keys (preStart*, *Withheld*; Months PR 1) are left out by name too: the new keys would change every seed,
  // and the same seed runs the same market paths with the month on or off, so the difference is the stub year's alone.
  // incomeChanges (PR 5) counts only when it holds a row, appended after the rest (spec 9's rule for every new key): the empty default
  // would change every seed, and a plan with changes gets its own seed. otherAssets (PR 7) is the same, appended after incomeChanges.
  // drawOrder, drawLine and drawPlan (Canada, parity roadmap PR 4) are left out by name too: the same seed runs the same market paths under
  // any draw order, so the difference is the order's alone.
  // The locked-in accounts (locked...; Canada) are left out by name too: adding them leaves the paths of the rest of the plan alone. (Moving money from
  // the RRSP changes the seed, as any change of the RRSP balance does.) The spousal RRSP keys
  // (spousalPct..., spousalPast...) are left out too.
  // heirsEnabled and heirsTaxPct (US, Plan for heirs) are left out by name too: they price the end value and never change a market path.
  // A child's RESP boxes (Canada) are left out of the children's rows too.
  // Medical care and the HSA (US, 2026-12-26) count only when in use: the cost above 0, its changes with a row, the hsa keys while the box is on.
  // homeMoves, and stateMoves and homePaid (US), are left out by name too: the same paths run with and without a move, so the difference is the move's alone.
  // How a contribution is set (k401Mode, k401PayPct, iraMode, iraYearly; Canada's rrspMode, rrspPayPct) is left out by name too: the new keys
  // would change every seed, and the same seed runs the same market paths, so the difference is the contribution's alone.
  // healthcareMode (US: the premium before 65 typed, or estimated by state and age) is left out by name too, for the same reasons.
  // setupRecord (fresh start PR 1) is left out by name too: it says which inputs were answered, and no run reads it.
  export function monteCarloSeed(taxYear, pathCount, inputs) {
    const { dismissedEstimates, dismissedUnusualAssumptions, guidanceGoals, setupRecord, storedPlan, marketScenario, healthcareMode, k401ModeA, k401ModeB, k401PayPctA, k401PayPctB, iraModeA, iraModeB, iraYearlyA, iraYearlyB, rrspModeA, rrspModeB, rrspPayPctA, rrspPayPctB, drawOrder, drawLine, drawPlan, rothConvStartSearch, ssLateStartEnabled, ssBenefitCutPct, ssBenefitCutStartYear, benefitCutPct, benefitCutYear, ssBenefitBasisA, ssBenefitBasisB, cppBenefitBasisA, cppBenefitBasisB, cppEarlyA, cppEarlyB, cppWorkAgeA, cppWorkAgeB, oasBenefitBasisA, oasBenefitBasisB, ssCollectingA, ssCollectingB, ssWidowed, ssSurvivorMonthlyFra, ssSurvivorQuoteMonthly, ssSurvivorQuoteAge, ssSurvivorStartAge, ssSurvivorCollecting, ssSurvivorCoupleStartAge, cppWidowed, cppLateSpouseMonthly, pensionSurvivorPctA, pensionSurvivorPctB, lockedA, lockedB, lockedStartAgeA, lockedStartAgeB, lockedUnlockPctA, lockedUnlockPctB, lockedLawA, lockedLawB, spousalPctA, spousalPctB, spousalPastA, spousalPastB, fedRateChangePct, fedRateChangeYear, fedRateChangeGains, bondStart, buyPriceBasis, bondTradPct, bridgeBondYears, bondGlideYears, bondNowTradPct, bondNowRothPct, bondNowTaxablePct, bondBuyStart, bondBuyYears, bondDrawdownPct, bondSizing, bondCapPct, withdrawalTiming, incomeChanges, otherAssets, heirsEnabled, heirsTaxPct, medicalCare, medicalChanges, stateMoves, homeMoves, homePaid, hsaEnabled, hsaBalanceA, hsaBalanceB, hsaContribA, hsaContribB, hsaEmployerA, hsaEmployerB, hsaCoverage, hsaUse, planStartMonth, preStartIncomeA, preStartIncomeB, preStartKindA, preStartKindB, preStartWithheldA, preStartWithheldB, pensionWithheldA, pensionWithheldB, ssWithheldA, ssWithheldB, cppOasWithheldA, cppOasWithheldB, rrspA, rrspB, tfsaA, tfsaB, rrspRoomA, rrspRoomB, rrspCatchUpA, rrspCatchUpB, tfsaRoomA, tfsaRoomB, tfsaCatchUpA, tfsaCatchUpB, ...rest } = withoutInertListKeys(inputs);
    // Canada's balances per partner hash as the one balance they replaced (`traditional`, `roth`), so a plan keeps its paths; the room keys
    // are left out for the same reason.
    if (rrspA !== undefined) {
      rest.traditional = rrspA + (inputs.singlePerson ? 0 : rrspB);
      rest.roth = tfsaA + (inputs.singlePerson ? 0 : tfsaB);
    }
    if (rest.children && rest.children.some((c) => 'respBalance' in c || 'respYearly' in c || 'respGrants' in c || 'respStudyAge' in c))
      rest.children = rest.children.map(({ respBalance, respYearly, respGrants, respStudyAge, ...child }) => child);
    const withChanges = incomeChanges !== undefined && incomeChanges.length > 0 ? { ...rest, incomeChanges } : rest;
    const hashed = otherAssets !== undefined && otherAssets.length > 0 ? { ...withChanges, otherAssets } : { ...withChanges };
    if (medicalCare > 0) hashed.medicalCare = medicalCare;
    if (medicalChanges !== undefined && medicalChanges.length > 0) hashed.medicalChanges = medicalChanges;
    if (hsaEnabled) Object.assign(hashed, { hsaEnabled, hsaBalanceA, hsaBalanceB, hsaContribA, hsaContribB, hsaEmployerA, hsaEmployerB, hsaCoverage, hsaUse });
    const canonical = JSON.stringify(hashed, (k, v) =>
      v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v
    );
    return fnv1a32(taxYear + '|' + pathCount + '|' + canonical);
  }
  function bootstrapReturnSeries(length, rand) {
    const series = [],
      maxStart = HIST.length - MC_BLOCK_SIZE;
    while (series.length < length) {
      const s = Math.floor(rand() * (maxStart + 1));
      for (let i = 0; i < MC_BLOCK_SIZE && series.length < length; i++) series.push(HIST[s + i]);
    }
    return series;
  }
  // load-time: freezes a literal; reads nothing
  // The result cache of the store wrappers. The key is the kind, the arguments, the tax year and the inputs (JSON; JSON writes
  // NaN / +-Infinity as null and -0 as 0, accepted: spec section 4); an entry is used only if the plan mode, the plan, the
  // override maps and the test switches of the current context also equal the ones it was made with. Bounded LRU: a Map keeps
  // insertion order, a hit re-inserts, a miss at the limit deletes the first key.
  export const RESULT_CACHE_LIMITS = Object.freeze({ sim: 64, hist: 8, mc: 16 });
  // load-time: creates an empty cache Map; reads nothing
  const simCache = new Map();
  // load-time: creates an empty cache Map; reads nothing
  const histCache = new Map();
  // load-time: creates an empty cache Map; reads nothing
  const mcCache = new Map();
  let freezeResults = false;
  // Test switch: freeze every result a miss stores, so a write to a shared result throws. Turning it on also freezes the
  // results already cached (the start-up render fills the caches before a test can call the hook).
  export function assignFreezeResults(on) {
    freezeResults = on;
    if (on) for (const cache of [simCache, histCache, mcCache]) for (const entry of cache.values()) deepFreeze(entry.result);
  }
  function deepFreeze(v) {
    if (v === null || typeof v !== 'object' || Object.isFrozen(v) || ArrayBuffer.isView(v)) return v;
    for (const k of Object.getOwnPropertyNames(v)) deepFreeze(v[k]);
    return Object.freeze(v);
  }
  // The optimizers build Maps, and the JSON of a Map is "{}": key them by their entries.
  const entriesOf = (m) => (m instanceof Map ? [...m] : m);
  function overridesKey(o) {
    return JSON.stringify([entriesOf(o.rothBracketByAge), entriesOf(o.withdrawalMixByAge), entriesOf(o.rothAmountByAge)]);
  }
  function cached(cache, limit, key, ctx, run) {
    const planKey = JSON.stringify(ctx.plan),
      overrides = overridesKey(ctx.overrides),
      test = JSON.stringify(ctx.test);
    const entry = cache.get(key);
    if (entry !== undefined && entry.planMode === ctx.planMode && entry.plan === planKey && entry.overrides === overrides && entry.test === test) {
      cache.delete(key);
      cache.set(key, entry);
      return entry.result;
    }
    const result = run();
    if (freezeResults) deepFreeze(result);
    cache.delete(key);
    if (cache.size >= limit) cache.delete(cache.keys().next().value);
    cache.set(key, { planMode: ctx.planMode, plan: planKey, overrides, test, result });
    return result;
  }
  const resultKey = (kind, args, ctx) => kind + '|' + args + '|' + ctx.taxYear + '|' + JSON.stringify(ctx.inputs);
  // The key of the With functions: the inputs less the stored plan (the engine reads the saved plan only through ctx.plan, as the
  // Monte Carlo seed does) and the plan itself, so a run with another plan has its own entry. The market scenario is left out:
  // the historical and Monte Carlo views ignore it (their market paths are their own; the plan in use still keys the entry).
  function successKey(kind, args, ctx) {
    const { storedPlan, marketScenario, ...rest } = ctx.inputs;
    return kind + '|' + args + '|' + ctx.taxYear + '|' + JSON.stringify(rest) + '|' + JSON.stringify(ctx.plan);
  }
  // A fresh context per path: the year source records each year's tax-index factor in ctx.taxFactors, so a context is never shared.
  const pathContext = (ctx) =>
    newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: [], plan: ctx.plan, planMode: ctx.planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
  const projectionYearsOf = (s) =>
    s.singlePerson ? Math.max(0, s.lifeExpectancyA - s.ageA) : Math.max(0, s.lifeExpectancyA - s.ageA, s.lifeExpectancyB - s.ageB);
  // The store's projection: a context built from the store (US: planned with planForState), then the pure run.
  export function simulateFresh(retireAgeA = state.retireAgeA, retireAgeB = state.retireAgeB) {
    return simulateWith(storeContext(), retireAgeA, retireAgeB);
  }
  // simulateFresh behind the cache; the ages resolve first, so simulate() shares the entry of simulate(retireAgeA, retireAgeB).
  export function simulate(retireAgeA = state.retireAgeA, retireAgeB = state.retireAgeB) {
    const ctx = storeContext();
    return cached(simCache, RESULT_CACHE_LIMITS.sim, resultKey('sim', retireAgeA + ',' + retireAgeB, ctx), ctx, () =>
      simulateWith(ctx, retireAgeA, retireAgeB)
    );
  }
  // Historical S&P 500 backtest. Runs the same engine as simulate() (same income,
  // contribution, tax, ACA, IRMAA and Roth-conversion mechanics) but drives stock returns,
  // inflation and bond returns from the actual 1928-2025 sequence (or a bootstrapped path)
  // and replaces the standard withdrawal cascade with a cash + bonds "bucket strategy":
  // expenses in a market-down year are paid from cash then the bond reserve only; in an up
  // year they are paid from taxable -> traditional -> Roth and the bond reserve is topped
  // back up from the same order. Cash/HYSA and mortgage still use the fixed rates from the
  // sidebar, since no historical series is loaded for either.
  // The context is built first (US: planForState, whose nested planning runs see no tax factors); the run records each
  // year's tax-index factor in the context's own fresh array (ctx.taxFactors), which taxIndexFactor reads.
  export function simulateHistorical(rowFn, retireAgeA = state.retireAgeA, retireAgeB = state.retireAgeB) {
    return simulateHistoricalWith(storeContext({ taxFactors: [] }), rowFn, retireAgeA, retireAgeB);
  }
  // Runs every historical start year with a full run of data available for
  // the current projection length and returns each cycle's outcome plus the
  // resulting success rate.
  export function runHistoricalCyclesFresh() {
    const projectionYears = state.singlePerson
      ? Math.max(0, state.lifeExpectancyA - state.ageA)
      : Math.max(0, state.lifeExpectancyA - state.ageA, state.lifeExpectancyB - state.ageB);
    const lastStart = HIST.length - 1 - projectionYears;
    if (lastStart < 0) return { cycles: [], successRate: null, projectionYears };
    const cycles = [];
    for (let i = 0; i <= lastStart; i++) cycles.push(simulateHistorical((y) => HIST[i + y]));
    const successRate = cycles.filter((c) => !c.depletedAge).length / cycles.length;
    return { cycles, successRate, projectionYears };
  }
  // The historical cycles of a run context (cached; see successKey): the same cycles as runHistoricalCyclesFresh for the store's context.
  export function runHistoricalCyclesWith(ctx) {
    return cached(histCache, RESULT_CACHE_LIMITS.hist, successKey('hist', '', ctx), ctx, () => {
      const projectionYears = projectionYearsOf(ctx.inputs);
      const lastStart = HIST.length - 1 - projectionYears;
      if (lastStart < 0) return { cycles: [], successRate: null, projectionYears };
      const cycles = [];
      for (let i = 0; i <= lastStart; i++) cycles.push(simulateHistoricalWith(pathContext(ctx), (y) => HIST[i + y]));
      const successRate = cycles.filter((c) => !c.depletedAge).length / cycles.length;
      return { cycles, successRate, projectionYears };
    });
  }
  export function runHistoricalCycles() {
    return runHistoricalCyclesWith(storeContext());
  }
  export function runMonteCarlo(pathCount) {
    const projectionYears = state.singlePerson
      ? Math.max(0, state.lifeExpectancyA - state.ageA)
      : Math.max(0, state.lifeExpectancyA - state.ageA, state.lifeExpectancyB - state.ageB);
    const length = projectionYears + 1,
      paths = [],
      rand = mulberry32(monteCarloSeed(storeContext({ withPlan: false }).taxYear, pathCount, state));
    for (let i = 0; i < pathCount; i++) {
      const series = bootstrapReturnSeries(length, rand);
      paths.push(simulateHistorical((y) => series[y]));
    }
    const successRate = paths.filter((p) => !p.depletedAge).length / paths.length;
    return { paths, successRate, projectionYears };
  }
  // The chart view needs the success rate, the counts and the percentile bands,
  // not every path: this is runMonteCarlo reduced to those.
  export function monteCarloSummary(pathCount) {
    return monteCarloSummaryWith(storeContext(), pathCount);
  }
  // monteCarloSummary for a run context (cached; see successKey): the same paths as runMonteCarlo for the store's context.
  // An optional seed runs the paths of that seed (the key's args then carry it, so each seed has its own entry); left out, the key and
  // the run are the inputs' own seed, computed on a miss only.
  export function monteCarloSummaryWith(ctx, pathCount, seed) {
    return cached(mcCache, RESULT_CACHE_LIMITS.mc, successKey('mc', seed === undefined ? pathCount : pathCount + ',' + seed, ctx), ctx, () => {
      const projectionYears = projectionYearsOf(ctx.inputs);
      const length = projectionYears + 1,
        rand = mulberry32(seed === undefined ? monteCarloSeed(ctx.taxYear, pathCount, ctx.inputs) : seed);
      const paths = [];
      for (let i = 0; i < pathCount; i++) {
        const series = bootstrapReturnSeries(length, rand);
        paths.push(simulateHistoricalWith(pathContext(ctx), (y) => series[y]));
      }
      const survived = paths.filter((p) => !p.depletedAge).length;
      return {
        successRate: survived / paths.length,
        survived,
        pathCount: paths.length,
        projectionYears,
        bands: {
          nominal: monteCarloBands(paths, projectionYears, (r) => r.total),
          real: monteCarloBands(paths, projectionYears, (r) => r.total / r.endFactor),
        },
      };
    });
  }
  // load-time: freezes a literal; reads nothing
  // The points a year taken off stock returns in the lines under the Historical and Monte Carlo success rates.
  export const LOWER_RETURN_POINTS = Object.freeze([1, 2, 3]);
  // The success rate of the same runs with every year's stock return some points lower (inflation, bonds and the plan stay): the past
  // starting years when pathCount is null, else the very Monte Carlo paths of the inputs' own seed. A generator that yields after each
  // market path (one run per cut), so a caller can run it in timer slices; it returns one rate per entry of cuts, or
  // null without a full run of data.
  export function* lowerReturnSteps(ctx, pathCount = null, cuts = LOWER_RETURN_POINTS) {
    const projectionYears = projectionYearsOf(ctx.inputs),
      count = pathCount === null ? HIST.length - projectionYears : pathCount;
    if (count <= 0) return null;
    const rand = pathCount === null ? null : mulberry32(monteCarloSeed(ctx.taxYear, pathCount, ctx.inputs)),
      survived = cuts.map(() => 0);
    for (let i = 0; i < count; i++) {
      const series = rand === null ? HIST.slice(i, i + projectionYears + 1) : bootstrapReturnSeries(projectionYears + 1, rand);
      cuts.forEach((points, k) => {
        const rows = series.map(([year, stocks, ...others]) => [year, stocks - points, ...others]);
        if (!simulateHistoricalWith(pathContext(ctx), (y) => rows[y]).depletedAge) survived[k]++;
      });
      yield;
    }
    return survived.map((n) => n / count);
  }
  // Real-CAGR sweep: runs a shallow copy of `base` whose nominal investment
  // return is the nominal rate equivalent to the given real CAGR compounded on
  // top of base's inflation input, with the context its caller's factory gives
  // it (contextFor(variant)). Bond/HYSA yields and retirement dates are left
  // untouched, so this isolates sensitivity to the main portfolio return
  // assumption alone. It reads no store binding.
  export function simulateAtRealCagr(base, contextFor, realCagrPct) {
    const infl = pct(base.inflation),
      nominal = ((1 + realCagrPct / 100) * (1 + infl) - 1) * 100;
    return simulateWith(contextFor({ ...base, returnRate: nominal }));
  }
