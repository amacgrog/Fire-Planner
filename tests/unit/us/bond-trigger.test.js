// The bucket strategy's down-market trigger (bond reserve Step 3): the input (Task 1: normalization, the reader, the plan fingerprints, the Monte Carlo seed) and the engine (Task 3).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

const c = makeCounter();
const crash = (order) => ({ kind: 'crash', order, crashes: [{ age: 62, drop: 75, fallYears: 2, recoverPct: 100, recoverYears: 2, inflation: 30, bondReturn: 20 }] });

it('normalizeState reads bondDrawdownPct: missing or junk the default (a save: 0), rounded, clamped 0-50', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { defaults } = await w.load('us/core/inputs/defaults.js');
  // a missing or junk key reads the default; a save reads it at its value before Step 6 (0), whatever the default now is
  c.expect(normalizeState({}).bondDrawdownPct).toBe(defaults.bondDrawdownPct);
  expect(normalizeState({}, { save: true }).bondDrawdownPct).toBe(0);
  c.expect(normalizeState({ bondDrawdownPct: '12.4' }).bondDrawdownPct).toBe(12);
  c.expect(normalizeState({ bondDrawdownPct: -3 }).bondDrawdownPct).toBe(0);
  c.expect(normalizeState({ bondDrawdownPct: 80 }).bondDrawdownPct).toBe(50);
  for (const junk of ['x', '', null]) {
    c.expect(normalizeState({ bondDrawdownPct: junk }).bondDrawdownPct).toBe(defaults.bondDrawdownPct);
    expect(normalizeState({ bondDrawdownPct: junk }, { save: true }).bondDrawdownPct).toBe(0);
  }
});

it('getBondDrawdownPct: no key 0, 10 stays 10', async () => {
  const w = await world();
  const { getBondDrawdownPct } = await w.load('shared/core/projection/year-factors.js');
  c.expect(getBondDrawdownPct({})).toBe(0);
  c.expect(getBondDrawdownPct({ bondDrawdownPct: 10 })).toBe(10);
});

it('the plan fingerprints count the threshold only away from 0, the end-value plan only in a bucket-order scenario', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
  const base = normalizeState({ ...PRE_STEP6_BOND, bondYears: 2 });
  const { bondDrawdownPct, ...noKey } = base;
  c.expect(bondDrawdownPct).toBe(0);
  c.expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKey));
  c.expect(historyPlanFingerprint(base)).toBe(historyPlanFingerprint(noKey));
  const on = { ...base, bondDrawdownPct: 10 };
  c.expect(planFingerprintJson(on)).toBe(planFingerprintJson(base));
  c.expect(historyPlanFingerprint(on)).not.toBe(historyPlanFingerprint(base));
  const bare = { ...base, bondYears: 0, bridgeBondYears: 0 };
  c.expect(historyPlanFingerprint({ ...bare, bondDrawdownPct: 10 })).not.toBe(historyPlanFingerprint(bare));
  const bucket = { ...base, marketScenario: crash('bucket') };
  c.expect(planFingerprintJson({ ...bucket, bondDrawdownPct: 10 })).not.toBe(planFingerprintJson(bucket));
  c.expect(historyPlanFingerprint({ ...bucket, bondDrawdownPct: 10 })).not.toBe(historyPlanFingerprint(bucket));
  const std = { ...base, marketScenario: crash('standard') };
  c.expect(planFingerprintJson({ ...std, bondDrawdownPct: 10 })).toBe(planFingerprintJson(std));
  c.expect(historyPlanFingerprint({ ...std, bondDrawdownPct: 10 })).not.toBe(historyPlanFingerprint(std));
});

it('monteCarloSeed ignores bondDrawdownPct', async () => {
  const w = await world();
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, bondDrawdownPct: 10 })).toBe(monteCarloSeed(2026, 500, { ...s, bondDrawdownPct: 0 }));
});

