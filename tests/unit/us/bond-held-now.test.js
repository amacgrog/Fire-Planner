// Bond reserve Step 4 (spec AC3): the retire-now purchase on day one (placeOwnedReserve, retirementOnly), the bonds owned now (the
// bondNow sliders), the no-sale top-up of a retire-now 'build' plan (H11), the spare-cash bridge (H13), the test switch
// (ctx.test.retireNowBuild) and the three inputs. Hand figures on a small balance object for the placement; engine runs compared to
// each other or to hand figures under pins that make them exact (no inflation, no healthcare, rent 0: the reserve's target is
// bondYears x spending). Canada's side (its retire-now build still ramps) is tests/unit/canada/bond-held-now.test.js.
import { it, expect, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const require = createRequire(import.meta.url);
const { legacyToAccounts } = require('../../legacy_balances.js');
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

const NEW_COUNT = 188;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// The base household (the brief's): single, 60, retiring now, traditional 900,000, Roth 200,000, brokerage 400,000 with a basis of
// 250,000 (62.5%), cash 50,000, a 2-year reserve, life to 90, timing 'end', Texas, no ACA, no cliff plan.
// the other bond keys off (the bond settings before Step 6); this test's subject is the reserve, not the new defaults (bond reserve Step 6)
const BASE = {
  ...PRE_STEP6_BOND,
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, traditional: 900000, roth: 200000, taxable: 400000, basisRatio: 62.5,
  cash: 50000, bondYears: 2, withdrawalTiming: 'end', stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false,
};
// The pins of the hand figures: no inflation (medical included), no healthcare, a renter paying no rent, spending 60,000: every
// year's projected expense is 60,000, so ladderTarget = 2 x 60,000 = 120,000 and a 3-year bridge's target 180,000.
const HAND = { inflation: 0, medicalInflation: 0, healthcare: 0, tenure: 'rent', rent: 0, spending: 60000 };
// Case 2's household: traditional 60,000, Roth 20,000, the rest of the base's 1,500,000 in the brokerage account.
const SMALL = { ...BASE, ...HAND, traditional: 60000, roth: 20000, taxable: 1420000 };
// The same at 3% inflation: the reserve's target outgrows what the retirement accounts can move, so a top-up that may sell brokerage
// does (case 7's contrast).
const SMALL3 = { ...SMALL, inflation: 3 };

// One run in a fresh world: the result (simulateHistoricalRaw from `hist`'s start year, else the standard simulateRaw), the
// year-end balances (accountTrace, the same mode) and the bucket strategy's penalty-aware draws in the result's run (`penaltyAware`,
// testHooks.bucketPenaltyAwareCalls). `retireNowBuild` sets the test switch before anything is planned.
async function run(patch, { hist, retireNowBuild = false } = {}) {
  const w = await world();
  w.setTaxYear(2026);
  if (retireNowBuild) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true);
  const st = await w.setState();
  const e = await engine(w);
  const base = JSON.parse(JSON.stringify(st));
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, base, legacyToAccounts(patch, base));
  let path;
  if (hist !== undefined) {
    const { HIST } = await w.load('shared/core/projection/historical-data.js');
    const i = HIST.findIndex((h) => h[0] === hist);
    path = (y) => HIST[i + y];
  }
  const { testHooks } = await w.load('us/core/test-hooks.js');
  const pa0 = testHooks.bucketPenaltyAwareCalls;
  const result = path ? e.simulateHistoricalRaw(path) : e.simulateRaw();
  const penaltyAware = testHooks.bucketPenaltyAwareCalls - pa0;
  const trace = e.accountTrace(undefined, undefined, path);
  return { result, trace, penaltyAware };
}
// The reserve's brokerage bonds at a year's end: bondTaxable less the bridge's dollars (bridgeHeld's rule).
const retTaxable = (t) => t.bondTaxable - (t.bridgeBonds > 0 ? Math.min(t.bridgeBonds, t.bondTaxable) : 0);
// The retirement reserve at a year's end.
const reserve = (t) => retTaxable(t) + t.bondTraditional + t.bondRoth;

