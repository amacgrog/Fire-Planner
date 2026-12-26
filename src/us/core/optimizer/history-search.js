// The history search (optimizer plan quality, Part 3): the bond settings, the reserve's size and glide searched as one pair (HISTORY_BOND_SEARCH) never below the owned bonds (bondFloorOf), and conversions on / off searched on market history, the reserve shapes near the automatic plan at the winner's settings named, then Optimize's trials re-ranked

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { runSourceFor, pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { HIST } from '../../../shared/core/projection/historical-data.js';
import { computeCliffPlan, runProjection } from '../projection/run-projection.js';
import { PLAN_KEYS, isValidStoredPlan } from '../cliff-plan/plan-shape.js';
import { objectiveBreakdown } from './objectives.js';
import { optimizePlanSteps, keptMeasure } from './plan-search.js';
import { HISTORY_RANKINGS, projectionYearsOf, historyOutcomeSteps, statsOf, historyBetter, historyFloorOk, deterministicOk } from '../../../shared/core/analysis/history-rank.js';

// The safety stop on the history runs of the settings search (spec I8, D12): the re-rank of Optimize's trials always runs to its end.
export const HISTORY_BUDGET = 100;
// The material comparison's thresholds (spec I4, D10), as history-rank.js's historyBetter applies them (for the card's text).
export const MATERIAL_PCT = 0.03;
export const MATERIAL_MIN = 1000;
// The bond settings (bondYears, bondTradPct, bridgeBondYears) were not searched at Step 0 (spec
// docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md): under the reserve rules then (held for life, refilled in
// any up year) the search dropped the reserve in 93 of 99 households, an effect of those rules more than of market history.
// Step 6 (PR 2) turns it on. Only the size, the glide, the split and the bridge are searched (S1): the trigger, the sizing and the
// cap are not. The glide to stocks (bondGlideYears, Step 2) is searched with the size as one pair (bondPairsFor): a reserve that
// glides is worth keeping only at some sizes, so one coordinate each would stop early.
// A Build plan that owns bonds now is never searched below the size that holds them (bondFloorOf, N6), and after the
// passes every (size, glide) shape at the winner's other settings is ranked (the automatic plan at each) and split into the shapes
// `near` the reference, the automatic plan at the winner's settings (not materially beaten by it; owner O3, revised 2026-12-15), and
// the `next` best of the rest, which the card names.
export const HISTORY_BOND_SEARCH = true;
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
// HISTORY_BOND_SEARCH); while the bonds are already held (bondStart 'held', bond reserve Step 4, H7) only the glide, alone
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
// without `at`; conversions, the other of on / off. The size (`floor`, Step 6 N6): no value below the owned-bonds floor but the inputs'
// own (candidate 0's).
function valuesFor(field, inputs, at, floor = 0) {
  if (field === 'rothConvEnabled') return [!at];
  return listOf(field, inputs).filter((v) => v !== at && (field !== 'bondYears' || v >= floor || v === inputs[field]));
}

// A numeric setting's list and the inputs' own value, ascending.
const listOf = (f, inputs) => (SEARCH_VALUES[f].includes(inputs[f]) ? SEARCH_VALUES[f].slice() : [...SEARCH_VALUES[f], inputs[f]]).sort((a, b) => a - b);

// Every (size, glide) pair at or above the owned-bonds floor: a 0-year reserve (keeping the inputs' own glide, so a win there changes
// only the size and Apply sets no glide the user never chose; only with no floor) and every size above 0 with every glide, from the
// lists and the inputs' own values, ascending by size then glide.
function allPairs(inputs, floor) {
  const out = floor === 0 ? [{ bondYears: 0, bondGlideYears: inputs.bondGlideYears }] : [];
  for (const s of listOf('bondYears', inputs)) if (s > 0 && s >= floor) for (const g of listOf('bondGlideYears', inputs)) out.push({ bondYears: s, bondGlideYears: g });
  return out;
}

// The (size, glide) pairs tried against the incumbent's settings `at`: allPairs at the floor (no size below it; Step 6, N6), without
// the incumbent's own pair.
export function bondPairsFor(inputs, at, floor = 0) {
  return allPairs(inputs, floor).filter((p) => !(p.bondYears === at.bondYears && p.bondGlideYears === at.bondGlideYears));
}

// The owned-bonds floor (bond reserve Step 6, N6; owner O2): the smallest size of the size list (the listed sizes and the inputs'
// own, above 0, ascending) at which the engine holds every bond the plan owns now (the bondNow sliders) as reserve or bridge: one
// standard run of `inputs` at each size (planMode 'off': the placement reads no plan), the first whose `ownedAbove` (whole dollars per
// kind) sums to at most $2, the slider readout's own rule. 0 unless Build, a reserve above 0 and a slider above 0 (or when no
// placement ran); the inputs' own size when no listed size holds them all (more than the largest size, or net sizing with a reserve
// target near 0 at every size), so the search never goes below what the user has. Known limits: it is measured at the inputs' own
// bridge (the bridge is searched without a floor) and ignores the cap (the placement is uncapped). Yields { kind: 'step' } after each
// run (the search relays it as its own progress step); bondFloorOf drains it.
export function* bondFloorSteps(ctx, inputs) {
  if (inputs.bondStart !== 'build' || !(inputs.bondYears > 0) || !(inputs.bondNowTradPct > 0 || inputs.bondNowRothPct > 0 || inputs.bondNowTaxablePct > 0)) return 0;
  for (const s of listOf('bondYears', inputs)) {
    if (s <= 0) continue;
    const at = newRunContext({ inputs: { ...inputs, bondYears: s }, taxYear: ctx.taxYear, taxFactors: null, plan: null, planMode: 'off', overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
    const run = runSourceFor(at),
      above = runProjection(run.ctx, { mode: run.mode, source: run.source, retireAgeA: inputs.retireAgeA, retireAgeB: inputs.retireAgeB }).ownedAbove;
    yield { kind: 'step' };
    if (above === null) return 0;
    if (above.trad + above.roth + above.taxable <= 2) return s;
  }
  return inputs.bondYears;
}
export function bondFloorOf(ctx, inputs) {
  const gen = bondFloorSteps(ctx, inputs);
  for (let x = gen.next(); ; x = gen.next()) if (x.done) return x.value;
}

// historySearchSteps(ctx, { ranking, budget, reRank, fields }): the plan and settings that rank best on market history under
// `ranking` ('histSurvive' or 'histWorst') for ctx.inputs, sliced: it yields { kind: 'plan-next' } right before every planning
// and { kind: 'step', done, estimate } after every planning and every start-year run (D7). `done` is the count of candidates
// ranked on history so far; `estimate` the running estimate of the candidates the whole search ranks (same unit, so the card can
// say "Checking done of about estimate plans"): those ranked, the one being ranked, the values left in this pass (plus one more
// pass when this one has changed the incumbent and passes remain; the settings part capped by the budget), the near phase's shapes
// not yet ranked at the incumbent's settings (in the last pass possible, those this pass will not try; in the near phase, those
// left), and the re-rank's trials (RERANK_GUESS until Optimize's trials are known, then the eligible distinct plans left). Memo hits
// make it an over-estimate; it is never below `done`, and the last step's estimate is the final `ranked` unless a re-rank ranks no
// trial (then it ends RERANK_GUESS above it, or above when memo hits end the settings phase).
// Step 6 (PR 2): the size is never searched below the owned-bonds floor (`floor`, bondFloorSteps; candidate 0's own size exempt).
// After the passes, unless the budget stopped them, the near phase ranks every reserve shape at the winner's other settings (the
// pairs at the floor and candidate 0's own shape; a held plan, the glides at its size), outside the budget. Most are memo hits: a
// last pass with no change tried every pair at the final settings. It ranks new shapes when the passes end on a change, and
// candidate 0's own shape below the floor once the other settings have moved (the pairs never try it). Every shape's stats are its
// point's (the automatic plan at the winner's other settings), the winner's own shape included. It classifies them (owner O3, revised
// 2026-12-15) against the reference `nearRef`, the point at the winner's shape: the winner itself when it is the automatic plan
// (kind 'winner'), the automatic plan at its settings when it is an applied plan or a re-ranked trial (kind 'auto'). A shape is
// `near` when it is eligible and the reference does not beat it materially (the winner's own shape always); a shape that materially
// beats the winner is adopted as the winner first (O6, still compared with the winner), as one more pass would; `next` is the best
// eligible shape outside `near` (fine order; a tie keeps list order). When the re-rank then picks one of Optimize's trial plans, the
// classification runs again (same settings, same shapes, no new runs; the reference's kind becomes 'auto').
// The near rankings count in `allSurvived`.
// `fields` (tests only) replaces searchedFields(ctx.inputs), filtered to the fields that apply. `bonds` (tests and the scan's
// --search-bonds-off; default HISTORY_BOND_SEARCH, on) set to false leaves the bond settings out. Every context is built by
// newRunContext from ctx's fields (D6). The result is plain data (no runs); see the plan, Task 5, "The result". It also names the
// fields the search tried (`searched`, in search order; [] on an early status), which the card's summary reads, and whether the
// winner is candidate 0 (`isNow`; false on an early status).
export function* historySearchSteps(ctx, { ranking, budget = HISTORY_BUDGET, reRank = true, fields = null, bonds = HISTORY_BOND_SEARCH } = {}) {
  if (!HISTORY_RANKINGS.includes(ranking)) throw new Error('unknown history ranking: ' + ranking);
  const orig = ctx.inputs;
  const early = (status) => ({
    status, ranking, winner: null, isNow: false, settings: null, changed: [], plan: null, runPlan: null, nowPlan: null, mult: null, stats: null, projection: null, gain: 0,
    measure: null, report: null, allSurvived: false, c1Plan: null, ranked: 0, plannings: 0, budgetHit: false, searched: [],
    floor: 0, shapes: [], near: [], next: null, nearRef: null,
  });
  if (orig.marketScenario) return early('scenario');
  if (!orig.cliffGuardEnabled) return early('off');
  if (HIST.length - 1 - projectionYearsOf(orig) < 0) return early('noHistory');

  const copy = { ...orig, storedPlan: null },
    cur = settingsOf(orig);
  const ctxOver = (ins, planMode, plan) => newRunContext({ inputs: ins, taxYear: ctx.taxYear, taxFactors: null, plan, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
  const applies = searchedFields(orig, bonds),
    searched = fields === null ? applies : fields.filter((f) => applies.includes(f));

  const paired = searched.includes('bondYears') && searched.includes('bondGlideYears'),
    bondSearched = searched.includes('bondYears') || searched.includes('bondGlideYears');
  // The owned-bonds floor (set below, before any candidate) and the incumbent (candidate 0 once ranked; null until then).
  let floor = 0,
    inc = null;
  // The reserve shapes the near phase classifies at the incumbent's settings `at`, by size then glide: the pairs at the floor and
  // candidate 0's own shape; the size alone (tests), the sizes at the floor (candidate 0's own exempt) at the incumbent's glide; the
  // glide alone (a held plan), the glides at the incumbent's size; the incumbent's own shape always.
  const shapesFor = (at) => {
    const out = paired
      ? [...allPairs(orig, floor), { bondYears: cur.bondYears, bondGlideYears: cur.bondGlideYears }]
      : searched.includes('bondYears')
        ? listOf('bondYears', orig).filter((v) => v >= floor || v === orig.bondYears).map((v) => ({ bondYears: v, bondGlideYears: at.bondGlideYears }))
        : listOf('bondGlideYears', orig).map((g) => ({ bondYears: at.bondYears, bondGlideYears: g }));
    out.push({ bondYears: at.bondYears, bondGlideYears: at.bondGlideYears });
    const seen = new Set();
    return out
      .filter((sh) => {
        const k = sh.bondYears + '/' + sh.bondGlideYears;
        return seen.has(k) ? false : (seen.add(k), true);
      })
      .sort((a, b) => a.bondYears - b.bondYears || a.bondGlideYears - b.bondGlideYears);
  };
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
    trialsLeft = 0,
    // the near phase's shapes not yet ranked at the incumbent's settings, counted once per trial or near shape (nearCount)
    nearPending = 0;
  const same = (a, b) => a.bondYears === b.bondYears && a.bondGlideYears === b.bondGlideYears;
  // The near phase's shapes `list` (default: all of them) not ranked at the incumbent's settings, less `queued` (the bond trials this
  // pass will still try, the one about to run included). Counted in the settings phase only in the last pass possible (an earlier pass
  // that changes the incumbent is followed by one that tries them).
  const nearCount = (list, queued) => {
    if (inc === null || !bondSearched) return 0;
    if (list === null) {
      if (pass + 1 < MAX_PASSES) return 0;
      list = shapesFor(inc.settings).filter((sh) => !same(sh, inc.settings));
    }
    return list.filter((sh) => !queued.some((q) => same(q, sh)) && !memo.has(JSON.stringify({ ...inc.settings, ...sh }))).length;
  };
  const estimate = () => {
    let rest = c1Pending;
    if (phase === 'settings') {
      const more = perPass - tried + (changed && pass + 1 < MAX_PASSES ? perPass : 0),
        room = budget - ranked - inFlight - c1Pending;
      rest += Math.max(0, Math.min(more, room));
      // the near phase runs only when the budget does not stop the passes
      if (more <= room) rest += nearPending;
    } else if (phase === 'near') rest += nearPending;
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

  // The owned-bonds floor (N6), once, when the size is searched (the copy: the placement reads no plan).
  floor = searched.includes('bondYears') ? yield* relay(bondFloorSteps(ctx, copy)) : 0;
  perPass = searched.reduce((s, f) => s + (paired && f === 'bondYears' ? bondPairsFor(orig, cur, floor).length : paired && f === 'bondGlideYears' ? 0 : valuesFor(f, orig, cur[f], floor).length), 0);
  // Candidate 0: what runs today. The applied plan when the guard keeps it (ranked on the copy with that plan; the automatic plan
  // at the current settings is then candidate 1, compared fine), else the automatic plan at the current settings.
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
  inc = c0;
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
    // One trial: the budget check, then the point's rank against the incumbent (a strict material win replaces). `queued`: the bond
    // shapes this pass will still try, this one included (the near count leaves them out).
    const trial = function* (delta, queued) {
      if (ranked >= budget) {
        budgetHit = true;
        return false;
      }
      tried++;
      nearPending = nearCount(null, queued);
      const c = yield* point({ ...inc.settings, ...delta });
      if (eligible(c, c.measure) && historyBetter(ranking, c.stats, inc.stats, true)) {
        inc = c;
        changed = true;
      }
      return true;
    };
    for (const f of searched) {
      if (f === 'bondGlideYears' && paired) continue; // tried with the size, as a pair
      const pairs = f === 'bondYears' && paired,
        deltas = pairs ? bondPairsFor(orig, inc.settings, floor) : valuesFor(f, orig, inc.settings[f], floor).map((v) => ({ [f]: v }));
      for (let i = 0; i < deltas.length; i++) {
        const d = deltas[i];
        // bondTradPct is not searched while the incumbent holds no retirement bonds (checked per candidate)
        if (f === 'bondTradPct' && inc.settings.bondYears === 0) break;
        const queued = f === 'bondYears' || f === 'bondGlideYears' ? deltas.slice(i).map((x) => ({ bondYears: inc.settings.bondYears, bondGlideYears: inc.settings.bondGlideYears, ...x })) : [];
        if (!(yield* trial(d, queued))) break passes;
      }
    }
    if (!changed) break;
  }

  // The near phase (Step 6 PR 2; see above): skipped on a budget hit (a near list around a winner the search never finished checking
  // could name a shape that beats it) and when no bond setting is searched.
  let shapes = [],
    near = [],
    next = null,
    nearRef = null,
    classify = null;
  if (bondSearched && !budgetHit) {
    phase = 'near';
    const list = shapesFor(inc.settings),
      points = [];
    for (let i = 0; i < list.length; i++) {
      nearPending = nearCount(list.slice(i + 1), []);
      points.push(yield* point({ ...inc.settings, ...list[i] }));
    }
    nearPending = 0;
    // Every shape carries its point (the automatic plan at the winner's other settings), the winner's own shape included.
    const eligibleAt = (sh, i) => same(sh, inc.settings) || eligible(points[i], points[i].measure);
    // O6: a shape that materially beats the winner becomes the winner, in list order as a pass would; again until none does (no new
    // rankings: every shape is ranked at the same other settings). The cap, one round per shape, only bounds a cycle of material wins,
    // which the lexicographic material rule should not allow.
    for (let round = 0; round < list.length; round++) {
      let moved = false;
      for (let i = 0; i < list.length; i++)
        if (!same(list[i], inc.settings) && eligibleAt(list[i], i) && historyBetter(ranking, points[i].stats, inc.stats, true)) {
          inc = points[i];
          moved = true;
        }
      if (!moved) break;
    }
    // The classification against the reference (O3): the point at the winner's shape (the winner itself when the winner is that
    // point, as an automatic or pass winner always is: the memo returns the same entry); again after the re-rank when a trial plan
    // wins (its settings are the same, so the reference is the same point, now kind 'auto'). The winner's shape is always in `list`
    // (shapesFor adds it; O6 and the re-rank keep the settings within it): the fallback to the winner is defensive.
    classify = () => {
      const k = list.findIndex((sh) => same(sh, inc.settings)),
        ref = k < 0 ? inc : points[k];
      nearRef = { kind: ref === inc ? 'winner' : 'auto', stats: ref.stats };
      shapes = list.map((sh, i) => {
        const x = points[i],
          ok = eligibleAt(sh, i);
        return { bondYears: sh.bondYears, bondGlideYears: sh.bondGlideYears, stats: x.stats, eligible: ok, near: ok && (i === k || !historyBetter(ranking, ref.stats, x.stats, true)), isYours: same(sh, cur) };
      });
      near = shapes.filter((x) => x.near);
      next = null;
      for (const x of shapes)
        if (x.eligible && !x.near && (next === null || historyBetter(ranking, x.stats, next.stats, false))) next = { bondYears: x.bondYears, bondGlideYears: x.bondGlideYears, stats: x.stats };
    };
    classify();
  }

  // The re-rank (when asked): Optimize's end-value search at the incumbent's settings, each distinct trial plan (unsized, then its
  // sized one) eligible against that search's own base and candidate 0, ranked and compared fine; a strict win replaces.
  if (reRank) {
    // at the winner's settings, after the near phase (O6 may have moved them)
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
  if (classify !== null && inc.kind === 'trial') classify();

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
    // Step 6 PR 2: the owned-bonds floor (0: none), every shape the near phase classified (each with its automatic plan's stats),
    // those near the reference (the winner's own shape always among them), the best of the rest (null: none) and the reference
    // (`nearRef`: { kind, stats }, kind 'winner' when it is the winner, 'auto' when it is the automatic plan at the winner's settings
    // and the winner is an applied or trial plan); [] / null when the near phase did not run.
    floor,
    shapes,
    near,
    next,
    nearRef,
  };
}