// ---- Task 3: the engine (runProjection's bucket mode; the standard mode never reads the trigger) ----
// The household (the brief's pins): single, 60, retiring at 62 (years 0-1 working, the build in years 0-1, the first retired year
// 2), $1.5M mostly traditional, a 2-year reserve built, timing 'end', Texas, no ACA, no conversions, no cliff plan, no Social
// Security, no dividends (a stock account then grows by the year's return alone), cash equal to the cash reserve. A history run
// on a hand-made row path [year, stock%, inflation%, bond%, yield%]: bonds earn 0%, so a reserve moves only by draws, refills,
// trims and surplus. Every drawdown is hand-computed from the path (rule 6); the engine's runs are compared to each other.
import { engine } from '../helpers/engine.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';

const { legacyToAccounts } = require('../../legacy_balances.js');

// the other bond keys off (the bond settings before Step 6); this test's subject is the reserve, not the new defaults (bond reserve Step 6)
const HH = {
  ...PRE_STEP6_BOND, singlePerson: true, ageA: 60, retireAgeA: 62, lifeExpectancyA: 90, taxable: 150000, traditional: 1300000, roth: 50000,
  bondYears: 2, bondStart: 'build', withdrawalTiming: 'end', stateTax: 'tx', acaEnabled: false, rothConvEnabled: false,
  cliffGuardEnabled: false, ssMonthlyA: 0, cash: 30000, cashReserve: 30000, dividendYield: 0,
};
// A hand-made path: the listed stock returns and inflation, then +5% stocks and 0% inflation (each year a new real peak); bonds 0%.
const path = (stocks, infl = []) => (y) => [2000 + y, y < stocks.length ? stocks[y] : 5, y < infl.length ? infl[y] : 0, 0, 0];
// The main path. The real level at each year's close: 1.1, 0.77, 0.924, 1.0626, 1.16886 (a new peak); the peak until year 3 is
// 1.1 (the close of year 0). The drawdown a year reads is last year's close: years 0 and 1 read 0 (the plan start, then year 0's
// new peak), year 2 reads 1 - 0.77 / 1.1 = 0.30, year 3 1 - 0.924 / 1.1 = 0.16, year 4 1 - 1.0626 / 1.1 = 0.034, year 5 on 0.
// In floating point 0.30000000000000004, 0.16000000000000003 and 0.03400000000000014: each threshold below is a whole point away.
const MAIN = path([10, -30, 20, 15, 10]);

// One history run of `patch` (setState normalizes it) in a fresh world: the rows and the account trace of the same run.
async function hist(patch, rowFn) {
  const w = await world();
  await w.setState(legacyToAccounts(patch, null));
  const e = await engine(w);
  return { trace: e.accountTrace(undefined, undefined, rowFn), rows: e.simulateHistoricalRaw(rowFn).rows };
}
// The standard projection (or a market scenario's run: simulateRaw goes through runSourceFor).
async function std(patch) {
  const w = await world();
  await w.setState(legacyToAccounts(patch, null));
  return (await engine(w)).simulateRaw().rows;
}
// The retirement reserve at a year's end (the bridge counter is not part of it) and the stock accounts.
const reserve = (t) => t.bondTaxable - (t.bridgeBonds || 0) + t.bondTraditional + t.bondRoth;
const stocks = (t) => t.taxable + t.tradPool - t.bondTraditional + t.rothPool - t.bondRoth;
const withdrawn = (r) => r.taxableWithdrawn + r.traditionalWithdrawn + r.rothWithdrawn;
// What the year took out of the stock accounts: their value grown at the year's return less their value at its end (timing 'end',
// no dividends: a year that draws nothing from stocks has 0 here, or less when the cash interest above the cash reserve is swept in).
const stockDraw = (run, rowFn, y) => stocks(run.trace[y - 1]) * (1 + rowFn(y)[1] / 100) - stocks(run.trace[y]);
// The year's kind, read from what the bucket order did (a 2-year reserve): a down year spends cash first (any cash held) and refills
// nothing, so the reserve falls below its target; an up year draws stocks first and refills the reserve toward its target, or trims
// it down to the target (never below). Not for a year that starts with the reserve above its target and is down (the trim case).
const kind = (run, y) => {
  if (run.rows[y].cashWithdrawn > 0) return 'down';
  const r = reserve(run.trace[y]);
  return y > 0 && r < reserve(run.trace[y - 1]) && r < 2 * run.rows[y].expenses * (1 - 1e-6) ? 'down' : 'up';
};
const kinds = (run, n) => Array.from({ length: n }, (_, y) => kind(run, y));
const near = (a, b, scale) => Math.abs(a - b) <= 1e-6 * scale;

