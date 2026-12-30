// Moving to another state (US, 2026-12-30): which state a year is taxed in, what follows it (state tax, the Medicaid and poverty
// lines, lambdaEstimate's future samples, the state basis), and that a plan without a finished move changes nothing.
// Expected dollars are worked out by hand; everything else compares two runs in one process.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';
import { stateSelectorOptions } from '../helpers/markup.js';

const NEW_COUNT = 102;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (got, want, what, tol = 0.01) => c.expect(Math.abs(got - want) <= tol, `${what}: ${got}, expected ${want}`).toBe(true);

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [], incomeChanges: [], medicalChanges: [] };
const ONE = {
  ...LISTS0, singlePerson: true, filingStatus: 'single', ageA: 40, retireAgeA: 60, lifeExpectancyA: 90, incomeA: 100000, inflation: 0, incomeGrowth: 0,
  k401PctA: 0, catchupPctA: 0, iraPctA: 0, matchA: 0, megaBackdoor: false, healthPremiumA: 0, dividendYield: 0, tenure: 'rent', rent: 1000, propertyTax: 0, spending: 40000,
};
const move = (state, age) => ({ state, age });
async function setup() {
  const w = await world(),
    e = await engine(w);
  return { w, e, run: async (p) => (await w.setState(p), e.simulateRaw()), hist: async (p) => (await w.setState(p), e.simulateHistoricalRaw((y) => [1960 + y, 5, 3, 2, 2])) };
}

it('stateCodeAt: the latest move reached, else the resident state', async () => {
  const w = await world();
  const { stateCodeAt, activeStateMoves } = await w.load('us/core/tax/resident-state.js');
  const at = (stateMoves, ...years) => years.map((y) => stateCodeAt({ stateTax: 'ma', ageA: 50, stateMoves }, y));
  c.expect(at(undefined, 0, 40)).toStrictEqual(['ma', 'ma']);
  c.expect(at([], 0, 40)).toStrictEqual(['ma', 'ma']);
  c.expect(at([move('', 60)], 0, 40)).toStrictEqual(['ma', 'ma']);
  c.expect(at([move('fl', 60)], 9, 10, 40, undefined)).toStrictEqual(['ma', 'fl', 'fl', 'ma']);
  c.expect(at([move('ca', 70), move('fl', 60)], 9, 10, 19, 20)).toStrictEqual(['ma', 'fl', 'fl', 'ca']);
  c.expect(at([move('ca', 60), move('fl', 60), move('', 60)], 10)).toStrictEqual(['fl']);
  c.expect(at([move('ca', 40), move('fl', 50)], 0)).toStrictEqual(['fl']);
  c.expect(activeStateMoves({ stateMoves: [move('ca', 70), move('tx', 60), move('', 65), move('fl', 60)] })).toStrictEqual([move('fl', 60), move('ca', 70)]);
  c.expect(activeStateMoves({})).toStrictEqual([]);
});

it('a stored list is cleaned on load', async () => {
  const w = await world();
  const load = async (stateMoves) => (await w.setState({ stateMoves })).stateMoves;
  c.expect((await w.setState({})).stateMoves).toStrictEqual([]);
  c.expect(await load('x')).toStrictEqual([]);
  c.expect(await load([move('zz', 60), move(5, 60), move('constructor', 60), { age: 60 }])).toStrictEqual([move('', 60), move('', 60), move('', 60), move('', 60)]);
  c.expect(await load([move('fl', '62.4'), move('fl', ''), move('fl', null), move('fl', 'x'), move('fl', 500), move('fl', -3)])).toStrictEqual([move('fl', 62), move('fl', 65), move('fl', 65), move('fl', 65), move('fl', 120), move('fl', 18)]);
  c.expect(await load([null, 3, { ...move('fl', 60), extra: 1 }])).toStrictEqual([move('fl', 60)]);
  c.expect((await load(Array.from({ length: 11 }, () => move('fl', 60)))).length).toBe(10);
});

it('state tax stops the year of the move: 3.07% of $100,000 in Pennsylvania', async () => {
  const { run } = await setup();
  const { rows } = await run({ ...ONE, returnRate: 0, bondReturn: 0, hysaRate: 0, stateTax: 'pa', stateMoves: [move('fl', 45)] });
  for (const y of [0, 4]) near(rows[y].tax - rows[5].tax, 3070, `year ${y}`);
  near(rows[6].tax, rows[5].tax, 'the year after');
});