async function ladder() {
  const w = await world();
  return w.load('shared/core/withdrawals/bond-ladder.js');
}
const NONE = { trad: 0, roth: 0, taxable: 0 };
const BAL = (o = {}) => ({
  taxable: 1000, taxableBasis: 600, bondTaxable: 0, bondTaxableBasis: 0, traditional: 3000, bondTraditional: 0, roth: 400, bondRoth: 0,
  cash: 50, bridgeBonds: 0, ...o,
});

// ---- 1. Fits: Build equals Held ----
// The reserve (about 2 years of 100,000-odd) fits in traditional, so the day-one purchase is the held placement (both fill traditional
// first, tradShare 1). The two differ only in the top-up's brokerage last resort, which the held run never reaches here (its reserve's
// brokerage bonds are 0 in every year, asserted), so the runs are equal, rows and result (but for reserveBoughtNow).
const FITS = [
  ['standard', BASE, {}],
  ['history from 1973 (a down year 0)', BASE, { hist: 1973 }],
  ['glide 5', { ...BASE, bondGlideYears: 5 }, {}],
  ['a stub year 0 (July)', { ...BASE, planStartMonth: 7 }, {}],
  ['a couple both retiring now', { ...BASE, singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 90, filingStatus: 'mfj' }, {}],
  // B (55, retiring at 60) dies at 55: the death clamp moves B's retirement to 55, so the household retires in year 0.
  // Life to 88: from 89 the required withdrawals pass the year's costs (since V280, whose growing surcharge lines cost less) and the
  // surplus tops the held reserve up in the brokerage account.
  ['the death clamp', { ...BASE, lifeExpectancyA: 88, singlePerson: false, ageB: 55, retireAgeB: 60, lifeExpectancyB: 83, filingStatus: 'mfj', survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 55 }, {}],
];
for (const [name, hh, opts] of FITS) {
  it('fits, ' + name + ': the build run is the held run', async () => {
    const build = await run({ ...hh, bondStart: 'build' }, opts), held = await run({ ...hh, bondStart: 'held' }, opts);
    c.expect(build.result.retirementYear).toBe(0);
    c.expect(held.trace.filter((t) => retTaxable(t) !== 0).map((t) => t.year), 'held never holds brokerage bonds').toStrictEqual([]);
    c.expect(held.trace[0].bondTraditional > 0).toBe(true); // (not vacuous: there is a reserve)
    c.expect(build.result.rows).toStrictEqual(held.result.rows);
    // The one report that differs: what the build bought on day one, the whole target (it fits; the held run bought nothing).
    const { reserveBoughtNow: boughtB, ...restB } = build.result,
      { reserveBoughtNow: boughtH, ...restH } = held.result;
    c.expect(restB).toStrictEqual(restH);
    c.expect(boughtB).toBe(Math.round(build.result.ladderTarget));
    c.expect(boughtH).toBe(0);
  });
}
it('fits, the death clamp is what puts the plan in year 0', async () => {
  const { result } = await run({ ...BASE, singlePerson: false, ageB: 55, retireAgeB: 60, lifeExpectancyB: 90, filingStatus: 'mfj', bondStart: 'build' });
  c.expect(result.retirementYear).toBe(5);
});

// ---- 2. The accounts are too small ----
it('placeOwnedReserve, retiring now, small accounts: the retirement accounts hold what they can, no brokerage, the rest is short', async () => {
  const { placeOwnedReserve } = await ladder();
  const b = BAL({ traditional: 60, roth: 20 });
  const out = placeOwnedReserve(b, { target: 200, tradShare: 1, owned: NONE, retirementOnly: true, cashFree: 0 });
  c.expect(b).toStrictEqual(BAL({ traditional: 0, bondTraditional: 60, roth: 0, bondRoth: 20 }));
  c.expect(out).toStrictEqual({ reserveShort: 120, bridgeShort: 0, bridgeFromCash: 0, bought: 80, splitFromOwned: false, ownedAbove: NONE });
  // tradShare 0.5: traditional up to its share (100; only 60 there), then Roth: the same 80 held, the same 120 short.
  const h = BAL({ traditional: 60, roth: 20 });
  c.expect(placeOwnedReserve(h, { target: 200, tradShare: 0.5, owned: NONE, retirementOnly: true }).reserveShort).toBe(120);
  c.expect([h.bondTraditional, h.bondRoth, h.bondTaxable, h.taxable, h.taxableBasis]).toStrictEqual([60, 20, 0, 1000, 600]);
});