it('off is today: X 0 follows the year\'s own sign; X 0 set and a save without the key run the same rows', async () => {
  const off = await hist({ ...HH, bondDrawdownPct: 0 }, MAIN);
  // -30 in year 1 is down (cash first); +20, +15 and +10 are up.
  c.expect(kinds(off, 5)).toStrictEqual(['up', 'down', 'up', 'up', 'up']);
  // Year 3 (+15) draws stocks first and refills: the reserve is back at its target, two years of the year's expenses.
  c.expect(stockDraw(off, MAIN, 3) > 0.5 * off.rows[3].expenses).toBe(true);
  c.expect(near(reserve(off.trace[3]), 2 * off.rows[3].expenses, off.rows[3].expenses)).toBe(true);
  c.expect(reserve(off.trace[3]) > reserve(off.trace[2])).toBe(true);
  // A -5% year (year 2) and a -3% year (year 3) are down: cash, then bonds.
  const p5 = path([10, 10, -5, -3, 10]);
  c.expect(kinds(await hist({ ...HH, bondDrawdownPct: 0 }, p5), 5)).toStrictEqual(['up', 'up', 'down', 'down', 'up']);
  // X 0 set, a save without the key (the save migration reads it at 0), and a state whose key was deleted after normalization
  // (an old save the engine reads directly: getBondDrawdownPct reads 0), on the hand path and on 1929.
  const { HIST } = await (await world()).load('shared/core/projection/historical-data.js');
  const i = HIST.findIndex((h) => h[0] === 1929);
  const h1929 = (y) => HIST[i + y];
  for (const [label, rowFn] of [['hand path', MAIN], ['1929', h1929]]) {
    const set0 = (await hist({ ...HH, bondDrawdownPct: 0 }, rowFn)).rows;
    const wSave = await world();
    const { normalizeState } = await wSave.load('us/ui/inputs/normalize-state.js');
    const { bondDrawdownPct: dropped, ...lacking } = legacyToAccounts(HH, null);
    (await wSave.load('shared/core/store.js')).assignState(normalizeState(lacking, { save: true }));
    c.expect((await engine(wSave)).simulateHistoricalRaw(rowFn).rows, label + ', a save without the key').toStrictEqual(set0);
    const w = await world();
    const st = await w.setState(legacyToAccounts(HH, null));
    delete st.bondDrawdownPct;
    c.expect((await engine(w)).simulateHistoricalRaw(rowFn).rows, label + ', no key').toStrictEqual(set0);
  }
});

it('the level and the read point: each threshold flips its year and no earlier one, at every timing', async () => {
  for (const withdrawalTiming of ['end', 'mid', 'start']) {
    const at = async (X) => hist({ ...HH, withdrawalTiming, bondDrawdownPct: X }, MAIN);
    // [the year, the X it is down at, the X it is not]: year 2 reads 0.30, year 3 0.16, year 4 0.034.
    for (const [y, lo, hi] of [[2, 25, 35], [3, 15, 17], [4, 3, 4]]) {
      const a = await at(lo), b = await at(hi);
      const tag = withdrawalTiming + ', year ' + y + ', X ' + lo + ' / ' + hi;
      c.expect(a.rows.slice(0, y), tag).toStrictEqual(b.rows.slice(0, y));
      c.expect([kind(a, y), kind(b, y)], tag).toStrictEqual(['down', 'up']);
    }
    // Years 0 and 1 read 0: at X 1 the -30 year (year 1, read at year 0's close, a new peak) is up, and year 2 is down; at X 50
    // (above the path's deepest drawdown, 0.30) no year is down.
    const x1 = await at(1), x50 = await at(50);
    c.expect(kinds(x1, 5), withdrawalTiming).toStrictEqual(['up', 'up', 'down', 'down', 'down']);
    c.expect(kinds(x50, 5), withdrawalTiming).toStrictEqual(['up', 'up', 'up', 'up', 'up']);
  }
});

