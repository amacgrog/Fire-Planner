// The bond reserve's glide (bond reserve Step 2): the input (Task 1: normalization, the reader, the plan fingerprint, the Monte Carlo seed) and the engine (Task 3).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

it('normalizeState reads bondGlideYears: missing or junk the default (a save: 0), rounded, clamped 0-15', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { defaults } = await w.load('us/core/inputs/defaults.js');
  // a missing or junk key reads the default; a save reads it at its value before Step 6 (0), whatever the default now is
  expect(normalizeState({}).bondGlideYears).toBe(defaults.bondGlideYears);
  expect(normalizeState({}, { save: true }).bondGlideYears).toBe(0);
  expect(normalizeState({ bondGlideYears: '7.6' }).bondGlideYears).toBe(8);
  expect(normalizeState({ bondGlideYears: -3 }).bondGlideYears).toBe(0);
  expect(normalizeState({ bondGlideYears: 40 }).bondGlideYears).toBe(15);
  for (const junk of ['x', '', null]) {
    expect(normalizeState({ bondGlideYears: junk }).bondGlideYears).toBe(defaults.bondGlideYears);
    expect(normalizeState({ bondGlideYears: junk }, { save: true }).bondGlideYears).toBe(0);
  }
});

it('getBondGlideYears: no key 0, 5 stays 5', async () => {
  const w = await world();
  const { getBondGlideYears } = await w.load('shared/core/projection/year-factors.js');
  expect(getBondGlideYears({})).toBe(0);
  expect(getBondGlideYears({ bondGlideYears: 5 })).toBe(5);
});

it('the plan fingerprint counts the glide only away from 0 and with a reserve', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
  const base = normalizeState({ ...PRE_STEP6_BOND, bondYears: 2 });
  const { bondGlideYears, ...noKey } = base;
  expect(bondGlideYears).toBe(0);
  expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKey));
  expect(planFingerprintJson({ ...base, bondGlideYears: 5 })).not.toBe(planFingerprintJson(base));
  const none = { ...base, bondYears: 0 };
  expect(planFingerprintJson({ ...none, bondGlideYears: 5 })).toBe(planFingerprintJson(none));
});

it('monteCarloSeed ignores bondGlideYears', async () => {
  const w = await world();
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  expect(monteCarloSeed(2026, 500, { ...s, bondGlideYears: 5 })).toBe(monteCarloSeed(2026, 500, { ...s, bondGlideYears: 0 }));
});

// ---- Task 3: the engine's glide (runProjection, standard and bucket modes) ----
// The base household (the brief's pins): single, 60, retiring at 62 (R = 2, the build in years 0-1, G0 = 2), $1.5M mostly
// traditional, a 2-year reserve built, timing 'end', Texas, no ACA (a forced-pass refund would lower the row's expenses below the
// target's base), no conversions, no cliff plan, no Social Security, bonds earning 0% (year-end bonds are the post-trim reserve).
// Under these pins the row's `expenses` is the reserve's base (`reserveSpend`, `expensesFull - lumpExpense`), so the glided target
// of year y is `expenses × 2 × glideF(y)`. Engine runs are compared to each other or to that formula (rule 6).
import { afterAll } from 'vitest';
import { makeCounter } from '../helpers/count.js';

const { legacyToAccounts } = require('../../legacy_balances.js');
const c = makeCounter();

// the other bond keys off (the bond settings before Step 6); this test's subject is the reserve, not the new defaults (bond reserve Step 6)
const BASE = {
  ...PRE_STEP6_BOND, singlePerson: true, ageA: 60, retireAgeA: 62, lifeExpectancyA: 90, taxable: 150000, traditional: 1300000, roth: 50000,
  bondYears: 2, bondStart: 'build', withdrawalTiming: 'end', stateTax: 'tx', acaEnabled: false, bondReturn: 0,
  rothConvEnabled: false, cliffGuardEnabled: false, ssMonthlyA: 0,
};
const PENSION = 250000; // a pension well above the year's expenses (~110k-150k): a surplus year, no draw