it('the engine: reserveShortNow is the target less the retirement accounts (120,000 - 80,000); held relabels the rest from brokerage', async () => {
  const build = await run({ ...SMALL, bondStart: 'build' }), held = await run({ ...SMALL, bondStart: 'held' });
  c.expect(build.result.ladderTarget).toBe(120000);
  // Hand: 2 x 60,000 - (60,000 + 20,000). The placement runs before any growth and the figure is rounded to the dollar: within 1.
  c.expect(Math.abs(build.result.reserveShortNow - 40000) <= 1).toBe(true);
  c.expect(build.result.ownedAbove).toBe(null);
  c.expect(build.trace[0].bondTaxable).toBe(0);
  c.expect(held.result.reserveShortNow).toBe(0);
  c.expect(held.trace[0].bondTaxable > 0).toBe(true);
});

// ---- 3. The bridge: owned bonds, then spare cash, no sale ----
it('placeOwnedReserve bridge: the owned brokerage bonds first (their basis share), then spare cash at full basis', async () => {
  const { placeOwnedReserve } = await ladder();
  // Slider 0: only cash, up to cashFree 30 (cash 50).
  let b = BAL();
  let out = placeOwnedReserve(b, { target: 0, bridgeTarget: 300, owned: NONE, retirementOnly: true, cashFree: 30 });
  c.expect(b).toStrictEqual(BAL({ cash: 20, bondTaxable: 30, bondTaxableBasis: 30, bridgeBonds: 30 }));
  c.expect(out).toStrictEqual({ reserveShort: 0, bridgeShort: 270, bridgeFromCash: 30, bought: 0, splitFromOwned: false, ownedAbove: NONE });
  // A quarter of the brokerage owned in bonds (250, basis 150), then 30 of cash: 280 held, 20 short.
  b = BAL();
  out = placeOwnedReserve(b, { target: 0, bridgeTarget: 300, owned: { trad: 0, roth: 0, taxable: 250 }, retirementOnly: true, cashFree: 30 });
  c.expect(b).toStrictEqual(BAL({ taxable: 750, taxableBasis: 450, cash: 20, bondTaxable: 280, bondTaxableBasis: 180, bridgeBonds: 280 }));
  c.expect(out).toStrictEqual({ reserveShort: 0, bridgeShort: 20, bridgeFromCash: 30, bought: 0, splitFromOwned: false, ownedAbove: NONE });
  // Owned bonds above the bridge's target: only the target is relabelled, no cash, the rest stays stocks.
  b = BAL();
  out = placeOwnedReserve(b, { target: 0, bridgeTarget: 200, owned: { trad: 0, roth: 0, taxable: 250 }, retirementOnly: true, cashFree: 30 });
  c.expect(b).toStrictEqual(BAL({ taxable: 800, taxableBasis: 480, bondTaxable: 200, bondTaxableBasis: 120, bridgeBonds: 200 }));
  c.expect(out).toStrictEqual({ reserveShort: 0, bridgeShort: 0, bridgeFromCash: 0, bought: 0, splitFromOwned: false, ownedAbove: { trad: 0, roth: 0, taxable: 50 } });
  // No spare cash (cashFree 0): nothing moves from cash.
  b = BAL();
  out = placeOwnedReserve(b, { target: 0, bridgeTarget: 300, owned: NONE, retirementOnly: true, cashFree: 0 });
  c.expect(b).toStrictEqual(BAL());
  c.expect(out.bridgeShort).toBe(300);
});