it('the level is real and starts at the plan start; the lag: the first fall from a peak draws stocks first', async () => {
  // +5% stocks and +10% inflation in year 0: year 1 reads 1 - 1.05 / 1.1 = 0.04545... (the nominal level rose; the plan start is
  // the peak). Down at X 4, not at X 5.
  const infl = path([5, 5, 5], [10]);
  const i4 = await hist({ ...HH, bondDrawdownPct: 4 }, infl), i5 = await hist({ ...HH, bondDrawdownPct: 5 }, infl);
  c.expect(i4.rows.slice(0, 1)).toStrictEqual(i5.rows.slice(0, 1));
  c.expect([kind(i4, 1), kind(i5, 1)]).toStrictEqual(['down', 'up']);
  // Year 0 at -30%: read at the plan start (0), so stocks first at X 10 (the cash is kept); year 1 reads 0.30 and is down.
  // At X 0 year 0 is down.
  const lag0 = path([-30, 10, 5]);
  const l10 = await hist({ ...HH, bondDrawdownPct: 10 }, lag0), l0 = await hist({ ...HH, bondDrawdownPct: 0 }, lag0);
  c.expect([kind(l10, 0), kind(l10, 1)]).toStrictEqual(['up', 'down']);
  c.expect([l10.rows[0].cashWithdrawn, l10.rows[0].cash]).toStrictEqual([0, 30000]);
  c.expect(kind(l0, 0)).toBe('down');
  // The first fall after a later peak (+10, +10, +10, then -30 in year 3, a retired year): year 3 reads 0 and draws stocks first
  // (the cash is kept); year 4 reads 0.30 and is down. At X 0 year 3 is down.
  const later = path([10, 10, 10, -30, 10, 5]);
  const p10 = await hist({ ...HH, bondDrawdownPct: 10 }, later), p0 = await hist({ ...HH, bondDrawdownPct: 0 }, later);
  c.expect([kind(p10, 3), kind(p10, 4)]).toStrictEqual(['up', 'down']);
  c.expect([p10.rows[3].cashWithdrawn, stockDraw(p10, later, 3) > 0.5 * p10.rows[3].expenses]).toStrictEqual([0, true]);
  c.expect(kind(p0, 3)).toBe('down');
});

it('a stub first year: the level advances by the stub\'s return and inflation, read in year 1', async () => {
  // A July start (share 0.5): -19% stocks and +21% inflation over the whole year are sqrt(0.81) - 1 = -0.1 and sqrt(1.21) - 1 = 0.1
  // over the stub, so year 1 reads 1 - 0.9 / 1.1 = 0.1818... Down at X 17, not at X 19. Over a whole year the same figures read
  // 1 - 0.81 / 1.21 = 0.3306..., down at X 19 and X 25: the stub's share is what moves the level.
  const p = path([-19, 5, 5], [21]);
  const s17 = await hist({ ...HH, planStartMonth: 7, bondDrawdownPct: 17 }, p), s19 = await hist({ ...HH, planStartMonth: 7, bondDrawdownPct: 19 }, p);
  c.expect(s17.rows[0].share).toBe(0.5);
  c.expect(s17.rows.slice(0, 1)).toStrictEqual(s19.rows.slice(0, 1));
  c.expect([kind(s17, 1), kind(s19, 1)]).toStrictEqual(['down', 'up']);
  c.expect(kind(await hist({ ...HH, planStartMonth: 7, bondDrawdownPct: 25 }, p), 1)).toBe('up');
  for (const X of [19, 25]) c.expect(kind(await hist({ ...HH, bondDrawdownPct: X }, p), 1), 'whole year, X ' + X).toBe('down');
});

