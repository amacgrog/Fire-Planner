// Bond reserve Step 4 is US only (spec AC3, case 8): a Canada retire-now 'build' plan still ramps its reserve over its first retired
// years, and the three US bondNow keys (and Task 4c's bondBuyStart / bondBuyYears) mean nothing to the Canada engine. The US side is tests/unit/us/bond-held-now.test.js.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

// A single retiree at 60, retiring now, a 2-year reserve that fits in the RRSP.
const HH = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, traditional: 900000, roth: 200000, taxable: 400000, cash: 50000,
  bondYears: 2, province: 'on',
};
async function run(patch) {
  const w = await world();
  const st = await w.setState();
  const e = await engine(w);
  const base = JSON.parse(JSON.stringify(st));
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, base, patch);
  return e.simulateRaw();
}

it("a retire-now 'build' plan still ramps: year 0 holds less than the held plan's reserve", async () => {
  const build = await run({ ...HH, bondStart: 'build' }), held = await run({ ...HH, bondStart: 'held' });
  // The window is years 0-1: year 0 ends with about half the target; held starts with all of it.
  expect(build.rows[0].bonds < 0.75 * held.rows[0].bonds).toBe(true);
  expect(build.rows[0].bonds > 0).toBe(true);
  expect(build.reserveShortNow).toBe(undefined);
});

it('the three bondNow keys patched in change nothing', async () => {
  for (const bondStart of ['build', 'held']) {
    const without = await run({ ...HH, bondStart });
    const withKeys = await run({ ...HH, bondStart, bondNowTradPct: 50, bondNowRothPct: 50, bondNowTaxablePct: 50 });
    expect(withKeys).toStrictEqual(without);
  }
});

it('the two US buy keys (bondBuyStart, bondBuyYears) patched in change nothing, retiring later', async () => {
  for (const bondStart of ['build', 'held']) {
    const later = { ...HH, ageA: 45, retireAgeA: 55, bondYears: 3, bondStart };
    const without = await run(later);
    const withKeys = await run({ ...later, bondBuyStart: 'now', bondBuyYears: 5 });
    expect(withKeys).toStrictEqual(without);
  }
});