// Retiring now at 55 with a 3-year bridge: target 3 x 60,000 = 180,000; cash 50,000 over a 20,000 reserve leaves 30,000 spare.
const BRIDGE = { ...BASE, ...HAND, ageA: 55, retireAgeA: 55, bridgeBondYears: 3, cash: 50000, cashReserve: 20000 };
it('the engine bridge, slider 0: 30,000 of spare cash, the brokerage untouched, 150,000 short', async () => {
  const a = await run({ ...BRIDGE, bondStart: 'build' }), off = await run({ ...BRIDGE, bondStart: 'build', bridgeBondYears: 0 });
  c.expect(a.result.bridgeFromCash).toBe(30000);
  c.expect(a.result.bridgeFilled).toBe(30000);
  c.expect(a.result.bridgeShortfall).toBe(150000);
  // The brokerage is untouched by the placement (checked on placeOwnedReserve's balances above); here, the year-end brokerage bonds are
  // all bridge (the reserve's own brokerage bonds are 0) and the run without a bridge holds none either.
  c.expect(retTaxable(a.trace[0])).toBe(0);
  c.expect(a.trace[0].bridgeBonds > 0).toBe(true);
  c.expect(off.trace[0].bondTaxable).toBe(0);
});
it('the engine bridge, brokerage slider 25: 100,000 of owned bonds, then 30,000 of cash, 50,000 short', async () => {
  const a = await run({ ...BRIDGE, bondStart: 'build', bondNowTaxablePct: 25 });
  c.expect(a.result.bridgeFromCash).toBe(30000);
  c.expect(a.result.bridgeFilled).toBe(130000);
  c.expect(a.result.bridgeShortfall).toBe(50000);
  c.expect(a.result.ownedAbove).toStrictEqual({ trad: 0, roth: 0, taxable: 0 });
});
it('the engine bridge, cash at or below its reserve: no cash moves, the whole target is short', async () => {
  for (const cash of [20000, 15000]) {
    const a = await run({ ...BRIDGE, bondStart: 'build', cash });
    c.expect(a.result.bridgeFromCash).toBe(0);
    c.expect(a.result.bridgeFilled).toBe(0);
    c.expect(a.result.bridgeShortfall).toBe(180000);
  }
});

// ---- 4. The sliders, retiring later ----
it('placeOwnedReserve, owned bonds below the target: the slider share is relabelled, nothing is bought', async () => {
  const { placeOwnedReserve } = await ladder();
  const b = BAL();
  const out = placeOwnedReserve(b, { target: 500, tradShare: 1, owned: { trad: 300, roth: 0, taxable: 0 } });
  c.expect(b).toStrictEqual(BAL({ traditional: 2700, bondTraditional: 300 }));
  c.expect(out).toStrictEqual({ reserveShort: 0, bridgeShort: 0, bridgeFromCash: 0, bought: 0, splitFromOwned: false, ownedAbove: NONE });
});
it('placeOwnedReserve, owned bonds above the target: relabelled up to the target, the rest stays stocks (N1)', async () => {
  const { placeOwnedReserve } = await ladder();
  const b = BAL();
  const out = placeOwnedReserve(b, { target: 500, tradShare: 1, owned: { trad: 3000, roth: 0, taxable: 0 } });
  c.expect(b).toStrictEqual(BAL({ traditional: 2500, bondTraditional: 500 }));
  c.expect(out.ownedAbove).toStrictEqual({ trad: 2500, roth: 0, taxable: 0 });
});
it('placeOwnedReserve, traditional and Roth together above the target: both scaled by the same fraction, the brokerage adds nothing', async () => {
  const { placeOwnedReserve } = await ladder();
  // Owned 600 traditional and 400 Roth against a target of 500: both halved (300 + 200); the 250 of owned brokerage bonds stay stocks.
  const b = BAL();
  const out = placeOwnedReserve(b, { target: 500, tradShare: 1, owned: { trad: 600, roth: 400, taxable: 250 } });
  c.expect(b).toStrictEqual(BAL({ traditional: 2700, bondTraditional: 300, roth: 200, bondRoth: 200 }));
  c.expect(out.ownedAbove).toStrictEqual({ trad: 300, roth: 200, taxable: 250 });
  // Below the target, the brokerage bonds fill the rest (300 + 0 held of 500: 200 of the 250, with its basis share 120).
  const d = BAL();
  const o2 = placeOwnedReserve(d, { target: 500, tradShare: 1, owned: { trad: 300, roth: 0, taxable: 250 } });
  c.expect(d).toStrictEqual(BAL({ traditional: 2700, bondTraditional: 300, taxable: 800, taxableBasis: 480, bondTaxable: 200, bondTaxableBasis: 120 }));
  c.expect(o2.ownedAbove).toStrictEqual({ trad: 0, roth: 0, taxable: 50 });
});