it('an up year inside a drawdown spends the reserve and refills nothing; at X 0 it draws stocks and refills', async () => {
  // X 10, year 3 (+15%, reading 0.16): cash went in year 2 (the first down year), so the draw comes from the bonds alone.
  const on = await hist({ ...HH, bondDrawdownPct: 10 }, MAIN), off = await hist({ ...HH, bondDrawdownPct: 0 }, MAIN);
  const e = on.rows[3].expenses;
  c.expect(on.rows[2].cashWithdrawn).toBe(30000);
  c.expect(near(stockDraw(on, MAIN, 3), 0, e)).toBe(true);
  // The bond buckets fall by the year's draw, all of it (no refill): more than half a year's expenses.
  const fall = reserve(on.trace[2]) - reserve(on.trace[3]);
  c.expect(fall > 0.5 * e).toBe(true);
  c.expect(near(fall, withdrawn(on.rows[3]), e)).toBe(true);
  // X 0, the same year: stocks first and the reserve refilled to its target (bonds up).
  c.expect(stockDraw(off, MAIN, 3) > 0.5 * off.rows[3].expenses).toBe(true);
  c.expect(reserve(off.trace[3]) > reserve(off.trace[2])).toBe(true);
  c.expect(near(reserve(off.trace[3]), 2 * off.rows[3].expenses, off.rows[3].expenses)).toBe(true);
});

it('a down year within X draws stocks and refills; the first year after a fall of more than X is down, itself up', async () => {
  // +10, +10, -5, -3: year 3 (-3%) reads 1 - 0.95 = 0.05 (year 2's -5% is the lag, read at 0). X 10: stocks first, the cash kept,
  // the reserve refilled to its target. X 0: down (the cash went in year 2, so the reserve falls).
  const p = path([10, 10, -5, -3, 10]);
  const on = await hist({ ...HH, bondDrawdownPct: 10 }, p), off = await hist({ ...HH, bondDrawdownPct: 0 }, p);
  c.expect(kinds(on, 5)).toStrictEqual(['up', 'up', 'up', 'up', 'up']);
  c.expect([on.rows[3].cashWithdrawn, on.rows[3].cash]).toStrictEqual([0, 30000]);
  c.expect(stockDraw(on, p, 3) > 0.5 * on.rows[3].expenses).toBe(true);
  c.expect(near(reserve(on.trace[3]), 2 * on.rows[3].expenses, on.rows[3].expenses)).toBe(true);
  c.expect(kinds(off, 5)).toStrictEqual(['up', 'up', 'down', 'down', 'up']);
  // The main path's year 2 (+20%, reading 0.30) at X 10: down, cash first, nothing from stocks (at most the swept cash interest).
  const main = await hist({ ...HH, bondDrawdownPct: 10 }, MAIN);
  c.expect(kind(main, 2)).toBe('down');
  c.expect(main.rows[2].cashWithdrawn).toBe(30000);
  c.expect(stockDraw(main, MAIN, 2) <= 1e-6 * main.rows[2].expenses).toBe(true);
});

it('the trim: the lifelong reserve is not trimmed in a triggered year, trimmed in the next untriggered one; the glide trims either way', async () => {
  // Retired from the start. A spending tier of $200,000 through 62 (year 2): the reserve is refilled to two years of those expenses in year 2 (-30%, read
  // at 0: up), then the expenses fall, so from year 3 the reserve holds about four years against a target of two. Year 3 (+50%)
  // reads 0.30: triggered at X 10. Its close, 1.1 × 1.1 × 0.7 × 1.5 = 1.2705, is a new peak, so year 4 reads 0.
  const tier = [{ name: 'Travel', amount: 200000, startAge: 60, endAge: 62, flat: false, followGrowth: true, growth: 0 }];
  const p = path([10, 10, -30, 50, 10]);
  const run = (g, X) => hist({ ...HH, retireAgeA: 60, spendingTiers: tier, bondGlideYears: g, bondDrawdownPct: X }, p);
  const g0 = await run(0, 10);
  const e3 = g0.rows[3].expenses, e4 = g0.rows[4].expenses;
  c.expect(kind(g0, 3)).toBe('down');
  // Untrimmed: the reserve fell by the year's draw alone and stays well above its target.
  c.expect(near(reserve(g0.trace[2]) - reserve(g0.trace[3]), withdrawn(g0.rows[3]), e3)).toBe(true);
  c.expect(reserve(g0.trace[3]) > 3 * e3).toBe(true);
  // Year 4: trimmed to its target (two years of expenses).
  c.expect(near(reserve(g0.trace[4]), 2 * e4, e4)).toBe(true);
  // At X 0 year 3 (+50%) is up and trims.
  const g0off = await run(0, 0);
  c.expect(near(reserve(g0off.trace[3]), 2 * g0off.rows[3].expenses, e3)).toBe(true);
  // Glide 5 (from year 0): the triggered year 3 trims to the glided target, (1 - 3 / 5) × 2 years, then spends from it.
  const g5 = await run(5, 10);
  c.expect(kind(g5, 3)).toBe('down');
  c.expect(g5.rows[3].cashWithdrawn).toBe(30000);
  c.expect(near(reserve(g5.trace[3]) + withdrawn(g5.rows[3]), 0.4 * 2 * g5.rows[3].expenses, e3)).toBe(true);
});

