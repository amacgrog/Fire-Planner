// Bond reserve Step 4 (H14-H17): when a Build plan retiring later buys its reserve (bondBuyStart 'retire' | 'now') and over how many
// years (bondBuyYears, 0: the reserve's length). Hand figures under pins that make them exact or near exact (no inflation unless a
// case sets it, no healthcare, a renter paying no rent, spending 60,000: the 2-year reserve's target is 120,000; the reserve in
// traditional only, bondTradPct 100 with ample traditional). Growth is compared year to year as the previous year x 1.05 (the bond
// return) in the same process, with a written tolerance of a cent; nothing is a Math.pow literal (rule 6).
import { it, expect, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const require = createRequire(import.meta.url);
const { legacyToAccounts } = require('../../legacy_balances.js');

const NEW_COUNT = 259;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// The base household: single, 45, retiring at 55 (R = 10), working with a surplus every year, traditional 1,200,000, a 2-year
// reserve held in traditional, bonds earning 5%, timing 'end', Texas, no ACA, no cliff plan, the hand pins above.
const LATER = {
  singlePerson: true, ageA: 45, retireAgeA: 55, lifeExpectancyA: 90, incomeA: 200000, traditional: 1200000, roth: 200000, taxable: 400000,
  basisRatio: 62.5, cash: 50000, bondYears: 2, bondTradPct: 100, bondReturn: 5, withdrawalTiming: 'end', stateTax: 'tx', acaEnabled: false,
  cliffGuardEnabled: false, inflation: 0, medicalInflation: 0, healthcare: 0, tenure: 'rent', rent: 0, spending: 60000,
};
// The case that buys at the top-up: bonds earn 0 and prices rise 2% a year, so the window's-end target falls short of the nominal one.
const SHORT = { ...LATER, bondReturn: 0, inflation: 2 };
// A couple retiring years apart: A 45 retiring at 55 (year 10), B 50 retiring at 55 (year 5), R = 10.
const COUPLE = { ...LATER, singlePerson: false, ageB: 50, retireAgeB: 55, lifeExpectancyB: 90, incomeB: 100000, filingStatus: 'mfj' };

// One run in a fresh world: the result (simulateHistoricalRaw from `hist`'s start year, else simulateRaw) and the year-end balances.
// `workingYearBonds`: the test switch that turns off the rule against buying in any working year, so that only 'now''s own gate is left.
async function run(patch, { hist, workingYearBonds = false } = {}) {
  const w = await world();
  if (workingYearBonds) (await w.load('us/core/test-hooks.js')).assignWorkingYearBonds(true);
  w.setTaxYear(2026);
  const st = await w.setState();
  const e = await engine(w);
  const base = JSON.parse(JSON.stringify(st));
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, base, legacyToAccounts(patch, base));
  let path, rows;
  if (hist !== undefined) {
    const { HIST } = await w.load('shared/core/projection/historical-data.js');
    const i = HIST.findIndex((h) => h[0] === hist);
    path = (y) => HIST[i + y];
    rows = HIST.slice(i);
  }
  const result = path ? e.simulateHistoricalRaw(path) : e.simulateRaw();
  const trace = e.accountTrace(undefined, undefined, path);
  return { result, trace, hist: rows };
}
// The retirement reserve at a year's end (no bridge in these cases but the bridge ones, which read bridgeBonds).
const reserve = (t) => t.bondTaxable - (t.bridgeBonds > 0 ? Math.min(t.bridgeBonds, t.bondTaxable) : 0) + t.bondTraditional + t.bondRoth;
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const years = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// ---- 1. The defaults are today's window ----
for (const [name, hh, opts] of [
  ['single', LATER, {}],
  ['couple retiring years apart, a bridge', { ...COUPLE, bridgeBondYears: 3, bondYears: 4 }, {}],
  ['single, history from 1975', LATER, { hist: 1975 }],
]) {
  it(`defaults, ${name}: 'retire' with X = the reserve's length is the default run (the custom window path, bit-identical)`, async () => {
    const def = await run(hh, opts);
    // The reserve's length: the longer of the reserve and the bridge, whole years.
    const x = Math.max(Math.ceil(hh.bondYears), Math.ceil(hh.bridgeBondYears || 0));
    const custom = await run({ ...hh, bondBuyStart: 'retire', bondBuyYears: x }, opts);
    c.expect(def.result.retirementYear).toBe(10);
    c.expect(custom.result).toStrictEqual(def.result);
    c.expect(custom.trace.map(reserve)).toStrictEqual(def.trace.map(reserve));
  });
}