// Retiring in 3 years (57 -> 60), bonds earning 0%, no pay: the window is years 1-2 (bondYears 2), ladderTarget 120,000.
const LATER = { ...BASE, ...HAND, ageA: 57, retireAgeA: 60, incomeA: 0, bondReturn: 0, bondStart: 'build' };
it('the engine, traditional slider 10 retiring in 3 years: 90,000 owned from day one, no purchase until the ramp passes it', async () => {
  const { result, trace } = await run({ ...LATER, bondNowTradPct: 10 });
  c.expect(result.ladderTarget).toBe(120000);
  // Year 0 (before the window) and year 1 (the ramp's step, 60,000, is below the 90,000 held) hold the owned bonds; year 2 buys the
  // last 30,000 from traditional and reaches the target by the year before retirement.
  c.expect(trace.slice(0, 3).map((t) => [t.bondTraditional, t.bondRoth, t.bondTaxable])).toStrictEqual([[90000, 0, 0], [90000, 0, 0], [120000, 0, 0]]);
  c.expect(result.ownedAbove).toStrictEqual({ trad: 0, roth: 0, taxable: 0 });
  c.expect(result.reserveShortNow).toBe(0);
  // Slider 100: 900,000 owned, only the 120,000 target counted as bonds, the rest stays stocks.
  const all = await run({ ...LATER, bondNowTradPct: 100 });
  c.expect(all.trace[0].bondTraditional).toBe(120000);
  c.expect(all.result.ownedAbove).toStrictEqual({ trad: 780000, roth: 0, taxable: 0 });
});

// ---- 5. Sliders at 0 and a later retirement: nothing moves ----
it('sliders 0, retiring in 3 years: the switch changes nothing, and the ramp is the old one (year 0 none, year 1 half)', async () => {
  const a = await run(LATER), b = await run(LATER, { retireNowBuild: true });
  c.expect(a.result).toStrictEqual(b.result);
  c.expect(a.trace.map(reserve)).toStrictEqual(b.trace.map(reserve));
  c.expect(reserve(a.trace[0])).toBe(0);
  c.expect(reserve(a.trace[1])).toBe(60000);
  c.expect(a.result.ownedAbove).toBe(null);
});

// ---- 6. The switch restores the old build ----
it('the switch, retiring now: year 0 ends holding the first step of a two-year ramp (ladderTarget / 2)', async () => {
  // The ramp runs after growBalances, and under the switch year 0 has no refill or trim (its window is years 0-1) while the year's
  // draw takes the brokerage first (60, no penalty): the year-end reserve is the ramp's step, 120,000 / 2.
  const { result, trace } = await run({ ...BASE, ...HAND, bondStart: 'build' }, { retireNowBuild: true });
  c.expect(result.ladderTarget).toBe(120000);
  // Within a millionth of a dollar (the step is ladderTarget x (1 / 2); nothing else touches the bonds in year 0).
  c.expect(Math.abs(trace[0].bondTraditional + trace[0].bondRoth - 60000) <= 1e-6).toBe(true);
  c.expect(result.reserveShortNow).toBe(0);
  // Without the switch the reserve is whole from day one (the held run's).
  const now = await run({ ...BASE, ...HAND, bondStart: 'build' });
  c.expect(now.trace[0].bondTraditional + now.trace[0].bondRoth > 100000).toBe(true);
});