it('the surplus: nothing is routed into the reserve while triggered; the bridge still takes it (decision M)', async () => {
  // Retired on a $150,000 pension: every year has a surplus. All the savings are in the brokerage account, where a plan retiring now
  // buys no bonds, so the reserve starts empty and only the surplus fills it. -30, +20, +15, +10: year 0 is the lag (up at X 10), years 1 and 2 read
  // 0.30 and 0.16 (triggered at X 10), year 3 reads 1 - 0.966 = 0.034.
  const p = path([-30, 20, 15, 10]);
  const pension = { ...HH, retireAgeA: 60, pensionYearlyA: 150000, pensionStartAgeA: 60, taxable: 1500000, traditional: 0, roth: 0, bridgeBondYears: 0 };
  const on = await hist({ ...pension, bondDrawdownPct: 10 }, p), off = await hist({ ...pension, bondDrawdownPct: 0 }, p);
  c.expect(on.rows[0].toBondReserve > 0).toBe(true);
  for (const y of [1, 2]) {
    c.expect(on.rows[y].toBondReserve, 'year ' + y).toBe(0);
    c.expect(on.rows[y].reinvested > 0, 'year ' + y).toBe(true);
    c.expect(reserve(on.trace[y]), 'year ' + y).toBe(reserve(on.trace[y - 1]));
  }
  // Not vacuous: the reserve was below the year's target (X 0 routes into it in years 1 and 2, both up; X 10 routes again from year 3).
  c.expect(off.rows[1].toBondReserve > 0).toBe(true);
  c.expect(reserve(off.trace[2]) > reserve(on.trace[2])).toBe(true);
  c.expect(on.rows[3].toBondReserve > 0).toBe(true);
  // At X 0 the -30 year routes nothing.
  c.expect(off.rows[0].toBondReserve).toBe(0);
  // A bridge below its target: retired at 52 on a $200,000 pension (a surplus every year), $20,000 in the brokerage account, a
  // 3-year bridge. Year 1 (+20%, reading 0.30) is triggered at X 10: the surplus still tops the bridge up, and the retirement
  // reserve, below its target, gets none of it.
  const br = { ...HH, ageA: 52, retireAgeA: 52, taxable: 20000, pensionYearlyA: 200000, pensionStartAgeA: 52, bridgeBondYears: 3 };
  const bOn = await hist({ ...br, bondDrawdownPct: 10 }, p), bOff = await hist({ ...br, bondDrawdownPct: 0 }, p);
  const e1 = bOn.rows[1].expenses;
  c.expect(bOn.rows[1].toBondReserve > 0).toBe(true);
  c.expect(near(bOn.rows[1].toBondReserve, bOn.trace[1].bridgeBonds - bOn.trace[0].bridgeBonds, e1)).toBe(true);
  c.expect(reserve(bOn.trace[1])).toBe(reserve(bOn.trace[0]));
  // The year's target, two years of expenses (X 0's year 1 is up: refilled or trimmed to it), is above X 10's reserve.
  c.expect(near(reserve(bOff.trace[1]), 2 * bOff.rows[1].expenses, e1)).toBe(true);
  c.expect(reserve(bOn.trace[1]) < 2 * e1).toBe(true);
});