it('the hand target: 2 years x 60,000 = 120,000, bought by default over years 8-9 (60,000, then 120,000)', async () => {
  const { result, trace } = await run(LATER);
  c.expect(result.ladderTarget).toBe(120000);
  c.expect(years(0, 7).map((y) => reserve(trace[y]))).toStrictEqual(Array(8).fill(0));
  c.expect(reserve(trace[8])).toBe(60000);
  c.expect(reserve(trace[9])).toBe(120000);
});

// ---- 2. Before retirement over X years ----
it("'retire' with X = 2 on a 5-year reserve buys in the last 2 years only (the default buys over years 5-9)", async () => {
  const hh = { ...LATER, bondYears: 5, bondReturn: 0 };
  const def = await run(hh), two = await run({ ...hh, bondBuyYears: 2 });
  c.expect(def.result.ladderTarget).toBe(300000);
  c.expect(reserve(def.trace[5])).toBe(60000);
  c.expect(years(0, 7).map((y) => reserve(two.trace[y]))).toStrictEqual(Array(8).fill(0));
  c.expect(reserve(two.trace[8])).toBe(150000);
  c.expect(reserve(two.trace[9])).toBe(300000);
  c.expect(reserve(def.trace[9])).toBe(300000);
  // X longer than the reserve: 'retire' with X = 8 starts in year 2 (300,000 / 8 a year).
  const eight = await run({ ...hh, bondBuyYears: 8 });
  c.expect(reserve(eight.trace[1])).toBe(0);
  c.expect(reserve(eight.trace[2])).toBe(37500);
  c.expect(reserve(eight.trace[9])).toBe(300000);
});

// ---- 3. Now over X years, then left to grow, then the last working year's top-up ----
// H16 option (b): the ramp buys toward the targets in the prices of the window's end (the nominal targets deflated over the
// floor(R) - X years from the window's end to retirement), so the reserve is full when the window ends; the top-up then buys only
// when the bonds earned less than the inflation.
it("'now' with X = 3, bonds at 5%, no inflation: the target by year 2, grown untouched in years 3-8, no top-up in year 9", async () => {
  const { result, trace } = await run({ ...LATER, bondBuyStart: 'now', bondBuyYears: 3 });
  const T = result.ladderTarget;
  c.expect(T).toBe(120000);
  // Years 0-2: a third of the target a year (the year's growth first: the ramp buys only what is missing).
  c.expect(near(reserve(trace[0]), 40000)).toBe(true);
  c.expect(near(reserve(trace[1]), 80000)).toBe(true);
  c.expect(near(reserve(trace[2]), 120000)).toBe(true);
  // Years 3-8 (k = year - 2): the previous year's bonds x 1.05, nothing bought.
  for (const y of years(3, 8)) c.expect(near(reserve(trace[y]), reserve(trace[y - 1]) * 1.05), `year ${y}`).toBe(true);
  // Year 9: above the nominal target already, so the top-up buys nothing: it grows like the others.
  c.expect(reserve(trace[8]) > T).toBe(true);
  c.expect(near(reserve(trace[9]), reserve(trace[8]) * 1.05)).toBe(true);
  // No brokerage sale in any working year (the reserve fits in traditional).
  c.expect(result.rows.slice(0, 10).map((r) => r.taxableSaleForTax)).toStrictEqual(Array(10).fill(0));
  // The split and the fill are reported at R - 1 against the nominal targets.
  c.expect(result.bondSplitHeld).toBe(100);
});

