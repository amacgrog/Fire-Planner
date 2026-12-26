// The history search (optimizer plan quality, Part 3, Task 5; src/us/core/optimizer/history-search.js): the statuses, the searched
// settings (the bond settings, the size and glide as one pair, on by default since Step 6 PR 2; the other cases pass `bonds: true` or `false` explicitly), the floor (candidate 0 kept on a tie), `isNow` (candidate 0 winning), the memo (a return to the current settings gets
// the automatic plan), the material threshold, the budget, the re-rank of Optimize's trials and its dedupe, determinism. Synthetic
// and grid households only. Bond reserve Step 6 PR 2: the owned-bonds floor, the near shapes and `next` (the cases at the end).
// Budgets of 3 or less with reRank false, except the two re-rank cases; the full default search is measured in a scratch script,
// not here. Each case's run time (this machine, run alone) is in its comment; the suite takes about 34 s.
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';
import { drawHouseholds } from '../helpers/draw-households.mjs';
import { engine } from '../helpers/engine.js';

const NEW_COUNT = 157;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const grid = (filing, age, trad, taxable, spending, elections = 'none') =>
  scanHouseholds({ conversions: true }).find((h) => h.g.filing === filing && h.g.age === age && h.g.trad === trad && h.g.taxable === taxable && h.g.spending === spending && h.g.elections === elections).patch;
// The material-threshold household (found by a scratch scan of every 4th conversions-on grid household, the spec's re-measure
// sample, with histWorst, fields ['rothConvEnabled'], budget 3, reRank false: 17 of 96 turn conversions off): MFJ, 62,
// 250,000 + 250,000 traditional, 300,000 taxable, spending 60,000, no elections. Conversions off raises the worst 10% by about
// 17% with every start year surviving (65 of 65) at both settings.
const MAT = grid('mfj', 62, 500000, 300000, 60000);
// plan-search.test.js's SINGLE52_MULT (Optimize's end-value search wins there): a single person, 52, 1,500,000 traditional,
// 300,000 taxable, spending 60,000, 7 reserve years.
const SINGLE52_MULT = { ...grid('single-person', 52, 1500000, 300000, 60000), bondYears: 7 };
// The memo household (found by a scratch scan of every 8th conversions-on grid household at 0 reserve years: Optimize's end-value
// search wins with a plan other than the automatic one, that plan stored as a fresh history plan is in use, and the first searched
// value, 2 reserve years, loses on both rankings): two single returns, 66, 250,000 + 250,000 traditional, 300,000 taxable,
// spending 60,000, no elections, no retirement bonds. At 5 reserve years (the old default), 0 wins in every household the scan tried.
const MEMO66 = { ...grid('single-couple', 66, 500000, 300000, 60000), bondYears: 0 };
const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 67, years: 2, inflation: 25, bondReturn: 0, stockReturn: null } };

