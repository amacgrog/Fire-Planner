// The lines under the Historical and Monte Carlo success rates: the rate had stocks returned 1, 2 or 3 points less a year

import { storeContext } from '#country/core/seam-storeContext';
import { mcPathCount } from '../../core/chart-prefs.js';
import { successPercent, successTone } from '../../core/format/history-text.js';
import { newRunContext } from '../../core/projection/run-context.js';
import { LOWER_RETURN_POINTS, lowerReturnSteps } from '../../core/projection/simulate.js';
import { guidanceHeld } from '../results/guidance.js';

  const SLICE_MS = 30;
  // load-time: creates an empty WeakMap; reads nothing
  // The finished rates by the result they belong to. runHistoricalCycles and monteCarloSummary return one shared object per plan, so
  // a changed plan is a new key.
  const done = new WeakMap();
  // The running job ({ kind, base, steps }) or null.
  let job = null;

  const boxOf = (kind) => document.getElementById(kind + 'LowerReturns');
  const rateText = (rate) => (rate === undefined ? '…' : `${successPercent(rate)}%`);

  // kind is 'hist' or 'mc'; base is that view's own result, already drawn above.
  export function renderLowerReturns(kind, base) {
    const box = boxOf(kind);
    box.hidden = base.successRate === null;
    if (box.hidden) return stopLowerReturns();
    paint(kind, base);
    if (done.has(base)) return stopLowerReturns();
    if (job !== null && job.base === base) return;
    // An edit writes the store's inputs in place, before any render: the job runs on a copy of its own.
    const ctx = storeContext(),
      own = newRunContext({ ...ctx, inputs: structuredClone(ctx.inputs) });
    job = { kind, base, steps: lowerReturnSteps(own, kind === 'mc' ? mcPathCount : null) };
    schedule(job);
  }
  export function stopLowerReturns() {
    job = null;
  }
  function paint(kind, base) {
    const rates = done.get(base) ?? [],
      cell = (label, rate) => `<li><b${rate === undefined ? '' : ` class="${successTone(rate)}"`}>${rateText(rate)}</b>${label}</li>`;
    boxOf(kind).innerHTML = `If stocks return less than they did:<ul>${cell('as in the past', base.successRate)}${LOWER_RETURN_POINTS.map((points, i) =>
      cell(`${points} ${points === 1 ? 'point' : 'points'} less a year`, rates[i])
    ).join('')}</ul>The same ${kind === 'mc' ? 'paths' : 'starting years'}, with that much taken off every year’s stock return. Bonds and inflation stay as they were. All four rates use past markets, not the return this plan assumes.`;
  }
  function schedule(j) {
    if (!guidanceHeld()) setTimeout(() => step(j), 0);
  }
  function step(j, all = false) {
    if (j !== job) return;
    // An input has changed since: the coming render starts the new plan's job.
    if (!all && boxOf(j.kind).closest('.stale')) return stopLowerReturns();
    const end = performance.now() + SLICE_MS;
    let r = j.steps.next();
    while (!r.done && (all || performance.now() < end)) r = j.steps.next();
    if (!r.done) return schedule(j);
    job = null;
    done.set(j.base, r.value);
    paint(j.kind, j.base);
  }
  // Runs a started job to its end at once (tests).
  export function flushLowerReturns() {
    if (job !== null) step(job, true);
  }
  export function wireLowerReturns() {
    document.addEventListener('plan-unfinished', () => {
      stopLowerReturns();
      for (const kind of ['hist', 'mc']) boxOf(kind).hidden = true;
    });
  }
