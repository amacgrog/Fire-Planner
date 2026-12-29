// The cliff plan's conversion bracket in the engine (Batch 5 step 3a, spec A4): solveRothConversion resolves the override map,
// then the plan's bracket (only when the plan was made for the user's bracket, `bracketFrom`), then
// the setting; `apply` and `choose` read it alike. And the run's first home-equity draw age (`homeDrawAge`, non-enumerable).
// The engine tests run through usPlan(w).runPlanMode with an explicit plan mode (no planning). The search tests (computeCliffPlan
// over BRACKET_CANDIDATES, ranked by bracketCandidateBetter) turn the search on in a fresh world per test (it ships off).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { usPlan, usOptimizer } from '../helpers/us-plan.js';
import { makeCounter } from '../helpers/count.js';
import { GAP_CASES, scanHouseholds } from '../helpers/scan-grid.mjs';

// picked at the retire-now build (bond reserve Step 4)
// `on` false (bond reserve Step 4 Task 4a): the production path (the switch off), for the identities.
const pickedWorld = async (on = true) => { const w = await world(); if (on) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const c = makeCounter();
// the gap table's couple 62 (GAP_CASES), IRMAA (CA), converting from 62 to 74 at the 22% setting, both living to 100. bondYears 0: these cases
// are about the bracket search, not the bond reserve; with 5 reserve years (the old default) the maintained reserve (Batch 5 step 5b) leaves CA's
// 22% as the best bracket (no higher bracket kept), so the reserve is switched off to keep the household that shows the property.
const CA = { ...GAP_CASES.find((g) => g.name === 'couple 62, IRMAA (CA)').patch(100, 100), bondYears: 0 };
// The gap table's couple 58, trad-heavy, ACA (NY), converting from 58 to 74 at 22%, both living to 100.
const NY = GAP_CASES.find((g) => g.name === 'couple 58, trad-heavy, ACA (NY)').patch(100, 100);
const PLAIN = { intents: {}, family: 'none' };
const AT24 = { intents: {}, family: 'none', bracket: 24, bracketFrom: 22 };
// A couple, both 58 and retired, filing single until A is 60, then jointly; conversions 58-64; 1,500,000 traditional (900k A, 600k B).
const MARRY = {
  singlePerson: false, filingStatus: 'single', marryLater: true, marriageAgeA: 60, ageA: 58, ageB: 58, retireAgeA: 58, retireAgeB: 58,
  rothConvEnabled: true, rothConvStartAge: 58, rothConvEndAge: 64, tradIraA: 0, tradIraB: 0, trad401kA: 900000, trad401kB: 600000,
};
// No money anywhere but the house (the default home, 450,000, against a 300,000 mortgage); retired at 48 with no income, so the
// spending is drawn from the first year.
const BROKE = {
  ageA: 48, ageB: 43, retireAgeA: 48, retireAgeB: 43, incomeA: 0, incomeB: 0, taxable: 0, cash: 0, tradIraA: 0, tradIraB: 0, trad401kA: 0,
  trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, tenure: 'own', homeValue: 450000, mortgagePrincipal: 300000, mortgage: 300000,
};

async function setup(patch, on = true) {
  const w = await pickedWorld(on);
  await w.setState(patch);
  return { w, P: await usPlan(w) };
}

it('plan bracket honoured: a plan carrying 24% made for 22% runs as the 24% setting', async () => {
  const { w, P } = await setup(CA);
  const plan24 = P.runPlanMode({ planMode: 'apply', plan: AT24 }).rows;
  const plain22 = P.runPlanMode({ planMode: 'apply', plan: PLAIN }).rows;
  await w.setState({ ...CA, rothConvBracket: 24 });
  const plain24 = P.runPlanMode({ planMode: 'apply', plan: PLAIN }).rows;
  c.expect(plan24).toStrictEqual(plain24);
  // the bracket matters for this household (the test is not vacuous)
  c.expect(plan24[0].conversionAmount > plain22[0].conversionAmount).toBe(true);
});

it('bracketFrom mismatch: a plan made for 12% is ignored at the 22% setting', async () => {
  const { P } = await setup(CA);
  const stale = P.runPlanMode({ planMode: 'apply', plan: { intents: {}, family: 'none', bracket: 24, bracketFrom: 12 } }).rows;
  const plain22 = P.runPlanMode({ planMode: 'apply', plan: PLAIN }).rows;
  c.expect(stale).toStrictEqual(plain22);
});

it('override map wins over the plan bracket', async () => {
  const { w, P } = await setup(CA);
  const O = await usOptimizer(w);
  O.setRothOverride(new Map([[62, 12]]));
  const pinned = P.runPlanMode({ planMode: 'apply', plan: AT24 }).rows;
  O.setRothOverride(null);
  const plan24 = P.runPlanMode({ planMode: 'apply', plan: AT24 }).rows;
  await w.setState({ ...CA, rothConvBracket: 12 });
  const plain12 = P.runPlanMode({ planMode: 'apply', plan: PLAIN }).rows;
  c.expect(pinned[0].conversionAmount).toBe(plain12[0].conversionAmount);
  c.expect(pinned[0].conversionAmount < plan24[0].conversionAmount).toBe(true);
});

// The CA couple records no intent at any bracket; the NY couple (two ACA stay-unders) pins it with intents.
// With the switch on and off (Task 4a): the replay is an identity; the NY couple's intents (not vacuous) are the picked household's.
it.each([true, false])('apply reproduces choose with the plan bracket (switch on: %s)', async (on) => {
  for (const [patch, withIntents] of [[CA, false], [NY, true]]) {
    const { P } = await setup(patch, on);
    const chosen = P.runPlanMode({ planMode: 'choose', plan: AT24 });
    if (on && withIntents) c.expect(Object.keys(chosen.intents).length > 0).toBe(true);
    const applied = P.runPlanMode({ planMode: 'apply', plan: { intents: chosen.intents, family: 'all', bracket: 24, bracketFrom: 22 } });
    c.expect(applied.rows).toStrictEqual(chosen.rows);
  }
});

// With the switch on and off (Task 4a): the plan bracket equals the setting (an identity); the conversions growing at 24% are the
// picked household's (switch on only).
it.each([true, false])('filing change: the plan bracket across a marriage equals the 24% setting (switch on: %s)', async (on) => {
  const { w, P } = await setup(MARRY, on);
  const plan24 = P.runPlanMode({ planMode: 'apply', plan: AT24 }).rows;
  const plain22 = P.runPlanMode({ planMode: 'apply', plan: PLAIN }).rows;
  await w.setState({ ...MARRY, rothConvBracket: 24 });
  const plain24 = P.runPlanMode({ planMode: 'apply', plan: PLAIN }).rows;
  c.expect(plan24).toStrictEqual(plain24);
  if (!on) return;
  // a single-return year (58) and a joint year (60) both convert more at 24%
  c.expect(plan24[0].conversionAmount > plain22[0].conversionAmount).toBe(true);
  c.expect(plan24[2].conversionAmount > plain22[2].conversionAmount).toBe(true);
});

it('homeDrawAge: an owner with no money draws on the house at once; a renter and a funded owner never', async () => {
  const { w, P } = await setup(BROKE);
  const owner = P.runPlanMode({ planMode: 'off' }).sim;
  c.expect(owner.homeDrawAge).toBe(48);
  c.expect(owner.depletedAge > 48).toBe(true);
  await w.setState({ ...BROKE, tenure: 'rent' });
  const renter = P.runPlanMode({ planMode: 'off' }).sim;
  c.expect(renter.homeDrawAge).toBe(null);
  c.expect(renter.depletedAge).toBe(48);
  await w.setState({ ...BROKE, taxable: 5000000 });
  const funded = P.runPlanMode({ planMode: 'off' }).sim;
  c.expect(funded.homeDrawAge).toBe(null);
  c.expect(funded.depletedAge).toBe(null);
});

it('no snapshot field: homeDrawAge is not enumerable', async () => {
  const { P } = await setup(BROKE);
  const sim = P.runPlanMode({ planMode: 'off' }).sim;
  c.expect(Object.keys(sim).includes('homeDrawAge')).toBe(false);
  c.expect(Object.prototype.hasOwnProperty.call(sim, 'homeDrawAge')).toBe(true);
});

// ---- The search (spec A2, A3) ----
// The plan and report of computeCliffPlan for `patch` in a fresh world, the search switched on unless `searchOff`.
async function plan(patch, { searchOff = false, opts } = {}) {
  const w = await pickedWorld();
  (await w.load('us/core/test-hooks.js')).testHooks.testBracketSearchOff = searchOff;
  await w.setState(patch);
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  return computeCliffPlan(await w.ctx(), opts);
}
const threshold = (v) => Math.max(1, 0.001 * Math.abs(v));
const depOf = (d) => (d === null ? Infinity : d);
const keptOf = (report) => report.brackets.find((b) => b.bracket === report.keptBracket);

it('bracketCandidateBetter: depletion, then the first home draw, then the score by more than the threshold', async () => {
  const w = await pickedWorld();
  const { bracketCandidateBetter: better } = await w.load('us/core/cliff-plan/solver.js');
  const at = (depletedAge, homeDrawAge, score) => ({ depletedAge, homeDrawAge, score });
  c.expect(better(at(91, null, 0), at(90, null, 1e9))).toBe(true); // later depletion wins whatever the value
  c.expect(better(at(89, null, 2e9), at(90, null, 0))).toBe(false); // earlier depletion never wins
  c.expect(better(at(90, 85, 0), at(90, 80, 1e9))).toBe(true); // equal depletion, later home draw wins
  c.expect(better(at(90, null, 0), at(90, 80, 1e9))).toBe(true); // never drawing on the house is latest
  c.expect(better(at(95, 70, 2e6), at(90, 80, 1e6))).toBe(false); // an earlier home draw never wins, even depleting later
  c.expect(better(at(null, null, 1001000), at(null, null, 1000000))).toBe(false); // exactly 0.1%: not a win
  c.expect(better(at(null, null, 1001000.01), at(null, null, 1000000))).toBe(true); // one cent more: a win
  c.expect(better(at(null, null, 100.5), at(null, null, 100))).toBe(false); // the $1 floor
  c.expect(better(at(null, null, 101.01), at(null, null, 100))).toBe(true);
  c.expect(better(at(null, null, 0), at(90, null, 1e6))).toBe(true); // null depletion beats 90
});

it('home draw blocks: a richer candidate that draws on the house at 80 never replaces one that never does', async () => {
  const w = await pickedWorld();
  const { bracketCandidateBetter } = await w.load('us/core/cliff-plan/solver.js');
  c.expect(bracketCandidateBetter({ depletedAge: null, homeDrawAge: 80, score: 2e6 }, { depletedAge: null, homeDrawAge: null, score: 1e6 })).toBe(false);
});

it('search order and report: the user bracket first, then the others ascending; the kept bracket owns the family report', async () => {
  const { plan: p, report } = await plan(CA);
  c.expect(report.brackets.map((b) => b.bracket)).toStrictEqual([22, 10, 12, 24, 32, 35]);
  c.expect(Object.keys(report.brackets[0])).toStrictEqual(['bracket', 'family', 'intents', 'depletedAge', 'homeDrawAge', 'value', 'cost', 'score']);
  c.expect(report.searched).toBe(true);
  const kept = keptOf(report);
  c.expect(p.bracket).toBe(report.keptBracket);
  c.expect(p.bracketFrom).toBe(22);
  c.expect(p.family).toBe(kept.family);
  c.expect(report.kept).toBe(kept.family);
  const fam = report.candidates[report.keptIndex];
  c.expect(fam.family).toBe(report.kept);
  c.expect([fam.depletedAge, fam.value, fam.cost, fam.intents]).toStrictEqual([kept.depletedAge, kept.value, kept.cost, kept.intents]);
  // every bracket that depletes and first draws on the house with the kept one is worth at most the kept value plus the threshold
  const over = report.brackets.filter((b) => b.depletedAge === kept.depletedAge && b.homeDrawAge === kept.homeDrawAge && b.value > kept.value + threshold(kept.value));
  c.expect(over).toStrictEqual([]);
});

it('CA at 100 keeps a higher bracket, worth more than the 22% plan by more than the threshold', async () => {
  const { report } = await plan(CA);
  const b22 = report.brackets[0];
  c.expect(report.keptBracket > 22).toBe(true);
  c.expect(keptOf(report).value > b22.value + threshold(b22.value)).toBe(true);
});

it('skipped: conversions off, no window age in the plan, bracketSearchOff; the guard off; search: false', async () => {
  const skips = [
    [{ ...CA, rothConvEnabled: false }, {}],
    [{ ...CA, rothConvStartAge: 50, rothConvEndAge: 55 }, {}],
    [CA, { searchOff: true }],
  ];
  for (const [patch, o] of skips) {
    const { plan: p, report } = await plan(patch, o);
    c.expect(report.brackets.length).toBe(1);
    c.expect(p.bracket === p.bracketFrom).toBe(true);
  }
  // a plan the search does not apply to is final even after search: false
  c.expect((await plan({ ...CA, rothConvEnabled: false }, { opts: { search: false } })).report.searched).toBe(true);
  c.expect(await plan({ ...CA, cliffGuardEnabled: false })).toStrictEqual({ plan: null, report: null });
  const { plan: p, report } = await plan(CA, { opts: { search: false } });
  c.expect(report.brackets.length).toBe(1);
  c.expect(report.searched).toBe(false);
  c.expect([p.bracket, p.bracketFrom, report.keptBracket]).toStrictEqual([22, 22, 22]);
});

// ---- The objective, the even bracket ranking and the `off` memo (Batch 5 step 4a, Task 3) ----
const TX = GAP_CASES.find((g) => g.name === 'early ACA single (TX)').patch(100, 100);
const byBracket = (brackets) => [...brackets].sort((a, b) => a.bracket - b.bracket);

// Neither gap household's strict-win kept bracket depends on the setting (12% and 22% keep the same one); this scan-grid
// household's does (12% keeps 12, 22% keeps 22), so the even rank is tested where it matters.
const GRID_MOVER = scanHouseholds({ conversions: true, mode: 'default' }).find(
  (h) => h.name === 'couple, MFJ; age 52; 401(k) 250k A + 250k B; taxable 300k; spending 130k; elections none; conversions on'
).patch;

it('rankEvenly: the kept bracket does not depend on the setting (CA, TX, a grid household); the strict-win default does', async () => {
  let strictDiffers = false;
  for (const h of [CA, TX, GRID_MOVER]) {
    const even = [],
      strict = [];
    for (const from of [12, 22]) {
      const e = await plan({ ...h, rothConvBracket: from }, { opts: { rankEvenly: true, tieBracket: 22 } });
      c.expect(e.report.brackets.length).toBe(6); // the search ran
      c.expect([e.plan.bracket, e.plan.bracketFrom]).toStrictEqual([e.report.keptBracket, from]);
      even.push(e);
      strict.push((await plan({ ...h, rothConvBracket: from })).report.keptBracket);
    }
    c.expect(even[0].report.keptBracket).toBe(even[1].report.keptBracket);
    // every bracket's best is the same whatever the setting
    c.expect(byBracket(even[0].report.brackets)).toStrictEqual(byBracket(even[1].report.brackets));
    if (strict[0] !== strict[1]) strictDiffers = true;
  }
  c.expect(strictDiffers).toBe(true);
});

it('objective lifetimeCost: CA keeps the bracket with the latest depletion, then home draw, then the lowest cost', async () => {
  const { plan: p, report } = await plan(CA, { opts: { objective: 'lifetimeCost', rankEvenly: true } });
  c.expect(report.brackets.length).toBe(6);
  for (const b of report.brackets) c.expect(b.score).toBe(b.cost === 0 ? 0 : -b.cost);
  let best = report.brackets[0];
  for (const b of report.brackets.slice(1)) {
    const bd = depOf(b.depletedAge),
      kd = depOf(best.depletedAge),
      bh = depOf(b.homeDrawAge),
      kh = depOf(best.homeDrawAge);
    if (bd > kd || (bd === kd && (bh > kh || (bh === kh && b.cost < best.cost)))) best = b;
  }
  c.expect(report.keptBracket).toBe(best.bracket);
  c.expect(p.bracket).toBe(best.bracket);
  // no other bracket ties it within the threshold (the lowest cost decides, not the tie rule)
  const near = report.brackets.filter((b) => b !== best && b.depletedAge === best.depletedAge && b.homeDrawAge === best.homeDrawAge && b.cost - best.cost <= threshold(best.cost));
  c.expect(near).toStrictEqual([]);
});

// BROKE pays no tax; with no healthcare cost either (before and on Medicare) its lifetime tax + healthcare is exactly 0.
it('a lifetime cost of exactly 0 scores 0, not -0 (a household with no tax and no healthcare cost)', async () => {
  const { report } = await plan({ ...BROKE, healthcare: 0, medicareYearly: 0 }, { opts: { objective: 'lifetimeCost' } });
  const b = report.brackets[0];
  c.expect(b.cost).toBe(0);
  c.expect(Object.is(b.score, 0)).toBe(true);
});

it('offMemo: one entry per bracket searched, and a second call (also with another mult) gives the same results', async () => {
  const w = await pickedWorld();
  (await w.load('us/core/test-hooks.js')).testHooks.testBracketSearchOff = false;
  await w.setState(CA);
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  const memo = new Map();
  const first = computeCliffPlan(await w.ctx(), { offMemo: memo });
  c.expect([...memo.keys()].sort((a, b) => a - b)).toStrictEqual([10, 12, 22, 24, 32, 35]);
  const held = memo.get(24);
  c.expect(computeCliffPlan(await w.ctx(), { offMemo: memo })).toStrictEqual(first);
  c.expect(computeCliffPlan(await w.ctx())).toStrictEqual(first);
  c.expect(memo.size).toBe(6);
  c.expect(memo.get(24)).toBe(held); // reused, not recomputed
  const mult = [0.5, 1, 1.5];
  c.expect(computeCliffPlan(await w.ctx(), { mult, offMemo: memo })).toStrictEqual(computeCliffPlan(await w.ctx(), { mult }));
});

it('bracketEvenBest: depletion, then the home draw, then the score; ties to tieBracket, else the lowest bracket in any order', async () => {
  const w = await pickedWorld();
  const { bracketEvenBest } = await w.load('us/core/cliff-plan/solver.js');
  const at = (bracket, depletedAge, homeDrawAge, score) => ({ bracket, depletedAge, homeDrawAge, score });
  // 24 has the top score; 12 is within 0.1% of it (1000 of 1000500); 32 is not; 10 depletes; 35 draws on the house
  const list = [at(22, null, null, 998000), at(24, null, null, 1000500), at(12, null, null, 999600), at(32, null, null, 999400), at(10, 90, null, 9e9), at(35, null, 80, 9e9)];
  c.expect(bracketEvenBest(list, 22).bracket).toBe(12);
  c.expect(bracketEvenBest([...list].reverse(), 22).bracket).toBe(12);
  c.expect(bracketEvenBest(list, null).bracket).toBe(12);
  c.expect(bracketEvenBest(list, 24).bracket).toBe(24); // tieBracket inside the tie
  c.expect(bracketEvenBest(list, 32).bracket).toBe(12); // tieBracket outside the threshold is ignored
  // exactly the threshold is a tie; a cent past it is not
  c.expect(bracketEvenBest([at(24, null, null, 1000000), at(22, null, null, 999000)], null).bracket).toBe(22);
  c.expect(bracketEvenBest([at(24, null, null, 1000000), at(22, null, null, 998999.99)], null).bracket).toBe(24);
  // the later depletion wins whatever the score, then the later home draw (null: never)
  c.expect(bracketEvenBest([at(12, 90, null, 9e9), at(24, 91, 60, 0)], null).bracket).toBe(24);
  c.expect(bracketEvenBest([at(12, 90, 70, 9e9), at(24, 90, null, 0)], null).bracket).toBe(24);
  c.expect(bracketEvenBest([at(35, null, null, 5)], 22).bracket).toBe(35);
});

it("never earlier: the scan grid's first 24 converting households never deplete or first draw on the house earlier", async () => {
  for (const h of scanHouseholds({ conversions: true, mode: 'default' }).slice(0, 24)) {
    const { report } = await plan(h.patch);
    const user = report.brackets[0],
      kept = keptOf(report);
    c.expect(depOf(kept.depletedAge) >= depOf(user.depletedAge)).toBe(true);
    c.expect(depOf(kept.homeDrawAge) >= depOf(user.homeDrawAge)).toBe(true);
  }
}, 120000);

// ---- The user bracket's sized plan (bond reserve follow-ups PR B) ----
// The scan grid's first converting household (MFJ 52, 401(k) 250k + 250k, taxable 300k, spending 60k, no elections) in RI with
// the bond reserve held: stage 0 keeps another bracket than the user's 22%, but the user's bracket sized lasts longer than that
// bracket sized, so the kept plan must be the user's sized plan (the search's promise: never earlier than search off, which sizes
// the user's bracket). Relations between two plannings, never engine literals (rule 6).
// Medicaid declined: picked when a retired couple paid the full premium under the Medicaid line from 2027 (before US V335).
const RI_HELD = { ...scanHouseholds({ conversions: true })[0].patch, stateTax: 'ri', bondStart: 'held', medicaidWhenEligible: false };
const keptCand = (report) => report.candidates[report.keptIndex];
const SIZED_KEYS = ['proposed', 'tried', 'accepted', 'budgetHit', 'kept', 'convIntents', 'noneProposed', 'noneTried', 'allNoneTried', 'allNoneAges', 'userTried', 'userKept', 'noConvTried', 'noConvKept', 'starts', 'refine'];

it("sized user bracket: the kept plan never runs out or first draws on the house earlier than search off's (RI, held)", async () => {
  const on = await plan(RI_HELD),
    off = await plan(RI_HELD, { searchOff: true });
  const k = keptCand(on.report),
    u = keptCand(off.report);
  c.expect(depOf(k.depletedAge) >= depOf(u.depletedAge)).toBe(true);
  c.expect(depOf(k.homeDrawAge) >= depOf(u.homeDrawAge)).toBe(true);
  c.expect(on.report.sized.userTried).toBe(true);
});

it("a swap: the user's sized plan replaces the other bracket's, and the plan is search off's (RI, held)", async () => {
  const on = await plan(RI_HELD),
    off = await plan(RI_HELD, { searchOff: true });
  const from = RI_HELD.rothConvBracket;
  c.expect(on.report.sized.userKept).toBe(true);
  c.expect(on.report.keptBracket).toBe(from);
  c.expect(on.plan.bracket).toBe(from);
  // the search ran (six brackets), and the kept candidate is the user's sized plan: search off's own, and the kept bracket's entry
  c.expect(on.report.brackets.length).toBe(6);
  c.expect(on.plan).toStrictEqual(off.plan);
  c.expect(keptCand(on.report)).toStrictEqual(keptCand(off.report));
  const k = keptCand(on.report),
    e = keptOf(on.report);
  c.expect([e.family, e.depletedAge, e.homeDrawAge, e.value, e.cost]).toStrictEqual([k.family, k.depletedAge, k.homeDrawAge, k.value, k.cost]);
});

it("no user pass: the user's bracket kept at stage 0 (RI, build), or the search off", async () => {
  const build = await plan({ ...RI_HELD, bondStart: 'build' });
  c.expect(build.report.keptBracket).toBe(RI_HELD.rothConvBracket);
  c.expect(build.report.sized.userTried).toBe(false);
  c.expect(build.report.sized.userKept).toBe(false);
  const off = await plan(RI_HELD, { searchOff: true });
  c.expect(off.report.sized.userTried).toBe(false);
  c.expect(off.report.sized.userKept).toBe(false);
});

// Optimize's sized re-plannings rank the brackets evenly: the user's bracket has no priority there, so no user pass (review I2).
it('rankEvenly: no user pass', async () => {
  const even = await plan(RI_HELD, { opts: { rankEvenly: true, tieBracket: 22 } });
  c.expect(even.report.brackets.length).toBe(6);
  c.expect(even.report.sized.userTried).toBe(false);
  c.expect(even.report.sized.userKept).toBe(false);
});

it('report shape: userTried and userKept right before noConvTried', async () => {
  for (const r of [await plan(RI_HELD), await plan({ ...RI_HELD, bondStart: 'build' })]) c.expect(Object.keys(r.report.sized)).toStrictEqual(SIZED_KEYS);
});

it('userBracketStands: the other plan earlier on either age, else a strict bracketCandidateBetter win; null is never', async () => {
  const w = await pickedWorld();
  const { userBracketStands: stands, bracketCandidateBetter: better } = await w.load('us/core/cliff-plan/solver.js');
  const at = (depletedAge, homeDrawAge, score) => ({ depletedAge, homeDrawAge, score });
  c.expect(stands(at(93, 71, 0), at(92, 80, 1e9))).toBe(true); // the other runs out earlier, whatever its home draw and value
  c.expect(stands(at(90, 85, 0), at(95, 80, 1e9))).toBe(true); // the other first draws on the house earlier, though it runs out later
  c.expect(stands(at(90, null, 1001000.01), at(90, null, 1000000))).toBe(true); // equal ages, the user higher by more than 0.1%
  c.expect(stands(at(90, null, 1001000), at(90, null, 1000000))).toBe(false); // exactly 0.1%: a tie, the other stands
  c.expect(stands(at(90, 80, 1e9), at(91, 80, 0))).toBe(false); // the other later on one age, no earlier on the other
  c.expect(stands(at(90, 80, 1e9), at(90, 81, 0))).toBe(false);
  c.expect(stands(at(null, null, 0), at(95, null, 1e9))).toBe(true); // never running out is the latest
  c.expect(stands(at(95, null, 1e9), at(null, null, 0))).toBe(false);
  c.expect(stands(at(90, null, 0), at(90, 70, 1e9))).toBe(true); // never drawing on the house is the latest
  c.expect(stands(at(null, null, 5), at(null, null, 5))).toBe(false);
  // The no-conversion floor (review I1): search off ends on the candidate (89 / 86), which beats the user's sized plan (88 / 85);
  // a kept plan at another bracket (90 / 85) that the candidate does not beat would end earlier on the home draw than search off,
  // so the candidate is kept. No grid household is known to reach this at run level, so it is tested on the measures alone.
  const noConv = at(89, 86, 0),
    userSized = at(88, 85, 0),
    otherSized = at(90, 85, 0);
  c.expect(better(noConv, userSized)).toBe(true);
  c.expect(better(noConv, otherSized)).toBe(false);
  c.expect(stands(noConv, otherSized)).toBe(true);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(184); // 181 + 3: the replay and the filing change with the switch off (bond reserve Step 4 Task 4a)
});
