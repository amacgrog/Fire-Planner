// The spending a Comfortable plan can add and still read Comfortable: a figure from the verdict's own room, then the check as typed in

import { HIST } from '../projection/historical-data.js';
import { newRunContext } from '../projection/run-context.js';
import { simulateHistoricalWith } from '../projection/runs.js';
import { projectionYearsOf } from './history-rank.js';
import { projectionVerdictSteps, withRoom } from './projection-verdict.js';
import { VERDICT_RULES, displayRoom, spendingVariant, typedRoomSteps } from './spending-room.js';

  // The figure without a run: the largest shown amount that leaves the rest of the room at the Comfortable share of the higher spending and
  // the home unspent. `v` is a room-judged Comfortable verdict { room, shown, shareBase, roomWithoutHome }; its shown room counts when it is
  // under the measured one (withRoom). It knows nothing of history or of a plan chosen again for the higher spending: comfortableRoomSteps does.
  // A survivor's spending cut makes the higher spending add less than `d` a year, so the figure can then be a step or two low, never high.
  export function comfortableGuess({ room, shown, shareBase, roomWithoutHome }) {
    const most = shown < displayRoom(room) ? shown : room;
    let d = displayRoom(Math.max(0, Math.min(most, roomWithoutHome ?? most)));
    while (d > 0 && displayRoom(most - d) < VERDICT_RULES.minRoomShare * (shareBase + d)) d = displayRoom(d - 1);
    return d;
  }

  // Whether `comfortable` stops only where the room search stopped (atCap), so more would stay Comfortable too: it is told as "more than".
  export const comfortableOpen = (v, comfortable) => Boolean(v.atCap) && comfortable > 0 && comfortable === comfortableGuess({ ...v, roomWithoutHome: undefined });

  // Whether enough past starting years hold up for Comfortable, stopping as soon as that is settled; true for a plan longer than the record.
  function* historyHoldsSteps(ctx) {
    const n = HIST.length - projectionYearsOf(ctx.inputs);
    let held = 0;
    for (let i = 0; i < n; i++) {
      const path = newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: [], plan: ctx.plan, planMode: ctx.planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
      if (!simulateHistoricalWith(path, (y) => HIST[i + y]).depletedAge) held++;
      yield 'run';
      if (held / n >= VERDICT_RULES.minHistSuccess) return true;
      if ((held + n - 1 - i) / n < VERDICT_RULES.minHistSuccess) return false;
    }
    return true;
  }

  // The word a plan gets on its own: the projection's verdict, its room as typed in (US), and history (not inside a market scenario).
  function* readsComfortable(inputs, contextFor, ownContextFor) {
    const v = yield* projectionVerdictSteps(inputs, contextFor);
    if (v.word !== 'comfortable') return false;
    const ctx = contextFor(inputs);
    if (ctx.plan && !v.guardrails && !v.atCap && withRoom(v, yield* typedRoomSteps(v.shown, inputs, ownContextFor)).word !== 'comfortable') return false;
    return Boolean(inputs.marketScenario) || (yield* historyHoldsSteps(ctx));
  }

  // The most a year the plan can add, as shown, and still read Comfortable once typed in: comfortableGuess when that holds, else the
  // largest smaller amount that does (0 at worst). null when history already makes the plan itself Tight. `ownContextFor(inputs)` plans for
  // `inputs` and returns their context factory. Yields 'plan-next' before it plans and 'plan' after, as the moves do.
  export function* comfortableRoomSteps(v, base, contextFor, ownContextFor) {
    if (!base.marketScenario && !(yield* historyHoldsSteps(contextFor(base)))) return null;
    const amounts = [];
    for (let d = comfortableGuess(v); d > 0; d = displayRoom(d - 1)) amounts.unshift(d);
    const holds = function* (d) {
      const typed = spendingVariant(base, d);
      yield 'plan-next';
      const contextFor = ownContextFor(typed);
      yield 'plan';
      return yield* readsComfortable(typed, contextFor, ownContextFor);
    };
    let lo = -1,
      hi = amounts.length;
    // Down from the top by one, two, four ... (the guess is mostly right or one off), then halving between the last two tried.
    for (let k = hi - 1, back = 1; hi - lo > 1; ) {
      if (yield* holds(amounts[k])) lo = k;
      else hi = k;
      k = lo < 0 ? Math.max(0, hi - back) : Math.floor((lo + hi) / 2);
      back *= 2;
    }
    return lo < 0 ? 0 : amounts[lo];
  }