async function setup() {
  const w = await world();
  const store = await w.load('shared/core/store.js');
  const hs = await w.load('us/core/optimizer/history-search.js');
  const { drainSteps } = await w.load('shared/core/analysis/spending-room.js');
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  const { historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const { optimizePlan } = await w.load('us/core/optimizer/plan-search.js');
  const { PLAN_KEYS } = await w.load('us/core/cliff-plan/plan-shape.js');
  const { deterministicOk } = await w.load('shared/core/analysis/history-rank.js');
  // The search on the store's state; its yields counted by kind.
  const search = async (opts) => {
    const gen = hs.historySearchSteps(await w.ctx(), opts),
      kinds = { 'plan-next': 0, step: 0 },
      steps = [];
    let x = gen.next();
    for (; !x.done; x = gen.next()) {
      kinds[x.value.kind]++;
      if (x.value.kind === 'step') steps.push(x.value);
    }
    return { r: x.value, kinds, steps };
  };
  // A fresh history plan envelope for the store's state (as Apply stores it, madeFor the inputs' fingerprint).
  const histPlan = (plan, objective) => ({ v: 1, plan, objective, mult: plan.mult, madeFor: historyPlanFingerprint(store.state), taxYear: 2026, summary: { gain: 0, success: { hist: [null, null], mc: [null, null] } } });
  return { w, store, hs, drainSteps, computeCliffPlan, optimizePlan, PLAN_KEYS, deterministicOk, search, histPlan };
}

const timed = async (label, fn) => {
  const t0 = performance.now();
  await fn();
  console.log(`history-search ${label}: ${((performance.now() - t0) / 1000).toFixed(2)} s`);
};

// About 0.9 s: three statuses, each returned before any planning (the drained generator yields nothing).
it('statuses: scenario, off and noHistory return before any planning', async () =>
  timed('statuses', async () => {
    const S = await setup();
    for (const [status, patch] of [
      ['scenario', { ...MAT, marketScenario: SPELL }],
      ['off', { ...MAT, cliffGuardEnabled: false }],
      // normalizeState keeps an age of 5 and a plan through 110: 105 projection years, more than the 97 the 98 years of HIST allow
      ['noHistory', { singlePerson: true, ageA: 5, retireAgeA: 5, lifeExpectancyA: 110 }],
    ]) {
      await S.w.setState(patch);
      const { r, kinds } = await S.search({ ranking: 'histWorst' });
      c.expect(r.status, status).toBe(status);
      c.expect(kinds, status).toStrictEqual({ 'plan-next': 0, step: 0 });
      c.expect([r.ranked, r.plannings, r.winner, r.changed, r.plan, r.searched], status).toStrictEqual([0, 0, null, [], null, []]);
    }
    // the noHistory case: the normalized inputs really are that long
    c.expect(S.store.state.lifeExpectancyA - S.store.state.ageA).toBe(105);
  }));

// Pure, on hand-built inputs (well under 0.1 s).
it('searchedFields: single 62, no Roth, conversions off; a couple with B at 55 and Roth money; bonds held', async () => {
  const S = await setup();
  const money = { trad401kA: 400000, tradIraA: 0, trad401kB: 0, tradIraB: 0, rothIraA: 0, roth401kA: 0, rothIraB: 0, roth401kB: 0 };
  const single = { ...money, singlePerson: true, retireAgeA: 62, retireAgeB: 50, rothIraB: 9000, bondStart: 'build', rothConvEnabled: false };
  c.expect(S.hs.searchedFields(single, true)).toStrictEqual(['bondYears', 'bondGlideYears']);
  const couple = { ...money, singlePerson: false, retireAgeA: 62, retireAgeB: 55, rothIraB: 9000, bondStart: 'build', rothConvEnabled: true };
  c.expect(S.hs.searchedFields(couple, true)).toStrictEqual(['bondYears', 'bondGlideYears', 'bondTradPct', 'bridgeBondYears', 'rothConvEnabled']);
  // D19: conversions on count as Roth money; off, the split is not searched without Roth money
  c.expect(S.hs.searchedFields({ ...single, rothConvEnabled: true }, true)).toStrictEqual(['bondYears', 'bondGlideYears', 'bondTradPct', 'rothConvEnabled']);
  c.expect(S.hs.searchedFields({ ...single, retireAgeA: 59 }, true)).toStrictEqual(['bondYears', 'bondGlideYears', 'bridgeBondYears']);
  // B's money and age count only for a couple
  c.expect(S.hs.searchedFields({ ...single, singlePerson: true, rothIraA: 0, trad401kA: 0, trad401kB: 5000, rothConvEnabled: false }, true)).toStrictEqual(['bondYears', 'bondGlideYears']);
  // D22: bonds already held, only conversions are searched, and (Step 4, H7) with a reserve its glide alone (the size, the split
  // and the bridge are facts)
  c.expect(S.hs.searchedFields({ ...couple, bondStart: 'held', bondYears: 2 }, true)).toStrictEqual(['bondGlideYears', 'rothConvEnabled']);
  c.expect(S.hs.searchedFields({ ...couple, bondStart: 'held', bondYears: 2, rothConvEnabled: false }, true)).toStrictEqual(['bondGlideYears']);
  c.expect(S.hs.searchedFields({ ...couple, bondStart: 'held', bondYears: 0, rothConvEnabled: false }, true)).toStrictEqual([]);
  // Step 6 PR 2: the bond settings are searched by default (no second argument)
  c.expect(S.hs.HISTORY_BOND_SEARCH).toBe(true);
  c.expect(S.hs.searchedFields(single)).toStrictEqual(['bondYears', 'bondGlideYears']);
  c.expect(S.hs.searchedFields(couple)).toStrictEqual(['bondYears', 'bondGlideYears', 'bondTradPct', 'bridgeBondYears', 'rothConvEnabled']);
  c.expect(S.hs.searchedFields({ ...couple, bondStart: 'held', bondYears: 2 })).toStrictEqual(['bondGlideYears', 'rothConvEnabled']);
});

// About 2.1 s. Review Focus 1: the automatic plan stored as a fresh histWorst plan is candidate 0 ('current'); candidate 1, the
// automatic plan at the current settings, is the same plan, equal on history, and a tie keeps candidate 0.
it('floor: the applied plan is candidate 0 and a tie keeps it', async () =>
  timed('floor', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    const auto = S.computeCliffPlan(await S.w.ctx()).plan;
    await S.w.setState({ ...MAT, storedPlan: S.histPlan(auto, 'histWorst') });
    c.expect(S.computeCliffPlan(await S.w.ctx()).report.stored.used).toBe(true);
    const { r } = await S.search({ ranking: 'histWorst', budget: 2, reRank: false, bonds: true });
    c.expect(r.status).toBe('ok');
    c.expect([r.winner, r.changed, r.plan, r.ranked, r.budgetHit]).toStrictEqual(['current', [], null, 2, true]);
    c.expect(r.isNow).toBe(true);
    c.expect(r.nowPlan).toBe(S.store.state.storedPlan.plan);
    c.expect(r.runPlan).toBe(r.nowPlan);
    c.expect(r.c1Plan).toStrictEqual(auto);
    c.expect(r.stats.winner).toStrictEqual(r.stats.now);
    c.expect(r.gain).toBe(0);
  }));

