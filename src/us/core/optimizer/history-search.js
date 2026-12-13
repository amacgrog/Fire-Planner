// The history search (optimizer plan quality, Part 3): the bond settings, the reserve's size and glide searched as one pair (off: HISTORY_BOND_SEARCH) and conversions on / off searched on market history, then Optimize's trials re-ranked

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { runSourceFor, pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { HIST } from '../../../shared/core/projection/historical-data.js';
import { computeCliffPlan, runProjection } from '../projection/run-projection.js';
import { PLAN_KEYS, isValidStoredPlan } from '../cliff-plan/plan-shape.js';
import { objectiveBreakdown } from './objectives.js';
import { optimizePlanSteps, keptMeasure } from './plan-search.js';
import { HISTORY_RANKINGS, projectionYearsOf, historyOutcomeSteps, statsOf, historyBetter, historyFloorOk, deterministicOk } from './history-rank.js';

// The safety stop on the history runs of the settings search (spec I8, D12): the re-rank of Optimize's trials always runs to its end.
export const HISTORY_BUDGET = 100;
// The material comparison's thresholds (spec I4, D10), as history-rank.js's historyBetter applies them (for the card's text).
export const MATERIAL_PCT = 0.03;
export const MATERIAL_MIN = 1000;
// The bond settings (bondYears, bondTradPct, bridgeBondYears) are not searched (bond reserve Step 0, spec
// docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md): under today's reserve rules (held for life, refilled in
// any up year) the search dropped the reserve in 93 of 99 households, an effect of those rules more than of market history.
// Step 6 of that roadmap turns this back on. Tests pass `bonds: true`. The glide to stocks (bondGlideYears, Step 2) is searched with
// the size as one pair (bondPairsFor): a reserve that glides is worth keeping only at some sizes, so one coordinate each would stop early.
export const HISTORY_BOND_SEARCH = false;
// load-time: a frozen object of literal lists; reads nothing.
// The values each numeric setting is tried at (spec Part 3, author's call), besides the inputs' own value.
export const SEARCH_VALUES = Object.freeze({ bondYears: [0, 2, 3, 5, 7, 8], bondGlideYears: [0, 5], bondTradPct: [0, 50, 100], bridgeBondYears: [0, 2, 4, 6] });

// load-time: a frozen literal list; reads nothing.
// The searched settings, in search order.
const SETTINGS = Object.freeze(['bondYears', 'bondGlideYears', 'bondTradPct', 'bridgeBondYears', 'rothConvEnabled']);
// The coordinate search's passes (a pass with no change ends them).
const MAX_PASSES = 3;
// The progress estimate's guess at the distinct trial plans the re-rank ranks, until Optimize's trials are known (measured
// 2026-12-10 on every 16th conversions-on grid household: 1 to 4, mean 1.7).
const RERANK_GUESS = 2;

const settingsOf = (ins) => ({ bondYears: ins.bondYears, bondGlideYears: ins.bondGlideYears, bondTradPct: ins.bondTradPct, bridgeBondYears: ins.bridgeBondYears, rothConvEnabled: ins.rothConvEnabled });
const ages = (m) => ({ depletedAge: m.depletedAge, homeDrawAge: m.homeDrawAge });
// A plan's identity for the re-rank's dedupe: every plan key but `mult` (so `conv` and `levers` count; Fable C1).
const planKey = (p) => JSON.stringify(PLAN_KEYS.filter((k) => k !== 'mult').map((k) => p[k]));

// The settings the search tries for these inputs, in search order (D19, D22): no bond setting unless `bonds` (default
// HISTORY_BOND_SEARCH, off); while the bonds are already held (bondStart 'held', bond reserve Step 4, H7) only the glide, alone
// (how to get rid of them: the size, the split and the bridge are facts), and only with a reserve;
// `bondGlideYears` with the size (tried as a pair with it); `bondTradPct` only with traditional money and Roth money (or conversions on, which make Roth money); `bridgeBondYears` only when
// a partner retires before 59 1/2; `rothConvEnabled` only when on.
export function searchedFields(inputs, bonds = HISTORY_BOND_SEARCH) {
  const couple = !inputs.singlePerson,
    both = (a, b) => a + (couple ? b : 0);
  const trad = both(inputs.trad401kA + inputs.tradIraA, inputs.trad401kB + inputs.tradIraB),
    roth = both(inputs.rothIraA + inputs.roth401kA, inputs.rothIraB + inputs.roth401kB);
  const out = [];
  if (bonds && inputs.bondStart !== 'held') {
    out.push('bondYears', 'bondGlideYears');
    if (trad > 0 && (roth > 0 || inputs.rothConvEnabled)) out.push('bondTradPct');
    if (inputs.retireAgeA < 59.5 || (couple && inputs.retireAgeB < 59.5)) out.push('bridgeBondYears');
  } else if (bonds && inputs.bondYears > 0) {
    // Step 4 (H7): a held plan's glide, as one coordinate (the pass loop runs it alone when the size is not searched).
    out.push('bondGlideYears');
  }
  if (inputs.rothConvEnabled) out.push('rothConvEnabled');
  return out;
}

// The values tried for a setting against the incumbent's value `at`: a numeric setting's list and the inputs' own value, ascending,
// without `at`; conversions, the other of on / off.
function valuesFor(field, inputs, at) {
  if (field === 'rothConvEnabled') return [!at];
  const vals = SEARCH_VALUES[field].includes(inputs[field]) ? SEARCH_VALUES[field].slice() : [...SEARCH_VALUES[field], inputs[field]];
  return vals.sort((a, b) => a - b).filter((v) => v !== at);
}

// The (size, glide) pairs tried against the incumbent's settings `at`: a 0-year reserve (keeping the inputs' own glide, so a win
// there changes only the size and Apply sets no glide the user never chose) and every size above 0 with every glide, from the lists and the inputs' own values, ascending by
// size then glide, without the incumbent's own pair.
export function bondPairsFor(inputs, at) {
  const list = (f) => (SEARCH_VALUES[f].includes(inputs[f]) ? SEARCH_VALUES[f].slice() : [...SEARCH_VALUES[f], inputs[f]]).sort((a, b) => a - b);
  const out = [{ bondYears: 0, bondGlideYears: inputs.bondGlideYears }];
  for (const s of list('bondYears')) if (s > 0) for (const g of list('bondGlideYears')) out.push({ bondYears: s, bondGlideYears: g });
  return out.filter((p) => !(p.bondYears === at.bondYears && p.bondGlideYears === at.bondGlideYears));
}

// historySearchSteps(ctx, { ranking, budget, reRank, fields }): the plan and settings that rank best on market history under
// `ranking` ('histSurvive' or 'histWorst') for ctx.inputs, sliced: it yields { kind: 'plan-next' } right before every planning
// and { kind: 'step', done, estimate } after every planning and every start-year run (D7). `done` is the count of candidates
// ranked on history so far; `estimate` the running estimate of the candidates the whole search ranks (same unit, so the card can
// say "Checking done of about estimate plans"): those ranked, the one being ranked, the values left in this pass (plus one more
// pass when this one has changed the incumbent and passes remain; the settings part capped by the budget), and the re-rank's
// trials (RERANK_GUESS until Optimize's trials are known, then the eligible distinct plans left). Memo hits make it an
// over-estimate; it is never below `done`, and the last step's estimate is the final `ranked` unless a re-rank ranks no trial (then
// it ends RERANK_GUESS above it).
// `fields` (tests only) replaces searchedFields(ctx.inputs), filtered to the fields that apply. `bonds` (tests only; default
// HISTORY_BOND_SEARCH, off) lets the bond settings be searched. Every context is built by
// newRunContext from ctx's fields (D6). The result is plain data (no runs); see the plan, Task 5, "The result". It also names the
// fields the search tried (`searched`, in search order; [] on an early status), which the card's summary reads, and whether the
// winner is candidate 0 (`isNow`; false on an early status).
export function* historySearchSteps(ctx, { ranking, budget = HISTORY_BUDGET, reRank = true, fields = null, bonds = HISTORY_BOND_SEARCH } = {}) {
  if (!HISTORY_RANKINGS.includes(ranking)) throw new Error('unknown history ranking: ' + ranking);
  const orig = ctx.inputs;
  const early = (status) => ({
    status, ranking, winner: null, isNow: false, settings: null, changed: [], plan: null, runPlan: null, nowPlan: null, mult: null, stats: null, projection: null, gain: 0,
    measure: null, report: null, allSurvived: false, c1Plan: null, ranked: 0, plannings: 0, budgetHit: false, searched: [],
  });
  if (orig.marketScenario) return early('scenario');
  if (!orig.cliffGuardEnabled) return early('off');
  if (HIST.length - 1 - projectionYearsOf(orig) < 0) return early('noHistory');

  const copy = { ...orig, storedPlan: null },
    cur = settingsOf(orig);
  const ctxOver = (ins, planMode, plan) => newRunContext({ inputs: ins, taxYear: ctx.taxYear, taxFactors: null, plan, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
  const applies = searchedFields(orig, bonds),
    searched = fields === null ? applies : fields.filter((f) => applies.includes(f));

  // The progress state (see the estimate above).
  let ranked = 0,
    plannings = 0,
    inFlight = 0,
    allSurvived = true,
    phase = 'settings',
    c1Pending = 0,
    perPass = 0,
    tried = 0,
    pass = 0,
    changed = false,
    trialsLeft = 0;
  const estimate = () => {
    let rest = c1Pending;
    if (phase === 'settings') {
      const more = perPass - tried + (changed && pass + 1 < MAX_PASSES ? perPass : 0);
      rest += Math.max(0, Math.min(more, budget - ranked - inFlight - c1Pending));
    }
    if (reRank) rest += phase === 'rerank' ? trialsLeft : RERANK_GUESS;
    return ranked + inFlight + rest;
  };
  const step = () => ({ kind: 'step', done: ranked, estimate: estimate() });
  // Re-yields an inner generator's steps with the search's progress ('plan-next' passes through) and returns its value.
  const relay = function* (gen) {
    for (let x = gen.next(); ; x = gen.next()) {
      if (x.done) return x.value;
      yield x.value.kind === 'step' ? step() : x.value;
    }
  };
  const planOf = function* (ins) {
    plannings++;
    yield { kind: 'plan-next' };
    const out = computeCliffPlan(ctxOver(ins, 'off', null), { noConvMemo: new Map() });
    yield step();
    return out;
  };
  // One history run of `plan` on `ins`: its stats.
  const rankOf = function* (ins, plan) {
    inFlight = 1;
    const h = yield* relay(historyOutcomeSteps(ctx, ins, plan));
    inFlight = 0;
    ranked++;
    const stats = statsOf(h.outcomes, h.survived, h.failedYears);
    if (stats.survived !== stats.n) allSurvived = false;
    return stats;
  };
  // A settings point: its copy planned (the defaults: the plan the dashboard computes after Apply) and ranked, once. The memo holds
  // plannings of copies only (storedPlan null), so a return to the current settings gets the automatic plan (review I1).
  const memo = new Map();
  const point = function* (settings) {
    const key = JSON.stringify(settings);
    const hit = memo.get(key);
    if (hit) return hit;
    const ins = { ...copy, ...settings },
      out = yield* planOf(ins),
      stats = yield* rankOf(ins, out.plan),
      e = { kind: 'auto', settings, inputs: ins, plan: out.plan, report: out.report, measure: ages(keptMeasure(false, out.report)), stats };
    memo.set(key, e);
    return e;
  };

  // Candidate 0: what runs today. The applied plan when the guard keeps it (ranked on the copy with that plan; the automatic plan
  // at the current settings is then candidate 1, compared fine), else the automatic plan at the current settings.
  const paired = searched.includes('bondYears') && searched.includes('bondGlideYears');
  perPass = searched.reduce((s, f) => s + (paired && f === 'bondYears' ? bondPairsFor(orig, cur).length : paired && f === 'bondGlideYears' ? 0 : valuesFor(f, orig, cur[f]).length), 0);
  let c0 = null,
    c1 = null;
  if (orig.storedPlan && isValidStoredPlan(orig.storedPlan)) {
    const out = yield* planOf(orig),
      st = out.report.stored;
    // A valid stored plan the guard does not use: this planning of `orig` is thrown away and candidate 0 is planned again below as
    // the copy's point. Its report carries `report.stored`, and the memo holds only plannings of copies (storedPlan null; review
    // I1), so a return to the current settings always gets the copy's automatic plan and its own report.
    if (st.used) {
      c1Pending = 1;
      const stats = yield* rankOf(copy, orig.storedPlan.plan);
      c0 = { kind: 'current', settings: cur, inputs: copy, plan: orig.storedPlan.plan, report: out.report, measure: ages(st), stats };
    }
  }
  if (c0 === null) c0 = yield* point(cur);
  let inc = c0;
  const eligible = (c, ownBase) => deterministicOk(c.measure, ownBase) && deterministicOk(c.measure, c0.measure) && historyFloorOk(ranking, c.stats, c0.stats);
  if (c0.kind === 'current') {
    c1 = yield* point(cur);
    c1Pending = 0;
    if (eligible(c1, c1.measure) && historyBetter(ranking, c1.stats, inc.stats, false)) inc = c1;
  }

  // The coordinate passes: each setting in order, each value against the incumbent's settings; a strict material win replaces.
  let budgetHit = false;
  passes: for (pass = 0; pass < MAX_PASSES; pass++) {
    changed = false;
    tried = 0;
    // One trial: the budget check, then the point's rank against the incumbent (a strict material win replaces).
    const trial = function* (delta) {
      if (ranked >= budget) {
        budgetHit = true;
        return false;
      }
      tried++;
      const c = yield* point({ ...inc.settings, ...delta });
      if (eligible(c, c.measure) && historyBetter(ranking, c.stats, inc.stats, true)) {
        inc = c;
        changed = true;
      }
      return true;
    };
    for (const f of searched) {
      if (f === 'bondGlideYears' && paired) continue; // tried with the size, as a pair
      const deltas = f === 'bondYears' && paired ? bondPairsFor(orig, inc.settings) : valuesFor(f, orig, inc.settings[f]).map((v) => ({ [f]: v }));
      for (const d of deltas) {
        // bondTradPct is not searched while the incumbent holds no retirement bonds (checked per candidate)
        if (f === 'bondTradPct' && inc.settings.bondYears === 0) break;
        if (!(yield* trial(d))) break passes;
      }
    }
    if (!changed) break;
  }

  // The re-rank (when asked): Optimize's end-value search at the incumbent's settings, each distinct trial plan (unsized, then its
  // sized one) eligible against that search's own base and candidate 0, ranked and compared fine; a strict win replaces.
  if (reRank) {
    phase = 'reopt';
    const ins = inc.inputs,
      r = yield* relay(optimizePlanSteps(ctxOver(ins, 'off', null)));
    plannings += r.plannings;
    phase = 'rerank';
    if (r.plan !== null) {
      // Candidate 1's automatic plan (Optimize's base at the current settings) is already ranked when the applied plan stays the
      // incumbent: it is not ranked again.
      const seen = new Set([planKey(inc.plan)]);
      if (inc.kind === 'current' && c1 !== null) seen.add(planKey(c1.plan));
      const list = [];
      for (const t of r.trials)
        for (const x of t.sized === null ? [t] : [t, t.sized]) {
          const key = planKey(x.plan);
          if (seen.has(key)) continue;
          seen.add(key);
          if (deterministicOk(x.measure, r.base) && deterministicOk(x.measure, c0.measure)) list.push(x);
        }
      trialsLeft = list.length;
      for (const x of list) {
        trialsLeft--;
        const stats = yield* rankOf(ins, x.plan);
        const c = { kind: 'trial', settings: inc.settings, inputs: ins, plan: x.plan, report: x.report, measure: ages(x.measure), stats };
        if (historyFloorOk(ranking, stats, c0.stats) && historyBetter(ranking, stats, inc.stats, false)) inc = c;
      }
    }
  }
  phase = 'done';

  // The projection rows: the winner and candidate 0 on the standard source, the after-tax end value in today's dollars.
  const endValueOf = (ins, plan) => {
    const run = runSourceFor(ctxOver(ins, 'apply', plan)),
      sim = runProjection(run.ctx, { mode: run.mode, source: run.source, retireAgeA: ins.retireAgeA, retireAgeB: ins.retireAgeB });
    return objectiveBreakdown(pricingContextFor(ctxOver(ins, 'off', null)), sim).endValue;
  };
  const now = endValueOf(c0.inputs, c0.plan),
    win = inc === c0 ? now : endValueOf(inc.inputs, inc.plan);
  return {
    status: 'ok',
    ranking,
    winner: inc.kind,
    // Whether the winner is candidate 0, what runs today: the applied plan ('current') or, when none is in use, the automatic plan
    // at the current settings ('auto' with nothing changed; the card then says the plan already ranks best, or offers to clear an
    // applied plan the guard does not use).
    isNow: inc === c0,
    settings: inc.settings,
    changed: SETTINGS.filter((f) => inc.settings[f] !== cur[f]),
    plan: inc.kind === 'trial' ? inc.plan : null,
    runPlan: inc.plan,
    nowPlan: c0.plan,
    mult: inc.plan.mult,
    stats: { winner: inc.stats, now: c0.stats },
    projection: { winner: win, now },
    gain: win - now,
    measure: { winner: inc.measure, now: c0.measure },
    report: inc.report,
    allSurvived,
    c1Plan: c1 === null ? null : c1.plan,
    ranked,
    plannings,
    budgetHit,
    searched: searched.slice(),
  };
}
