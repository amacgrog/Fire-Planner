// planBondLadder's year-0 window and bridge target, fillSplit, and placeHeldReserve (a reserve held from the start: a relabel, no tax).
import { it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const require = createRequire(import.meta.url);
const { legacyToAccounts } = require('../../legacy_balances.js');
const { PRE_STEP6_BOND, OLD_BOND_CA } = require('../../helpers/pre-step6-bond.js');

const load = async () => {
  const w = await world();
  return w.load('shared/core/withdrawals/bond-ladder.js');
};
const bal = (o = {}) => ({
  taxable: 1000, taxableBasis: 600, traditional: 300, roth: 400,
  bondTaxable: 0, bondTaxableBasis: 0, bondTraditional: 0, bondRoth: 0, cash: 50, bridgeBonds: 0, ...o,
});
const expense = () => 100;

it('planBondLadder retiring in year 0, built: the window is the first bondYears retired years, as before', async () => {
  const { planBondLadder } = await load();
  const p = planBondLadder({ retirementYear: 0, bondYears: 5, projectedExpense: expense });
  expect(p.ladderTarget).toBe(500);
  expect(p.rotationStartYear).toBe(0);
  expect(p.rotationEndYear).toBe(4);
  expect(p.bridgeTarget).toBe(0);
  expect(p.ladderTranches).toStrictEqual([100, 100, 100, 100, 100]);
});

it('planBondLadder retiring in year 0, held: an empty rotation window, the target unchanged', async () => {
  const { planBondLadder } = await load();
  const p = planBondLadder({ retirementYear: 0, bondYears: 5, held: true, projectedExpense: expense });
  expect(p.ladderTarget).toBe(500);
  expect(p.rotationStartYear).toBe(0);
  expect(p.rotationEndYear).toBe(-1);
  expect(p.ladderTranches).toStrictEqual([100, 100, 100, 100, 100]);
  // held changes nothing for a plan that retires later
  const later = planBondLadder({ retirementYear: 10, bondYears: 5, held: true, projectedExpense: expense });
  expect([later.rotationStartYear, later.rotationEndYear]).toStrictEqual([5, 9]);
});

it('planBondLadder retiring later: the window is unchanged', async () => {
  const { planBondLadder } = await load();
  const a = planBondLadder({ retirementYear: 3, bondYears: 5, projectedExpense: expense });
  expect(a.rotationStartYear).toBe(0);
  expect(a.rotationEndYear).toBe(2);
  const b = planBondLadder({ retirementYear: 10, bondYears: 5, projectedExpense: expense });
  expect(b.rotationStartYear).toBe(5);
  expect(b.rotationEndYear).toBe(9);
  expect(b.bridgeTarget).toBe(0);
});

it('reserveReadoutYear: the build\'s last whole year (floor(retirementYear) - 1), year 0 for a plan retiring now, whole or fractional', async () => {
  const { reserveReadoutYear, planBondLadder } = await load();
  expect(reserveReadoutYear(0)).toBe(0);
  expect(reserveReadoutYear(0.5)).toBe(0);
  expect(reserveReadoutYear(1)).toBe(0);
  expect(reserveReadoutYear(1.5)).toBe(0);
  expect(reserveReadoutYear(5)).toBe(4);
  expect(reserveReadoutYear(5.5)).toBe(4);
  expect(reserveReadoutYear(5.25)).toBe(4);
  // the year the ramp last buys in for a later retiree: rotationEndYear 9.5, whose floor is 9
  expect(planBondLadder({ retirementYear: 10.5, bondYears: 5, projectedExpense: expense }).rotationEndYear).toBe(9.5);
  expect(reserveReadoutYear(10.5)).toBe(9);
});

it('planBondLadder with a bridge: the longer window and bridgeTarget as its own sum', async () => {
  const { planBondLadder } = await load();
  const p = planBondLadder({ retirementYear: 10, bondYears: 2, bridgeYears: 7, projectedExpense: expense });
  expect(p.rotationStartYear).toBe(3);
  expect(p.rotationEndYear).toBe(9);
  expect(p.bridgeTarget).toBe(700);
  expect(p.ladderTarget).toBe(200);
  expect(p.ladderTranches).toStrictEqual([100, 100]);
  const f = planBondLadder({ retirementYear: 4, bondYears: 1, bridgeYears: 2.5, projectedExpense: (y) => 10 * y });
  expect(f.bridgeTarget).toBe(40 + 50 + 30);
});

it('fillSplit with tradWant = amount: traditional, then Roth, nothing left', async () => {
  const { fillSplit } = await load();
  const b = bal();
  expect(fillSplit(b, 500, 500)).toBe(0);
  expect(b.bondTraditional).toBe(300);
  expect(b.bondRoth).toBe(200);
  expect(b.traditional).toBe(0);
  expect(b.roth).toBe(200);
});

it('fillSplit with tradWant < amount: traditional to the want, Roth, then traditional again; returns the unplaced rest', async () => {
  const { fillSplit } = await load();
  const b = bal({ roth: 150 });
  expect(fillSplit(b, 500, 100)).toBe(50);
  expect(b.bondTraditional).toBe(300);
  expect(b.bondRoth).toBe(150);
  expect(b.traditional).toBe(0);
  expect(b.roth).toBe(0);
});

it('placeHeldReserve fills traditional then Roth and leaves taxable alone', async () => {
  const { placeHeldReserve } = await load();
  const b = bal();
  placeHeldReserve(b, { target: 500 });
  expect(b.bondTraditional).toBe(300);
  expect(b.bondRoth).toBe(200);
  expect(b.traditional).toBe(0);
  expect(b.roth).toBe(200);
  expect(b.taxable).toBe(1000);
  expect(b.bondTaxable).toBe(0);
  expect(b.bridgeBonds).toBe(0);
});

it('placeHeldReserve relabels the rest from taxable with its basis share', async () => {
  const { placeHeldReserve } = await load();
  const b = bal({ roth: 100 });
  placeHeldReserve(b, { target: 500 });
  expect(b.bondTraditional).toBe(300);
  expect(b.bondRoth).toBe(100);
  expect(b.bondTaxable).toBe(100);
  expect(b.bondTaxableBasis).toBe(60);
  expect(b.taxable).toBe(900);
  expect(b.taxableBasis).toBe(540);
});

it('placeHeldReserve without a bridge never touches bridgeBonds, even when the key is missing', async () => {
  const { placeHeldReserve } = await load();
  const b = bal();
  delete b.bridgeBonds;
  placeHeldReserve(b, { target: 500 });
  expect('bridgeBonds' in b).toBe(false);
});

it('placeHeldReserve bridge: taxable first (basis share), then cash up to cashFree', async () => {
  const { placeHeldReserve } = await load();
  const a = bal();
  placeHeldReserve(a, { target: 0, bridgeTarget: 300, cashFree: 20 });
  expect(a.bondTaxable).toBe(300);
  expect(a.bondTaxableBasis).toBe(180);
  expect(a.taxable).toBe(700);
  expect(a.taxableBasis).toBe(420);
  expect(a.bridgeBonds).toBe(300);
  expect(a.cash).toBe(50);
  const b = bal();
  placeHeldReserve(b, { target: 0, bridgeTarget: 1040, cashFree: 30 });
  expect(b.taxable).toBe(0);
  expect(b.bondTaxable).toBe(1030);
  expect(b.bondTaxableBasis).toBe(630);
  expect(b.bridgeBonds).toBe(1030);
  expect(b.cash).toBe(20);
});

// The engines (Task 1.3, held opt-in per the owner's amendment of 2026-11-23): a 'held' plan holds the reserve from the start
// (placed before year 0's growth, a relabel); a 'build' plan ramps it over the window (a year-0 retiree: Canada, and the US only under
// the test switch; US Step 4 buys it on day one). The runner() pattern of
// maintained-reserve.test.js: a single retiree at 61, bondYears 4, bonds 0%.
async function runner({ retireNowBuild = false } = {}) {
  const w = await world();
  const isUS = w.country === 'us';
  // Bond reserve Step 4 (US): the test switch back to the pre-Step 4 retire-now ramp
  if (isUS && retireNowBuild) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true);
  // the other bond keys off (the bond settings before Step 6); this test's subject is the reserve, not the new defaults (bond reserve Step 6)
  const st = await w.setState(isUS ? PRE_STEP6_BOND : OLD_BOND_CA);
  const e = await engine(w);
  const { scenarioMarketPath } = await w.load('shared/core/projection/scenario-source.js');
  const baseState = JSON.parse(JSON.stringify(st));
  const load = (patch) => {
    for (const k of Object.keys(st)) delete st[k];
    Object.assign(st, JSON.parse(JSON.stringify(baseState)), legacyToAccounts(patch, baseState));
  };
  const run = (patch) => (load(patch), e.simulateRaw());
  const rowsOf = (res) => res.rows.map((r) => ({ age: r.age, bonds: r.bonds, target: (r.expenses - r.lumpExpense) * 4 }));
  const household = {
    singlePerson: true, ageA: 61, retireAgeA: 61, lifeExpectancyA: 85,
    taxable: 2000000, traditional: 600000, roth: 300000, cash: 40000,
    spending: 70000, bondYears: 4, bondReturn: 0, inflation: 3,
    ...(isUS ? { stateTax: 'tx' } : { province: 'on' }),
  };
  return { isUS, run, rowsOf, household, st, scenarioMarketPath };
}
// Within a millionth of the target (maintained-reserve.test.js's own check).
const atTarget = (r) => Math.abs(r.bonds - r.target) <= 1e-6 * r.target;