it("'now' with X = 3, bonds at 5%, 2% inflation: full in year 2's prices at the window's end, no top-up in year 9", async () => {
  const { result, trace } = await run({ ...LATER, inflation: 2, bondBuyStart: 'now', bondBuyYears: 3 });
  // The nominal target 60,000 x (1.02^10 + 1.02^11); the window's, 7 years less inflation: 60,000 x (1.02^3 + 1.02^4) = 128,618.4096.
  c.expect(near(result.ladderTarget, 147742.12)).toBe(true);
  c.expect(near(reserve(trace[0]), 42872.8032)).toBe(true);
  c.expect(near(reserve(trace[1]), 85745.6064)).toBe(true);
  c.expect(near(reserve(trace[2]), 128618.4096)).toBe(true);
  // Years 3-9: the previous year's bonds x 1.05; the bonds outgrew the inflation, so year 9 buys nothing.
  for (const y of years(3, 9)) c.expect(near(reserve(trace[y]), reserve(trace[y - 1]) * 1.05), `year ${y}`).toBe(true);
  c.expect(reserve(trace[9]) > result.ladderTarget).toBe(true);
});

it("'now' with X = 3, bonds at 0, 2% inflation: full in year 2's prices, flat in years 3-8, topped up to the nominal target in year 9", async () => {
  const { result, trace } = await run({ ...SHORT, bondBuyStart: 'now', bondBuyYears: 3 });
  c.expect(near(result.ladderTarget, 147742.12)).toBe(true);
  c.expect(near(reserve(trace[2]), 128618.4096)).toBe(true);
  for (const y of years(3, 8)) c.expect(reserve(trace[y]), `year ${y}`).toBe(reserve(trace[2]));
  // The top-up buys the 7 years of inflation the bonds did not earn: 147,742.12 - 128,618.41 = 19,123.71.
  c.expect(near(reserve(trace[9]), 147742.12)).toBe(true);
  c.expect(near(reserve(trace[9]) - reserve(trace[8]), 19123.71, 0.02)).toBe(true);
  // 'retire' reaches the same nominal reserve at R - 1.
  const before = await run(SHORT);
  c.expect(near(reserve(before.trace[9]), reserve(trace[9]))).toBe(true);
});

for (const [name, hh] of [['bonds at 5%, no inflation', LATER], ['bonds at 0, 2% inflation', SHORT]]) {
  it(`'now' with X >= R (R = 10), ${name}: X = 10 and X = 12 are 'retire' with X = 10, bit for bit`, async () => {
    const before = await run({ ...hh, bondBuyYears: 10 });
    for (const x of [10, 12]) {
      const now = await run({ ...hh, bondBuyStart: 'now', bondBuyYears: x });
      c.expect(now.result, `X = ${x}`).toStrictEqual(before.result);
      c.expect(now.trace.map(reserve), `X = ${x}`).toStrictEqual(before.trace.map(reserve));
    }
    // Bought from year 0, a tenth of the nominal target a year, the target at R - 1.
    c.expect(reserve(before.trace[0]) > 0).toBe(true);
    c.expect(near(reserve(before.trace[9]), before.result.ladderTarget)).toBe(true);
  });
}

// A fractional retirement (55.5: R = 10.5, the ramp's last year lastBuy = 9): the window's targets are the nominal ones deflated
// over floor(R) - X years (from the window's end to the end of lastBuy, where the ramp holds the nominal targets), not R - X.
it("'now' with R = 10.5, X = 3, bonds at 2%, 2% inflation: full at the window's end and, the bonds earning the inflation, no top-up", async () => {
  const { result, trace } = await run({ ...LATER, retireAgeA: 55.5, bondReturn: 2, inflation: 2, bondBuyStart: 'now', bondBuyYears: 3 });
  c.expect(result.retirementYear).toBe(10.5);
  // The nominal target, priced from the first retired year 11 (fractional-age PR 2; year 10 still works): 60,000 x (1.02^11 +
  // 1.02^12) = 150,696.97; the window's, 7 years less: 60,000 x (1.02^4 + 1.02^5) = 131,190.78.
  c.expect(near(result.ladderTarget, 150696.97)).toBe(true);
  c.expect(near(reserve(trace[2]), 131190.78)).toBe(true);
  // Years 3-9: x 1.02 a year, so year 9 holds the nominal target and the top-up buys nothing (an exponent counted from R rather
  // than from lastBuy would leave the top-up half a year's inflation every time).
  for (const y of years(3, 9)) c.expect(near(reserve(trace[y]), reserve(trace[y - 1]) * 1.02), `year ${y}`).toBe(true);
  c.expect(near(reserve(trace[9]), 150696.97)).toBe(true);
});

