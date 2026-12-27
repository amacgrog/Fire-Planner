// Part-year retirement ages (60.5) in the retirement scans of the moves card and the goal answers: whole-year shifts only, and
// scans that end. Before the fix the bounds were fractional (hi 9.5): with no shift that fixed the plan the bisection asked for
// shift 9 for ever and froze the page, and a 58-year-old's plan could read "Comfortable from 57.5". Invented households only.
import { it, expect, inject, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { drainWatched } from '../helpers/endless-loop.js';

const c = makeCounter();
const EXPECTED = 113;

const MOVES = 'shared/core/analysis/moves.js';
const GA = 'shared/core/analysis/goal-answers.js';
const AT = 'shared/core/format/answer-text.js';
const PV = 'shared/core/analysis/projection-verdict.js';
const isUS = inject('country') === 'us';

// A renter of 34 who stops at 60 and a half with little saved.
const SINGLE = isUS
  ? { singlePerson: true, ageA: 34, retireAgeA: 60.5, stateTax: 'tx', incomeA: 62000, spending: 38000, tenure: 'rent', rent: 1300, trad401kA: 40000,
      rothIraA: 15000, taxable: 10000, cash: 10000, healthcare: 9000, medicareYearly: 5000, ssMonthlyA: 2000, ssStartAgeA: 67, k401PctA: 25, iraPctA: 0, catchupPctA: 0 }
  : { singlePerson: true, ageA: 34, retireAgeA: 60.5, province: 'on', incomeA: 62000, spending: 34000, tenure: 'rent', rent: 1300, rrspA: 40000,
      tfsaA: 15000, taxable: 10000, cash: 10000, healthcare: 1000, cppMonthlyA: 1000, rrspPctA: 15 };
// A couple whose retirement ages end in different fractions.
const COUPLE = { singlePerson: false, ageA: 50, retireAgeA: 60.5, ageB: 48, retireAgeB: 57.25, incomeA: 60000, incomeB: 50000, tenure: 'rent', rent: 1500,
  ...(isUS ? { stateTax: 'tx', trad401kA: 200000, trad401kB: 100000 } : { rrspA: 200000 }) };
// Two and a half years from retiring, with more saved.
const NEAR = { ...SINGLE, ageA: 58, [isUS ? 'trad401kA' : 'rrspA']: 900000 };

async function setup(patch) {
  const w = await world();
  const state = await w.setState(patch);
  if (isUS) (await w.load('us/core/cliff-plan/planning.js')).refreshCliffPlan();
  const ctxFor = (await w.load('shared/ui/results/state-context.js')).stateContextFor();
  return { w, state, ctxFor };
}
async function scans(patch) {
  const { w, state, ctxFor } = await setup(patch);
  const { projectionVerdict, projectionWord } = await w.load(PV);
  const m = await w.load(MOVES);
  const { retireAnswerSteps } = await w.load(GA);
  const text = await w.load(AT);
  const v = projectionVerdict(state, ctxFor);
  return {
    state, m, text, v,
    word: (k) => projectionWord({ ...state, ...m.retireShift(state, k) }, ctxFor).word,
    later: () => drainWatched(m.retireLaterSteps(state, ctxFor, v.word)),
    answer: () => drainWatched(retireAnswerSteps(state, ctxFor, v)),
  };
}

it('the shift range is in whole years', async () => {
  const w = await world();
  const { retireShiftRange } = await w.load(MOVES);
  const range = async (patch) => retireShiftRange(await w.setState({ singlePerson: true, ageA: 34, lifeExpectancyA: 100, ...patch }));
  c.expect(await range({ retireAgeA: 60.5 })).toStrictEqual({ lo: -10, hi: 9 }); // 50.5 to 69.5
  c.expect(await range({ ageA: 58, retireAgeA: 60.5 })).toStrictEqual({ lo: -2, hi: 9 }); // 58.5, not 57.5
  c.expect(await range({ ageA: 60, retireAgeA: 60.5 })).toStrictEqual({ lo: 0, hi: 9 }); // 0, not -0
  c.expect(await range({ ageA: 60, retireAgeA: 69.5 })).toStrictEqual({ lo: -9, hi: 0 });
  c.expect(await range({ ageA: 40, retireAgeA: 50.5 })).toStrictEqual({ lo: -10, hi: 15 });
  // the plan-end limit goes by the age's whole part: a plan to 65 allows 64.5, and the range is never empty for it
  c.expect(await range({ retireAgeA: 60.5, lifeExpectancyA: 65 })).toStrictEqual({ lo: -10, hi: 4 });
  c.expect(await range({ ageA: 60, retireAgeA: 60.5, lifeExpectancyA: 61 })).toStrictEqual({ lo: 0, hi: 0 });
  const couple = async (patch) => retireShiftRange(await w.setState({ ...COUPLE, ...patch }));
  c.expect(await couple({})).toStrictEqual({ lo: -9, hi: 9 }); // B from 48.25, A to 69.5
  c.expect(await couple({ retireAgeB: 66.75 })).toStrictEqual({ lo: -10, hi: 3 }); // B to 69.75
  c.expect(await couple({ ageB: 57, retireAgeB: 57.25 })).toStrictEqual({ lo: 0, hi: 9 });
  c.expect(await couple({ ageB: 58, retireAgeB: 58 })).toStrictEqual({ lo: -10, hi: 9 }); // B has retired: A alone
});

it('firstTrueSteps ends on fractional bounds', async () => {
  const w = await world();
  const { firstTrueSteps } = await w.load(MOVES);
  const run = (lo, hi, pass, known = new Map()) => {
    const tested = [];
    const k = drainWatched(firstTrueSteps(lo, hi, known, function* (x) {
      tested.push(x);
      return pass(x);
    }));
    c.expect(tested.every((x) => Number.isInteger(x) && x >= lo && x <= hi), `tested ${tested} in ${lo}..${hi}`).toBe(true);
    return k;
  };
  const never = () => false;
  for (const [lo, hi] of [[1, 9.5], [-9.25, 9.5], [-2.5, 9], [-0.5, 0.5], [0.25, 0.75], [1, 0.5], [0, -1]]) {
    c.expect(run(lo, hi, never), `never, ${lo}..${hi}`).toBe(null);
    const first = Math.ceil(lo) + 0;
    c.expect(run(lo, hi, () => true), `always, ${lo}..${hi}`).toBe(first <= hi ? first : null);
  }
  c.expect(run(1, 9.5, (k) => k >= 9)).toBe(9);
  c.expect(run(-9.25, 9.5, (k) => k >= -9)).toBe(-9);
  // a known shift that is not whole narrows nothing
  c.expect(run(0, 5, (k) => k >= 3, new Map([[0.5, false], [4.5, true]]))).toBe(3);
  c.expect(run(0, 1, never, new Map([[0, false], [1.5, true]]))).toBe(null);
});

it('no retirement age fixes the plan: the scans end', async () => {
  const patches = [SINGLE, { ...SINGLE, [isUS ? 'k401PctA' : 'rrspPctA']: 100 }, { ...COUPLE, spending: 90000 }];
  if (isUS) patches.push({ ...SINGLE, spending: 38500 });
  else patches.push({ ...SINGLE, spending: 38000 });
  for (const patch of patches) {
    const s = await scans(patch);
    c.expect(s.v.word).toBe('short');
    c.expect(s.word(9)).toBe('short');
    c.expect(s.later()).toStrictEqual({ k: 5, fixed: false });
    const r = s.answer();
    c.expect(r.lastsFrom).toBe(null);
    c.expect(r.comfortableFrom).toBe(null);
    c.expect(r.hi).toBe(9);
    const ages = patch.singlePerson ? '69.5' : 'A 69.5 / B 66.25';
    c.expect(s.text.retireAnswerText(s.state, { ...r, perYear: null })).toBe(`In the projection: runs out at every age up to ${ages}.`);
  }
});

it('the fallback delay is whole years', async () => {
  // 65.5: four whole years to 69.5, not "Retire 4.5 years later (at 70)"
  const s = await scans({ ...SINGLE, spending: isUS ? 60000 : 50000, retireAgeA: 65.5 });
  c.expect(s.later()).toStrictEqual({ k: 4, fixed: false });
});

it('a boundary is a whole shift inside the range', async () => {
  const cases = [[NEAR, 30000], [NEAR, 40000], [COUPLE, 40000], [COUPLE, 60000]];
  for (const [base, spending] of cases) {
    const s = await scans({ ...base, spending });
    const r = s.answer();
    c.expect([r.lo, r.hi]).toStrictEqual(base === NEAR ? [-2, 9] : [-9, 9]);
    for (const [k, pass] of [[r.lastsFrom, (w) => w !== 'short'], [r.comfortableFrom, (w) => w === 'comfortable']]) {
      c.expect(Number.isInteger(k) && k >= r.lo && k <= r.hi, `shift ${k}`).toBe(true);
      c.expect(pass(s.word(k))).toBe(true);
      c.expect(k === r.lo || !pass(s.word(k - 1))).toBe(true);
    }
  }
  // 58 now: never an age already past
  const s = await scans({ ...NEAR, spending: 20000 });
  c.expect(s.text.retireAnswerText(s.state, s.answer()).startsWith('In the projection: Comfortable even at 58.5.')).toBe(true);
});

it('the ages in the sentences carry no rounding noise', async () => {
  const w = await world();
  const { retireShift } = await w.load(MOVES);
  const { agesText, moveText, ageScale } = await w.load(AT);
  const base = { singlePerson: true, ageA: 50, retireAgeA: 60.1, lifeExpectancyA: 95, ageB: 50, retireAgeB: 50, lifeExpectancyB: 95, spending: 40000 };
  c.expect(18.51 - 8 === 10.51).toBe(false); // the sum's last bits are off
  c.expect(retireShift({ ...base, ageA: 5, retireAgeA: 18.51 }, -8).retireAgeA).toBe(10.51);
  c.expect(agesText({ ...base, ageA: 5, retireAgeA: 18.51 }, -8)).toBe('at 10.51');
  const verdict = { word: 'tight', room: 0, guardrails: false, cutPct: 0 };
  for (const age of [60.1, 60.3, 60.5, 62.7, 63.9]) {
    const s = { ...base, retireAgeA: age },
      patch = retireShift(s, 5);
    c.expect(moveText({ key: 'retire', patch, verdict, fixes: false, gain: 1000 }, s, ageScale(s), verdict).what).toBe(`Retire 5 years later (at ${(age + 5).toFixed(1)})`);
  }
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(EXPECTED);
});