it("a held year-0 retiree holds the reserve at its maintained target from year 0 (standard mode)", async () => {
  const { run, rowsOf, household } = await runner();
  const rows = rowsOf(run({ ...household, bondStart: 'held' }));
  expect(atTarget(rows[0])).toBe(true);
  expect(rows.filter((r) => !atTarget(r))).toStrictEqual([]);
});

it('a held year-0 retiree under a crash at retirement: the fall hits the stocks only, and no fall year moves stock into bonds', async () => {
  const { run, rowsOf, household, st, scenarioMarketPath } = await runner();
  const crash = { kind: 'crash', order: 'bucket', crashes: [{ age: 61, drop: 50, fallYears: 2, recoverPct: 100, recoverYears: 4, inflation: 0, bondReturn: 0 }] };
  const rows = rowsOf(run({ ...household, bondStart: 'held', marketScenario: crash }));
  // One year's expenses drawn at most (cash pays first): 3 of the 4 reserve years are still there at the end of year 0.
  expect(rows[0].bonds >= rows[0].target * (3 / 4)).toBe(true);
  // The scenario's stock returns, from its own index: the fall years (a negative return) must not raise the bonds.
  const { scenario } = scenarioMarketPath(st);
  const fall = [];
  for (let t = 0; t + 1 < scenario.length; t++) if (scenario[t + 1] < scenario[t]) fall.push(t);
  expect(fall).toStrictEqual([0, 1]);
  const res = run({ ...household, bondStart: 'held', marketScenario: crash });
  // Year 0's bonds against the placed reserve (bonds earn 0%), each later fall year against the year before.
  expect(rows[0].bonds <= res.ladderTarget).toBe(true);
  for (const t of fall) if (t > 0) expect(rows[t].bonds <= rows[t - 1].bonds).toBe(true);
});