// About 2.6 s (Optimize included). Review I1: candidate 0's planning (of the inputs, with the stored plan) is kept outside the memo, so the current settings' point
// is the automatic plan of the copy. MEMO66's Optimize winner (not the automatic plan) stored as a fresh histSurvive plan is in use;
// candidate 1's plan is the copy's automatic plan, not the stored one. The first searched value (bondYears 2) loses, so the
// incumbent stays candidate 0.
it('memo: a return to the current settings gets the automatic plan', async () =>
  timed('memo', async () => {
    const S = await setup();
    await S.w.setState(MEMO66);
    const auto = S.computeCliffPlan(await S.w.ctx()).plan;
    const opt = S.optimizePlan(await S.w.ctx());
    c.expect(opt.winner).toBe('search');
    c.expect(opt.plan).not.toStrictEqual(auto);
    await S.w.setState({ ...MEMO66, storedPlan: S.histPlan(opt.plan, 'histSurvive') });
    c.expect(S.computeCliffPlan(await S.w.ctx()).report.stored.used).toBe(true);
    const { r } = await S.search({ ranking: 'histSurvive', budget: 3, reRank: false, bonds: true });
    c.expect([r.ranked, r.budgetHit, r.winner, r.changed]).toStrictEqual([3, true, 'current', []]);
    c.expect(r.c1Plan).toStrictEqual(auto);
    c.expect(r.c1Plan).not.toStrictEqual(opt.plan);
    c.expect(r.nowPlan).toStrictEqual(opt.plan);
  }));

// About 0.8 s. I4: a settings change wins only by the material threshold; here conversions off survives as many start years and
// raises the worst 10% by at least 3% and $1,000.
it('material threshold: conversions off wins on MAT by at least 3% and $1,000 on the worst 10%', async () =>
  timed('material', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    const { r, kinds, steps } = await S.search({ ranking: 'histWorst', reRank: false, fields: ['rothConvEnabled'], budget: 3 });
    c.expect([r.status, r.winner, r.changed, r.plan, r.ranked, r.budgetHit, r.searched]).toStrictEqual(['ok', 'auto', ['rothConvEnabled'], null, 2, false, ['rothConvEnabled']]);
    c.expect(r.settings.rothConvEnabled).toBe(false);
    c.expect(r.isNow).toBe(false);
    c.expect(r.stats.winner.worst10 >= Math.max(r.stats.now.worst10 * 1.03, r.stats.now.worst10 + 1000)).toBe(true);
    c.expect(r.stats.winner.survived >= r.stats.now.survived).toBe(true);
    // now's failedYears is what a direct run of the now plan gives, in this process (nowPlan null runs no plan: the automatic plan is passed)
    const { historyOutcomeSteps } = await S.w.load('shared/core/analysis/history-rank.js');
    const ctxNow = await S.w.ctx();
    const direct = (() => {
      const sc = { ...S.store.state, storedPlan: null };
      const gen = historyOutcomeSteps(ctxNow, sc, r.nowPlan);
      let x = gen.next();
      while (!x.done) x = gen.next();
      return x.value;
    })();
    c.expect(r.stats.now.failedYears).toBe(direct.failedYears);
    c.expect(r.stats.now.survived).toBe(direct.survived);
    c.expect(r.runPlan).not.toBe(r.nowPlan);
    c.expect(r.mult).toBe(r.runPlan.mult);
    c.expect(r.gain).toBe(r.projection.winner - r.projection.now);
    // the yields: a plan-next and a step per planning, a step per start year per ranked candidate; done never above estimate,
    // and the last step's estimate is the final count
    c.expect(kinds['plan-next']).toBe(r.plannings);
    c.expect(kinds.step).toBe(r.plannings + r.ranked * r.stats.now.n);
    c.expect(steps.every((s) => s.done <= s.estimate)).toBe(true);
    c.expect(steps[steps.length - 1].estimate).toBe(r.ranked);
  }));

// About 2.5 s. The final review's item 1: with budget 1 only candidate 0 is ranked, so it wins. With no applied plan it is the
// automatic plan at the current settings ('auto', nothing changed) and `isNow` says it is what runs today; the same with an applied
// plan the guard does not use (stale: madeFor names other inputs), where candidate 0 is again the automatic plan.
it('isNow: candidate 0 wins as the automatic plan, with no applied plan and with one not in use', async () =>
  timed('isNow', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    let { r } = await S.search({ ranking: 'histSurvive', budget: 1, reRank: false });
    c.expect([r.winner, r.isNow, r.changed, r.plan, r.ranked]).toStrictEqual(['auto', true, [], null, 1]);
    const auto = S.computeCliffPlan(await S.w.ctx()).plan;
    await S.w.setState({ ...MAT, storedPlan: { ...S.histPlan(auto, 'histSurvive'), madeFor: 'other inputs' } });
    c.expect(S.computeCliffPlan(await S.w.ctx()).report.stored.used).toBe(false);
    ({ r } = await S.search({ ranking: 'histSurvive', budget: 1, reRank: false }));
    c.expect([r.winner, r.isNow, r.changed, r.plan, r.ranked]).toStrictEqual(['auto', true, [], null, 1]);
  }));

// About 1.1 s. D12: the budget counts history runs from candidate 0 on and stops the settings search.
it('budget: budget 2 stops the settings search after two ranked candidates', async () =>
  timed('budget', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    const { r } = await S.search({ ranking: 'histSurvive', budget: 2, reRank: false, bonds: true });
    c.expect([r.budgetHit, r.ranked]).toStrictEqual([true, 2]);
  }));