it('cash with no reserve: the trigger moves the year cash is spent', async () => {
  const none = { ...HH, bondYears: 0, bridgeBondYears: 0 };
  const on = await hist({ ...none, bondDrawdownPct: 10 }, MAIN), off = await hist({ ...none, bondDrawdownPct: 0 }, MAIN);
  // X 10: the -30 year (year 1, read at 0) spends stocks and keeps the cash; the +20 year (reading 0.30) spends the cash first.
  c.expect([on.rows[1].cashWithdrawn, on.rows[1].cash]).toStrictEqual([0, 30000]);
  c.expect(on.rows[2].cashWithdrawn).toBe(30000);
  // X 0: the -30 year spends the cash.
  c.expect([off.rows[1].cashWithdrawn, off.rows[1].cash]).toStrictEqual([30000, 0]);
});

it('the standard mode never reads it, even with the return below inflation', async () => {
  for (const [label, patch] of [['default rates', HH], ['return below inflation', { ...HH, returnRate: 2, inflation: 3 }]]) {
    const x0 = await std({ ...patch, bondDrawdownPct: 0 });
    for (const X of [10, 50]) c.expect(await std({ ...patch, bondDrawdownPct: X }), label + ', X ' + X).toStrictEqual(x0);
  }
  // Not vacuous: the same rates as a history path (2% stocks, 3% inflation every year: the real level falls every year) trigger
  // the bucket mode at X 1 (from year 2, reading 1 - (1.02 / 1.03)^2 = 0.0193...), where X 0 sees only up years.
  const fixed = (y) => [2000 + y, 2, 3, 0, 0];
  const b1 = await hist({ ...HH, bondDrawdownPct: 1 }, fixed), b0 = await hist({ ...HH, bondDrawdownPct: 0 }, fixed);
  c.expect([kind(b1, 1), kind(b1, 2)]).toStrictEqual(['up', 'down']);
  c.expect(kinds(b0, 5)).toStrictEqual(['up', 'up', 'up', 'up', 'up']);
});

it('a market scenario in the bucket order: down from the year after the crash until the level is back within X', async () => {
  // The plan's return equals its inflation (3%), so the real level is the crash's own: 0.7 at the close of year 2 (age 62), then
  // 0.7 × (1 / 0.7)^(k / 4) for k = 1, 2, 3 (0.7653, 0.8367, 0.9146) and 1 from year 6. The drawdowns read: year 2 0 (the lag),
  // year 3 0.30, year 4 0.2347, year 5 0.1633, year 6 0.0854, year 7 0. A 5-year reserve, so it lasts the three down years.
  const crash = (order) => ({ kind: 'crash', order, crashes: [{ age: 62, drop: 30, fallYears: 1, recoverPct: 100, recoverYears: 4, inflation: 3, bondReturn: 0 }] });
  const sc = { ...HH, bondYears: 5, returnRate: 3, inflation: 3, bondReturn: 0 };
  const on = await std({ ...sc, marketScenario: crash('bucket'), bondDrawdownPct: 10 });
  const off = await std({ ...sc, marketScenario: crash('bucket'), bondDrawdownPct: 0 });
  // The crash year draws stocks first at X 10 (the cash kept), cash first at X 0.
  c.expect([on[2].cashWithdrawn, on[2].cash > 0]).toStrictEqual([0, true]);
  c.expect(off[2].cashWithdrawn > 0).toBe(true);
  // X 10: years 3-5 spend cash (year 3) and bonds, no refill (falling, below the target: no trim either); years 6 and 7 refill.
  c.expect(on[3].cashWithdrawn > 0).toBe(true);
  c.expect([3, 4, 5, 6, 7].map((y) => on[y].bonds < on[y - 1].bonds)).toStrictEqual([true, true, true, false, false]);
  c.expect([3, 4, 5].map((y) => on[y].bonds < 5 * on[y].expenses)).toStrictEqual([true, true, true]);
  c.expect([6, 7].map((y) => on[y].bonds > on[y - 1].bonds)).toStrictEqual([true, true]);
  // X 0: the recovery years are up years, each ending at its target (five years of its expenses: refilled, or trimmed at 65).
  c.expect([3, 4, 5, 6, 7].map((y) => near(off[y].bonds, 5 * off[y].expenses, off[y].expenses))).toStrictEqual([true, true, true, true, true]);
  // The standard order never reads it.
  c.expect(await std({ ...sc, marketScenario: crash('standard'), bondDrawdownPct: 10 })).toStrictEqual(await std({ ...sc, marketScenario: crash('standard'), bondDrawdownPct: 0 }));
});