it("'now' with R = 10.5, X = 12 (>= R), bonds at 0, 2% inflation: a tenth of the nominal target a year, the target at year 9", async () => {
  const { result, trace } = await run({ ...SHORT, retireAgeA: 55.5, bondBuyStart: 'now', bondBuyYears: 12 });
  c.expect(result.retirementYear).toBe(10.5);
  c.expect(near(result.ladderTarget, 150696.97)).toBe(true);
  for (const y of years(0, 9)) c.expect(near(reserve(trace[y]), 15069.696618 * (y + 1)), `year ${y}`).toBe(true);
});

it("'now' at X = 0 is the reserve's length: 2 years (years 0-1), then grown", async () => {
  const { trace } = await run({ ...LATER, bondBuyStart: 'now' });
  c.expect(near(reserve(trace[0]), 60000)).toBe(true);
  c.expect(near(reserve(trace[1]), 120000)).toBe(true);
  c.expect(near(reserve(trace[2]), reserve(trace[1]) * 1.05)).toBe(true);
});

// ---- 4. The bucket mode under 'now': no bonds from a surplus or a refill before retirement (H17) ----
// No working year buys outside the window under 'retire' either (bond-working-years.test.js), so 'now' runs with that rule off here.
it("history from 1975, 'now' with X = 1: no surplus into bonds in a working year, the bonds only earn the year's bond return", async () => {
  const before = await run(LATER, { hist: 1975 }), now = await run({ ...LATER, bondBuyStart: 'now', bondBuyYears: 1 }, { hist: 1975, workingYearBonds: true });
  // 'retire' buys nothing before its window (years 8-9) either.
  c.expect(before.result.rows.slice(0, 8).map((r) => r.bonds)).toStrictEqual(Array(8).fill(0));
  // 'now': none in any working year.
  c.expect(now.result.rows.slice(0, 10).map((r) => r.toBondReserve)).toStrictEqual(Array(10).fill(0));
  c.expect(now.trace.slice(0, 10).map((t) => t.bondTaxable)).toStrictEqual(Array(10).fill(0));
  // Years 1-8: the previous year's bonds x (1 + the year's bond return), nothing bought or refilled.
  for (const y of years(1, 8)) c.expect(near(reserve(now.trace[y]), reserve(now.trace[y - 1]) * (1 + now.hist[y][3] / 100)), `year ${y}`).toBe(true);
  c.expect(near(reserve(now.trace[0]), 120000)).toBe(true);
});

it("history from 1975, deficit working years (income 20,000), 'now' with X = 10: the withdrawal-year refill buys nothing before retirement", async () => {
  // Years 0 and 1 (1975, 1976) are up years that draw on savings (flowOwn below 0): without the gate the bucket refill would top the
  // reserve up toward its whole target (up to a year of expenses a call).
  const hh = { ...LATER, incomeA: 20000 };
  const now = await run({ ...hh, bondBuyStart: 'now', bondBuyYears: 10 }, { hist: 1975, workingYearBonds: true }), before = await run(hh, { hist: 1975 });
  for (const y of [0, 1]) {
    c.expect(now.hist[y][1] > 0, `year ${y} is an up year`).toBe(true);
    c.expect(now.trace[y].flowOwn < 0, `year ${y} draws`).toBe(true);
    c.expect(before.trace[y].flowOwn < 0, `year ${y} draws ('retire')`).toBe(true);
  }
  // 'now': the ramp alone, a tenth of 120,000 a year: its targets, 12,000 in year 0 and 24,000 in year 1 (year 1 tops the grown
  // bonds up to its target), no brokerage bonds.
  c.expect(near(reserve(now.trace[0]), 12000)).toBe(true);
  c.expect(near(reserve(now.trace[1]), 24000)).toBe(true);
  c.expect([now.trace[0].bondTaxable, now.trace[1].bondTaxable]).toStrictEqual([0, 0]);
  // 'retire' buys nothing before its window (years 8-9) either: no refill in either year.
  c.expect(reserve(before.trace[0])).toBe(0);
  c.expect(reserve(before.trace[1])).toBe(0);
});