// About 1 s. Step 6 PR 2: the default search (no `bonds` option) searches the bond settings too, ahead of conversions; `bonds: false`
// (the old default) searches conversions only: candidate 0, then conversions off.
it('default: the bond settings are searched; bonds: false searches conversions only', async () =>
  timed('default', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    const { r } = await S.search({ ranking: 'histWorst', budget: 3, reRank: false });
    // MAT: MFJ, both retire at 62 (no bridge), traditional and Roth money (the split), conversions on
    c.expect(r.searched).toStrictEqual(['bondYears', 'bondGlideYears', 'bondTradPct', 'rothConvEnabled']);
    c.expect(r.searched.includes('bondYears') && r.searched.includes('bondGlideYears')).toBe(true);
    c.expect(r.budgetHit).toBe(true);
    const off = (await S.search({ ranking: 'histWorst', budget: 3, reRank: false, bonds: false })).r;
    c.expect(off.searched).toStrictEqual(['rothConvEnabled']);
    c.expect([off.ranked, off.budgetHit]).toStrictEqual([2, false]);
    const st = S.store.state;
    c.expect([off.settings.bondYears, off.settings.bondTradPct, off.settings.bridgeBondYears]).toStrictEqual([st.bondYears, st.bondTradPct, st.bridgeBondYears]);
  }));

// About 2.4 s: two runs on the same inputs.
it('determinism: two searches with budget 3 are equal', async () =>
  timed('determinism', async () => {
    const S = await setup();
    await S.w.setState(MAT);
    const a = (await S.search({ ranking: 'histWorst', budget: 3, reRank: false, bonds: true })).r;
    const b = (await S.search({ ranking: 'histWorst', budget: 3, reRank: false, bonds: true })).r;
    c.expect(a).toStrictEqual(b);
    c.expect(a.ranked).toBe(3);
  }));

// The distinct trial plans the re-rank ranks, computed from Optimize at the winner's settings: each unsized plan then its sized one,
// keyed by `keyOf`, not the incumbent's plan (Optimize's base at those settings), eligible on the deterministic run against
// Optimize's base and candidate 0.
async function expectedTrials(S, patch, r, keyOf) {
  await S.w.setState({ ...patch, ...r.settings });
  const opt = S.optimizePlan(await S.w.ctx());
  const seen = new Set([keyOf(opt.base.plan)]),
    out = [];
  for (const t of opt.trials)
    for (const x of t.sized === null ? [t] : [t, t.sized]) {
      const k = keyOf(x.plan);
      if (seen.has(k)) continue;
      seen.add(k);
      if (S.deterministicOk(x.measure, opt.base) && S.deterministicOk(x.measure, r.measure.now)) out.push(x);
    }
  return { opt, out };
}

// Fable C1: the re-rank's dedupe key is the whole plan less `mult`, so a sized trial that differs from its unsized trial only in
// `conv` is ranked as well. SINGLE52_MULT, histWorst, budget 2 (candidate 0 and bondYears 0). About 6.9 s, of which the two
// Optimize runs of the expected count are about 2 s.
it('re-rank dedupe: a sized plan that differs from its unsized trial only in conv is ranked too', async () =>
  timed('re-rank dedupe', async () => {
    const S = await setup();
    await S.w.setState(SINGLE52_MULT);
    const { r } = await S.search({ ranking: 'histWorst', budget: 2, reRank: true, bonds: true });
    const keyOf = (drop) => (p) => JSON.stringify(S.PLAN_KEYS.filter((k) => !drop.includes(k)).map((k) => p[k]));
    const full = await expectedTrials(S, SINGLE52_MULT, r, keyOf(['mult']));
    const noConv = await expectedTrials(S, SINGLE52_MULT, r, keyOf(['mult', 'conv']));
    // some sized trial differs from its unsized trial only in conv
    const onlyConv = full.opt.trials.some((t) => t.sized !== null && keyOf(['mult', 'conv'])(t.plan) === keyOf(['mult', 'conv'])(t.sized.plan) && keyOf(['mult'])(t.plan) !== keyOf(['mult'])(t.sized.plan));
    c.expect(onlyConv).toBe(true);
    c.expect(r.budgetHit).toBe(true);
    c.expect(r.ranked).toBe(2 + full.out.length);
    c.expect(full.out.length > noConv.out.length).toBe(true);
  }));

// The re-rank on a household where Optimize's end-value search wins (SINGLE52_MULT), histWorst, budget 2: every ranked trial is
// eligible (the count is that of the eligible distinct plans), and the winner is never worse than candidate 0 on the first key.
// Recorded: ranked 4 (candidate 0, bondYears 0, which wins, and 2 trial plans), plannings 17 (2 + Optimize's 15), winner 'trial';
// about 4.9 s, of which the expected count's Optimize run is about 1 s.
it('re-rank: Optimize trials ranked on history, eligible only, the winner never under candidate 0 on the first key', async () =>
  timed('re-rank', async () => {
    const S = await setup();
    await S.w.setState(SINGLE52_MULT);
    const { r, kinds } = await S.search({ ranking: 'histWorst', budget: 2, reRank: true, bonds: true });
    console.log(`history-search re-rank: ranked ${r.ranked}, plannings ${r.plannings}, winner ${r.winner}, changed ${JSON.stringify(r.changed)}`);
    const { opt, out } = await expectedTrials(S, SINGLE52_MULT, r, (p) => JSON.stringify(S.PLAN_KEYS.filter((k) => k !== 'mult').map((k) => p[k])));
    c.expect(r.ranked).toBe(2 + out.length);
    c.expect(r.plannings).toBe(2 + opt.plannings);
    c.expect(kinds['plan-next']).toBe(r.plannings);
    c.expect(r.stats.winner.worst10 >= r.stats.now.worst10).toBe(true);
    c.expect(['auto', 'trial'].includes(r.winner)).toBe(true);
    if (r.winner === 'trial') {
      c.expect(out.some((x) => x.plan === r.plan || JSON.stringify(x.plan) === JSON.stringify(r.plan))).toBe(true);
      c.expect(r.runPlan).toBe(r.plan);
    } else c.expect(r.plan).toBe(null);
  }));