it('Monte Carlo: X 10 and X 0 run the same paths (the seed leaves the key out); the success rates are reported', async () => {
  const out = [];
  for (const X of [0, 10]) {
    const w = await world();
    await w.setState(legacyToAccounts({ ...HH, bondDrawdownPct: X }, null));
    const sim = await w.load('shared/core/projection/simulate.js');
    const ctx = await w.ctx();
    const seed = sim.monteCarloSeed(ctx.taxYear, 20, ctx.inputs);
    const mc = sim.monteCarloSummaryWith(ctx, 20);
    // The inputs' own seed is the one given explicitly.
    c.expect(sim.monteCarloSummaryWith(ctx, 20, seed), 'X ' + X).toStrictEqual(mc);
    out.push({ X, seed, mc });
  }
  c.expect(out[1].seed).toBe(out[0].seed);
  // The trigger reached the paths: the bands differ.
  c.expect(out[1].mc.bands).not.toStrictEqual(out[0].mc.bands);
  console.log('bond-trigger Monte Carlo (20 paths, seed ' + out[0].seed + '): success X 0 ' + out[0].mc.successRate + ', X 10 ' + out[1].mc.successRate);
});

it('a stored history plan goes stale at X 10; the standard rows are then the automatic plan\'s; the end-value fingerprint does not move', async () => {
  // history-search.test.js's MAT household (MFJ, 62, conversions on, the cliff plan on), a 2-year reserve.
  const MAT = {
    ...scanHouseholds({ conversions: true }).find((h) => h.g.filing === 'mfj' && h.g.age === 62 && h.g.trad === 500000 && h.g.taxable === 300000 && h.g.spending === 60000 && h.g.elections === 'none').patch,
    bondYears: 2,
  };
  const w = await world();
  const store = await w.load('shared/core/store.js');
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  const { historyPlanFingerprint, planFingerprintJson } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const e = await engine(w);
  await w.setState(MAT);
  const auto = computeCliffPlan(await w.ctx()).plan;
  const fp0 = planFingerprintJson(store.state);
  // A plan other than the automatic one (a 35% bracket conversion at 63), applied as a history plan made at X 0.
  const plan = { ...auto, conv: { 63: 'b35' } };
  const sp = { v: 1, plan, objective: 'histWorst', mult: plan.mult, madeFor: historyPlanFingerprint(store.state), taxYear: 2026, summary: { gain: 0, success: { hist: [null, null], mc: [null, null] } } };
  const autoRows0 = e.simulateRaw().rows;
  await w.setState({ ...MAT, storedPlan: sp });
  c.expect(store.state.storedPlan).toStrictEqual(sp);
  c.expect(computeCliffPlan(await w.ctx()).report.stored.reason).toBe('kept');
  // Not vacuous: at X 0 the stored plan runs, and its rows are not the automatic plan's.
  c.expect(e.simulateRaw().rows).not.toStrictEqual(autoRows0);
  await w.setState({ ...MAT, storedPlan: sp, bondDrawdownPct: 10 });
  c.expect(historyPlanFingerprint(store.state)).not.toBe(sp.madeFor);
  c.expect(computeCliffPlan(await w.ctx()).report.stored.reason).toBe('stale');
  const stale = e.simulateRaw().rows;
  await w.setState({ ...MAT, bondDrawdownPct: 10 });
  c.expect(stale).toStrictEqual(e.simulateRaw().rows);
  c.expect(planFingerprintJson(store.state)).toBe(fp0);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(134);
});