// ---- 5. A couple retiring years apart ----
it("a couple retiring years apart (B in year 5, A in year 10), 'now' with X = 2: bought in years 0-1, grown through B's retirement, nothing at 9", async () => {
  const { result, trace } = await run({ ...COUPLE, bondBuyStart: 'now', bondBuyYears: 2 });
  c.expect(result.retirementYear).toBe(10);
  c.expect(near(reserve(trace[1]), result.ladderTarget)).toBe(true);
  for (const y of years(2, 9)) c.expect(near(reserve(trace[y]), reserve(trace[y - 1]) * 1.05), `year ${y}`).toBe(true);
  const before = await run(COUPLE);
  c.expect(reserve(before.trace[7])).toBe(0);
  c.expect(near(reserve(before.trace[9]), before.result.ladderTarget)).toBe(true);
});

// ---- 6. A bridge-only plan under 'now' ----
it("a bridge only (3 years), 'now' with X = 3: the bridge bought by brokerage sales in years 0-2, then grown, no sale in years 3-9", async () => {
  const hh = { ...LATER, bondYears: 0, bridgeBondYears: 3 };
  const { result, trace } = await run({ ...hh, bondBuyStart: 'now', bondBuyYears: 3 });
  c.expect(result.bridgeYearsEff).toBe(3);
  c.expect(near(trace[0].bridgeBonds, 60000)).toBe(true);
  c.expect(near(trace[2].bridgeBonds, 180000)).toBe(true);
  for (const y of years(0, 2)) c.expect(result.rows[y].taxableSaleForTax > 0, `year ${y}`).toBe(true);
  for (const y of years(3, 9)) {
    c.expect(result.rows[y].taxableSaleForTax, `year ${y}`).toBe(0);
    c.expect(near(trace[y].bridgeBonds, trace[y - 1].bridgeBonds * 1.05), `year ${y}`).toBe(true);
  }
  // Reported at R - 1 against the nominal target: filled (above it), no shortfall.
  c.expect(result.bridgeShortfall).toBe(0);
  c.expect(result.bridgeFilled).toBe(Math.round(trace[9].bridgeBonds));
  // 'retire' buys it in years 7-9 instead.
  const before = await run(hh);
  c.expect(before.trace[6].bridgeBonds).toBe(0);
  c.expect(near(before.trace[9].bridgeBonds, 180000)).toBe(true);
});

// ---- 7. The sliders at the cap: the ramp buys nothing ----
it("'now' with the bonds owned at the cap (10% of 1,200,000 = 120,000): the ramp buys nothing, the bonds grow 5% a year", async () => {
  const { result, trace } = await run({ ...LATER, bondBuyStart: 'now', bondBuyYears: 3, bondNowTradPct: 10 });
  c.expect(result.ownedAbove).toStrictEqual({ trad: 0, roth: 0, taxable: 0 });
  c.expect(near(reserve(trace[0]), 120000 * 1.05)).toBe(true);
  for (const y of years(1, 9)) c.expect(near(reserve(trace[y]), reserve(trace[y - 1]) * 1.05), `year ${y}`).toBe(true);
  c.expect(result.rows.slice(0, 10).map((r) => r.taxableSaleForTax)).toStrictEqual(Array(10).fill(0));
});