it('a move today is living there; a move past the end, or with no state, is no move', async () => {
  const { run, hist } = await setup();
  const RETIRED = { ...ONE, ageA: 58, retireAgeA: 60, tradIraA: 900000, taxable: 500000, inflation: 2.5, rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 70 };
  for (const go of [run, hist])
    for (const p of [ONE, RETIRED]) {
      c.expect(await go({ ...p, stateTax: 'ma', stateMoves: [move('fl', p.ageA)] })).toStrictEqual(await go({ ...p, stateTax: 'fl' }));
      const stay = await go({ ...p, stateTax: 'ma' });
      c.expect(await go({ ...p, stateTax: 'ma', stateMoves: [move('fl', 95)] })).toStrictEqual(stay);
      c.expect(await go({ ...p, stateTax: 'ma', stateMoves: [move('', 60)] })).toStrictEqual(stay);
      // With the cliff plan off nothing looks ahead, so the years before a move are the plan's without it, and the move's year is not.
      const off = { ...p, stateTax: 'ma', cliffGuardEnabled: false },
        a = (await go({ ...off, stateMoves: [move('fl', p.ageA + 8)] })).rows,
        b = (await go(off)).rows;
      c.expect(a.slice(0, 8)).toStrictEqual(b.slice(0, 8));
      c.expect(a[8].tax < b[8].tax).toBe(true);
    }
});

it('a state read per person (Delaware) is not disturbed by a year in Florida', async () => {
  const w = await world();
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const COUPLE = { singlePerson: false, filingStatus: 'mfj', ageA: 66, ageB: 66, lifeExpectancyA: 90, lifeExpectancyB: 90, inflation: 0 };
  const profile = (year) => ({ filing: 'mfj', otherA: 40000, otherB: 25000, wageA: 0, wageB: 0, pensionA: 40000, pensionB: 25000, rmdA: 0, rmdB: 0, ssA: 20000, ssB: 10000, ageA: 66, ageB: 66, singlePerson: false, ownerShareA: 0.5, year });
  await w.setState({ ...COUPLE, stateTax: 'de' });
  const de = await w.ctx(),
    want = taxFor(de, profile(1), 0, 30000);
  await w.setState({ ...COUPLE, stateTax: 'fl' });
  const fl = taxFor(await w.ctx(), profile(0), 0, 30000);
  await w.setState({ ...COUPLE, stateTax: 'fl', stateMoves: [move('de', 67)] });
  const ctx = await w.ctx();
  c.expect(taxFor(ctx, profile(1), 0, 30000)).toBe(want);
  c.expect(taxFor(ctx, profile(0), 0, 30000)).toBe(fl);
  c.expect(taxFor(ctx, profile(1), 0, 30000)).toBe(want);
  c.expect(want > fl).toBe(true);
  // rateYear (lambdaEstimate's samples): the state is that year's, the indexing the profile's own year's. One return, two, and one person.
  for (const p of [{}, { filing: 'single' }, { filing: 'single', singlePerson: true, otherB: 0, pensionB: 0, ssB: 0, ageB: null, ownerShareA: 1 }]) {
    const later = taxFor(ctx, { ...profile(0), ...p, rateYear: 1 }, 0, 30000);
    c.expect(later).toBe(taxFor(de, { ...profile(0), ...p }, 0, 30000));
    c.expect(later > taxFor(ctx, { ...profile(0), ...p }, 0, 30000)).toBe(true);
  }
});

it('Medicaid and the poverty line follow the state', async () => {
  const w = await world();
  const { acaCoverageKind, acaNetCost, fplForHousehold } = await w.load('us/core/healthcare/aca.js');
  const { magiThresholds } = await w.load('us/core/cliff-plan/solver.js');
  await w.setState({ ...ONE, stateTax: 'ma', stateMoves: [move('tx', 41)], acaEnabled: true, medicaidWhenEligible: true });
  const ctx = await w.ctx();
  // One person at 1.2 times the 2026 line (15,650): Medicaid in Massachusetts, a premium credit in Texas.
  c.expect([0, 1].map((y) => acaCoverageKind(ctx, 1.2 * 15650, 1, 12000, y))).toStrictEqual([3, 1]);
  c.expect(acaNetCost(ctx, 1.2 * 15650, 1, 12000, 0)).toBe(0);
  c.expect(acaNetCost(ctx, 1.2 * 15650, 1, 12000, 1) > 0).toBe(true);
  const lines = (year) => magiThresholds(ctx, { year, preMagi: 0, age: 50, singlePerson: true, isSurvivorPeriod: false, twoReturns: false, acaEligibleA: true, acaEligibleB: false, profile: { filing: 'single', ownerShareA: 1, ssA: 0, ssB: 0, dependents: [] } }).map((l) => l.id);
  c.expect([0, 1].map((y) => lines(y).includes('medicaid'))).toStrictEqual([true, false]);
  await w.setState({ ...ONE, stateTax: 'ma', stateMoves: [move('ak', 41)] });
  const ak = await w.ctx();
  c.expect([0, 1].map((y) => fplForHousehold(ak, 1, y))).toStrictEqual([15650, 19550]);
});