// Pure, on hand-built inputs (well under 0.1 s): the (size, glide) pairs against the incumbent's settings.
it('bondPairsFor: pairs by size then glide, the 0-year pair keeps the inputs own glide, the incumbent not re-tried', async () => {
  const S = await setup();
  const P = (bondYears, bondGlideYears) => ({ bondYears, bondGlideYears });
  const all = (g0) => [P(0, g0), P(2, 0), P(2, 5), P(3, 0), P(3, 5), P(5, 0), P(5, 5), P(7, 0), P(7, 5), P(8, 0), P(8, 5)];
  // the inputs' values (5, 0) are in the lists: the incumbent (5, 0) is left out
  c.expect(S.hs.bondPairsFor(P(5, 0), P(5, 0))).toStrictEqual(all(0).filter((p) => !(p.bondYears === 5 && p.bondGlideYears === 0)));
  // an incumbent at 0 years with glide 5: its own pair (0, 5) is not re-tried, and no (0, g > 0) is ever listed otherwise
  c.expect(S.hs.bondPairsFor(P(0, 5), P(0, 5)).slice(0, 2)).toStrictEqual([P(2, 0), P(2, 5)]);
  c.expect(S.hs.bondPairsFor(P(0, 5), P(0, 5)).length).toBe(10);
  // the 0-year pair carries the inputs' glide (here 0) while the incumbent is glided (3, 5), not the incumbent's
  c.expect(S.hs.bondPairsFor(P(5, 0), P(3, 5))[0]).toStrictEqual(P(0, 0));
  c.expect(S.hs.bondPairsFor(P(5, 0), P(3, 5)).some((p) => p.bondYears === 0 && p.bondGlideYears !== 0)).toBe(false);
  // an incumbent that is the 0-year pair itself (0, 3) with the inputs' glide 3 is left out
  c.expect(S.hs.bondPairsFor(P(5, 3), P(0, 3))[0]).toStrictEqual(P(2, 0));
  // the inputs' own values are added: size 4 and glide 3 join the lists
  const own = S.hs.bondPairsFor(P(4, 3), P(8, 5));
  c.expect(own.map((p) => `${p.bondYears}/${p.bondGlideYears}`).slice(0, 9)).toStrictEqual(['0/3', '2/0', '2/3', '2/5', '3/0', '3/3', '3/5', '4/0', '4/3']);
  c.expect(own.length).toBe(18);
  c.expect(own.some((p) => p.bondYears === 8 && p.bondGlideYears === 5)).toBe(false);
});

// The pair path: "5.0% renter retires now single" (draw households, index 36; index 24 until V287) at bondYears 2, ranked on histSurvive, budget 3:
// candidate 0 is (2, 0), then (0, 0) and (2, 5) are tried.
it('the pair: a glide win at a size the single-value path would have left (2, 5 over 0, 0)', async () =>
  timed('pair', async () => {
    const S = await setup();
    const h = drawHouseholds()[36];
    c.expect(h.name).toBe('5.0% renter retires now single');
    await S.w.setState({ ...h.patch, bondYears: 2 });
    const { r } = await S.search({ ranking: 'histSurvive', bonds: true, reRank: false, fields: ['bondYears', 'bondGlideYears'], budget: 3 });
    console.log(`history-search pair: ranked ${r.ranked}, settings ${JSON.stringify(r.settings)}, changed ${JSON.stringify(r.changed)}, winner ${r.winner}`);
    c.expect(r.ranked).toBe(3);
    c.expect(r.searched).toStrictEqual(['bondYears', 'bondGlideYears']);
    c.expect([r.settings.bondYears, r.settings.bondGlideYears]).toStrictEqual([2, 5]);
    c.expect(r.changed).toStrictEqual(['bondGlideYears']);
  }));

// Bond reserve Step 4 (H7): a held plan's reserve is searched for its glide alone. The household of index 24 (4.5% renter retires now single) held at its own 5
// reserve years, glide 0, ranked on histSurvive: candidate 0 is glide 0, then glide 5 is tried and wins (found by running the search,
// 2026-12-12).
it('a held plan can pick glide 5: the glide alone is searched, the size kept', async () =>
  timed('held glide', async () => {
    const S = await setup();
    const h = drawHouseholds()[24];
    c.expect(h.name).toBe('4.5% renter retires now single');
    await S.w.setState({ ...h.patch, bondStart: 'held', bondGlideYears: 0 });
    const { r } = await S.search({ ranking: 'histSurvive', bonds: true, reRank: false, fields: ['bondGlideYears'], budget: 3 });
    c.expect(r.ranked).toBe(2);
    c.expect(r.searched).toStrictEqual(['bondGlideYears']);
    c.expect([r.settings.bondYears, r.settings.bondGlideYears]).toStrictEqual([5, 5]);
    c.expect(r.changed).toStrictEqual(['bondGlideYears']);
  }));

