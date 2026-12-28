// The plan optimizer card (Batch 5 step 4a, spec 4.4-4.6; the history goals, Part 3; Search deeper): Search (optimizePlan, or a sliced history or deeper search), the rates, Apply / Clear of state.storedPlan and its status

import { planReady } from '../../../shared/ui/plans/plan-ready.js';
import { successPercent } from '../../../shared/core/format/history-text.js';
import { money } from '../../../shared/core/format/numbers.js';
import { monteCarloSeed, monteCarloSummaryWith, runHistoricalCyclesWith } from '../../../shared/core/projection/simulate.js';
import { simulateWith } from '../../../shared/core/projection/runs.js';
import { fnv1a32 } from '../../../shared/core/format/hash.js';
import { mcPathCount } from '../../../shared/core/chart-prefs.js';
import { state } from '../../../shared/core/store.js';
import { applyEdit } from '../../../shared/core/edits.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { scenarioSnapshot } from '../../../shared/ui/plans/market-scenario-snapshot.js';
import { movePreview } from '../../../shared/ui/plans/move-preview-snapshot.js';
import { syncContributionControls } from '../../../shared/ui/inputs/sync-contribution-controls.js';
import { guidanceHeld } from '../../../shared/ui/results/guidance.js';
import { cliffPlanStore } from '../../core/cliff-plan-store.js';
import { cliffPlanSummary, storeRunContext } from '../../core/cliff-plan/planning.js';
import { contextWithPlan } from '../../core/projection/store-context.js';
import { HISTORY_OBJECTIVE_IDS, isValidStoredPlan } from '../../core/cliff-plan/plan-shape.js';
import { historyPlanFingerprint, planFingerprintJson } from '../../core/cliff-plan/plan-fingerprint.js';
import { optimizePlan } from '../../core/optimizer/plan-search.js';
import { deepSearchSteps, fullStartsOf } from '../../core/optimizer/deep-search.js';
import { HISTORY_BUDGET, historySearchSteps } from '../../core/optimizer/history-search.js';
import { HISTORY_RANKINGS, historyDecidingKey, keysOf } from '../../../shared/core/analysis/history-rank.js';
import { applyGateOpen, DEFAULT_OBJECTIVE_ID } from '../../core/optimizer/objectives.js';
import { currentYear } from '../../core/tax-year.js';
import { normalizeState } from '../inputs/normalize-state.js';
import { syncControls } from '../inputs/sync-controls.js';
import { guardrailNoteText } from './guardrail-note.js';
import { render } from './render.js';

  // The last search the card shows (Apply stores its plan), the time it took (search and the four rates, ms) and the
  // fingerprint memo of the status render: the JSON it hashed and the hash.
  let lastPlanSearch = null;
  let lastPlanSearchMs = null;
  const fingerprintMemo = { json: null, hash: null };
  // The raw-state memos of liveFingerprint and searchKey: both are a function of the state's JSON (and the tax year, for the key).
  const liveMemo = { raw: null, hash: null };
  const keyMemo = { raw: null, year: null, key: null };
  // The raw-JSON memos of historyKey (the live state's JSON and the year) and of the scenario snapshot's history fingerprint (the
  // snapshot's JSON), as liveMemo and keyMemo: an in-place edit changes the JSON, so neither goes stale.
  const historyKeyMemo = { raw: null, year: null, key: null };
  const snapshotMemo = { raw: null, hash: null };
  // The running sliced search or null: { gen, keyOf, key, state, copy, it, line, finish, planNext, parked, result, t0 } and its kind's own
  // fields (a history search's: ranking, budget). `gen` tells a live timer from a stale one; `keyOf(raw)` is what the search is made for (`key`
  // at its start), `line(step)` the progress text and `finish(job)` draws the result. Assigned only in this module.
  let job = null;
  let jobGen = 0;
  // What the card's own history Search passes besides the ranking (tests only: __test_setHistorySearchOpts). Assigned only here.
  let historySearchOpts = {};
  // A slice of the history job runs for about this long (ms); a planning always ends its slice.
  const SLICE_MS = 30;

  // The history goals' labels in the status line and the end-value summary.
  const HISTORY_LABEL = { histSurvive: 'survive the most market histories', histWorst: 'best worst case' };
  // A history result's line for an early status ('scenario' is the markup's #planOptimizerGoalNote, I6).
  const HISTORY_STATUS_TEXT = {
    off: 'The cliff plan is off, so there is no plan to search.',
    scenario: 'Turn off the market scenario to rank plans on market history.',
    noHistory: 'No market history is long enough for this plan.',
  };
  // The line under the Search deeper box, or why it is disabled.
  const DEEPER_NOTE = 'Takes longer. Improves the plan a few years at a time, and checks the change against market history.';
  const DEEPER_SCENARIO = 'Turn off the market scenario to search deeper: it checks the change against market history.';
  const DEEPER_NO_HISTORY = 'No market history is long enough for this plan, so a deeper search could not be checked.';
  const LOCK_SCENARIO = 'Revert the market scenario to apply a plan.';
  const LOCK_PREVIEW = 'Keep or revert the change you are previewing to apply a plan.';
  // D25: a history Apply needs the inputs in their saved form.
  const NOT_SAVED_FORM = 'Some of your inputs hold values the planner rounds when it saves them; reload the page, then search again.';
  const isHistoryResult = (r) => !!r && HISTORY_RANKINGS.includes(r.objective);

  const late = (x) => (x === null || x === undefined ? Infinity : x);
  const lastsTo = (age) => (age === null || age === undefined ? 'the end of the plan' : `age ${age}`);
  const rateText = (r) => (r === null || r === undefined ? '—' : `${successPercent(r)}%`);
  const multText = (m) => `×${m}`;

  function fingerprintJson(s) {
    return planFingerprintJson(normalizeState(s));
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
  // What a history job and result are made for (D23): the tax year, historyPlanFingerprint of the live state (not normalized,
  // so an edit normalization would erase still counts, and Apply's madeFor is the fingerprint of the searched inputs) and the stored
  // plan's JSON (the fingerprint leaves it out, and an edit is in place: without it a Clear, or an undo or redo of the applied plan
  // alone, would neither drop a job nor make a drawn result stale; madeFor stays the bare fingerprint, D2). Memoized on the state's
  // JSON and the year, as searchKey is; `raw`: the state's JSON when the caller already has it.
  function historyKey(raw = JSON.stringify(state)) {
    if (raw === historyKeyMemo.raw && currentYear === historyKeyMemo.year) return historyKeyMemo.key;
    const key = currentYear + '|' + historyPlanFingerprint(state) + '|' + JSON.stringify(state.storedPlan ?? null);
    historyKeyMemo.raw = raw;
    historyKeyMemo.year = currentYear;
    historyKeyMemo.key = key;
    return key;
  }
  // historyPlanFingerprint of the market scenario's snapshot (D14's line), memoized on the snapshot's JSON.
  function snapshotFingerprint() {
    const raw = JSON.stringify(scenarioSnapshot);
    if (raw !== snapshotMemo.raw) {
      snapshotMemo.raw = raw;
      snapshotMemo.hash = historyPlanFingerprint(scenarioSnapshot);
    }
    return snapshotMemo.hash;
  }
  // What a deeper search is made for: both keys, since its history check reads inputs the end value's fingerprint leaves out.
  const deepKey = (raw = JSON.stringify(state)) => historyKey(raw) + '|' + searchKey(false, raw);
  // The key of the live inputs a result is compared with: historyKey() for a history result (D23), deepKey() for a deeper one, else searchKey().
  const keyNow = (r, raw) => (isHistoryResult(r) ? historyKey(raw) : r.deep ? deepKey(raw) : searchKey(false, raw));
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
  // A history result is offered when its winner is not what runs today and Apply would change something: a setting, a plan to
  // store, or (the automatic plan winning over an applied plan) clearing the applied plan.
  function offerOf(r) {
    if (isHistoryResult(r)) {
      const offer = r.status === 'ok' && r.winner !== 'current' && (r.changed.length > 0 || r.plan !== null || (r.winner === 'auto' && !!state.storedPlan));
      return { offer, ref: null, longer: false, laterHome: false, reapply: false };
    }
    const reapply = !!r.plan && r.winner === 'current' && !!r.current && !r.current.inUse;
    if (!r.plan || (r.winner !== 'search' && !reapply)) return { offer: false, ref: null, longer: false, laterHome: false, reapply: false };
    const ref = r.current && r.current.inUse ? r.current : r.base,
      longer = late(r.measure.depletedAge) > late(ref.depletedAge),
      laterHome = late(r.measure.homeDrawAge) > late(ref.homeDrawAge);
    return { offer: applyGateOpen(r.gain) || longer || laterHome, ref, longer, laterHome, reapply };
  }

  // What the deeper search did, after the result's own summary ('stopped' is the card's: Stop pressed after Optimize had finished).
  const DEEP_TEXT = {
    better: 'The deeper search improved it a few years at a time. At least as many market histories last as with the plan it started from, and the middle and worst-10% results are about as good or better.',
    history: "A deeper search found a plan worth more on your assumptions, but it did worse in market history, so it isn't offered.",
    none: 'The deeper search found nothing better.',
    stopped: 'Search stopped; this is the plan found before the deeper search.',
  };
  // A polished plan in words: its report would be the automatic plan's, whose search clauses are untrue of it, so only the plan is
  // described, with the bracket when it isn't the user's; with conversions off, neither its targets nor its bracket (a plan can keep both).
  function polishedSummary(plan, sim) {
    const converts = state.rothConvEnabled;
    return cliffPlanSummary(converts ? plan : { ...plan, conv: null }, null, sim).replace('no steering helps this plan.', 'no steering.') + (converts && plan.bracket !== plan.bracketFrom ? ` Conversion bracket: ${plan.bracket}%, not your ${plan.bracketFrom}%.` : '');
  }

  // The guardrails note under a found plan; hidden with guardrails off or without a plan.
  function renderGuardrailNote(inputs, plan, sim) {
    const el = document.getElementById('planOptimizerGuardrailNote');
    el.textContent = guardrailNoteText(inputs, plan, sim);
    el.hidden = el.textContent === '';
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
    applyBtn.textContent = 'Apply this plan →';
    multEl.hidden = false;
    document.getElementById('planOptimizerRatesWrap').hidden = false;
    document.getElementById('planOptimizerHistoryWrap').hidden = true;
    if (!r.plan) {
      summaryEl.textContent = 'The cliff plan is off, so there is no plan to search.';
      for (const el of [planEl, multEl]) el.textContent = '';
      renderGuardrailNote(state, null, null);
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
      summaryEl.textContent = inUse && r.winner === 'base' && HISTORY_OBJECTIVE_IDS.includes(r.storedObjective)
        ? `Your applied plan was chosen for ${HISTORY_LABEL[r.storedObjective]}; on after-tax end value the automatic plan does better. Clear the applied plan to use it.`
        : inUse && r.winner === 'base' && r.storedObjective === 'lifetimeCost'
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
    if (r.deep) summaryEl.append(' ' + DEEP_TEXT[r.deep.outcome]);
    const polished = !!r.deep && r.deep.outcome === 'better';
    // The found plan's own projection, for the years it does not carry out and the guardrails note.
    const sim = simulateWith(contextWithPlan(state, r.plan));
    // The stored plan's own summary when it wins (a report shaped for it: no candidates or brackets, its bracket honoured and
    // whether conversions apply, so no clause of the automatic plan's planning shows); else the winner's planning report.
    const summaryReport = r.winner === 'current'
      ? { stored: { used: true, bracketHonoured: r.current.bracketHonoured, converts: r.current.converts } }
      : r.report;
    planEl.textContent = (polished ? polishedSummary(r.plan, sim) : cliffPlanSummary(r.plan, summaryReport, sim)).replace(/^(Cliff|Applied) plan: /, 'The plan found: ');
    renderGuardrailNote(state, r.plan, sim);
    const m = r.mult || [1, 1, 1];
    multEl.textContent = `How strongly the plan weighs future tax when choosing the years to stay under or fill a line: before 65 ${multText(m[0])}, 65 to RMDs ${multText(m[1])}, RMD years ${multText(m[2])}.`;
    multEl.hidden = polished; // the weights chose the plan the polish started from, not this one
    ratesEl.innerHTML = [
      ['Historical (1928–2025 starts)', r.rates.with.hist, r.rates.without.hist],
      [`Monte Carlo (${mcPathCount.toLocaleString()} paths)`, r.rates.with.mc, r.rates.without.mc],
    ].map(([label, a, b]) => `<tr><td>${label}</td><td>${rateText(a)}</td><td>${rateText(b)}</td></tr>`).join('');
    applyBtn.hidden = !offer;
  }

  // The settings a history result changes, in the spec's form ("Retirement bonds 5 → 7 years; bridge bonds 0 → 4 years;
  // conversions turned off."); conversions left on say "conversions kept on" when they were searched. '' when nothing changed.
  const years = (n) => `${n} year${n === 1 ? '' : 's'}`;
  function settingsSentence(r) {
    const parts = r.changed.map((f) => {
      const a = r.from[f],
        b = r.settings[f];
      if (f === 'bondYears') return `retirement bonds ${a} → ${years(b)}`;
      if (f === 'bondGlideYears') return `bonds moved to stocks over ${a} → ${years(b)}`;
      if (f === 'bondTradPct') return `bond split ${a}% → ${b}% traditional`;
      if (f === 'bridgeBondYears') return `bridge bonds ${a} → ${years(b)}`;
      return b ? 'conversions turned on' : 'conversions turned off';
    });
    if (parts.length === 0) return '';
    if (r.searched.includes('rothConvEnabled') && !r.changed.includes('rothConvEnabled')) parts.push('conversions kept on');
    const text = parts.join('; ');
    return text[0].toUpperCase() + text.slice(1) + '.';
  }
  // A reserve shape in words (Step 6 PR 2, O5): "4 years moved to stocks over 5", "4 years kept for life", "no reserve"; a held plan's
  // (the glide alone is searched) "your 4 years ..."; `short` drops the repeated "moved to stocks" ("3 years over 5").
  function shapeText(s, held, short) {
    if (held) return `your ${years(s.bondYears)} ${s.bondGlideYears > 0 ? `moved to stocks over ${s.bondGlideYears}` : 'kept for life'}`;
    if (s.bondYears === 0) return 'no reserve';
    return `${years(s.bondYears)} ${s.bondGlideYears > 0 ? (short ? '' : 'moved to stocks ') + `over ${s.bondGlideYears}` : 'kept for life'}`;
  }
  // The "next shape" sentence: how far the first shape outside the near list fell behind the reference on the key that decides
  // between them, in plain counts ('' when no key decides, which a near phase never produces).
  function nextText(r, held) {
    const ref = r.nearRef.stats,
      x = r.next.stats,
      d = historyDecidingKey(r.ranking, ref, x, true);
    if (d === null || !d.win) return '';
    const pct = (a, b) => (a > 0 ? Math.max(1, Math.round((100 * (a - b)) / a)) : 0);
    let what;
    if (d.key === 'survived') what = `ran out in ${ref.survived - x.survived} more of the ${ref.n} histories`;
    else if (d.key === 'failedYears') {
      const f = x.failedYears - ref.failedYears;
      what = `fell short in ${f} more year${f === 1 ? '' : 's'} across the histories`;
    } else {
      const label = d.key === 'worst10' ? 'worst 10%' : 'median end value',
        p = pct(ref[d.key], x[d.key]);
      what = p > 0 ? `had a ${label} about ${p}% lower` : `had a lower ${label}`;
    }
    return `The next shape, ${shapeText(r.next, held)}, ${what}${r.nearRef.kind === 'auto' ? ' (each shape checked with the automatic plan at these settings).' : '.'}`;
  }
  // The reserve-shape lines of a history result (Step 6 PR 2): the shapes that held up about as well on the goal, whether yours is
  // one, the next shape's distance, a winner with no reserve, and the Apply note. A range of shapes, never one "optimal" figure.
  function shapeLines(r) {
    const lines = [],
      held = r.searched.includes('bondGlideYears') && !r.searched.includes('bondYears'),
      goal = HISTORY_LABEL[r.ranking];
    if (r.near.length > 0) {
      // "moved to stocks" is dropped only after a shape in this sentence has said it
      let said = false;
      const names = r.near.map((x) => {
        const t = shapeText(x, held, said);
        if (!held && x.bondYears > 0 && x.bondGlideYears > 0) said = true;
        return t;
      });
      if (r.near.length > 1) lines.push(`These reserve shapes held up about as well in market history on the goal '${goal}': ${names.join('; ')}.`);
      else lines.push(`This reserve shape held up best in market history on the goal '${goal}': ${names[0]}.`);
      if (r.near.some((x) => x.isYours)) lines.push(r.near.length > 1 ? 'Your current reserve is one of them.' : 'It is your current reserve.');
      if (r.next !== null && r.nearRef !== null) {
        const t = nextText(r, held);
        if (t) lines.push(t);
      }
    }
    if (r.settings.bondYears === 0 && r.from.bondYears > 0) lines.push('The starting reserve is a general shape; on this goal your plan did as well without one.');
    if (r.near.length > 1 && offerOf(r).offer && (r.changed.includes('bondYears') || r.changed.includes('bondGlideYears'))) {
      // a held plan searches the glide alone: its note says what Apply does to the reserve, not "sets your N years moved ... over G"
      const what = held ? (r.settings.bondGlideYears > 0 ? `moves your reserve to stocks over ${years(r.settings.bondGlideYears)}` : 'keeps your reserve for life') : `sets ${shapeText(r.settings, held)}`;
      lines.push(`Apply ${what}; the other shapes held up about as well on this goal, so you can set one yourself under Retirement bonds.`);
    }
    return lines;
  }
  // The summary of a history result: the settings it changes (or what wins at the current settings), then the notes. Candidate 0
  // winning as the automatic plan (`isNow`, no applied plan in use): with no applied plan, what runs already ranks best; with one the
  // guard does not use (stale or beaten), Apply clears it.
  function historySummary(r) {
    const lines = [];
    const settings = settingsSentence(r);
    if (settings) lines.push(settings);
    else if (r.winner === 'current' || (r.isNow && !r.hadStored)) lines.push('Your plan already ranks best on this goal.');
    else if (r.isNow) lines.push('Your applied plan is not in use on these inputs; the automatic plan ranks best. Apply clears it.');
    else if (r.winner === 'trial') lines.push('A different plan at your current settings ranks better on this goal.');
    else lines.push('The automatic plan at your current settings ranks better on this goal than your applied plan.');
    if (r.allSurvived) lines.push('Every market history lasts with these plans.');
    const under = (st) => st.survived < 0.9 * st.n;
    if (r.ranking === 'histWorst' && (under(r.stats.winner) || under(r.stats.now))) lines.push('Fewer than 9 in 10 market histories last; ranked by how many do, then by the years they fall short.');
    const wf = r.stats.winner,
      nf = r.stats.now;
    if (wf.failedYears > nf.failedYears) {
      if (wf.survived === nf.survived) {
        // The key that decided, from the search's own rules (settings changed: the material rule; else the fine one).
        const d = historyDecidingKey(r.ranking, wf, nf, r.changed.length > 0),
          keys = keysOf(r.ranking),
          margin = d !== null && keys.indexOf('failedYears') < keys.indexOf(d.key) ? ', within the margin the search allows' : '',
          wins = d !== null && d.win ? (d.key === 'worst10' ? '; it wins on the worst 10%' : d.key === 'median' ? '; it wins on the median end value' : '') : '';
        lines.push(`This plan falls short in a few more history-years than your plan now${wins ? margin + wins : ''}.`);
      }
      else if (wf.survived > nf.survived) lines.push('More histories last with this plan, though the ones that run out fall short for more years in all than with your plan now.');
    }
    if (r.budgetHit) lines.push(`The search stopped at its limit of ${r.budget} plans; this is the best it found.`);
    lines.push(...shapeLines(r));
    return lines.join(' ');
  }
  // Draws a history search result into the card: the summary, the plan in words, the history table and Apply.
  function renderHistorySearch(r) {
    const resultEl = document.getElementById('planOptimizerResult'),
      summaryEl = document.getElementById('planOptimizerSummary'),
      planEl = document.getElementById('planOptimizerPlanText'),
      multEl = document.getElementById('planOptimizerMult'),
      histWrap = document.getElementById('planOptimizerHistoryWrap'),
      applyBtn = document.getElementById('planOptimizerApplyBtn'),
      applyNote = document.getElementById('planOptimizerApplyNote');
    resultEl.hidden = false;
    applyNote.textContent = '';
    // An automatic winner at the current settings over an applied plan: Apply only clears that plan.
    applyBtn.textContent = r.winner === 'auto' && r.changed.length === 0 && r.plan === null ? 'Clear the applied plan →' : 'Apply these settings and this plan →';
    document.getElementById('planOptimizerRatesWrap').hidden = true;
    document.getElementById('planOptimizerRates').innerHTML = '';
    multEl.hidden = false;
    if (r.status !== 'ok') {
      summaryEl.textContent = HISTORY_STATUS_TEXT[r.status];
      for (const el of [planEl, multEl]) el.textContent = '';
      renderGuardrailNote(state, null, null);
      histWrap.hidden = true;
      document.getElementById('planOptimizerHistoryRows').innerHTML = '';
      applyBtn.hidden = true;
      return;
    }
    summaryEl.textContent = historySummary(r);
    // No plan was found when what runs today wins: the applied plan, or the automatic plan with no applied plan.
    const same = r.winner === 'current' || (r.isNow && !r.hadStored);
    const inputs = { ...state, ...r.settings },
      sim = same || !r.runPlan ? null : simulateWith(contextWithPlan(inputs, r.runPlan));
    renderGuardrailNote(inputs, sim ? r.runPlan : null, sim);
    planEl.textContent = same ? '' : cliffPlanSummary(r.runPlan, r.report, sim).replace(/^(Cliff|Applied) plan: /, 'The plan found: ');
    const m = r.mult || [1, 1, 1];
    multEl.textContent = same ? '' : `How strongly the plan weighs future tax when choosing the years to stay under or fill a line: before 65 ${multText(m[0])}, 65 to RMDs ${multText(m[1])}, RMD years ${multText(m[2])}.`;
    const w = r.stats.winner,
      n = r.stats.now;
    histWrap.hidden = false;
    document.getElementById('planOptimizerHistoryRows').innerHTML = [
      ['Histories that last', `${w.survived} of ${w.n}`, `${n.survived} of ${n.n}`],
      ['Years short, all histories', w.failedYears.toLocaleString('en-US'), n.failedYears.toLocaleString('en-US')],
      ['Worst 10% at the end', money(w.worst10), money(n.worst10)],
      ['Median at the end', money(w.median), money(n.median)],
      ['Projection at the end', money(r.projection.winner), money(r.projection.now)],
      ['Monte Carlo success', rateText(r.rates.with.mc), rateText(r.rates.without.mc)],
    ].map(([label, a, b]) => `<tr><td>${label}</td><td>${a}</td><td>${b}</td></tr>`).join('');
    applyBtn.hidden = !offerOf(r).offer;
  }

  // Apply (spec 4.6): one undo snapshot; the found plan stored as a JSON
  // copy (never the engine's object: a plan's intents can be shared), its fingerprint taken over the live state.
  // A result whose inputs changed since its search is not applied (the card asks for a new search): the plan would otherwise
  // be stored as made for inputs it was not made for.
  export function applyStoredPlan(result = lastPlanSearch) {
    if (isHistoryResult(result)) return applyHistoryResult(result);
    if (!result || !result.plan) return false;
    if (result.searchedFor !== (result.deep ? deepKey() : searchKey(true))) {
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
  // Apply of a history result: the changed settings and the plan in one undo snapshot (spec "Apply and the stored plan"). Refused
  // when the inputs or the tax year changed since the search (D23), under a market scenario, during a move preview, or when the
  // inputs are not in their saved form (D25). A trial winner's plan is stored as a history plan whose madeFor is the fingerprint
  // of the state after the settings are set (D2); an automatic winner clears the applied plan, so the plan keeps adapting.
  function applyHistoryResult(result) {
    const applyBtn = document.getElementById('planOptimizerApplyBtn'),
      applyNote = document.getElementById('planOptimizerApplyNote');
    const refuse = (text) => {
      applyBtn.hidden = true;
      applyNote.textContent = text;
      return false;
    };
    if (result.status !== 'ok' || result.winner === 'current') return false;
    if (result.searchedFor !== historyKey()) return refuse(SEARCH_STALE);
    if (scenarioSnapshot) return refuse(LOCK_SCENARIO);
    if (movePreview) return refuse(LOCK_PREVIEW);
    if (historyPlanFingerprint(state) !== historyPlanFingerprint(normalizeState(state))) return refuse(NOT_SAVED_FORM);
    let candidate = null;
    if (result.plan) {
      const summary = {
        gain: result.gain,
        success: { hist: [result.rates.with.hist, result.rates.without.hist], mc: [result.rates.with.mc, result.rates.without.mc] },
      };
      const plan = JSON.parse(JSON.stringify(result.plan));
      candidate = { v: 1, plan, objective: result.objective, mult: result.mult === null ? null : result.mult.slice(), madeFor: '', taxYear: currentYear, summary };
      if (!isValidStoredPlan(candidate)) return false;
    }
    const changed = result.changed.slice(),
      settings = { ...result.settings };
    applyEdit('Applied plan', (s) => {
      for (const f of changed) s[f] = settings[f];
      if (candidate) {
        // Last, after the settings (D2): the fingerprint of the inputs the plan is applied to.
        candidate.madeFor = historyPlanFingerprint(s);
        s.storedPlan = candidate;
      } else s.storedPlan = null;
    }, { toast: true });
    applyBtn.hidden = true;
    applyNote.textContent = 'Applied.';
    // rothConvEnabled's own change listener syncs the contribution controls (its `sync: 'contrib'`); the bond sizes are number boxes.
    syncControls();
    syncContributionControls();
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
    if (!r || document.getElementById('planOptimizerResult').hidden) return;
    const hist = isHistoryResult(r);
    if (hist ? r.status !== 'ok' : !r.plan) return;
    const applyBtn = document.getElementById('planOptimizerApplyBtn'),
      applyNote = document.getElementById('planOptimizerApplyNote');
    const refused = applyNote.textContent === SEARCH_STALE;
    if (applyBtn.hidden && !refused) return;
    if (r.searchedFor !== keyNow(r, raw)) {
      applyBtn.hidden = true;
      applyNote.textContent = SEARCH_STALE;
    } else if (refused) {
      applyBtn.hidden = !offerOf(r).offer;
      applyNote.textContent = '';
    }
  }

  // The status line of a stored history plan: D14's line under a market scenario when the plan was made for the inputs the
  // scenario replaced (D24: the snapshot is the raw clone Revert puts back); else used, stale (the engine dropped it: D1, D16) or
  // the guard's reason.
  function historyStatusLine(sp, stored) {
    if (scenarioSnapshot && sp.taxYear === currentYear && snapshotFingerprint() === sp.madeFor)
      return 'Your applied plan was checked against market history for the normal market; it is not used while a market scenario is on.';
    if (stored.used) return `Applied for: ${HISTORY_LABEL[sp.objective]}. Checked against market history on these inputs.`;
    if (stored.reason === 'stale') return "Your inputs, or the planner's rules, changed since this plan was checked against market history; search again. The automatic plan is in use.";
    const reason = stored.reason === 'depletes' ? ' (it runs out earlier)' : stored.reason === 'home' ? ' (it draws on home equity earlier)' : '';
    return `Your applied plan does not beat the automatic plan on these inputs${reason}. The automatic plan is in use; search again.`;
  }

  // The status line of the stored plan (spec 4.4), drawn by every render (the light one too): the guard's verdict on the
  // current inputs (cliffPlanStore.report.stored, for the state the plan was made for) and whether it is stale (the inputs'
  // fingerprint or the tax year differ from what it was made for).
  export function renderPlanOptimizerStatus() {
    const raw = JSON.stringify(state);
    dropStaleJob(raw);
    renderGoalControls();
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
    if (HISTORY_OBJECTIVE_IDS.includes(sp.objective)) {
      textEl.textContent = historyStatusLine(sp, stored);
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
    const otherInputs = liveFingerprint(raw) !== sp.madeFor,
      stale = otherInputs || sp.taxYear !== currentYear,
      // Only the calendar year moved (each 1 January): the inputs are the same, the first year and its tax figures are not.
      madeFor = otherInputs ? 'different inputs' : `a plan starting in ${sp.taxYear}`;
    if (stored.used) {
      // The lifetime-cost goal left the card (V234); a plan applied under it keeps its guard, and its line says it is no longer offered.
      const legacy = 'Applied for lowest lifetime tax + healthcare (no longer offered); Clear to use the automatic plan.';
      let text = sp.objective === 'lifetimeCost'
        ? (!stale
          ? legacy
          : stored.reason === 'tie'
            ? legacy + ` It was computed for ${madeFor}; it still does at least as well as the automatic plan on these inputs.`
            : legacy + ` It was computed for ${madeFor}; it still beats the automatic plan on these inputs.`)
        : !stale
        ? 'Applied plan in use.'
        : stored.reason === 'tie'
          ? `Applied plan in use. It was computed for ${madeFor}; it still does at least as well as the automatic plan on these inputs. Re-run Optimize to refine it.`
          : `Applied plan in use. It was computed for ${madeFor}; it still beats the automatic plan on these inputs. Re-run Optimize to refine it.`;
      if (stored.bracketHonoured === false && stored.converts)
        text += ` Your conversion bracket changed since this plan was applied; it now converts at your ${state.rothConvBracket}%.`;
      textEl.textContent = text;
      return;
    }
    const reason = stored.reason === 'depletes' ? ' (it runs out earlier)' : stored.reason === 'home' ? ' (it draws on home equity earlier)' : stored.reason === 'score' ? ' (it scores lower)' : stored.reason === 'spending' ? ' (it spends less over your lifetime than having no cliff plan)' : '';
    textEl.textContent = stale
      ? `Your applied plan was computed for ${madeFor} and no longer beats the automatic plan, which is in use. Re-run Optimize.${reason}`
      : `Your applied plan does not beat the automatic plan on these inputs, which is in use. Re-run Optimize.${reason}`;
  }

  // The goal radios, the Search deeper box and the Search button against the job and the market scenario: everything is disabled while a job
  // runs; under a scenario the history goals are disabled (a checked one falls back to the end value) and the note shows (I6). The box shows
  // for the end value only; it is unchecked and disabled, with the reason, when its history check could not run.
  function renderGoalControls() {
    const scenario = !!scenarioSnapshot,
      busy = job !== null;
    const ev = document.getElementById('planGoalEndValue');
    ev.disabled = busy;
    for (const id of ['planGoalHistSurvive', 'planGoalHistWorst']) {
      const el = document.getElementById(id);
      el.disabled = busy || scenario;
      if (scenario && el.checked) ev.checked = true;
    }
    document.getElementById('planOptimizerGoalNote').hidden = !scenario;
    const deeper = document.getElementById('planSearchDeeper'),
      reason = scenario ? DEEPER_SCENARIO : fullStartsOf(state) < 1 ? DEEPER_NO_HISTORY : '';
    document.getElementById('planSearchDeeperWrap').hidden = checkedGoal() !== DEFAULT_OBJECTIVE_ID;
    deeper.disabled = busy || reason !== '';
    if (reason) deeper.checked = false;
    document.getElementById('planSearchDeeperNote').textContent = reason || DEEPER_NOTE;
  }
  function checkedGoal() {
    const el = document.querySelector('#planOptimizerCard input[name="planGoal"]:checked');
    return el ? el.value : DEFAULT_OBJECTIVE_ID;
  }
  const cardShown = () => {
    const card = document.getElementById('planOptimizerCard');
    return card.open && !card.hidden;
  };
  // The progress line: `text` shown ('' hides it), with Stop while the search part runs.
  function paintProgress(text, stop) {
    const el = document.getElementById('planOptimizerProgress');
    el.textContent = text;
    el.hidden = text === '';
    document.getElementById('planOptimizerStopBtn').hidden = !stop;
  }
  // Ends the job (a result, Stop, or an edit), the progress line showing `text` ('' hides it), and frees the controls.
  function endJob(text) {
    job = null;
    jobGen++;
    paintProgress(text, false);
    document.getElementById('planOptimizerSearchBtn').disabled = false;
    renderGoalControls();
  }
  // A changed state object or key drops the job and clears the progress line (every render, and each slice). `raw`: as historyKey's.
  function dropStaleJob(raw) {
    if (job !== null && (!planReady() || state !== job.state || job.keyOf(raw) !== job.key)) endJob('');
  }

  // Starts a sliced search for the live inputs (D21: on a JSON copy taken now, so an in-place write between slices is never read; the
  // key check drops the job when the live inputs change). `it(copy)` makes its generator; `rest`: the job's other fields.
  // Under the test hold the job starts no timer and waits for __test_flushHistorySearch.
  function startJob({ keyOf, it, text, ...rest }) {
    if (job !== null) endJob('');
    if (!planReady()) return;
    const copy = JSON.parse(JSON.stringify(state));
    jobGen++;
    job = {
      ...rest,
      gen: jobGen,
      keyOf,
      key: keyOf(),
      state,
      copy,
      it: it(copy),
      planNext: false,
      parked: false,
      result: null,
      t0: performance.now(),
    };
    document.getElementById('planOptimizerResult').hidden = true;
    document.getElementById('planOptimizerSearchBtn').disabled = true;
    renderGoalControls();
    paintProgress(text, true);
    arm(job.gen);
  }
  // A history search on `ranking`. `opts`: historySearchSteps' budget, reRank, fields and bonds.
  function startHistorySearch(ranking, opts = {}) {
    startJob({
      keyOf: historyKey,
      it: (copy) => historySearchSteps(storeRunContext(copy), { ranking, ...opts }),
      text: 'Checking plans…',
      line: (x) => `Checking ${x.done} of about ${x.estimate} plans…`,
      finish: finishHistorySearch,
      ranking,
      budget: opts.budget === undefined ? HISTORY_BUDGET : opts.budget,
    });
  }
  // The deeper search (spec 2026-12-23-deep-search-design.md): Optimize, the polish of its plan and the history check, in slices. Optimize's
  // result is kept when it comes, so Stop can offer it.
  function startDeepSearch() {
    startJob({
      keyOf: deepKey,
      it: (copy) => deepSearchSteps(storeRunContext(copy)),
      text: 'Finding the plan to improve…',
      line: (x) => (x.phase === 'history' ? 'Checking market history…' : x.phase === 'polish' ? `Improving the plan: ${x.tried.toLocaleString('en-US')} tried` : job.optimized ? 'Improving the plan…' : 'Finding the plan to improve…'),
      finish: finishDeepSearch,
      optimized: null,
    });
  }
  // The finished (or stopped) deeper search: the success rates of its plan and of the automatic plan, then the result stored and drawn.
  function finishDeepSearch(j) {
    const r = j.result,
      copy = { ...j.copy, storedPlan: null },
      rates = r.plan ? { with: successRates(copy, r.plan), without: successRates(copy, r.base.plan) } : null;
    lastPlanSearch = { ...r, rates, searchedFor: j.key, storedObjective: j.copy.storedPlan ? j.copy.storedPlan.objective : null };
    lastPlanSearchMs = performance.now() - j.t0;
    endJob('');
    renderPlanSearch(lastPlanSearch);
  }
  // The next slice; the finishing one after a short wait, so its line is painted first.
  function arm(g) {
    if (!guidanceHeld()) setTimeout(() => step(g), job !== null && job.result !== null ? 30 : 0);
  }
  // One slice (the claiming card's driver): steps until SLICE_MS (no limit when `sync`); after a 'plan-next' the slice ends unless
  // it has run nothing yet, so a planning runs alone. A changed state or key drops the job; a closed or hidden card parks it (the
  // card's toggle re-arms it). When the search returns, Stop hides, the line says "Finishing…" and the Monte Carlo rates run in a
  // slice of their own (they cannot be stopped).
  function step(g, sync = false) {
    if (!job || job.gen !== g) return;
    dropStaleJob();
    if (!job) return;
    if (!sync && !cardShown()) {
      job.parked = true;
      return;
    }
    if (job.result !== null) {
      job.finish(job);
      return;
    }
    const t0 = performance.now();
    let ran = 0,
      last = null;
    for (;;) {
      if (job.planNext && ran > 0 && !sync) break;
      const planning = job.planNext;
      job.planNext = false;
      const r = job.it.next();
      if (r.done) {
        job.result = r.value;
        paintProgress('Finishing…', false);
        if (sync) job.finish(job);
        else arm(g);
        return;
      }
      if (r.value.kind === 'plan-next') {
        job.planNext = true;
        continue;
      }
      if (r.value.kind === 'optimized') job.optimized = r.value.result; // a deeper search's
      ran++;
      last = r.value;
      if (!sync && (planning || performance.now() - t0 >= SLICE_MS)) break;
    }
    if (last !== null) paintProgress(job.line(last), true);
    arm(g);
  }
  // The finished search: the Monte Carlo rates of the winner and of what runs now, both on candidate 0's seed, then the result
  // stored (lastPlanSearch, made for the job's key) and drawn.
  function finishHistorySearch(j) {
    const r = j.result;
    let rates = null;
    if (r.status === 'ok') {
      const base = { ...j.copy, storedPlan: null },
        seed = monteCarloSeed(currentYear, mcPathCount, j.copy);
      const mc = (inputs, plan) => monteCarloSummaryWith(storeRunContext(inputs, { plan, planMode: 'apply' }), mcPathCount, seed).successRate;
      const w = r.stats.winner,
        n = r.stats.now;
      rates = {
        with: { hist: w.survived / w.n, mc: mc({ ...base, ...r.settings }, r.runPlan) },
        without: { hist: n.survived / n.n, mc: mc(base, r.nowPlan) },
      };
    }
    const from = { bondYears: j.copy.bondYears, bondGlideYears: j.copy.bondGlideYears, bondTradPct: j.copy.bondTradPct, bridgeBondYears: j.copy.bridgeBondYears, rothConvEnabled: j.copy.rothConvEnabled };
    lastPlanSearch = { ...r, objective: j.ranking, searchedFor: j.key, rates, from, budget: j.budget, storedObjective: j.copy.storedPlan ? j.copy.storedPlan.objective : null, hadStored: !!j.copy.storedPlan };
    lastPlanSearchMs = performance.now() - j.t0;
    endJob('');
    renderHistorySearch(lastPlanSearch);
  }
  // Runs a started job to its end at once, scheduling no timer (the test hooks).
  export function runHistorySearchToEnd() {
    while (job) step(job.gen, true);
  }
  // Runs one slice of a started job as its timer would (the test hook; under the hold the slice arms no timer).
  export function stepHistorySearch() {
    if (job) step(job.gen);
  }
  // The test hook's history search: started on `ranking` with `opts` and run to its end; the stored result (null when the job was
  // dropped).
  function historySearchNow(ranking, opts) {
    lastPlanSearch = null;
    startHistorySearch(ranking, opts);
    runHistorySearchToEnd();
    return lastPlanSearch;
  }
  // Tests only: what the card's own history Search passes besides the ranking ({ budget, reRank, fields, bonds }).
  export function setHistorySearchOpts(opts) {
    historySearchOpts = { ...opts };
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
      goal: checkedGoal(),
      goalsDisabled: ['planGoalEndValue', 'planGoalHistSurvive', 'planGoalHistWorst'].map((id) => document.getElementById(id).disabled),
      goalNote: document.getElementById('planOptimizerGoalNote').hidden ? '' : text('planOptimizerGoalNote'),
      progress: document.getElementById('planOptimizerProgress').hidden ? '' : text('planOptimizerProgress'),
      stopShown: !document.getElementById('planOptimizerStopBtn').hidden,
      multShown: !document.getElementById('planOptimizerMult').hidden,
      deeper: {
        shown: !document.getElementById('planSearchDeeperWrap').hidden,
        checked: document.getElementById('planSearchDeeper').checked,
        disabled: document.getElementById('planSearchDeeper').disabled,
        note: text('planSearchDeeperNote'),
      },
      deep: lastPlanSearch && lastPlanSearch.deep ? lastPlanSearch.deep.outcome : null,
      searchDisabled: document.getElementById('planOptimizerSearchBtn').disabled,
      pending: job !== null,
      ratesShown: !document.getElementById('planOptimizerRatesWrap').hidden,
      historyRows: document.getElementById('planOptimizerHistoryWrap').hidden
        ? []
        : [...document.querySelectorAll('#planOptimizerHistoryRows tr')].map((tr) => [...tr.children].map((td) => td.textContent)),
      applyLabel: text('planOptimizerApplyBtn'),
    };
  }

  // The drawn result of a search goes with the plan it was made for (the plan is no longer complete).
  function dropDrawnSearch() {
    lastPlanSearch = null;
    document.getElementById('planOptimizerResult').hidden = true;
    for (const el of document.querySelectorAll('#planOptimizerResult p, #planOptimizerResult tbody')) el.textContent = '';
    document.getElementById('planOptimizerStatusText').textContent = '';
  }
  export function wirePlanOptimizer() {
    document.addEventListener('plan-unfinished', () => {
      if (job !== null) endJob('');
      dropDrawnSearch();
    });
    // Deliberately not run by render(): a search is several seconds of plannings, so it runs only on a click, after one
    // frame so the "Searching…" label paints before the synchronous search blocks the main thread.
    // A history goal starts the sliced job instead (it shows its own progress and Stop).
    document.getElementById('planOptimizerSearchBtn').addEventListener('click', (e) => {
      const goal = checkedGoal();
      if (HISTORY_RANKINGS.includes(goal)) {
        if (!scenarioSnapshot) startHistorySearch(goal, historySearchOpts);
        return;
      }
      const deeper = document.getElementById('planSearchDeeper');
      if (deeper.checked && !deeper.disabled) {
        startDeepSearch();
        return;
      }
      paintProgress('', false);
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
    // Stop drops the job with no result (D8); a deeper search that has Optimize's plan offers that plan (its rates run next).
    document.getElementById('planOptimizerStopBtn').addEventListener('click', () => {
      if (job === null) return;
      if (job.optimized && job.optimized.plan) {
        job.result = { ...job.optimized, deep: { outcome: 'stopped' } };
        paintProgress('Finishing…', false);
        job.gen = ++jobGen; // the armed slice is stale: one finishing slice runs
        arm(job.gen);
      } else endJob('Search stopped.');
    });
    for (const el of document.querySelectorAll('#planOptimizerCard input[name="planGoal"]')) el.addEventListener('change', renderGoalControls);
    // A job parked while the card was closed goes on when it opens again.
    const card = document.getElementById('planOptimizerCard');
    card.addEventListener('toggle', () => {
      if (card.open && job !== null && job.parked) {
        job.parked = false;
        arm(job.gen);
      }
    });
  }
  // The test hook's search: the card's search, drawn into the card as a click draws it. A history ranking runs the sliced job to its
  // end at once (D13), `opts` its budget, reRank, fields and bonds (tests only); the result, or null when the job was dropped.
  export function searchPlanAndRender(objective, levers, opts = {}) {
    if (HISTORY_RANKINGS.includes(objective)) return historySearchNow(objective, opts);
    const r = searchPlan(objective, levers);
    renderPlanSearch(r);
    return r;
  }
