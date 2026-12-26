// Withdrawal timing in Canada (withdrawalTiming end / mid / start): applyWithdrawalTimingCA on hand-built balances (rates of 1/8, 1/16
// and 1/32 keep every product exact, so the expected values are hand-computed literals), the bond counters the draws keep, and the
// engine: 'mid' is a new plan's value and 'end' an older save's, the setting never reaches tax or benefits, and it lowers a drawing plan and raises a saving one.
// The US counterpart is tests/unit/us/withdrawal-timing.test.js.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 68;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const bal = (o = {}) => ({
  taxable: 0, taxableBasis: 0, bondTaxable: 0, bondTaxableBasis: 0, bridgeBonds: 0, traditional: 0, bondTraditional: 0,
  roth: 0, bondRoth: 0, cash: 0, fhsa: 0, ...o,
});
const wdOf = (b, o = {}) => ({
  bal: b, traditionalWithdrawn: 0, taxableWithdrawn: 0, rothWithdrawn: 0, cashWithdrawn: 0, inheritedRothWithdrawn: 0,
  bondTraditionalWithdrawn: 0, bondTaxableWithdrawn: 0, bondRothWithdrawn: 0, timingUnplaced: 0, ...o,
});
const R = 0.125, BR = 0.0625, H = 0.03125;
// The year's untimed and deposit amounts by name; the function takes them in order.
const run = (fn, wd, f, o = {}) => fn(wd, f, o.r ?? R, BR, H, o.rmd ?? 0, o.rmdStock ?? 0, o.rmdBond ?? 0, o.cashIn ?? 0, o.bondsIn ?? 0, o.taxableIn ?? 0, o.tradIn ?? 0, o.rothIn ?? 0, o.fhsaIn ?? 0);
const loadFn = async () => (await (await world()).load('canada/core/projection/balances.js')).applyWithdrawalTimingCA;

it('each account alone misses f of a year of its own return', async () => {
  const fn = await loadFn();
  for (const [key, drawn, f, want] of [
    ['taxable', { taxableWithdrawn: 160 }, 0.5, 990], ['taxable', { taxableWithdrawn: 160 }, 1, 980],
    ['traditional', { traditionalWithdrawn: 160 }, 0.5, 990], ['roth', { rothWithdrawn: 160 }, 1, 980],
    ['cash', { cashWithdrawn: 640 }, 0.5, 990],
    ['bondTaxable', { taxableWithdrawn: 160, bondTaxableWithdrawn: 160 }, 1, 990],
    ['bondTraditional', { traditionalWithdrawn: 160, bondTraditionalWithdrawn: 160 }, 1, 990],
    ['bondRoth', { rothWithdrawn: 160, bondRothWithdrawn: 160 }, 1, 990],
  ]) {
    const b = bal({ [key]: 1000 });
    const g = run(fn, wdOf(b, drawn), f);
    c.expect(b[key], key).toBe(want);
    c.expect(g, key + ' growth').toBe(want - 1000);
  }
});

it('one pool: the RRIF minimum is not timed, stock and bond draws each at their own rate', async () => {
  const fn = await loadFn();
  const b = bal({ traditional: 800, bondTraditional: 200 });
  // 150 drawn: 30 minimum, 40 from bonds, 80 from stocks: 80 / 8 / 2 = 5 and 40 / 16 / 2 = 1.25.
  c.expect(run(fn, wdOf(b, { traditionalWithdrawn: 150, bondTraditionalWithdrawn: 40 }), 0.5, { rmd: 30 })).toBe(-6.25);
  c.expect([b.traditional, b.bondTraditional]).toStrictEqual([795, 198.75]);
  // The spent part of a minimum is timed: 16 from stocks, 8 from bonds.
  const s = bal({ traditional: 800, bondTraditional: 200 });
  c.expect(run(fn, wdOf(s, { traditionalWithdrawn: 30 }), 0.5, { rmd: 30, rmdStock: 16, rmdBond: 8 })).toBe(-1.25);
  c.expect([s.traditional, s.bondTraditional]).toStrictEqual([799, 199.75]);
});