// One run, in a fresh world: the standard projection (or a market scenario) through runSourceFor, or one historical start year in the
// bucket mode. Returns the rows and the trace (bondTaxable, bondTraditional, bondRoth, bridgeBonds, taxable, taxableBasis, gainRealized).
async function run(patch, { histStart, retireNowBuild = false } = {}) {
  const w = await world();
  w.setTaxYear(2026);
  // Bond reserve Step 4: the test switch back to the pre-Step 4 retire-now ramp
  if (retireNowBuild) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true);
  const st = await w.setState();
  const { runProjection } = await w.load('us/core/projection/run-projection.js');
  const { BUCKET_MODE } = await w.load('us/core/projection/year-modes.js');
  const { historicalYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { runSourceFor } = await w.load('shared/core/projection/run-source.js');
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const base = JSON.parse(JSON.stringify(st));
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, base, legacyToAccounts(patch, base));
  let src, i = -1;
  if (histStart !== undefined) {
    const ctx = await w.ctx({ taxFactors: [] });
    i = HIST.findIndex((h) => h[0] === histStart);
    src = { ctx, mode: BUCKET_MODE, source: historicalYearSource(ctx.inputs, (y) => HIST[i + y], ctx.taxFactors) };
  } else src = runSourceFor(await w.ctx());
  const trace = [];
  const result = runProjection(src.ctx, { mode: src.mode, source: src.source, retireAgeA: src.ctx.inputs.retireAgeA, retireAgeB: src.ctx.inputs.retireAgeB, trace });
  return { rows: result.rows, trace, hist: (y) => HIST[i + y] };
}
// The retirement reserve at the year's end (the bridge counter is not part of it).
const reserve = (t) => t.bondTaxable - (t.bridgeBonds || 0) + t.bondTraditional + t.bondRoth;
// The glided target: the trim's per-bucket fractions need not sum back to it to the last bit, so within a millionth of a year's expenses.
const atShare = (r, f) => Math.abs(r.bonds - r.expenses * 2 * f) <= 1e-6 * r.expenses;
const drawn = (r) => r.taxableWithdrawn + r.traditionalWithdrawn + r.rothWithdrawn + r.cashWithdrawn;

it('the gates: bondYears 0 with a glide is the glide-0 run; before the first step nothing moves', async () => {
  for (const histStart of [undefined, 1970]) {
    const none5 = await run({ ...BASE, bondYears: 0, bondGlideYears: 5 }, { histStart });
    const none0 = await run({ ...BASE, bondYears: 0, bondGlideYears: 0 }, { histStart });
    c.expect(none5.rows).toStrictEqual(none0.rows);
    const g5 = await run({ ...BASE, bondGlideYears: 5 }, { histStart });
    const g0 = await run({ ...BASE, bondGlideYears: 0 }, { histStart });
    // Rows 0..G0 (G0 = 2) are the glide-0 run's; the first step (year 3) is not (so the comparison can fail).
    c.expect(g5.rows.slice(0, 3)).toStrictEqual(g0.rows.slice(0, 3));
    c.expect(g5.rows[3].bonds < g0.rows[3].bonds).toBe(true);
  }
});

it('the schedule (standard mode): the reserve falls evenly from G0 to 0 over five years, then stays 0', async () => {
  const R = 2;
  const { rows } = await run({ ...BASE, bondGlideYears: 5 });
  // At G0 the build's ladder target (two years of projected spending) is above 2 × expenses(R): the trim binds from G0 on.
  for (let y = R; y <= R + 4; y++) c.expect(atShare(rows[y], 1 - (y - R) / 5), 'year ' + y).toBe(true);
  c.expect(rows.length > R + 10).toBe(true);
  for (let y = R + 5; y < rows.length; y++) c.expect(rows[y].bonds <= 1e-9, 'year ' + y).toBe(true);
  const off = await run({ ...BASE, bondGlideYears: 0 });
  c.expect(off.rows[R + 5].bonds > 0).toBe(true);
});

