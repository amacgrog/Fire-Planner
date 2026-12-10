// The plan optimizer card (Batch 5 step 4a, spec 4.4-4.6): Search (optimizePlan), the success rates with and without the plan, Apply / Clear of state.storedPlan and its status

import { successPercent } from '../../../shared/core/format/history-text.js';
import { money } from '../../../shared/core/format/numbers.js';
import { fnv1a32, monteCarloSummaryWith, runHistoricalCyclesWith } from '../../../shared/core/projection/simulate.js';
import { withoutInertListKeys } from '../../../shared/core/inputs/lists.js';
import { mcPathCount } from '../../../shared/core/chart-prefs.js';
import { state } from '../../../shared/core/store.js';
import { applyEdit } from '../../../shared/core/edits.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { scenarioSnapshot } from '../../../shared/ui/plans/market-scenario-snapshot.js';
import { cliffPlanStore } from '../../core/cliff-plan-store.js';
import { cliffPlanSummary, storeRunContext } from '../../core/cliff-plan/planning.js';
import { isValidStoredPlan } from '../../core/cliff-plan/plan-shape.js';
import { optimizePlan } from '../../core/optimizer/plan-search.js';
import { applyGateOpen, DEFAULT_OBJECTIVE_ID } from '../../core/optimizer/objectives.js';
import { currentYear } from '../../core/tax-year.js';
import { normalizeState } from '../inputs/normalize-state.js';
import { render } from './render.js';

  // The last search the card shows (Apply stores its plan), the time it took (search and the four rates, ms) and the
  // fingerprint memo of the status render: the JSON it hashed and the hash.
  let lastPlanSearch = null;
  let lastPlanSearchMs = null;
  const fingerprintMemo = { json: null, hash: null };
  // The raw-state memos of liveFingerprint and searchKey: both are a function of the state's JSON (and the tax year, for the key).
  const liveMemo = { raw: null, hash: null };
  const keyMemo = { raw: null, year: null, key: null };

  const late = (x) => (x === null || x === undefined ? Infinity : x);
  const lastsTo = (age) => (age === null || age === undefined ? 'the end of the plan' : `age ${age}`);
  const rateText = (r) => (r === null || r === undefined ? '—' : `${successPercent(r)}%`);
  const multText = (m) => `×${m}`;

  // The JSON a stored plan's fingerprint hashes: normalizeState(s) without the stored plan, the two dismissal lists, the guidance goals
  // and the start-age switch (feedback B1: the ages carry its whole effect, and the new key would make every saved plan stale).
  // The benefit cut's two keys (feedback B2) count only while the cut is on, appended after the rest: with no cut the JSON is
  // the one saved plans were made for, and a plan applied without a cut reads stale once one is set (the cliff plan reads it).
  // A fixed-term loan's revolving keys (feedback B3) are left out too (withoutInertListKeys), so a saved plan with a loan stays fresh.
  // The Social Security basis and collecting keys (SS claiming optimizer PR 1) count only away from their defaults ('atClaim',
  // false), each appended after the rest, so no saved plan goes stale when they ship (spec 9's rule for every new key). The widowed
  // keys (PR 2) count only for a widowed single person (the engine reads them only then), each away from its default. The
  // federal rate change's three keys (feedback C2) count only while its percent is not 0, appended after the rest.
  // Withdrawal timing counts only away from 'end' (the convention every plan before the setting was made for). Its default became
  // 'mid' (2026-11-28), so the default is in the hash: a deliberate break from spec 9's rule, because the numbers moved. A plan
  // applied before the flip reads "computed for different inputs" (the guard still compares it), and fresh again at 'end'.
  function fingerprintJson(s) {
    const { storedPlan, dismissedEstimates, dismissedUnusualAssumptions, guidanceGoals, ssLateStartEnabled, ssBenefitCutPct, ssBenefitCutStartYear, ssBenefitBasisA, ssBenefitBasisB, ssCollectingA, ssCollectingB, ssWidowed, ssSurvivorMonthlyFra, ssSurvivorQuoteMonthly, ssSurvivorQuoteAge, ssSurvivorStartAge, ssSurvivorCollecting, ssSurvivorCoupleStartAge, fedRateChangePct, fedRateChangeYear, fedRateChangeGains, bondStart, buyPriceBasis, bondTradPct, bridgeBondYears, withdrawalTiming, incomeChanges, otherAssets, ...rest } = withoutInertListKeys(normalizeState(s));
    const out = ssBenefitCutPct > 0 ? { ...rest, ssBenefitCutPct, ssBenefitCutStartYear } : rest;
    if (ssBenefitBasisA !== 'atClaim') out.ssBenefitBasisA = ssBenefitBasisA;
    if (ssBenefitBasisB !== 'atClaim') out.ssBenefitBasisB = ssBenefitBasisB;
    if (ssCollectingA) out.ssCollectingA = true;
    if (ssCollectingB) out.ssCollectingB = true;
    if (rest.singlePerson && ssWidowed) {
      out.ssWidowed = true;
      if (ssSurvivorMonthlyFra !== 0) out.ssSurvivorMonthlyFra = ssSurvivorMonthlyFra;
      if (ssSurvivorQuoteMonthly !== 0) out.ssSurvivorQuoteMonthly = ssSurvivorQuoteMonthly;
      if (ssSurvivorQuoteAge !== 60) out.ssSurvivorQuoteAge = ssSurvivorQuoteAge;
      if (ssSurvivorStartAge !== null) out.ssSurvivorStartAge = ssSurvivorStartAge;
      if (ssSurvivorCollecting) out.ssSurvivorCollecting = true;
    }
    // SS couple-survivor view PR B: the couple's survivor start counts only for a couple with survivor modeling, away from null.
    if (!rest.singlePerson && rest.survivorEnabled && ssSurvivorCoupleStartAge !== null) out.ssSurvivorCoupleStartAge = ssSurvivorCoupleStartAge;
    // Feedback C2: the federal rate change counts only while its percent is not 0 (the year and the gains box do nothing then).
    if (fedRateChangePct !== 0) {
      out.fedRateChangePct = fedRateChangePct;
      out.fedRateChangeYear = fedRateChangeYear;
      out.fedRateChangeGains = fedRateChangeGains;
    }
    // Bond reserve split PR 1: the start counts only away from its default ('build'), appended last, so no saved plan goes stale.
    if (bondStart !== 'build') out.bondStart = bondStart;
    // PR 2: the traditional share counts only away from its default (100), appended after bondStart.
    if (bondTradPct !== 100) out.bondTradPct = bondTradPct;
    // PR 3: the bridge size counts only away from its default (0), appended after bondTradPct.
    if (bridgeBondYears !== 0) out.bridgeBondYears = bridgeBondYears;
    // Withdrawal timing: counts only away from 'end' (the pre-setting convention; the default is 'mid'), appended last.
    if (withdrawalTiming !== 'end') out.withdrawalTiming = withdrawalTiming;
    // Home growth PR 2: the price basis counts only away from its default ('market') and only for rent then buy (the engine reads it
    // only then), appended last, so no saved plan goes stale.
    if (buyPriceBasis !== 'market' && rest.tenure === 'rentThenBuy') out.buyPriceBasis = buyPriceBasis;
    // PR 5: the income changes count only when the list holds a row (the empty default keeps every saved plan fresh), appended last.
    if (incomeChanges !== undefined && incomeChanges.length > 0) out.incomeChanges = incomeChanges;
    // PR 7: the other assets count only when the list holds a row, appended after the income changes.
    if (otherAssets !== undefined && otherAssets.length > 0) out.otherAssets = otherAssets;
    return JSON.stringify(out);
  }
  // What a stored plan was made for (spec 4.4): the fnv1a32 hash of fingerprintJson, as a string.
  export function storedPlanFingerprint(s) {
    return String(fnv1a32(fingerprintJson(s)));
  }
  // The status render's fingerprint of the live state, memoized on the JSON it stringifies (compared before hashing); the raw-JSON
  // memo is exact while normalizeState reads nothing but the state (no year or clock).
  function liveFingerprint(raw = JSON.stringify(state)) {
    if (raw === liveMemo.raw) return liveMemo.hash;
    const json = fingerprintJson(state);
    if (json !== fingerprintMemo.json) {
      fingerprintMemo.json = json;
      fingerprintMemo.hash = String(fnv1a32(json));
    }
    liveMemo.raw = raw;
    liveMemo.hash = fingerprintMemo.hash;
    return liveMemo.hash;
  }

  // The historical and Monte Carlo success rates of one plan on Optimize's working copy (no stored plan).
  function successRates(copy, plan) {
    const ctx = storeRunContext(copy, { plan, planMode: 'apply' });
    return { hist: runHistoricalCyclesWith(ctx).successRate, mc: monteCarloSummaryWith(ctx, mcPathCount).successRate };
  }
  // What a search was made for: the tax year and the fingerprint Apply would store for the live inputs ('<year>|<hash>').
  // Memoized on the state's JSON and the year (always a valid key: a write with no render is already a miss); `fresh` skips the memo (Apply's check, which passes it anyway).
  // `raw`: the state's JSON when the caller already has it (one status render stringifies once for both memos).
  function searchKey(fresh = false, raw = JSON.stringify(state)) {
    if (!fresh && raw === keyMemo.raw && currentYear === keyMemo.year) return keyMemo.key;
    const key = currentYear + '|' + storedPlanFingerprint(state);
    keyMemo.raw = raw;
    keyMemo.year = currentYear;
    keyMemo.key = key;
    return key;
  }
  // The line shown (and Apply refused) when the inputs or the tax year changed since the search drawn in the card.
  const SEARCH_STALE = 'Your inputs changed since this search; search again.';
  // The card's search: optimizePlan on the store's inputs, then the rates with the found plan and with the automatic plan.
  // `searchedFor`: searchKey() for these inputs, so Apply (and the status render) can tell the inputs or the tax year changed
  // since the search.
  // `levers` (the test hook's only; the card passes none): optimizePlan's levers, undefined = its default PLAN_LEVERS.
  export function searchPlan(objective, levers) {
    const t0 = performance.now();
    const result = optimizePlan(storeRunContext(state), { objective, levers });
    const copy = { ...state, storedPlan: null };
    const rates = result.plan
      ? { with: successRates(copy, result.plan), without: successRates(copy, result.base.plan) }
      : null;
    lastPlanSearch = { ...result, rates, searchedFor: searchKey(), storedObjective: state.storedPlan ? state.storedPlan.objective : null };
    lastPlanSearchMs = performance.now() - t0;
    return lastPlanSearch;
  }
  // What runs today (current when the guard uses it, else the automatic plan) and whether the found plan is offered (ruling 8):
  // a search win, or a win of the applied plan while the guard does not use it (`reapply`: the same plan re-stored under the
  // searched objective, measured against the automatic plan, which runs today), when it gains more than $1 or lasts longer or
  // first draws on home equity later.
  function offerOf(r) {
    const reapply = !!r.plan && r.winner === 'current' && !!r.current && !r.current.inUse;
    if (!r.plan || (r.winner !== 'search' && !reapply)) return { offer: false, ref: null, longer: false, laterHome: false, reapply: false };
    const ref = r.current && r.current.inUse ? r.current : r.base,
      longer = late(r.measure.depletedAge) > late(ref.depletedAge),
      laterHome = late(r.measure.homeDrawAge) > late(ref.homeDrawAge);
    return { offer: applyGateOpen(r.gain) || longer || laterHome, ref, longer, laterHome, reapply };
  }

  // Draws a search result into the card.
  function renderPlanSearch(r) {
    const resultEl = document.getElementById('planOptimizerResult'),
      summaryEl = document.getElementById('planOptimizerSummary'),
      planEl = document.getElementById('planOptimizerPlanText'),
      multEl = document.getElementById('planOptimizerMult'),
      ratesEl = document.getElementById('planOptimizerRates'),
      applyBtn = document.getElementById('planOptimizerApplyBtn'),
      applyNote = document.getElementById('planOptimizerApplyNote');
    resultEl.hidden = false;
    applyNote.textContent = '';
    if (!r.plan) {
      summaryEl.textContent = 'The cliff plan is off, so there is no plan to search.';
      for (const el of [planEl, multEl]) el.textContent = '';
      ratesEl.innerHTML = '';
      applyBtn.hidden = true;
      return;
    }
    const { offer, ref, longer, laterHome, reapply } = offerOf(r);
    const inUse = r.current && r.current.inUse;
    const parts = [];
    if (offer) {
      if (applyGateOpen(r.gain))
        parts.push(r.objective === 'lifetimeCost'
          ? `costs an estimated <b>${money(r.gain)}</b> less lifetime tax + healthcare (today's dollars)`
          : `leaves an estimated <b>${money(r.gain)}</b> more after-tax end value (today's dollars)`);
      if (longer) parts.push(`lasts longer (to ${lastsTo(r.measure.depletedAge)} instead of ${lastsTo(ref.depletedAge)})`);
      if (laterHome) parts.push(`first draws on home equity later (${r.measure.homeDrawAge === null ? 'never' : `at ${r.measure.homeDrawAge}`} instead of at ${ref.homeDrawAge})`);
    }
    if (!offer) {
      summaryEl.textContent = inUse && r.winner === 'base' && r.storedObjective === 'lifetimeCost'
        ? 'The automatic plan does at least as well on after-tax end value as your applied plan, which was applied for lowest lifetime tax + healthcare (no longer offered). Clear the applied plan to use the automatic plan.'
        : inUse
        ? 'Your applied plan is already the best this search found.'
        : 'The automatic plan is already the best this search found.';
    } else if (reapply) {
      summaryEl.innerHTML = `Your applied plan is not in use now (the automatic plan is). On this objective it ${parts.join(', and ')}, compared with the automatic plan; re-applying it under this objective would put it in use.`;
    } else {
      const against = inUse ? 'your applied plan' : 'the automatic plan';
      summaryEl.innerHTML = `Found a plan that ${parts.join(', and ')}, compared with ${against}.`;
    }
    // The stored plan's own summary when it wins (a report shaped for it: no candidates or brackets, its bracket honoured and
    // whether conversions apply, so no clause of the automatic plan's planning shows); else the winner's planning report.
    const summaryReport = r.winner === 'current'
      ? { stored: { used: true, bracketHonoured: r.current.bracketHonoured, converts: r.current.converts } }
      : r.report;
    planEl.textContent = cliffPlanSummary(r.plan, summaryReport).replace(/^(Cliff|Applied) plan: /, 'The plan found: ');
    const m = r.mult || [1, 1, 1];
    multEl.textContent = `How strongly the plan weighs future tax when choosing the years to stay under or fill a line: before 65 ${multText(m[0])}, 65 to RMDs ${multText(m[1])}, RMD years ${multText(m[2])}.`;
    ratesEl.innerHTML = [
      ['Historical (1928–2025 starts)', r.rates.with.hist, r.rates.without.hist],
      [`Monte Carlo (${mcPathCount.toLocaleString()} paths)`, r.rates.with.mc, r.rates.without.mc],
    ].map(([label, a, b]) => `<tr><td>${label}</td><td>${rateText(a)}</td><td>${rateText(b)}</td></tr>`).join('');
    applyBtn.hidden = !offer;
  }

  // Apply (spec 4.6): one undo snapshot; the found plan stored as a JSON
  // copy (never the engine's object: a plan's intents can be shared), its fingerprint taken over the live state.
  // A result whose inputs changed since its search is not applied (the card asks for a new search): the plan would otherwise
  // be stored as made for inputs it was not made for.
  export function applyStoredPlan(result = lastPlanSearch) {
    if (!result || !result.plan) return false;
    if (result.searchedFor !== searchKey(true)) {
      document.getElementById('planOptimizerApplyBtn').hidden = true;
      document.getElementById('planOptimizerApplyNote').textContent = SEARCH_STALE;
      return false;
    }
    const plan = JSON.parse(JSON.stringify(result.plan));
    const summary = {
      gain: result.gain,
      success: { hist: [result.rates.with.hist, result.rates.without.hist], mc: [result.rates.with.mc, result.rates.without.mc] },
    };
    const candidate = { v: 1, plan, objective: result.objective, mult: (result.mult || [1, 1, 1]).slice(), madeFor: '', taxYear: currentYear, summary };
    if (!isValidStoredPlan(candidate)) return false;
    candidate.madeFor = storedPlanFingerprint(state);
    applyEdit('Applied plan', (s) => {
      s.storedPlan = candidate;
    }, { toast: true });
    document.getElementById('planOptimizerApplyBtn').hidden = true;
    document.getElementById('planOptimizerApplyNote').textContent = 'Applied.';
    render();
    saveInputs();
    return true;
  }
  // Clear (spec 4.4): one undo snapshot, no stored plan.
  export function clearStoredPlan() {
    applyEdit('Cleared applied plan', (s) => {
      s.storedPlan = null;
    }, { toast: true });
    render();
    saveInputs();
  }

  // The drawn search result against the live inputs: when they (or the tax year) changed since the search, Apply hides and the
  // card says to search again; when they are back to the searched ones, Apply shows again as the search drew it. Only while a
  // result is drawn and Apply is offered or was refused for staleness (never after "Applied.").
  function renderSearchStaleness(raw) {
    const r = lastPlanSearch;
    if (!r || !r.plan || document.getElementById('planOptimizerResult').hidden) return;
    const applyBtn = document.getElementById('planOptimizerApplyBtn'),
      applyNote = document.getElementById('planOptimizerApplyNote');
    const refused = applyNote.textContent === SEARCH_STALE;
    if (applyBtn.hidden && !refused) return;
    if (r.searchedFor !== searchKey(false, raw)) {
      applyBtn.hidden = true;
      applyNote.textContent = SEARCH_STALE;
    } else if (refused) {
      applyBtn.hidden = !offerOf(r).offer;
      applyNote.textContent = '';
    }
  }

  // The status line of the stored plan (spec 4.4), drawn by every render (the light one too): the guard's verdict on the
  // current inputs (cliffPlanStore.report.stored, for the state the plan was made for) and whether it is stale (the inputs'
  // fingerprint or the tax year differ from what it was made for).
  export function renderPlanOptimizerStatus() {
    const raw = JSON.stringify(state);
    renderSearchStaleness(raw);
    const box = document.getElementById('planOptimizerStatus'),
      textEl = document.getElementById('planOptimizerStatusText');
    const sp = state.storedPlan;
    if (!sp) {
      box.hidden = true;
      textEl.textContent = '';
      return;
    }
    box.hidden = false;
    if (!state.cliffGuardEnabled) {
      textEl.textContent = 'The cliff plan is off, so the applied plan is not used.';
      return;
    }
    const report = cliffPlanStore.forState === state ? cliffPlanStore.report : null,
      stored = report && report.stored;
    // Unreachable from the UI (every render plans the state before the status draws); kept for a hook that renders the status alone.
    if (!stored) {
      textEl.textContent = 'Your applied plan is saved; its comparison with the automatic plan is not computed yet.';
      return;
    }
    // A market scenario is on and the plan was made for the same inputs without it: the guard's verdict stands, and the line says the plan
    // was made for the normal market (the live fingerprint differs by the scenario alone, so the stale wording would mislead).
    if (scenarioSnapshot && sp.taxYear === currentYear && storedPlanFingerprint({ ...state, marketScenario: undefined }) === sp.madeFor) {
      textEl.textContent = stored.used
        ? "Applied plan (made for the normal market) in use: it beats the scenario's own plan."
        : "The scenario's own plan is in use; your applied plan was made for the normal market.";
      return;
    }
    const stale = liveFingerprint(raw) !== sp.madeFor || sp.taxYear !== currentYear;
    if (stored.used) {
      // The lifetime-cost goal left the card (V234); a plan applied under it keeps its guard, and its line says it is no longer offered.
      const legacy = 'Applied for lowest lifetime tax + healthcare (no longer offered); Clear to use the automatic plan.';
      let text = sp.objective === 'lifetimeCost'
        ? (!stale
          ? legacy
          : stored.reason === 'tie'
            ? legacy + ' It was computed for different inputs; it still does at least as well as the automatic plan on these inputs.'
            : legacy + ' It was computed for different inputs; it still beats the automatic plan on these inputs.')
        : !stale
        ? 'Applied plan in use.'
        : stored.reason === 'tie'
          ? 'Applied plan in use. It was computed for different inputs; it still does at least as well as the automatic plan on these inputs. Re-run Optimize to refine it.'
          : 'Applied plan in use. It was computed for different inputs; it still beats the automatic plan on these inputs. Re-run Optimize to refine it.';
      if (stored.bracketHonoured === false && stored.converts)
        text += ` Your conversion bracket changed since this plan was applied; it now converts at your ${state.rothConvBracket}%.`;
      textEl.textContent = text;
      return;
    }
    const reason = stored.reason === 'depletes' ? ' (it runs out earlier)' : stored.reason === 'home' ? ' (it draws on home equity earlier)' : stored.reason === 'score' ? ' (it scores lower)' : '';
    textEl.textContent = stale
      ? `Your applied plan was computed for different inputs and no longer beats the automatic plan, which is in use. Re-run Optimize.${reason}`
      : `Your applied plan does not beat the automatic plan on these inputs, which is in use. Re-run Optimize.${reason}`;
  }

  // What the card shows (tests): the status line, the result's lines, whether Apply shows, the rates as drawn, the last search's
  // winner and its wall time.
  export function planOptimizerCardState() {
    const text = (id) => document.getElementById(id).textContent;
    return {
      statusHidden: document.getElementById('planOptimizerStatus').hidden,
      status: text('planOptimizerStatusText'),
      resultHidden: document.getElementById('planOptimizerResult').hidden,
      summary: text('planOptimizerSummary'),
      planText: text('planOptimizerPlanText'),
      mult: text('planOptimizerMult'),
      rates: [...document.querySelectorAll('#planOptimizerRates tr')].map((tr) => [...tr.children].map((td) => td.textContent)),
      applyShown: !document.getElementById('planOptimizerApplyBtn').hidden,
      applyNote: text('planOptimizerApplyNote'),
      winner: lastPlanSearch ? lastPlanSearch.winner : null,
      ms: lastPlanSearchMs,
    };
  }

  export function wirePlanOptimizer() {
    // Deliberately not run by render(): a search is several seconds of plannings, so it runs only on a click, after one
    // frame so the "Searching…" label paints before the synchronous search blocks the main thread.
    document.getElementById('planOptimizerSearchBtn').addEventListener('click', (e) => {
      const btn = e.target;
      const originalLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Searching…';
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            renderPlanSearch(searchPlan(DEFAULT_OBJECTIVE_ID));
          } finally {
            btn.disabled = false;
            btn.textContent = originalLabel;
          }
        }, 0);
      });
    });
    document.getElementById('planOptimizerApplyBtn').addEventListener('click', () => {
      applyStoredPlan();
    });
    document.getElementById('planOptimizerClearBtn').addEventListener('click', () => {
      clearStoredPlan();
    });
  }
  // The test hook's search: the card's search, drawn into the card as a click draws it.
  export function searchPlanAndRender(objective, levers) {
    const r = searchPlan(objective, levers);
    renderPlanSearch(r);
    return r;
  }