// ---- 7. No brokerage sale in any year (H11) ----
for (const [hh, hist] of [[SMALL, undefined], [SMALL, 1982], [SMALL3, undefined], [SMALL3, 1982]]) {
  it('no sale, ' + (hist ? 'history from ' + hist + ' (up years)' : 'standard') + ', inflation ' + hh.inflation + '%: the reserve never holds brokerage bonds, in a household with no surplus year', async () => {
    const { result, trace } = await run({ ...hh, bondStart: 'build' }, { hist });
    c.expect(trace.length).toBe(31);
    c.expect(trace.filter((t) => !(t.flowOwn < 0)).map((t) => t.year), 'every year draws').toStrictEqual([]);
    c.expect(result.rows.some((r) => r.rmd > 0)).toBe(true); // (RMD years included)
    c.expect(result.rows.some((r) => r.ss > 0)).toBe(true); // (Social Security years included)
    c.expect(trace.filter((t) => retTaxable(t) !== 0).map((t) => t.year)).toStrictEqual([]);
  });
}
// H11 on the penalty-aware path (Task 4a): retiring now at 50, the traditional money is penalized until 59 1/2 (no Rule of 55: the
// separation is before 55), so the bucket strategy draws through withdrawBucketPenaltyAware; the same small accounts, life to 90.
const SMALL50 = { ...SMALL, ageA: 50, retireAgeA: 50 };
const HIST_STARTS = [1950, 1975, 1982];
it('the history table reaches 1982 + 40 (the last start, 41 years)', async () => {
  const w = await world();
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  c.expect(HIST.some((h) => h[0] === 1982 + 40)).toBe(true);
});
for (const hist of HIST_STARTS) {
  it('no sale on the penalty-aware path, retiring at 50, history from ' + hist + ': the reserve never holds brokerage bonds', async () => {
    const { result, trace, penaltyAware } = await run({ ...SMALL50, bondStart: 'build' }, { hist });
    c.expect(result.retirementYear).toBe(0);
    c.expect(trace.length).toBe(41);
    c.expect(penaltyAware > 0, 'penalty-aware draws').toBe(true);
    c.expect(trace.filter((t) => !(t.flowOwn < 0)).map((t) => t.year), 'every year draws').toStrictEqual([]);
    c.expect(trace.filter((t) => retTaxable(t) !== 0).map((t) => t.year)).toStrictEqual([]);
  });
}
// The contrast: the same household 'held' holds brokerage bonds from day one (the 40,000 the accounts cannot); a top-up sale is the
// reserve's brokerage bonds rising in an up year (stocks at or above 0) by more than that year's bond return (HIST column 3), plus $1.
it('the contrast, held on the penalty-aware path: a top-up sells brokerage in an up year (history from 1950 or 1975)', async () => {
  const w = await world();
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const sales = [];
  for (const hist of [1950, 1975]) {
    const { trace, penaltyAware } = await run({ ...SMALL50, bondStart: 'held' }, { hist });
    c.expect(penaltyAware > 0, hist + ': penalty-aware draws').toBe(true);
    const i = HIST.findIndex((h) => h[0] === hist);
    for (let y = 1; y < trace.length; y++) {
      const row = HIST[i + y];
      if (row[1] >= 0 && retTaxable(trace[y]) > retTaxable(trace[y - 1]) * (1 + row[3] / 100) + 1) sales.push(hist + '+' + y);
    }
  }
  c.expect(sales.length > 0, 'a top-up sale year').toBe(true);
});
// The contrast on the top-up itself: small retirement accounts, all of them in bonds; target 200 against 80 held.
it('refillBondReserve: taxable true sells brokerage for the rest, taxable false does not', async () => {
  const w = await world();
  await w.setState();
  const { refillBondReserve } = await w.load('shared/core/withdrawals/bond-ladder.js');
  const ctx = await w.ctx();
  const profile = { wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, otherA: 0, otherB: 0, ssA: 0, ssB: 0, invOrd: 0, invQual: 0, year: 0, ageA: 70, ageB: 70, singlePerson: true, filing: 'single' };
  const stub = () => ({ bal: BAL({ traditional: 0, roth: 0, bondTraditional: 60, bondRoth: 20 }), profile, taxableGainGross: 0, traditionalGross: 0, saleForTax: 0, ctx });
  const sold = stub();
  refillBondReserve(sold, 200, { taxable: true });
  c.expect(sold.bal.taxable < 1000).toBe(true);
  c.expect(sold.bal.bondTaxable > 119).toBe(true);
  c.expect(sold.taxableGainGross > 0).toBe(true);
  const kept = stub();
  refillBondReserve(kept, 200, { taxable: false });
  c.expect(kept.bal).toStrictEqual(BAL({ traditional: 0, roth: 0, bondTraditional: 60, bondRoth: 20 }));
  c.expect(kept.taxableGainGross).toBe(0);
});
// The same household (at 3% inflation) as 'held', and as a plan retiring in 3 years, in the standard projection (fixed returns): a draw year after
// retirement whose reserve's brokerage bonds grow by more than a year of bond growth (4%): a top-up sale, as before Step 4.
for (const [name, patch] of [['held', { ...SMALL3, bondStart: 'held' }], ['retiring in 3 years', { ...SMALL3, ageA: 57, incomeA: 0, bondStart: 'build' }]]) {
  it('the top-up still sells brokerage after retirement for a plan ' + name, async () => {
    const { result, trace } = await run(patch);
    const R = result.retirementYear;
    const sales = trace.filter((t, y) => y > R && t.flowOwn < 0 && retTaxable(t) > retTaxable(trace[y - 1]) * 1.04 + 1).map((t) => t.year);
    c.expect(sales.length > 0, name + ': a top-up sale year').toBe(true);
  });
}