it('a down year credits the draw back', async () => {
  const fn = await loadFn();
  const b = bal({ taxable: 1000 });
  c.expect(run(fn, wdOf(b, { taxableWithdrawn: 160 }), 1, { r: -0.125 })).toBe(20);
  c.expect(b.taxable).toBe(1020);
});

it('deposits earn their part of the year; the contributions come weighted by their own fraction', async () => {
  const fn = await loadFn();
  const b = bal({ traditional: 1000, roth: 1000, fhsa: 1000, taxable: 1000, cash: 1000, bondTaxable: 1000 });
  c.expect(run(fn, wdOf(b), 0.5, { tradIn: 80, rothIn: 40, fhsaIn: 16, taxableIn: 160, cashIn: 640, bondsIn: 320 })).toBe(10 + 5 + 2 + 10 + 10 + 10);
  c.expect([b.traditional, b.roth, b.fhsa, b.taxable, b.cash, b.bondTaxable]).toStrictEqual([1010, 1005, 1002, 1010, 1010, 1010]);
});

it('growth an emptied account cannot hold comes out of the next account, and the basis never exceeds the balance', async () => {
  const fn = await loadFn();
  const wd = wdOf(bal({ taxable: 4, taxableBasis: 4, traditional: 1000 }), { taxableWithdrawn: 160 });
  c.expect(run(fn, wd, 0.5)).toBe(-10);
  c.expect([wd.bal.taxable, wd.bal.taxableBasis, wd.bal.traditional, wd.timingUnplaced]).toStrictEqual([0, 0, 994, 0]);
  const none = wdOf(bal(), { taxableWithdrawn: 160 });
  c.expect(run(fn, none, 0.5)).toBe(0);
  c.expect(none.timingUnplaced).toBe(10);
});

// A renter at 60 living off a non-registered account at cost, no list, no reserve.
const RETIRED = {
  loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [],
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, tenure: 'rent', rent: 1500, homeValue: 0, spending: 50000,
  taxable: 1500000, taxableBasis: 1500000, traditional: 0, roth: 0, fhsa: 0, cash: 0, cashReserve: 0, bondYears: 0, pensionCoverage: 'none',
};
async function simOf(patch) {
  const w = await world();
  await w.setState(patch);
  const e = await engine(w);
  return { e, w, sim: e.simulate() };
}

it('normalization: the three values are kept, anything else and a missing key are End of year, a new plan is Through the year', async () => {
  const w = await world();
  for (const v of ['end', 'mid', 'start']) c.expect((await w.setState({ withdrawalTiming: v })).withdrawalTiming).toBe(v);
  for (const v of ['later', 1, null]) c.expect((await w.setState({ withdrawalTiming: v })).withdrawalTiming).toBe('end');
  c.expect((await w.setState({})).withdrawalTiming).toBe('end');
  // A new plan (nothing saved, or Reset) starts through the year.
  const { normalizeState } = await w.load('canada/core/inputs/normalize-state.js');
  c.expect(normalizeState(null).withdrawalTiming).toBe('mid');
  c.expect(normalizeState(undefined).withdrawalTiming).toBe('mid');
});

it("no key and 'end' are the same run, with no timingGrowth; mid and start only change balances in year 0", async () => {
  const none = (await simOf(RETIRED)).sim.rows,
    end = (await simOf({ ...RETIRED, withdrawalTiming: 'end' })).sim.rows,
    mid = (await simOf({ ...RETIRED, withdrawalTiming: 'mid' })).sim.rows,
    start = (await simOf({ ...RETIRED, withdrawalTiming: 'start' })).sim.rows;
  c.expect(end).toStrictEqual(none);
  c.expect(end.some((r) => 'timingGrowth' in r)).toBe(false);
  for (const rows of [mid, start]) {
    for (const k of ['tax', 'benefits', 'taxableWithdrawn', 'expenses']) c.expect(rows[0][k], k).toBe(end[0][k]);
    c.expect(rows[0].timingGrowth < 0).toBe(true);
    c.expect(Math.abs(rows[0].total - rows[0].timingGrowth - end[0].total) <= 0.01).toBe(true);
    c.expect(rows.at(-1).total < end.at(-1).total).toBe(true);
  }
  c.expect(Math.abs(start[0].timingGrowth - 2 * mid[0].timingGrowth) <= 0.01).toBe(true);
});