it('the value of waiting: later draws are priced in the state lived in then', async () => {
  const w = await world();
  const { lambdaEstimate } = await w.load('us/core/cliff-plan/solver.js');
  const at = async (p) => {
    await w.setState({ ...ONE, ageA: 58, retireAgeA: 58, tradIraA: 1000000, ...p });
    return lambdaEstimate({ tradPool: 1000000, year: 0, singlePerson: true, isSurvivorPeriod: false, deceasedIsA: false, deathYear: Infinity, factor: 1, ctx: await w.ctx() });
  };
  const fl = await at({ stateTax: 'fl' });
  c.expect(await at({ stateTax: 'ca', stateMoves: [move('fl', 60)] })).toStrictEqual(fl);
  c.expect((await at({ stateTax: 'ca' })).lambda > fl.lambda).toBe(true);
});

it('a move ends the credit for contributions the old state taxed', async () => {
  const { run } = await setup();
  // 60, working one year: $5,000 into a traditional IRA, which Massachusetts taxes, so its first $5,000 out is untaxed there. A tax-free
  // $60,000 pays for 61, so the first draw is at 62. Florida at 61 and back at 62: that $5,000 is taxed, 5% of it $250, and the draw that
  // pays the extra tax is itself taxed at 12% federal and 5% state: 250 / (1 - 0.17) = 301.2048...
  const P = {
    ...ONE, ageA: 60, retireAgeA: 61, lifeExpectancyA: 80, returnRate: 0, bondReturn: 0, hysaRate: 0, rent: 0, spending: 60000, iraModeA: 'dollars', iraYearlyA: 5000, iraTypeA: 'traditional',
    stateTax: 'ma', tradIraA: 400000, trad401kA: 0, rothIraA: 0, roth401kA: 0, taxable: 0, cash: 0, cashReserve: 0, bondYears: 0, ssMonthlyA: 0, healthcare: 0, medicareYearly: 0,
    cliffGuardEnabled: false, rothConvEnabled: false, ltcEnabled: false, acaEnabled: false, oneTimeIncome: [{ name: '', amount: 60000, age: 61, kind: 'free', owner: 'A', flat: true }],
  };
  const stay = (await run(P)).rows,
    back = (await run({ ...P, stateMoves: [move('fl', 61), move('ma', 62)] })).rows;
  c.expect(back[0]).toStrictEqual(stay[0]);
  near(back[1].tax, stay[1].tax, 'nothing is drawn at 61');
  near(back[2].tax - stay[2].tax, 250 / 0.83, 'the first draw, at 62');
  near(back[3].tax, stay[3].tax, 'at 63 the basis is used up in both');
});