// ---- 9. The inputs ----
it('normalizeState reads the three bondNow fields: missing 0, rounded, clamped 0-100, bad values 0', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  for (const k of ['bondNowTradPct', 'bondNowRothPct', 'bondNowTaxablePct']) {
    c.expect(normalizeState({})[k], k).toBe(0);
    c.expect(normalizeState({ [k]: '12.6' })[k], k).toBe(13);
    c.expect(normalizeState({ [k]: -5 })[k], k).toBe(0);
    c.expect(normalizeState({ [k]: 140 })[k], k).toBe(100);
    c.expect(normalizeState({ [k]: 'x' })[k], k).toBe(0);
  }
});
it('the plan fingerprint: 0 hashes as the key deleted, 10 differs; the Monte Carlo seed ignores the three', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const base = normalizeState({ bondYears: 2, bondStart: 'build' });
  for (const k of ['bondNowTradPct', 'bondNowRothPct', 'bondNowTaxablePct']) {
    const { [k]: zero, ...noKey } = base;
    c.expect(zero).toBe(0);
    c.expect(planFingerprintJson(base), k).toBe(planFingerprintJson(noKey));
    c.expect(planFingerprintJson({ ...base, [k]: 10 }) !== planFingerprintJson(base), k).toBe(true);
  }
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  for (const k of ['bondNowTradPct', 'bondNowRothPct', 'bondNowTaxablePct']) c.expect(monteCarloSeed(2026, 500, { ...s, [k]: 10 }), k).toBe(monteCarloSeed(2026, 500, { ...s, [k]: 0 }));
});