it('a surplus year during the glide is not rebuilt above the glided target; the rest of the surplus lands in taxable', async () => {
  // The pension starts at 64 (year 4, glideF 0.6).
  const g5 = (await run({ ...BASE, bondGlideYears: 5, pensionYearlyA: PENSION, pensionStartAgeA: 64 })).rows;
  const g0 = (await run({ ...BASE, bondGlideYears: 0, pensionYearlyA: PENSION, pensionStartAgeA: 64 })).rows;
  c.expect(drawn(g5[4])).toBe(0);
  c.expect(drawn(g0[4])).toBe(0);
  c.expect(atShare(g5[4], 0.6)).toBe(true);
  // Without the glide the surplus first tops the reserve up to its (inflated) target; with it the reserve is already above its
  // target, so that top-up lands in taxable instead (taxable is 0 in year 3 in both runs, so no growth separates them).
  c.expect(g5[3].taxable).toBe(0);
  c.expect(g0[3].taxable).toBe(0);
  const topUp = g0[4].bonds - g0[3].bonds;
  c.expect(topUp > 1000).toBe(true);
  c.expect(Math.abs(g5[4].taxable - g0[4].taxable - topUp) <= 1e-6 * g0[4].expenses).toBe(true);
});

it('a surplus year after the glide ends: the reserve stays 0 and the surplus lands in taxable', async () => {
  // The pension starts at 67 (year 7 = G0 + 5).
  const g5 = (await run({ ...BASE, bondGlideYears: 5, pensionYearlyA: PENSION, pensionStartAgeA: 67 })).rows;
  const g0 = (await run({ ...BASE, bondGlideYears: 0, pensionYearlyA: PENSION, pensionStartAgeA: 67 })).rows;
  c.expect(drawn(g5[7])).toBe(0);
  c.expect(g5[7].bonds <= 1e-9).toBe(true);
  c.expect(g5[6].taxable).toBe(0);
  c.expect(g0[6].taxable).toBe(0);
  const topUp = g0[7].bonds - g0[6].bonds;
  c.expect(topUp > 1000).toBe(true);
  c.expect(Math.abs(g5[7].taxable - g0[7].taxable - topUp) <= 1e-6 * g0[7].expenses).toBe(true);
});

it('G0 by start: held retiring now, build retiring now, and either start retiring in three years', async () => {
  const share = (rows, y) => rows[y].bonds / (2 * rows[y].expenses);
  // 'held', retiring now: G0 = 0.
  let rows = (await run({ ...BASE, ageA: 62, bondStart: 'held', bondGlideYears: 5 })).rows;
  c.expect(atShare(rows[0], 1)).toBe(true);
  c.expect(atShare(rows[1], 0.8), 'held now, year 1: ' + share(rows, 1)).toBe(true);
  // 'build', retiring now (Step 4): the reserve is bought on day one, so G0 = 0 as for held. The reserve fits in traditional, so the
  // run is the held run's.
  rows = (await run({ ...BASE, ageA: 62, bondGlideYears: 5 })).rows;
  c.expect(atShare(rows[0], 1)).toBe(true);
  c.expect(atShare(rows[1], 0.8), 'build now, year 1: ' + share(rows, 1)).toBe(true);
  c.expect(rows).toStrictEqual((await run({ ...BASE, ageA: 62, bondStart: 'held', bondGlideYears: 5 })).rows);
  // Under the test switch (the pre-Step 4 build), bondYears 2: the build in years 0-1, G0 = 2.
  rows = (await run({ ...BASE, ageA: 62, bondGlideYears: 5 }, { retireNowBuild: true })).rows;
  const off = (await run({ ...BASE, ageA: 62, bondGlideYears: 0 }, { retireNowBuild: true })).rows;
  c.expect(rows.slice(0, 2)).toStrictEqual(off.slice(0, 2));
  c.expect(atShare(rows[2], 1)).toBe(true);
  c.expect(atShare(rows[3], 0.8), 'build now (switch), year 3: ' + share(rows, 3)).toBe(true);
  // Retiring in three years, either start: G0 = 3.
  for (const bondStart of ['build', 'held']) {
    rows = (await run({ ...BASE, ageA: 59, bondStart, bondGlideYears: 5 })).rows;
    const off3 = (await run({ ...BASE, ageA: 59, bondStart, bondGlideYears: 0 })).rows;
    c.expect(rows.slice(0, 4)).toStrictEqual(off3.slice(0, 4));
    c.expect(atShare(rows[3], 1), bondStart + ' in 3, year 3').toBe(true);
    c.expect(atShare(rows[4], 0.8), bondStart + ' in 3, year 4: ' + share(rows, 4)).toBe(true);
  }
});

