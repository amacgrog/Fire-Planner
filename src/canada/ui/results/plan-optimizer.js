// The Canada plan optimizer card: the sliced search, its result, Apply and Clear of state.drawPlan, and the status line

import { askPensionFirst } from './left-out-note.js';
import { planReady } from '../../../shared/ui/plans/plan-ready.js';
import { successPercent } from '../../../shared/core/format/history-text.js';
import { money } from '../../../shared/core/format/numbers.js';
import { monteCarloSummaryWith, runHistoricalCyclesWith } from '../../../shared/core/projection/simulate.js';
import { mcPathCount } from '../../../shared/core/chart-prefs.js';
import { state } from '../../../shared/core/store.js';
import { applyEdit } from '../../../shared/core/edits.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { scenarioSnapshot } from '../../../shared/ui/plans/market-scenario-snapshot.js';
import { movePreview } from '../../../shared/ui/plans/move-preview-snapshot.js';
import { guidanceHeld } from '../../../shared/ui/results/guidance.js';
import { variantContext } from '../../core/projection/store-context.js';
import { historySearchSteps, planBeats, planGain, searchPlanSteps } from '../../core/optimizer/plan-search.js';
import { drawPlanFingerprint, drawPlanIsFor, drawPlanPhases, isValidDrawPlan } from '../../core/withdrawals/draw-plan.js';
import { syncControls } from '../inputs/sync-controls.js';
import { render } from './render.js';

  const SLICE_MS = 30;
  const GOAL_LABEL = { endValue: 'the most after-tax estate', histSurvive: 'survive the most market histories', histWorst: 'best worst case' };
  const STALE = 'Your inputs changed since this search; search again.';
  const LOCKED = 'Keep or revert the change you are previewing to apply a plan.';
  // What a search is made for: the state without the setup record (which questions were answered changes no figure).
  function stateKey() {
    const { setupRecord, ...rest } = state;
    return JSON.stringify(rest);
  }
  // The running search, or null: { gen, raw (the state's JSON it is for), copy, it, goal, deep, parked }; `gen` tells a live timer from a
  // stale one. The last finished search: { r, goal, deep, raw, rates }. Assigned only in this module.
  let job = null;
  let jobGen = 0;
  let last = null;
  const el = (id) => document.getElementById(id);
  const years = (n) => `${n} year${n === 1 ? '' : 's'}`;
  const lastsTo = (age) => (age === null ? 'the end of the plan' : `age ${age}`);
  const contextFor = (inputs) => variantContext(inputs, inputs);

  // Whether Apply would do something worth doing: a plan or settings other than today's that gain more than $1, last longer or draw on the
  // home later; for a history goal, one the ranking put above today's; a deeper plan only when market history does not object.
  function offered({ r, goal }) {
    if (r.status !== 'ok') return false;
    if (goal !== 'endValue') return !r.isNow;
    if (r.deep && !r.deep.holds) return false;
    return planBeats(r.best, r.now);
  }
  function settingsText(r, from) {
    if (!r.changed || r.changed.length === 0) return '';
    const s = { ...from, ...r.settings };
    return `Bond reserve: ${s.bondYears === 0 ? 'none' : `${years(s.bondYears)} of expenses, ${s.bondGlideYears > 0 ? `moved to stocks over ${years(s.bondGlideYears)}` : 'kept for life'}`} (now ${years(from.bondYears)}). `;
  }
  function summaryText(x) {
    const { r, goal } = x;
    if (r.status === 'noHistory') return 'No market history is long enough for this plan.';
    const without = r.years === null && state.drawPlan;
    if (goal !== 'endValue') {
      if (r.isNow) return 'Your plan already ranks best on this goal.';
      return `${settingsText(r, x.from)}${without ? 'Your settings without the applied plan rank better on this goal.' : r.changed.length > 0 && JSON.stringify(r.years) === JSON.stringify(state.drawPlan ? state.drawPlan.years : null) ? 'Only the bond reserve changes.' : 'A different plan ranks better on this goal.'}`;
    }
    if (!offered(x))
      return r.deep && !r.deep.holds
        ? "The deeper search found a plan worth more on your assumptions, but it did worse in market history, so it isn't offered."
        : `Your ${state.drawPlan ? 'applied plan' : 'settings'} already do${state.drawPlan ? 'es' : ''} as well as any plan this search found.`;
    const parts = [];
    if (r.gain > 1) parts.push(`leaves about ${money(r.gain)} more after-tax estate (today's dollars)`);
    if (r.best.depletedAge !== r.now.depletedAge) parts.push(`lasts to ${lastsTo(r.best.depletedAge)} instead of ${lastsTo(r.now.depletedAge)}`);
    if (r.best.homeDrawAge !== r.now.homeDrawAge) parts.push(`first draws on home equity ${r.best.homeDrawAge === null ? 'never' : `at ${r.best.homeDrawAge}`} instead of at ${r.now.homeDrawAge}`);
    if (parts.length === 0) parts.push('keeps more of your spending');
    return `${without ? 'Your settings without the applied plan' : 'Found a plan that'} ${without ? 'do better: that' : ''} ${parts.join(', and ')}, compared with ${state.drawPlan ? 'your applied plan' : 'your settings'}.`.replace(/ {2,}/g, ' ');
  }
  function fillPhases(list, plan, settings) {
    list.textContent = '';
    if (!plan) return;
    for (const p of drawPlanPhases(plan, settings)) {
      const li = document.createElement('li');
      li.textContent = `${p.from === p.to ? `Age ${p.from}` : `Ages ${p.from} to ${p.to}`}: ${p.text}.`;
      list.append(li);
    }
  }
  function drawResult() {
    const x = last,
      { r } = x,
      ok = r.status === 'ok',
      offer = offered(x);
    el('planOptimizerResult').hidden = false;
    el('planOptimizerSummary').textContent = summaryText(x);
    fillPhases(el('planOptimizerPhases'), ok && offer ? r.years : null, { ...x.from, ...r.settings });
    const rate = (v) => (v === null || v === undefined ? '—' : `${successPercent(v)}%`),
      rows = [];
    if (ok && x.rates) {
      if (x.goal !== 'endValue') {
        const b = r.stats.best,
          n = r.stats.now;
        rows.push(['Market histories that last', `${b.survived} of ${b.n}`, `${n.survived} of ${n.n}`], ['Years short, all histories', b.failedYears, n.failedYears], ['Worst 10% at the end', money(b.worst10), money(n.worst10)], ['Median at the end', money(b.median), money(n.median)]);
      } else rows.push(['Historical success', rate(x.rates.with.hist), rate(x.rates.now.hist)]);
      rows.push(['Monte Carlo success', rate(x.rates.with.mc), rate(x.rates.now.mc)]);
    }
    el('planOptimizerRows').innerHTML = rows.map((c) => `<tr>${c.map((t) => `<td>${t}</td>`).join('')}</tr>`).join('');
    el('planOptimizerRowsWrap').hidden = rows.length === 0 || !offer;
    el('planOptimizerApplyBtn').hidden = !offer;
    el('planOptimizerApplyBtn').textContent = ok && r.years === null && (r.changed || []).length === 0 ? 'Clear the applied plan →' : 'Apply this plan →';
    el('planOptimizerApplyNote').textContent = '';
  }
  // The success rates with the found plan and as things are now, on the searched inputs.
  function ratesOf(copy, r) {
    const of = (inputs) => {
      const ctx = contextFor(inputs);
      return { hist: runHistoricalCyclesWith(ctx).successRate, mc: monteCarloSummaryWith(ctx, mcPathCount).successRate };
    };
    return { with: of({ ...copy, ...r.settings, drawPlan: r.years === null ? null : { years: r.years } }), now: of(copy) };
  }

  function paintProgress(text, stop) {
    const p = el('planOptimizerProgress');
    p.textContent = text;
    p.hidden = text === '';
    el('planOptimizerStopBtn').hidden = !stop;
  }
  const checkedGoal = () => (document.querySelector('#planOptimizerCard input[name="planGoal"]:checked') || { value: 'endValue' }).value;
  function renderGoalControls() {
    const busy = job !== null,
      scenario = !!scenarioSnapshot || !!state.marketScenario;
    for (const id of ['planGoalEndValue', 'planGoalHistSurvive', 'planGoalHistWorst', 'planSearchDeeper']) el(id).disabled = busy || scenario;
    el('planOptimizerSearchBtn').disabled = busy || scenario;
    el('planOptimizerGoalNote').hidden = !scenario;
    el('planSearchDeeperWrap').hidden = checkedGoal() !== 'endValue';
  }
  function endJob(text) {
    job = null;
    jobGen++;
    paintProgress(text, false);
    renderGoalControls();
  }
  export function startPlanSearch(goal = checkedGoal(), deep = el('planSearchDeeper').checked) {
    if (state.marketScenario || !planReady()) return;
    const raw = stateKey(),
      copy = JSON.parse(raw);
    jobGen++;
    job = { gen: jobGen, raw, copy, goal, deep: goal === 'endValue' && deep, parked: false, it: goal === 'endValue' ? searchPlanSteps(copy, contextFor, { deep }) : historySearchSteps(copy, contextFor, { ranking: goal }) };
    el('planOptimizerResult').hidden = true;
    renderGoalControls();
    paintProgress('Trying plans…', true);
    arm(job.gen);
  }
  // Under the test hold no timer starts: __test_flushPlanSearch runs the search to its end.
  function arm(g) {
    if (!guidanceHeld()) setTimeout(() => step(g), 0);
  }
  const cardShown = () => el('planOptimizerCard').open && !el('planOptimizerCard').hidden;
  function step(g, sync = false) {
    if (!job || job.gen !== g) return;
    if (!planReady() || stateKey() !== job.raw) return endJob('');
    if (!sync && !cardShown()) {
      job.parked = true;
      return;
    }
    const t0 = performance.now();
    let x;
    do x = job.it.next();
    while (!x.done && (sync || performance.now() - t0 < SLICE_MS));
    if (!x.done) {
      const v = x.value;
      paintProgress(v.phase === 'history' ? `Checking market history: ${v.tried.toLocaleString('en-US')} plans tried` : `${v.phase === 'simplify' ? 'Simplifying the plan' : 'Trying plans'}: ${v.tried.toLocaleString('en-US')} tried`, true);
      arm(g);
      return;
    }
    const { copy, goal, deep, raw } = job,
      r = x.value;
    last = { r, goal, deep, raw, from: copy, rates: null };
    if (offered(last)) last.rates = ratesOf(copy, r);
    endJob('');
    drawResult();
  }
  export function flushPlanSearch() {
    while (job) step(job.gen, true);
    return last;
  }

  export function applyPlanSearch() {
    if (!last || !offered(last)) return false;
    const refuse = (text) => {
      el('planOptimizerApplyBtn').hidden = true;
      el('planOptimizerApplyNote').textContent = text;
      return false;
    };
    if (stateKey() !== last.raw) return refuse(STALE);
    if (movePreview || scenarioSnapshot) return refuse(LOCKED);
    if (askPensionFirst(el('planOptimizerApplyNote'), applyPlanSearch)) return false;
    const { r, goal } = last,
      plan = r.years === null ? null : { v: 1, years: JSON.parse(JSON.stringify(r.years)), goal, madeFor: '' };
    if (plan !== null && !isValidDrawPlan(plan)) return false;
    applyEdit('Applied plan', (s) => {
      for (const k of r.changed || []) s[k] = r.settings[k];
      // Last, after the settings: the inputs the plan is applied to.
      if (plan !== null) plan.madeFor = drawPlanFingerprint(s, goal);
      s.drawPlan = plan;
    }, { toast: true });
    el('planOptimizerApplyBtn').hidden = true;
    syncControls();
    render();
    el('planOptimizerApplyNote').textContent = 'Applied.';
    saveInputs();
    return true;
  }
  export function clearDrawPlan() {
    applyEdit('Cleared applied plan', (s) => {
      s.drawPlan = null;
    }, { toast: true });
    render();
    saveInputs();
  }

  // Whether the settings alone now beat the applied plan, memoized on the state's JSON (two runs, only on a full render).
  const beatenMemo = { raw: null, text: '' };
  function beatenText(raw) {
    if (raw === beatenMemo.raw) return beatenMemo.text;
    const steps = searchPlanSteps(JSON.parse(raw), contextFor, { budget: 2 });
    let x = steps.next();
    while (!x.done) x = steps.next();
    const { base, now } = x.value;
    beatenMemo.raw = raw;
    beatenMemo.text = planBeats(base, now) ? ` Your settings without it now do better${base.value - now.value > 1 && base.depletedAge === now.depletedAge ? ` by about ${money(planGain(state, base, now))} of after-tax estate` : ''}: search again or clear it.` : ' It still does at least as well as your settings alone; search again to refine it.';
    return beatenMemo.text;
  }
  // The applied plan's status, drawn by every render; a light one (a field being typed in) leaves the comparison to the full one.
  export function renderPlanOptimizer(light) {
    const raw = stateKey(),
      plan = state.drawPlan;
    if (job !== null && raw !== job.raw) endJob('');
    renderGoalControls();
    const box = el('planOptimizerStatus');
    box.hidden = !plan;
    el('drawPlanNote').hidden = !plan;
    fillPhases(el('planOptimizerStatusPhases'), plan ? plan.years : null, state);
    if (!plan) el('planOptimizerStatusText').textContent = '';
    else {
      const stale = !drawPlanIsFor(plan, state);
      el('planOptimizerStatusText').textContent = `Applied plan in use. Goal: ${GOAL_LABEL[plan.goal]}.${stale ? ` Your inputs, or the planner's rules, changed since it was made.${light || plan.goal !== 'endValue' ? '' : beatenText(raw)}` : ''}`;
    }
    // A drawn result against the live inputs: Apply hides while they differ, and comes back with them.
    if (last && !el('planOptimizerResult').hidden && !(el('planOptimizerApplyNote').textContent === 'Applied.' && raw !== last.raw)) {
      const changed = raw !== last.raw;
      el('planOptimizerApplyBtn').hidden = changed || !offered(last);
      el('planOptimizerApplyNote').textContent = changed ? STALE : '';
    }
  }

  export function wirePlanOptimizer() {
    document.addEventListener('plan-unfinished', () => {
      if (job !== null) endJob('');
      last = null;
      el('planOptimizerResult').hidden = true;
      for (const node of document.querySelectorAll('#planOptimizerResult p, #planOptimizerResult tbody, #planOptimizerResult li')) node.textContent = '';
      el('planOptimizerStatusText').textContent = '';
    });
    el('planOptimizerSearchBtn').addEventListener('click', () => startPlanSearch());
    el('planOptimizerStopBtn').addEventListener('click', () => {
      if (job !== null) endJob('Search stopped.');
    });
    el('planOptimizerApplyBtn').addEventListener('click', () => applyPlanSearch());
    el('planOptimizerClearBtn').addEventListener('click', () => clearDrawPlan());
    for (const r of document.querySelectorAll('#planOptimizerCard input[name="planGoal"]')) r.addEventListener('change', renderGoalControls);
    el('planOptimizerCard').addEventListener('toggle', () => {
      if (cardShown() && job !== null && job.parked) {
        job.parked = false;
        arm(job.gen);
      }
    });
  }