// ---- Bond reserve Step 6, PR 2: the owned-bonds floor (N6, owner O2), the near shapes and `next` (O3, O4) ----

// The floor household: "4.5% renter retires now single" (draw households, index 24; Build, no bridge, retiring at 65, gross
// sizing) at a 2-year reserve with the new defaults' glide, trigger and cap (5, 10, 20). The bondNowTradPct slider is set from the
// household's own reserveYearToday (a standard run at its 2 years), so the owned bonds equal about `years` reserve years.
const FLOOR_IDX = 28;
const FLOOR_BASE = () => ({ ...drawHouseholds()[FLOOR_IDX].patch, bondYears: 2, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 });
async function floorPatch(S, years) {
  const base = FLOOR_BASE();
  await S.w.setState(base);
  const y = (await engine(S.w)).simulateRaw().reserveYearToday;
  return { ...base, bondNowTradPct: Math.round(((years * y) / base.trad401kA) * 100) };
}
const shapeKey = (x) => `${x.bondYears}/${x.bondGlideYears}`;

// About 0.2 s (a standard run per size tried). About 3.4 reserve years owned are held at 5 (3 is too small); about 1.5 at 2; with
// no slider, a held plan or no reserve the floor is 0; owning more than 8 years (the whole traditional balance) keeps the user's
// own size (4), not 8.
it('bondFloorOf: the smallest listed size that holds the owned bonds, 0 without them, the own size above the list', async () =>
  timed('floor of', async () => {
    const S = await setup();
    c.expect(drawHouseholds()[FLOOR_IDX].name).toBe('4.5% renter retires in 5 single');
    const floorAt = async (patch) => {
      await S.w.setState(patch);
      const ctx = await S.w.ctx();
      return S.hs.bondFloorOf(ctx, ctx.inputs);
    };
    const p34 = await floorPatch(S, 3.4),
      p15 = await floorPatch(S, 1.5);
    c.expect(await floorAt(p34)).toBe(5);
    c.expect(await floorAt(p15)).toBe(2);
    c.expect(await floorAt(FLOOR_BASE())).toBe(0);
    c.expect(await floorAt({ ...p34, bondStart: 'held' })).toBe(0);
    c.expect(await floorAt({ ...p34, bondYears: 0 })).toBe(0);
    // the whole traditional balance in bonds: more than 8 reserve years (some of it above the reserve at 8), so the own size 4
    const all = { ...FLOOR_BASE(), bondYears: 4, bondNowTradPct: 100 };
    await S.w.setState({ ...all, bondYears: 8 });
    const above8 = (await engine(S.w)).simulateRaw().ownedAbove;
    c.expect(above8.trad + above8.roth + above8.taxable > 2).toBe(true);
    c.expect(await floorAt(all)).toBe(4);
  }));

// Pure, on hand-built inputs (well under 0.1 s): the floor drops every size below it and the 0-year pair.
it('bondPairsFor with a floor: no size below it, no 0-year pair; floor 0 is the default', async () => {
  const S = await setup();
  const P = (bondYears, bondGlideYears) => ({ bondYears, bondGlideYears });
  c.expect(S.hs.bondPairsFor(P(2, 5), P(2, 5), 5).map(shapeKey)).toStrictEqual(['5/0', '5/5', '7/0', '7/5', '8/0', '8/5']);
  c.expect(S.hs.bondPairsFor(P(4, 3), P(8, 5), 0)).toStrictEqual(S.hs.bondPairsFor(P(4, 3), P(8, 5)));
  // the inputs' own size at the floor is kept; the incumbent's pair is still left out
  c.expect(S.hs.bondPairsFor(P(4, 3), P(4, 3), 4).map(shapeKey)).toStrictEqual(['4/0', '4/5', '5/0', '5/3', '5/5', '7/0', '7/3', '7/5', '8/0', '8/3', '8/5']);
});

// About 0.9 s. Review Focus 1: the 3.4-year household at its own 2 years: candidate 0 stays at (2, 5), the pairs start at the floor
// (5), so at most candidate 0 and the 6 pairs are ranked (only the bond fields are searched: every point at the same other
// settings), and no shape below the floor is named but candidate 0's own.
it('the floored search: no size below the floor but candidate 0 own shape', async () =>
  timed('floored search', async () => {
    const S = await setup();
    await S.w.setState(await floorPatch(S, 3.4));
    const { r, steps } = await S.search({ ranking: 'histSurvive', bonds: true, reRank: false, fields: ['bondYears', 'bondGlideYears'], budget: 20 });
    c.expect(r.floor).toBe(5);
    c.expect([r.ranked, r.budgetHit]).toStrictEqual([7, false]);
    c.expect(r.shapes.map(shapeKey)).toStrictEqual(['2/5', '5/0', '5/5', '7/0', '7/5', '8/0', '8/5']);
    const ok = (x) => x.bondYears >= 5 || shapeKey(x) === '2/5';
    c.expect(r.shapes.every((x) => ok(x) && x.isYours === (shapeKey(x) === '2/5'))).toBe(true);
    c.expect(r.near.every(ok)).toBe(true);
    c.expect(r.next === null || ok(r.next)).toBe(true);
    c.expect(r.settings.bondYears >= 5 || r.settings.bondYears === 2).toBe(true);
    c.expect(r.near.length >= 1).toBe(true);
    c.expect(steps.every((s) => s.done <= s.estimate)).toBe(true);
  }));