it('no tax event: a reserve in the brokerage account glides back to stocks as a relabel (no gain, the same tax and basis)', async () => {
  // 'held', retiring now, with almost nothing in the retirement accounts: placeHeldReserve's last resort relabels the reserve out of
  // taxable (basisRatio 50, so its basis share is half). The pension (from 63, year 1, the first glide step) leaves a surplus: no
  // draw. No dividends: a dividend on the stocks the glide hands back would be taxed (and reinvested as basis) in that year.
  const hh = (g) => ({ ...BASE, ageA: 62, bondStart: 'held', taxable: 1500000, basisRatio: 50, traditional: 10000, roth: 0, dividendYield: 0,
    pensionYearlyA: PENSION, pensionStartAgeA: 63, bondGlideYears: g });
  const a = await run(hh(5)), b = await run(hh(0));
  const y = 1;
  c.expect(a.trace[0]).toStrictEqual(b.trace[0]);
  c.expect(a.trace[0].bondTaxable > 100000).toBe(true);
  c.expect(drawn(a.rows[y])).toBe(0);
  c.expect(drawn(b.rows[y])).toBe(0);
  c.expect(a.trace[y].gainRealized).toBe(0);
  c.expect(b.trace[y].gainRealized).toBe(0);
  const fell = b.trace[y].bondTaxable - a.trace[y].bondTaxable,
    rose = a.trace[y].taxable - b.trace[y].taxable;
  c.expect(fell > 10000).toBe(true);
  c.expect(Math.abs(fell - rose) <= 1e-6 * fell).toBe(true);
  c.expect(a.rows[y].tax).toBe(b.rows[y].tax);
  // The trace carries taxableBasis but not bondTaxableBasis, so the latter is rebuilt from the moves (bonds earn 0%): the year-0
  // taxable bonds hold half their value as basis (relabelled at basisRatio 50, the year-0 trim proportional); in year 1 the glide-0
  // run's surplus tops them up with new bonds at full basis, while the glide-5 run trims them proportionally (half of it basis).
  const b0 = a.trace[0].bondTaxable;
  const bondBasisB = b0 / 2 + (b.trace[y].bondTaxable - b0),
    bondBasisA = a.trace[y].bondTaxable / 2;
  c.expect(Math.abs(a.trace[y].taxableBasis + bondBasisA - (b.trace[y].taxableBasis + bondBasisB)) <= 1e-6 * b0).toBe(true);
});

it('the bridge is untouched: its counter follows the glide-0 run until it ends', async () => {
  const hh = (g) => ({ ...BASE, ageA: 55, retireAgeA: 55, taxable: 600000, bridgeBondYears: 3, bondGlideYears: g });
  // picked at the retire-now build (bond reserve Step 4)
  const a = (await run(hh(5), { retireNowBuild: true })).trace, b = (await run(hh(0), { retireNowBuild: true })).trace;
  c.expect(a[0].bridgeBonds > 100000).toBe(true);
  // The bridge ends at 59 and a half (year 5 is its first year at 0).
  c.expect(a[5].bridgeBonds).toBe(0);
  c.expect(a.slice(0, 6).map((t) => t.bridgeBonds)).toStrictEqual(b.slice(0, 6).map((t) => t.bridgeBonds));
  // Not vacuous: the glide moved the retirement reserve during the bridge years.
  c.expect(reserve(a[4]) < reserve(b[4])).toBe(true);
});