it("bondStart 'held', retiring in 10 years: the reserve is placed once and sits untouched through the working years", async () => {
  const { run, household } = await runner();
  const res = run({ ...household, ageA: 51, incomeA: 150000, bondStart: 'held' });
  const before = res.rows.slice(0, 10);
  expect(before.length).toBe(10);
  expect(res.ladderTarget > 0).toBe(true);
  expect(before.filter((r) => r.bonds !== res.ladderTarget).map((r) => [r.age, r.bonds])).toStrictEqual([]);
});

it("bondStart 'build', retiring in 3 years: year 0 holds a third of the ladder target (the ramp)", async () => {
  const { run, household } = await runner();
  const res = run({ ...household, ageA: 58, incomeA: 150000, bondStart: 'build' });
  // The window is years 0-2 (3 years available for 4 bond years): progress (0 - 0 + 1) / 3, the engine's own expression.
  expect(res.rows[0].bonds).toBe(res.ladderTarget * ((0 - 0 + 1) / 3));
});

it("bondStart 'build', retiring in year 0: Canada (and the US under the test switch) holds the first step of the ramp", async () => {
  const { run, household } = await runner({ retireNowBuild: true });
  const res = run({ ...household, bondYears: 5, bondStart: 'build' });
  // The window is years 0-4 (bondYears 5 from retirement): progress (0 - 0 + 1) / 5, the engine's own expression. In the US this
  // is the pre-Step 4 build, kept behind ctx.test.retireNowBuild.
  expect(res.rows[0].bonds).toBe(res.ladderTarget * ((0 - 0 + 1) / 5));
});

it("bondStart 'build', retiring in year 0 (US, Step 4): the reserve is bought on day one, year 0 is the held plan's", async () => {
  const { isUS, run, household } = await runner();
  if (!isUS) return;
  // The reserve (5 years, about 572,000) fits in traditional (600,000), so the day-one purchase is the held placement (both fill
  // traditional first, tradShare 1); the year-0 row is the held run's, and the reserve is at its maintained target from year 0.
  const build = run({ ...household, bondYears: 5, bondStart: 'build' }), held = run({ ...household, bondYears: 5, bondStart: 'held' });
  expect(build.rows[0]).toStrictEqual(held.rows[0]);
  expect(build.reserveShortNow).toBe(0);
  const r0 = build.rows[0], target0 = (r0.expenses - r0.lumpExpense) * 5;
  expect(Math.abs(r0.bonds - target0) <= 1e-6 * target0).toBe(true);
});