// The near set and `next` (O3): "3.5% owner retires now single" (draw households, index 6) at the new defaults (4 years over 5,
// trigger 10, cap 20), histSurvive, the pair alone, reRank false. Found by a scratch scan of the 48 draw households at 4g5, both
// rankings (2026-12-15): here candidate 0 (4, 5) wins with several other shapes near it (Review Focus 4) and a `next` outside
// them; picked as one of the fastest such searches. About 1.1 s.
it('near and next: the shapes the winner does not beat materially, and the best of the rest', async () =>
  timed('near', async () => {
    const S = await setup();
    const { historyBetter } = await S.w.load('shared/core/analysis/history-rank.js');
    const h = drawHouseholds()[6];
    c.expect(h.name).toBe('3.5% owner retires now single');
    await S.w.setState({ ...h.patch, bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 });
    const ranking = 'histSurvive';
    const { r } = await S.search({ ranking, bonds: true, reRank: false, fields: ['bondYears', 'bondGlideYears'], budget: 100 });
    const w = r.stats.winner,
      win = shapeKey(r.settings);
    c.expect([r.winner, r.budgetHit, r.floor]).toStrictEqual(['auto', false, 0]);
    // an automatic winner is its own reference (O3): the same stats object
    c.expect(r.nearRef.kind).toBe('winner');
    c.expect(r.nearRef.stats).toBe(w);
    const ref = r.nearRef.stats;
    // the winner's own shape is near, with the reference's stats
    c.expect(r.near.find((x) => shapeKey(x) === win).stats).toBe(ref);
    c.expect(r.near.length >= 2).toBe(true);
    c.expect(r.near).toStrictEqual(r.shapes.filter((x) => x.near));
    c.expect(r.near.every((x) => x.eligible && !historyBetter(ranking, ref, x.stats, true))).toBe(true);
    c.expect(r.next !== null && !r.near.some((x) => shapeKey(x) === shapeKey(r.next))).toBe(true);
    c.expect(historyBetter(ranking, ref, r.next.stats, true)).toBe(true);
    c.expect(r.shapes.some((o) => o.eligible && !o.near && historyBetter(ranking, o.stats, r.next.stats, false))).toBe(false);
    // O6: no eligible shape beats the winner materially
    c.expect(r.shapes.some((o) => o.eligible && historyBetter(ranking, o.stats, w, true))).toBe(false);
    // exactly the user's shape (4, 5) is theirs
    c.expect(r.shapes.filter((x) => x.isYours).map(shapeKey)).toStrictEqual(['4/5']);
  }));

// About 1.8 s. Review Focus 5: an early status, a search with no bond field (conversions only) and a budget hit name no shape.
it('no shapes: the early statuses, a conversions-only search and a budget hit', async () =>
  timed('no shapes', async () => {
    const S = await setup();
    const none = (r) => [r.near, r.shapes, r.next, r.nearRef];
    for (const [status, patch] of [
      ['scenario', { ...MAT, marketScenario: SPELL }],
      ['off', { ...MAT, cliffGuardEnabled: false }],
    ]) {
      await S.w.setState(patch);
      const { r } = await S.search({ ranking: 'histWorst', bonds: true });
      c.expect([r.status, r.floor, ...none(r)], status).toStrictEqual([status, 0, [], [], null, null]);
    }
    await S.w.setState(MAT);
    // bonds: false (the old default): the case is about a conversions-only search, which has no shapes
    let { r } = await S.search({ ranking: 'histWorst', budget: 3, reRank: false, bonds: false });
    c.expect([r.searched, r.budgetHit, r.floor, ...none(r)]).toStrictEqual([['rothConvEnabled'], false, 0, [], [], null, null]);
    ({ r } = await S.search({ ranking: 'histSurvive', budget: 2, reRank: false, bonds: true }));
    c.expect([r.budgetHit, ...none(r)]).toStrictEqual([true, [], [], null, null]);
  }));

// About 0.3 s. A held plan's shapes are its glides at its held size: the 'held glide' case's household (index 24), held at 5 years.
it('a held plan: the shapes are the glides at the held size', async () =>
  timed('held shapes', async () => {
    const S = await setup();
    const h = drawHouseholds()[24];
    await S.w.setState({ ...h.patch, bondStart: 'held', bondGlideYears: 0 });
    const { r } = await S.search({ ranking: 'histSurvive', bonds: true, reRank: false, fields: ['bondGlideYears'], budget: 3 });
    c.expect([r.floor, r.ranked, r.shapes.map(shapeKey)]).toStrictEqual([0, 2, ['5/0', '5/5']]);
    c.expect(r.shapes.filter((x) => x.isYours).map(shapeKey)).toStrictEqual(['5/0']);
    c.expect(r.near.some((x) => shapeKey(x) === shapeKey(r.settings))).toBe(true);
  }));