it('conversions wait for a move out of an income-tax state, with the automatic plan and with Optimize', async () => {
  const { w, e } = await setup();
  const { optimizePlan } = await w.load('us/core/optimizer/plan-search.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { storeRunContext } = await w.load('us/core/cliff-plan/planning.js');
  const store = await w.load('shared/core/store.js');
  const P = {
    ...LISTS0, singlePerson: false, filingStatus: 'mfj', ageA: 58, ageB: 58, retireAgeA: 58, retireAgeB: 58, lifeExpectancyA: 92, lifeExpectancyB: 92, spending: 90000,
    trad401kA: 0, trad401kB: 0, tradIraA: 1000000, tradIraB: 1000000, stateTax: 'ca', rothConvEnabled: true, rothConvStartAge: 58, rothConvEndAge: 72,
  };
  // The part of all conversions made before 63, the age of the move.
  const early = (rows) => {
    const x = rows.map((r) => r.conversionGross ?? r.conversionAmount ?? 0),
      sum = (a) => a.reduce((s, v) => s + v, 0);
    c.expect(sum(x) > 0).toBe(true);
    return sum(x.slice(0, 5)) / sum(x);
  };
  const shares = [];
  for (const stateMoves of [[], [move('nv', 63)]]) {
    await w.setState({ ...P, stateMoves });
    const auto = early(e.simulate().rows),
      { plan } = optimizePlan(await w.ctx());
    shares.push([auto, early(simulateWith(storeRunContext(store.state, { plan, planMode: 'apply' }), 58, 58).rows)]);
  }
  c.expect(shares[1][0] < shares[0][0]).toBe(true);
  c.expect(shares[1][1] < shares[0][1]).toBe(true);
});

it('only a finished move changes a stored plan\'s fingerprint, and none the Monte Carlo seed', async () => {
  const w = await world();
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const s = await w.setState({}),
    { stateMoves, ...old } = s;
  for (const hash of [planFingerprintJson, historyPlanFingerprint]) {
    const was = hash(old),
      moved = hash({ ...s, stateMoves: [move('fl', 60)] });
    c.expect(hash(s)).toBe(was);
    c.expect(hash({ ...s, stateMoves: [move('', 60)] })).toBe(was);
    c.expect(moved).not.toBe(was);
    c.expect(hash({ ...s, stateMoves: [move('fl', 60), move('', 70)] })).toBe(moved);
    c.expect(hash({ ...s, stateMoves: [move('fl', 61)] })).not.toBe(moved);
    // Rows that change nothing: past the end, to the state already lived in, and an earlier row of the same age.
    c.expect(hash({ ...s, stateMoves: [move('fl', 119)] })).toBe(was);
    c.expect(hash({ ...s, stateMoves: [move(s.stateTax, 60)] })).toBe(was);
    c.expect(hash({ ...s, stateMoves: [move('tx', 60), move('fl', 60)] })).toBe(moved);
  }
  // The same market paths with and without a move.
  for (const x of [s, { ...s, stateMoves: [move('', 60)] }, { ...s, stateMoves: [move('fl', 60)] }]) c.expect(monteCarloSeed(2026, 1000, x)).toBe(monteCarloSeed(2026, 1000, old));
});

it('the list offers the selector\'s own states, and the plan\'s states read in one line', async () => {
  const w = await world();
  const { STATE_LABELS, stateMovesText, stateMoveNote } = await w.load('us/core/inputs/state-moves.js');
  const { statesLivedIn } = await w.load('us/core/tax/resident-state.js');
  const { DYN } = await w.load('us/core/inputs/dyn.js');
  c.expect(STATE_LABELS).toStrictEqual(stateSelectorOptions());
  c.expect(DYN.stateMoves.fields[0].options).toStrictEqual([['', 'Choose a state'], ...STATE_LABELS]);
  const text = (stateMoves, more) => stateMovesText({ stateTax: 'ma', singlePerson: true, ageA: 50, lifeExpectancyA: 90, stateMoves, ...more });
  c.expect(text([])).toBe('');
  c.expect(text([move('', 60)])).toBe('');
  c.expect(text([move('ny', 70), move('fl', 62)])).toBe('Massachusetts, then Florida at 62, then New York at 70');
  c.expect(text([move('fl', 50)])).toBe('Florida');
  c.expect(text([move('fl', 90)])).toBe('Massachusetts, then Florida at 90');
  c.expect(text([move('fl', 91)])).toBe('');
  c.expect(text([move('fl', 91)], { singlePerson: false, ageB: 45, lifeExpectancyB: 90 })).toBe('Massachusetts, then Florida at 91');
  c.expect(statesLivedIn({ stateTax: 'ma', singlePerson: true, ageA: 50, lifeExpectancyA: 90, stateMoves: [move('ma', 55), move('fl', 60)] })).toStrictEqual([{ code: 'ma', age: null }, { code: 'fl', age: 60 }]);
  const note = async (rows, i = 0) => stateMoveNote((await w.setState({ ...ONE, ageA: 50, stateTax: 'ma', stateMoves: rows })).stateMoves[i]);
  c.expect((await note([move('', 60)])).warn).toBe(true);
  c.expect((await note([move('fl', 60), move('tx', 60)])).text).toMatch(/later row/);
  c.expect((await note([move('fl', 50)])).text).toMatch(/already reached/);
  c.expect((await note([move('fl', 45), move('ca', 47)])).text).toMatch(/later move is already reached/);
  c.expect((await note([move('fl', 45), move('ca', 47)], 1)).text).toMatch(/This age is already reached/);
  c.expect((await note([move('fl', 60), move('fl', 70)], 1)).text).toMatch(/already live in Florida by then/);
  c.expect((await note([move('fl', 91)])).text).toMatch(/after the end of the plan/);
  c.expect(await note([move('fl', 60), move('tx', 60)], 1)).toStrictEqual({ text: 'Taxed as a resident of Texas for the whole year you turn 60, and after.', warn: false });
});