// ---- 8. A death before retirement (the bridge report) ----
it('a death in a gap year: the bridge is over at retirement (bridgeYearsEff 0), so nothing is bought for it and nothing is reported', async () => {
  // A 57 retiring at 60 and B 45 retiring at 55 (R = 10 alive); B dies at 50 (year 5): the death clamp retires B at 50, so R = 5, and
  // A (62 then) is past 59 1/2 with B gone: the bridge is over at retirement. A bridge open at retirement is open in every earlier
  // year (the living only age), so a later retiree's bridge never ends inside the gap years.
  const hh = { ...LATER, singlePerson: false, ageA: 57, retireAgeA: 60, ageB: 45, retireAgeB: 55, lifeExpectancyB: 90, filingStatus: 'mfj',
    bondYears: 2, bridgeBondYears: 3, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 50 };
  const { result, trace } = await run({ ...hh, bondBuyStart: 'now', bondBuyYears: 2 });
  c.expect(result.retirementYear).toBe(5);
  c.expect(result.bridgeYearsEff).toBe(0);
  c.expect(trace.map((t) => t.bridgeBonds || 0)).toStrictEqual(Array(trace.length).fill(0));
  c.expect([result.bridgeFilled, result.bridgeShortfall]).toStrictEqual([0, 0]);
  // The retirement reserve still follows 'now': bought in years 0-1, grown in 2-3, at least the target at year 4.
  c.expect(near(reserve(trace[1]), result.ladderTarget)).toBe(true);
  c.expect(near(reserve(trace[3]), reserve(trace[2]) * 1.05)).toBe(true);
});

// ---- 9. A retire-now plan and Held ignore both fields ----
for (const [name, hh] of [
  ['retire-now build', { ...LATER, ageA: 55, retireAgeA: 55, bridgeBondYears: 3 }],
  ['held, retiring later', { ...LATER, bondStart: 'held', bridgeBondYears: 3 }],
  ['held, retiring now', { ...LATER, ageA: 55, retireAgeA: 55, bondStart: 'held' }],
]) {
  it(`${name} ignores bondBuyStart and bondBuyYears`, async () => {
    const def = await run(hh), now = await run({ ...hh, bondBuyStart: 'now', bondBuyYears: 7 }), before = await run({ ...hh, bondBuyYears: 7 });
    c.expect(now.result).toStrictEqual(def.result);
    c.expect(before.result).toStrictEqual(def.result);
  });
}

// ---- 10. Canada is untouched: tests/unit/canada/bond-held-now.test.js (the two keys patched in give an equal run) ----

// ---- 11. The inputs ----
it('normalizeState: bondBuyStart is a choice (retire | now, else retire); bondBuyYears whole years 0-15, bad values 0', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  c.expect(normalizeState({}).bondBuyStart).toBe('retire');
  c.expect(normalizeState({ bondBuyStart: 'now' }).bondBuyStart).toBe('now');
  c.expect(normalizeState({ bondBuyStart: 'later' }).bondBuyStart).toBe('retire');
  c.expect(normalizeState({ bondBuyStart: null }).bondBuyStart).toBe('retire');
  c.expect(normalizeState({}).bondBuyYears).toBe(0);
  c.expect(normalizeState({ bondBuyYears: '3.6' }).bondBuyYears).toBe(4);
  c.expect(normalizeState({ bondBuyYears: -2 }).bondBuyYears).toBe(0);
  c.expect(normalizeState({ bondBuyYears: 40 }).bondBuyYears).toBe(15);
  c.expect(normalizeState({ bondBuyYears: 'abc' }).bondBuyYears).toBe(0);
  c.expect(normalizeState({ bondBuyYears: '' }).bondBuyYears).toBe(0);
  c.expect(normalizeState({ bondBuyYears: null }).bondBuyYears).toBe(0);
});

it('bondBuyYears from MCP or a typed value is rounded by its FIELDS hook as normalizeState rounds it', async () => {
  const w = await world();
  const { FIELDS } = await w.load('us/ui/inputs/fields.js');
  const { mcpAccepts } = await w.load('us/core/inputs/field-meta.js');
  const field = FIELDS.find((f) => f.key === 'bondBuyYears');
  c.expect(mcpAccepts(field, 2.5)).toBe(true);
  c.expect(mcpAccepts(field, 16)).toBe(false);
  for (const [v, want] of [[2.5, 3], [2.4, 2], [0.4, 0], [15, 15], [7, 7]]) {
    const s = { bondBuyYears: v };
    field.onInput(s);
    c.expect(s.bondBuyYears, String(v)).toBe(want);
  }
});