// The shapes after the re-rank (O3, revised 2026-12-15: the automatic plan at the winner's settings): "4.5% renter retires now
// single" (draw households, index 24) at the new defaults, histWorst, the pair alone, reRank on. A scratch scan of the 48 draw
// households at 4g5 with the re-rank on (2026-12-15) found one of Optimize's trial plans winning in most searches; this is among the
// fastest. The shapes are classified again after the re-rank against the reference, the automatic plan at the trial's settings
// (kind 'auto'): the winner's own shape carries that point's stats, not the trial's. The re-rank ranks trials, so the last step's
// estimate is the final count. About 1.6 s.
it('near after the re-rank: a trial winner, the reference is the automatic plan at its settings', async () =>
  timed('near re-rank', async () => {
    const S = await setup();
    const { historyBetter } = await S.w.load('shared/core/analysis/history-rank.js');
    const h = drawHouseholds()[24];
    c.expect(h.name).toBe('4.5% renter retires now single');
    await S.w.setState({ ...h.patch, bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 });
    const ranking = 'histWorst';
    const { r, steps } = await S.search({ ranking, bonds: true, reRank: true, fields: ['bondYears', 'bondGlideYears'], budget: 100 });
    c.expect([r.winner, r.budgetHit]).toStrictEqual(['trial', false]);
    const own = r.shapes.find((x) => shapeKey(x) === shapeKey(r.settings));
    c.expect(r.nearRef.kind).toBe('auto');
    c.expect(r.nearRef.stats).toBe(own.stats);
    c.expect(own.stats === r.stats.winner).toBe(false);
    const ref = r.nearRef.stats;
    // the near list is built from the reference: the winner's own shape, and every eligible shape it does not beat materially
    c.expect(own.near).toBe(true);
    c.expect(r.near).toStrictEqual(r.shapes.filter((x) => x.near));
    c.expect(r.shapes.every((x) => x.near === (x.eligible && !historyBetter(ranking, ref, x.stats, true)))).toBe(true);
    c.expect(r.next === null || historyBetter(ranking, ref, r.next.stats, true)).toBe(true);
    c.expect(steps.every((s) => s.done <= s.estimate)).toBe(true);
    c.expect(steps[steps.length - 1].estimate).toBe(r.ranked);
  }));

// The estimate through a near phase that ranks (O4): "4.5% renter retires in 3 single" (draw households, index 26; index 40 until V287) owning about 3.4
// reserve years at its own 2 years (floor 5), the pair and the split searched, reRank off. Found by a scratch scan (2026-12-15): the
// split moves to 0, so candidate 0's own shape (2, 5), below the floor, is first ranked at the new split by the near phase, the last
// ranking of the search; the last step's estimate is the final count. About 1.6 s.
it('the estimate through a near phase that ranks: the last step is the final count', async () =>
  timed('near estimate', async () => {
    const S = await setup();
    const h = drawHouseholds()[26];
    c.expect(h.name).toBe('4.5% renter retires in 3 single');
    const base = { ...h.patch, bondYears: 2, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 };
    await S.w.setState(base);
    const y = (await engine(S.w)).simulateRaw().reserveYearToday;
    await S.w.setState({ ...base, bondNowTradPct: Math.round(((3.4 * y) / base.trad401kA) * 100) });
    const { r, steps } = await S.search({ ranking: 'histWorst', bonds: true, reRank: false, fields: ['bondYears', 'bondGlideYears', 'bondTradPct'], budget: 100 });
    c.expect([r.floor, r.budgetHit]).toStrictEqual([5, false]);
    c.expect(r.changed.includes('bondTradPct')).toBe(true);
    c.expect(r.shapes.filter((x) => x.isYours).map(shapeKey)).toStrictEqual(['2/5']);
    c.expect(steps.every((s) => s.done <= s.estimate)).toBe(true);
    c.expect(steps[steps.length - 1].estimate).toBe(r.ranked);
  }));

// The reference of an applied plan (O3, revised): MEMO66's Optimize winner (not the automatic plan) stored as a fresh histSurvive plan
// is candidate 0 ('current'). Its shapes are ranked with the automatic plan, so the reference is the point at the winner's shape (the
// automatic plan at the current settings, candidate 1's), not the applied plan's own stats: kind 'auto', and the shape's entry of
// `shapes` carries those stats. The pair alone, reRank false.
it('nearRef of an applied plan: kind auto, the automatic plan at the winner\'s shape', async () =>
  timed('near ref current', async () => {
    const S = await setup();
    await S.w.setState(MEMO66);
    const opt = S.optimizePlan(await S.w.ctx());
    c.expect(opt.winner).toBe('search');
    await S.w.setState({ ...MEMO66, storedPlan: S.histPlan(opt.plan, 'histSurvive') });
    const { r } = await S.search({ ranking: 'histSurvive', bonds: true, reRank: false, fields: ['bondYears', 'bondGlideYears'], budget: 100 });
    c.expect([r.winner, r.changed, r.budgetHit]).toStrictEqual(['current', [], false]);
    const own = r.shapes.find((x) => shapeKey(x) === shapeKey(r.settings));
    c.expect(r.nearRef.kind).toBe('auto');
    c.expect(r.nearRef.stats).toBe(own.stats);
    c.expect(r.nearRef.stats === r.stats.winner).toBe(false);
    c.expect(own.near).toBe(true);
  }));