it('the bucket mode glides in a down year (1973): the reserve is about 0.4 years of spending below the glide-0 run', async () => {
  const a = await run({ ...BASE, bondGlideYears: 5 }, { histStart: 1970 });
  const b = await run({ ...BASE, bondGlideYears: 0 }, { histStart: 1970 });
  const y = 3;
  c.expect(a.hist(y)[0]).toBe(1973);
  c.expect(a.hist(y)[1] < 0).toBe(true);
  c.expect(reserve(a.trace[2])).toBe(reserve(b.trace[2]));
  // Both runs grow the year-2 reserve at the year's bond return and spend a year of bonds from it; the glide-5 run trims it to
  // 0.8 × 2 years of expenses first. So the gap is the grown reserve less that target (within a millionth of a year's expenses: the two draws are the same).
  const exp = a.rows[y].expenses,
    gap = reserve(b.trace[y]) - reserve(a.trace[y]),
    want = reserve(b.trace[2]) * (1 + a.hist(y)[3] / 100) - 0.8 * 2 * exp;
  c.expect(Math.abs(gap - want) <= 1e-6 * exp, 'gap ' + gap + ' want ' + want).toBe(true);
  // About 0.4 years of spending (2 years × 1/5; the gap also carries the year's inflation and bond return): within a tenth of a year.
  c.expect(Math.abs(gap / exp - 0.4) <= 0.1).toBe(true);
});

it('the bucket schedule, exactly: with no draw the year-end reserve is the glided target, down years included', async () => {
  // A pension above spending from G0 (62): no draw from bonds in any glide year. The engine grows the balances before the trim,
  // so the year-end reserve is the target itself (not the target grown at the year's bond return).
  const { rows, trace, hist } = await run({ ...BASE, bondGlideYears: 5, pensionYearlyA: PENSION, pensionStartAgeA: 62 }, { histStart: 1970 });
  c.expect([3, 4, 5, 6].map((y) => hist(y)[1] < 0)).toStrictEqual([true, true, false, false]);
  for (let y = 2; y <= 7; y++) {
    const f = Math.max(0, 1 - (y - 2) / 5);
    c.expect(drawn(rows[y]), 'year ' + y).toBe(0);
    c.expect(Math.abs(reserve(trace[y]) - (rows[y].expenses - rows[y].lumpExpense) * 2 * f) <= 1e-6 * rows[y].expenses, 'year ' + y).toBe(true);
  }
});

it('a market scenario (bucket and standard order): the reserve is 0 at G0 + 5 with the glide, above 0 without', async () => {
  const crash = (order) => ({ kind: 'crash', order, crashes: [{ age: 62, drop: 30, fallYears: 2, recoverPct: 100, recoverYears: 3, inflation: 3, bondReturn: 0 }] });
  const bucket0 = await run({ ...BASE, bondGlideYears: 0, marketScenario: crash('bucket') });
  const std0 = await run({ ...BASE, bondGlideYears: 0, marketScenario: crash('standard') });
  // The scenario ran: in its fall years the bucket order spends the reserve, the standard order does not.
  c.expect(bucket0.rows[3].bonds < std0.rows[3].bonds / 2).toBe(true);
  for (const [order, off] of [['bucket', bucket0], ['standard', std0]]) {
    const on = await run({ ...BASE, bondGlideYears: 5, marketScenario: crash(order) });
    c.expect(reserve(on.trace[7]) <= 1e-9, order).toBe(true);
    c.expect(reserve(off.trace[7]) > 0, order).toBe(true);
  }
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(101);
});