it('the bondNow sliders from MCP or a typed value are rounded and clamped by their FIELDS hooks as normalizeState does', async () => {
  const w = await world();
  const { FIELDS } = await w.load('us/ui/inputs/fields.js');
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  for (const key of ['bondNowTradPct', 'bondNowRothPct', 'bondNowTaxablePct']) {
    const field = FIELDS.find((f) => f.key === key);
    for (const [v, want] of [[2.5, 3], [2.4, 2], [0.4, 0], [100, 100], [7, 7], [140, 100], [-3, 0]]) {
      const s = { [key]: v };
      field.onInput(s);
      c.expect(s[key], `${key} ${v}`).toBe(want);
      c.expect(normalizeState({ [key]: v })[key], `${key} ${v} (normalizeState)`).toBe(want);
    }
  }
});

it('the Buy over readout: "1 year" in the singular, and a window longer than the years before retirement reads what is used', async () => {
  const w = await world();
  await w.setState({ singlePerson: true, ageA: 45, retireAgeA: 55, bondYears: 1, bridgeBondYears: 0 });
  const { bondBuyYearsText } = await w.load('shared/core/inputs/bond-fields.js');
  c.expect(bondBuyYearsText(1)).toBe('1 year');
  c.expect(bondBuyYearsText(3)).toBe('3 years');
  c.expect(bondBuyYearsText(0)).toBe("the reserve's length (1 year)");
  c.expect(bondBuyYearsText(10)).toBe('10 years');
  // R = 10 (the state's ages, or the run's retirementYear the render passes): 12 buys over the 10 years before retirement.
  c.expect(bondBuyYearsText(12)).toBe('10 years (until you retire)');
  c.expect(bondBuyYearsText(12, 0, 7)).toBe('7 years (until you retire)');
  c.expect(bondBuyYearsText(2, 0, 1)).toBe('1 year (until you retire)');
  // 0 is the reserve's length, capped the same way (a 3-year bridge retiring in 2 years).
  c.expect(bondBuyYearsText(0, 3, 2)).toBe('2 years (until you retire)');
  c.expect(bondBuyYearsText(0, 3, 5)).toBe("the reserve's length (3 years)");
});

it('the plan fingerprint counts each only away from its default, under Build with a reserve or a bridge; monteCarloSeed ignores them', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const base = normalizeState({ bondYears: 2 });
  const { bondBuyStart, bondBuyYears, ...noKeys } = base;
  c.expect([bondBuyStart, bondBuyYears]).toStrictEqual(['retire', 0]);
  c.expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKeys));
  c.expect(historyPlanFingerprint(base)).toBe(historyPlanFingerprint(noKeys));
  c.expect(planFingerprintJson({ ...base, bondBuyStart: 'now' }) === planFingerprintJson(base)).toBe(false);
  c.expect(planFingerprintJson({ ...base, bondBuyYears: 3 }) === planFingerprintJson(base)).toBe(false);
  c.expect(JSON.parse(planFingerprintJson({ ...base, bondBuyStart: 'now', bondBuyYears: 3 })).bondBuyYears).toBe(3);
  // A bridge alone counts too.
  const bridge = { ...base, bondYears: 0, bridgeBondYears: 2 };
  c.expect(planFingerprintJson({ ...bridge, bondBuyStart: 'now' }) === planFingerprintJson(bridge)).toBe(false);
  // Held, or neither a reserve nor a bridge: left out.
  const held = { ...base, bondStart: 'held' }, none = { ...base, bondYears: 0 };
  c.expect(planFingerprintJson({ ...held, bondBuyStart: 'now', bondBuyYears: 3 })).toBe(planFingerprintJson(held));
  c.expect(planFingerprintJson({ ...none, bondBuyStart: 'now', bondBuyYears: 3 })).toBe(planFingerprintJson(none));
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, bondBuyStart: 'now', bondBuyYears: 5 })).toBe(monteCarloSeed(2026, 500, s));
});
