// The projection verdict function, the resumable room search and the Comfortable threshold.
import { it, expect, inject, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { createRequire } from 'node:module';

const { PRE_STEP6_BOND } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');

const c = makeCounter();
const EXPECTED = inject('country') === 'us' ? 107 : 96;

const ROOM = 'shared/core/analysis/spending-room.js';
const PV = 'shared/core/analysis/projection-verdict.js';
const isUS = inject('country') === 'us';
const usIt = isUS ? it : it.skip;

const DRAW = { singlePerson: true, ageA: 65, retireAgeA: 65, lifeExpectancyA: 74, incomeA: 0, inflation: 0, returnRate: 0,
  bondReturn: 0, hysaRate: 0, dividendYield: 0, healthcare: 0, medicareYearly: 0, ltcEnabled: false, ssMonthlyA: 0,
  tenure: 'rent', rent: 0, taxable: 0, cash: 0, emergencyCash: 0, bondYears: 0, trad401kA: 0,
  rothIraA: 400000, rothIraBasisA: 400000 };

async function setup(patch, taxYear) {
  const w = await world();
  if (taxYear) w.setTaxYear(taxYear);
  const state = await w.setState(patch);
  if (isUS) (await w.load('us/core/cliff-plan/planning.js')).refreshCliffPlan();
  const ctxFor = (await w.load('shared/ui/results/state-context.js')).stateContextFor();
  return { w, state, ctxFor };
}

it('comfortableThreshold', async () => {
  const w = await world();
  const { comfortableThreshold, displayRoom, VERDICT_RULES } = await w.load(ROOM);
  const T = [[0, 0], [30000, 3000], [42000, 4500], [47000, 5000], [52000, 6000]];
  for (const [base, want] of T) c.expect(comfortableThreshold(base)).toBe(want);
  for (const base of [30000, 42000, 47000, 52000]) {
    const t = comfortableThreshold(base);
    c.expect(displayRoom(t - 100) / base >= VERDICT_RULES.minRoomShare).toBe(false);
    c.expect(displayRoom(t) / base >= VERDICT_RULES.minRoomShare).toBe(true);
  }
});

usIt('the steps drain to findSpendingRoom', async () => {
  for (const spending of [30000, 45000]) {
    const { w, state, ctxFor } = await setup({ ...DRAW, spending });
    const { simulateWith } = await w.load('shared/core/projection/runs.js');
    const m = await w.load(ROOM);
    const selected = simulateWith(ctxFor(state));
    const gen = m.spendingRoomSteps(selected, state, ctxFor);
    let yields = 0, r;
    while (!(r = gen.next()).done) {
      c.expect(r.value).toBe('run');
      yields++;
    }
    c.expect(r.value).toStrictEqual(m.findSpendingRoom(selected, state, ctxFor));
    c.expect(yields).toBe(r.value.runs);
  }
});

usIt('the shown room as typed in: steps back to the amount that lasts under its own plan', async () => {
  // 400,000 over ten years with no growth is 40,000 a year: room 10,000 on 30,000
  const { w, state, ctxFor } = await setup({ ...DRAW, spending: 30000 });
  const m = await w.load(ROOM);
  // an own plan that costs `cost` a year more than the one on screen
  const own = (cost) => () => (v) => ctxFor({ ...v, spending: v.spending + cost });
  const steps = (cost) => {
    const gen = m.typedRoomSteps(10000, state, own(cost)), seen = [];
    let r;
    while (!(r = gen.next()).done) seen.push(r.value);
    return [r.value, seen.length / 2];
  };
  c.expect(steps(0)).toStrictEqual([10000, 1]);
  c.expect(steps(500)).toStrictEqual([9000, 2]);
  c.expect(steps(2500)).toStrictEqual([7000, 3]); // 10,000, 9,000, 7,000
  c.expect(steps(9999)).toStrictEqual([0, 4]); // 10,000, 9,000, 7,000, 3,000, then none
  c.expect([...m.typedRoomSteps(10000, state, own(0))]).toStrictEqual(['plan-next', 'plan']);
  const { withRoom } = await w.load(PV);
  const v = { word: 'comfortable', shareBase: 30000, room: 10400, shown: 10000, roomWithoutHome: 9500 };
  c.expect(withRoom(v, 9000)).toStrictEqual({ ...v, shown: 9000, roomWithoutHome: 9000 });
  c.expect(withRoom(v, 2500).word).toBe('tight');
  c.expect(withRoom({ ...v, word: 'tight' }, 9000).word).toBe('tight');
});

usIt('a household whose shown room runs out once typed in: the room steps back to one that lasts', async () => {
  const { household } = await import('../../helpers/random-households.mjs');
  const { w, state, ctxFor } = await setup({ ...household(410020).p, guardrailsEnabled: false }, 2027);
  const { typedRoomSteps, drainSteps, spendingVariant } = await w.load(ROOM);
  const { projectionVerdict } = await w.load(PV);
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { ownPlanContextFor } = await w.load('us/core/seam-ownPlanContextFor.js');
  const typed = (d) => { const v = spendingVariant(state, d); return simulateWith(ownPlanContextFor(v)(v)).depletedAge; };
  const { shown } = projectionVerdict(state, ctxFor),
    room = drainSteps(typedRoomSteps(shown, state, ownPlanContextFor));
  c.expect(typed(shown) !== null).toBe(true);
  c.expect(typed(room)).toBe(null);
  c.expect(room < shown && shown - room <= 1000).toBe(true);
});

async function verdict(patch) {
  const { w, state, ctxFor } = await setup({ ...DRAW, ...patch });
  const { projectionVerdict } = await w.load(PV);
  const { runs, selected, ...rest } = projectionVerdict(state, ctxFor);
  return rest;
}

usIt('projectionVerdict on DRAW', async () => {
  c.expect(await verdict({ spending: 30000 })).toStrictEqual({ word: 'comfortable', room: 10000, shown: 10000, atCap: false,
    unfixable: false, guardrails: false, cutPct: 0, depletedAge: null, shareBase: 30000, debtLeft: 0, debtExceedsAssets: false,
    homeDrawAge: null, roomWithoutHome: undefined });
  const short = await verdict({ spending: 45000 });
  c.expect(short.word).toBe('short');
  c.expect(short.room).toBe(-5000);
  c.expect((await verdict({ spending: 30000, rothIraA: 330000, rothIraBasisA: 330000 })).word).toBe('comfortable');
  const tight = await verdict({ spending: 30000, rothIraA: 329000, rothIraBasisA: 329000 });
  c.expect(tight.word).toBe('tight');
  c.expect(tight.room).toBe(2900);
});

// Feedback B5: $12,000 at 0% over 20 years pays $600 a year (from the original principal); DRAW's ten years (65-74) leave
// 12,000 - 10 * 600 = 6,000 owed at the end, at 0% inflation already today's dollars. The margin alone reads Comfortable
// (DRAW at 30,000 has 10,000 of room; the loan's 600 a year leaves well over 10%), so the debt alone makes it Tight.
const LOAN = { name: '', type: 'amortized', principal: 12000, balance: 12000, rate: 0, term: 20, extra: 0 };
usIt('a loan that outlives the plan: Tight, with the balance, in the full verdict and the word check', async () => {
  const v = await verdict({ spending: 30000, loans: [LOAN] });
  c.expect(v.word).toBe('tight');
  c.expect(v.debtLeft).toBe(6000);
  c.expect(v.debtExceedsAssets).toBe(false);
  c.expect(v.depletedAge).toBe(null);
  const { state, ctxFor, w } = await setup({ ...DRAW, spending: 30000, loans: [LOAN] });
  const { projectionWord } = await w.load(PV);
  const word = projectionWord(state, ctxFor);
  c.expect(word.word).toBe('tight');
  c.expect(word.runs).toBe(1);
  // A 10-year term is paid off at 74: no debt, Comfortable again.
  const paid = await verdict({ spending: 30000, loans: [{ ...LOAN, term: 10 }] });
  c.expect(paid.debtLeft).toBe(0);
  c.expect(paid.word).toBe('comfortable');
});

// The owner's word of 2026-12-25: a plan that lasts only by spending the home is Tight at best. DRAW's ten years at 45,000 need
// 450,000; the Roth holds 400,000 and the paid-off home the rest, so the savings end in the ninth year (at 73).
const HOME = { ...DRAW, spending: 45000, tenure: 'own', homeValue: 1000000, homeGrowth: 0, mortgage: 0, mortgagePrincipal: 0,
  maintenance: 0, propertyTax: 0, homeInsurance: 0 };
usIt('a plan that lasts only by spending the home: Tight, and the cut that keeps the home', async () => {
  const { w, state, ctxFor } = await setup(HOME);
  const { projectionVerdict, projectionWord } = await w.load(PV);
  const { cutSpendingDelta } = await w.load('shared/core/analysis/moves.js');
  const v = projectionVerdict(state, ctxFor, null, { withoutHome: true });
  c.expect(v.depletedAge).toBe(null);
  c.expect(v.homeDrawAge).toBe(73);
  // The margin alone would read Comfortable.
  c.expect(v.shown / v.shareBase >= 0.1).toBe(true);
  c.expect(v.word).toBe('tight');
  const word = projectionWord(state, ctxFor);
  c.expect(word.word).toBe('tight');
  c.expect(word.runs).toBe(1);
  // 400,000 over ten years is 40,000 a year: 5,000 less, and that plan is Comfortable.
  c.expect(cutSpendingDelta(v)).toBe(-5000);
  c.expect(cutSpendingDelta({ ...v, roomWithoutHome: null })).toBe(null);
  c.expect(projectionVerdict({ ...state, spending: 40000 }, ctxFor).word).toBe('comfortable');
});

const WORDS = ['comfortable', 'tight', 'short', 'short', 'tight'];
const AGREE = [[{}], [{ spending: 64000 }], [{ spending: 76000 }], [{ spending: 78000 }], [{ guardrailsEnabled: true }]];
it('the word check agrees with the full verdict', async () => {
  const words = [];
  for (const [patch] of AGREE) {
    const { w, state, ctxFor } = await setup({ ...(isUS ? PRE_STEP6_BOND : {}), ...patch, bondYears: 5 }); // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6); bondYears recorded at the old default of 5 (Step 0b)
    const { projectionVerdict, projectionVerdictSteps, projectionWord, projectionWordSteps } = await w.load(PV);
    const { drainSteps } = await w.load(ROOM);
    const full = projectionVerdict(state, ctxFor);
    words.push(full.word);
    c.expect(projectionWord(state, ctxFor).word).toBe(full.word);
    const gen = projectionWordSteps(state, ctxFor);
    let yields = 0, r;
    while (!(r = gen.next()).done) yields++;
    c.expect(yields <= 2).toBe(true);
    c.expect(yields).toBe(r.value.runs);
    const count = (g) => {
      let n = 0, x;
      while (!(x = g.next()).done) n++;
      return { n, value: x.value };
    };
    const without = count(projectionVerdictSteps(state, ctxFor));
    c.expect(without.n).toBe(without.value.runs);
    const withSel = count(projectionVerdictSteps(state, ctxFor, full.selected));
    c.expect(withSel.n).toBe(withSel.value.runs);
    c.expect(withSel.value.runs).toBe(without.value.runs - 1);
    c.expect(drainSteps(projectionWordSteps(state, ctxFor)).word).toBe(full.word);
  }
  c.expect(words).toStrictEqual(WORDS);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(EXPECTED);
});