// ---- 10. The owned bonds are capped in today's dollars (N1, Task 4a) ----
it('placeOwnedReserve: no retirement reserve (target 0) reports no traditional or Roth above it; bought; the split from the owned bonds', async () => {
  const { placeOwnedReserve } = await ladder();
  // A bridge only: the traditional and Roth sliders are hidden, so nothing of theirs is "above".
  let b = BAL();
  let out = placeOwnedReserve(b, { target: 0, bridgeTarget: 200, owned: { trad: 100, roth: 50, taxable: 250 } });
  c.expect(out.ownedAbove).toStrictEqual({ trad: 0, roth: 0, taxable: 50 });
  c.expect([b.bondTraditional, b.bondRoth]).toStrictEqual([0, 0]);
  // Retiring now, 100 owned in traditional against a target of 200: the purchase buys the other 100 (traditional, tradShare 1).
  b = BAL();
  out = placeOwnedReserve(b, { target: 200, tradShare: 1, owned: { trad: 100, roth: 0, taxable: 0 }, retirementOnly: true });
  c.expect([out.bought, out.reserveShort, b.bondTraditional]).toStrictEqual([100, 0, 200]);
  // tradShare 0.5, target 500: 400 owned in traditional is past its 250 (split from the owned bonds); 250 is not; Roth 300 is.
  c.expect(placeOwnedReserve(BAL(), { target: 500, tradShare: 0.5, owned: { trad: 400, roth: 0, taxable: 0 } }).splitFromOwned).toBe(true);
  c.expect(placeOwnedReserve(BAL(), { target: 500, tradShare: 0.5, owned: { trad: 250, roth: 0, taxable: 0 } }).splitFromOwned).toBe(false);
  c.expect(placeOwnedReserve(BAL(), { target: 500, tradShare: 0.5, owned: { trad: 0, roth: 300, taxable: 0 } }).splitFromOwned).toBe(true);
});
// Age 40 retiring at 60, a 5-year reserve, 2% inflation (medical too), bonds earning 0%, no pay: the nominal target is
// 60,000 x (1.02^20 + ... + 1.02^24); in today's dollars 60,000 x (1 + 1.02 + 1.0404 + 1.061208 + 1.08243216) = 312,242.4096.
// Owned: traditional 30% of 900,000 (270,000) and Roth 100% of 200,000 (200,000), 470,000 in all: both scaled by 312,242.4096 /
// 470,000, so 179,373.2991 + 132,869.1105 are relabelled and 90,626.7009 + 67,130.8895 stay stocks.
const CAP = { ...BASE, ...HAND, inflation: 2, medicalInflation: 2, bondReturn: 0, ageA: 40, retireAgeA: 60, incomeA: 0, bondYears: 5, bondStart: 'build' };
it('N1: owned bonds capped in today\'s dollars, retiring in 20 years at 2% inflation', async () => {
  const { result, trace } = await run({ ...CAP, bondNowTradPct: 30, bondNowRothPct: 100 });
  c.expect(result.retirementYear).toBe(20);
  c.expect(result.ownedAbove).toStrictEqual({ trad: 90627, roth: 67131, taxable: 0 });
  c.expect(Math.round(trace[0].bondTraditional + trace[0].bondRoth)).toBe(312242);
  // One reserve year in today's dollars: 312,242.4096 / 5 (to within a millionth of a dollar).
  c.expect(Math.abs(result.reserveYearToday - 62448.48192) <= 1e-6).toBe(true);
  c.expect(result.reserveBoughtNow).toBe(0);
});
// Retiring now at 60 (the base household, 2% inflation): the cap is the nominal target, 60,000 x (1 + 1.02) = 121,200; the same
// 470,000 owned scaled by 121,200 / 470,000: 200,374.4681 + 148,425.5319 stay stocks.
it('N1: a plan retiring now keeps the nominal target as its cap', async () => {
  const { result } = await run({ ...BASE, ...HAND, inflation: 2, medicalInflation: 2, bondStart: 'build', bondNowTradPct: 30, bondNowRothPct: 100 });
  c.expect(result.retirementYear).toBe(0);
  c.expect(result.ownedAbove).toStrictEqual({ trad: 200374, roth: 148426, taxable: 0 });
  c.expect(Math.abs(result.reserveYearToday - 60600) <= 1e-6).toBe(true);
  // The owned bonds alone fill the reserve: nothing bought.
  c.expect(result.reserveBoughtNow).toBe(0);
});