it("the held placement's taxable last resort is a relabel: year 0's tax, income and draws equal a no-reserve run's", async () => {
  const { isUS, run } = await runner();
  // Why this comparison is exact: no traditional or Roth, so the whole reserve is relabelled from the brokerage account (the
  // taxable last resort). Basis 0% makes every taxable dollar pure gain in both runs, so a taxed sale of the ~0.5M reserve would
  // realize that much gain and the year's tax and income would differ, while the relabel (and the same-year trim, which moves
  // basis 0 back) leaves the stock's gain per dollar the same. No dividends, bond interest, cash interest or cash sweep (cash and
  // its reserve 0), no inflation, so nothing else in year 0 depends on how the brokerage money is split between stocks and bonds.
  // The other run is the same plan with no reserve at all (bondYears 0): only the balances may differ.
  const hh = {
    singlePerson: true, ageA: 70, retireAgeA: 70, lifeExpectancyA: 80, taxable: 2000000, basisRatio: 0, traditional: 0, roth: 0,
    cash: 0, cashReserve: 0, hysaRate: 0, spending: 60000, bondReturn: 0, dividendYield: 0, inflation: 0, medicalInflation: 0,
    incomeGrowth: 0, ...(isUS ? { stateTax: 'tx', acaEnabled: false } : { province: 'on' }),
  };
  const held = run({ ...hh, bondYears: 5, bondStart: 'held' }), none = run({ ...hh, bondYears: 0, bondStart: 'build' });
  const a = held.rows[0], b = none.rows[0];
  expect(a.bonds > 0).toBe(true); // (not vacuous: the reserve came from the brokerage account)
  expect(a.taxableSaleForTax).toBe(0);
  expect(a.tax).toBe(b.tax);
  expect(a.taxableWithdrawn).toBe(b.taxableWithdrawn);
  expect(a.tax > 0).toBe(true);
  const differs = Object.keys(b).filter((k) => typeof b[k] === 'number' && !Object.is(a[k], b[k])).sort();
  expect(differs).toStrictEqual(['bonds', 'investable', 'taxable', 'total']);
});

it('rotateIntoBondLadder at a fractional retirement year: the window\'s last whole year fills the reserve to its target', async () => {
  const w = await world();
  const { rotateIntoBondLadder, planBondLadder } = await w.load('shared/core/withdrawals/bond-ladder.js');
  const ctx = await w.ctx();
  // Traditional covers every move (a reallocation: no sale, so no tax and no profile read).
  const step = (window, year, o = {}) => {
    const b = bal({ traditional: 100000, ...o });
    rotateIntoBondLadder(ctx, b, { ...window, year, ladderTarget: 1000, bridgeTarget: 0 }, null, 0);
    return b.bondTraditional;
  };
  // Retiring at 5.5 with 5 years: the window is 0.5-4.5. Year 0 is before it; years 1-3 ramp (0.3, 0.5, 0.7 of the target);
  // year 4, the last whole year before retirement, fills the rest (it asked for 0.9 before).
  const half = planBondLadder({ retirementYear: 5.5, bondYears: 5, projectedExpense: expense });
  expect(half.rotationStartYear).toBe(0.5);
  expect(half.rotationEndYear).toBe(4.5);
  expect(step(half, 0)).toBe(0);
  expect(step(half, 1)).toBe(300);
  expect(step(half, 3, { bondTraditional: 500 })).toBe(700);
  expect(step(half, 4, { bondTraditional: 700 })).toBe(1000);
  // "Buy over" 1 year at 5.5: the window is 4.5-4.5, so no whole year lies inside it; year 4 still fills the whole target.
  expect(step({ rotationStartYear: 4.5, rotationEndYear: 4.5 }, 4)).toBe(1000);
  expect(step({ rotationStartYear: 4.5, rotationEndYear: 4.5 }, 3)).toBe(0);
  // A retirement at 3.5 with 5 years starts at year 0 (0-2.5): year 2 fills the target.
  expect(step({ rotationStartYear: 0, rotationEndYear: 2.5 }, 2, { bondTraditional: 571 })).toBe(1000);
  // A whole retirement year is as before: the last year reaches the target, the one before it 0.8.
  expect(step({ rotationStartYear: 0, rotationEndYear: 4 }, 3)).toBe(800);
  expect(step({ rotationStartYear: 0, rotationEndYear: 4 }, 4, { bondTraditional: 800 })).toBe(1000);
});

it('rotateIntoBondLadder: a window that starts a whole year or more after its last whole year is empty', async () => {
  const w = await world();
  const { rotateIntoBondLadder } = await w.load('shared/core/withdrawals/bond-ladder.js');
  const ctx = await w.ctx();
  const b = bal({ traditional: 100000 });
  // start 5, end 4.5: year 4 is the floor of the end but lies a whole year before the start, so nothing moves
  rotateIntoBondLadder(ctx, b, { year: 4, ladderTarget: 1000, bridgeTarget: 0, rotationStartYear: 5, rotationEndYear: 4.5 }, null, 0);
  expect(b.bondTraditional).toBe(0);
});