it('a working year: every deposit earns its part of the year', async () => {
  const work = { ...RETIRED, ageA: 40, retireAgeA: 60, incomeA: 120000, rrspPctA: 50, tfsaPctA: 5, fhsaPctA: 5, tenure: 'rentThenBuy', buyAge: 50, matchA: 4 };
  const end = (await simOf(work)).sim.rows[0], mid = (await simOf({ ...work, withdrawalTiming: 'mid' })).sim.rows[0];
  c.expect(end.contribRrsp > 0 && end.contribTfsa > 0 && end.contribFhsa > 0).toBe(true);
  c.expect(mid.timingGrowth > 0).toBe(true);
  for (const k of ['traditional', 'roth', 'cash']) c.expect(mid[k] > end[k], k).toBe(true); // (the cash column holds the FHSA)
  c.expect(mid.tax).toBe(end.tax);
});

it('the meltdown is a move between accounts: its amount and tax are the same in year 0', async () => {
  const plan = { ...RETIRED, taxable: 600000, taxableBasis: 600000, traditional: 900000, meltdownEnabled: true, meltdownStartAge: 60, meltdownEndAge: 65 };
  const end = (await simOf(plan)).sim.rows[0], start = (await simOf({ ...plan, withdrawalTiming: 'start' })).sim.rows[0];
  c.expect(end.meltdown > 0).toBe(true);
  c.expect([start.meltdown, start.tax, start.roth]).toStrictEqual([end.meltdown, end.tax, end.roth]);
});

it('the Monte Carlo seed does not read the setting; the historical runs end lower at mid', async () => {
  const w = await world();
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const seeds = [];
  for (const v of ['end', 'mid', 'start']) seeds.push(monteCarloSeed(2026, 500, await w.setState({ ...RETIRED, withdrawalTiming: v })));
  c.expect(seeds).toStrictEqual([seeds[0], seeds[0], seeds[0]]);
  const hist = async (v) => {
    const { cycles, successRate } = (await simOf({ ...RETIRED, withdrawalTiming: v })).e.runHistoricalCycles();
    const ends = cycles.map((s) => s.rows.at(-1).total).sort((a, b) => a - b);
    return { successRate, median: ends[ends.length >> 1] };
  };
  const end = await hist('end'), mid = await hist('mid');
  c.expect(mid.median < end.median).toBe(true);
  c.expect(mid.successRate <= end.successRate).toBe(true);
});

it('a plan that runs dry: the growth no account holds goes unpaid, and the year still balances', async () => {
  const poor = { ...RETIRED, taxable: 120000, taxableBasis: 120000, cppMonthlyA: 0, oasMonthlyA: 0 };
  const { sim, w } = await simOf({ ...poor, withdrawalTiming: 'mid' });
  const { cashFlowParts } = await w.load('shared/core/format/cash-flow-parts.js');
  const end = (await simOf(poor)).sim, sum = (x) => x.reduce((t, i) => t + i.value, 0);
  c.expect(sim.depletedAge !== null && sim.depletedAge <= end.depletedAge).toBe(true);
  c.expect(sim.rows.every((r) => { const p = cashFlowParts(r, null); return Math.abs(sum(p.in) - sum(p.out)) <= 1 && r.total >= 0; })).toBe(true);
  c.expect(sum(sim.rows.map((r) => ({ value: r.shortfall }))) > sum(end.rows.map((r) => ({ value: r.shortfall })))).toBe(true);
});
