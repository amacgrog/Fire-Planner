// The bucket strategy buys no retirement bonds in a year somebody still works, outside the buying window (first-time user fixes, Part 1):
// neither from a surplus nor by the refill, in history from every starting year (Canada). The test switch ctx.test.workingYearBonds brings the
// rule before it back, so both rules run in one process; no figure here is copied from a run. The US: tests/unit/us/bond-working-years.test.js.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 496;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// An invented household: single, 34, renting, retiring at 60, little saved, a small surplus or none; every other key at its default
// (so a 5-year reserve, bought at 55-59).
const EARLY_CA = {
  singlePerson: true, ageA: 34, retireAgeA: 60, province: 'on', incomeA: 62000, spending: 26000, tenure: 'rent', rent: 1300, rrspA: 40000,
  tfsaA: 15000, taxable: 10000, cash: 10000, healthcare: 1000, cppMonthlyA: 1000,
};
// An invented couple, one of them retired: A has stopped at 58 and B works from 50 to 62 (year 12), so a 4-year reserve is bought in
// years 8-11 and the first years draw on savings.
const COUPLE = { singlePerson: false, ageA: 58, retireAgeA: 58, ageB: 50, retireAgeB: 62, rrspA: 900000, spending: 80000, bondYears: 4 };
// An invented couple, both 50 and working, A to 60 and B to 62 (year 12): A dies at 53 (year 3), so B's pay and the savings carry the
// years between, and the 4-year reserve is bought in years 8-11.
const WIDOWED = { singlePerson: false, ageA: 50, retireAgeA: 60, ageB: 50, retireAgeB: 62, rrspA: 900000, spending: 80000, bondYears: 4, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 53 };
// An invented household retired a year ago, on savings it draws on every year.
const RETIRED = { ...EARLY_CA, ageA: 67, retireAgeA: 66, rrspA: 900000, spending: 40000 };

// A draw plan's fingerprint as V154 to V156 made it: the FI withdrawal rate counted (the body of review-fixes.test.js).
function beforeV158(fnv1a32, s) {
  const { drawPlan, rrspModeA, rrspModeB, rrspPayPctA, rrspPayPctB, dismissedEstimates, dismissedUnusualAssumptions, guidanceGoals, marketScenario, benefitCutPct, benefitCutYear, fedRateChangePct, fedRateChangeYear, cppWorkAgeA, cppWorkAgeB, cppEarlyA, cppEarlyB, cppWidowed, cppLateSpouseMonthly, pensionSurvivorPctA, pensionSurvivorPctB, lockedA, lockedB, lockedStartAgeA, lockedStartAgeB, lockedUnlockPctA, lockedUnlockPctB, lockedLawA, lockedLawB, spousalPctA, spousalPctB, spousalPastA, spousalPastB, homeMoves, ...rest } = s;
  const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).filter((x) => x !== 'name').sort().map((x) => [x, v[x]])) : v);
  return String(fnv1a32(JSON.stringify(rest, sorted)));
}
// Every historical starting year of `patch` in a fresh world; `old` true: the rule before.
async function cyclesOf(patch, old = false) {
  const w = await world();
  await w.setState(patch);
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  const { runHistoricalCyclesWith } = await w.load('shared/core/projection/simulate.js');
  const ctx = await w.ctx();
  return runHistoricalCyclesWith(newRunContext({ ...ctx, test: { ...ctx.test, workingYearBonds: old } })).cycles;
}
const survivors = (cycles) => cycles.filter((x) => !x.depletedAge).length;
// The first `n` rows of every cycle hold no bonds.
function noBondsFirst(cycles, n, label) {
  c.expect(cycles.length > 0, label).toBe(true);
  cycles.forEach((cycle, i) => c.expect(cycle.rows.slice(0, n).map((r) => r.bonds), `${label}, start ${i}`).toStrictEqual(Array(n).fill(0)));
}

it('no starting year holds a reserve before the window', async () => {
  for (const pct of [15, 50, 100]) {
    const cycles = await cyclesOf({ ...EARLY_CA, rrspPctA: pct });
    c.expect([cycles[0].rows[0].age, cycles[0].rows[20].age]).toStrictEqual([34, 54]);
    noBondsFirst(cycles, 21, `RRSP at ${pct}%`); // ages 34-54
    // the window still buys: every starting year holds bonds at 59
    c.expect(cycles.every((x) => x.rows[25].bonds > 0), `window at ${pct}%`).toBe(true);
  }
});

it('saving more never drops history off a cliff', async () => {
  const at15 = survivors(await cyclesOf({ ...EARLY_CA, rrspPctA: 15 }));
  for (const pct of [50, 100]) c.expect(survivors(await cyclesOf({ ...EARLY_CA, rrspPctA: pct })) >= at15, `RRSP at ${pct}%`).toBe(true);
});

it('couple: none until the window before the last of the two retires', async () => {
  noBondsFirst(await cyclesOf(COUPLE), 8, 'couple');
});

it('a partner who dies while both work: none between the death and the window before the survivor retires', async () => {
  const cycles = await cyclesOf(WIDOWED);
  noBondsFirst(cycles, 8, 'a death in year 3');
  c.expect(cycles.every((x) => x.rows[11].bonds > 0)).toBe(true); // the window, years 8-11, still buys
  // the rule before buys earlier
  c.expect((await cyclesOf(WIDOWED, true)).some((x) => x.rows.slice(0, 8).some((r) => r.bonds > 0))).toBe(true);
});

it('the partner who would retire last dies first: the wait is for the survivor only, so the window moves to the survivor', async () => {
  // B (to 62, year 12) dies at 55 (year 5), so A's retirement at 60 (year 10) is the one waited for: the window is years 6-9, not 8-11.
  const hh = { ...WIDOWED, survivorPartner: 'B', survivorDeathAge: 55 };
  const cycles = await cyclesOf(hh);
  noBondsFirst(cycles, 6, 'the later retiree dies');
  c.expect(cycles.every((x) => x.rows[6].bonds > 0)).toBe(true);
  // from year 10 on the reserve is refilled, though B would have worked to year 12: some start buys in year 10 or 11
  const { HIST } = await (await world()).load('shared/core/projection/historical-data.js');
  c.expect(cycles.some((x, i) => [10, 11].some((y) => x.rows[y].bonds > x.rows[y - 1].bonds * (1 + HIST[i + y][3] / 100) + 1))).toBe(true);
  // the rule before buys before the window
  c.expect((await cyclesOf(hh, true)).some((x) => x.rows.slice(0, 6).some((r) => r.bonds > 0))).toBe(true);
});

it("which runs the rule changed: a held reserve's and a retirement within the year's, not those of a Build plan that buys from now", async () => {
  const same = async (patch) => JSON.stringify(await cyclesOf(patch)) === JSON.stringify(await cyclesOf(patch, true));
  for (const hh of [EARLY_CA, COUPLE, { ...EARLY_CA, retireAgeA: 60.5 }]) c.expect(await same({ ...hh, bondBuyStart: 'now' })).toBe(true);
  c.expect(await same({ ...EARLY_CA, bondStart: 'held' })).toBe(false);
  c.expect(await same({ ...EARLY_CA, bondStart: 'held', bondBuyStart: 'now' })).toBe(false); // Held ignores the buy start
  c.expect(await same({ ...EARLY_CA, retireAgeA: 34.5, incomeA: 200000, bondBuyStart: 'now' })).toBe(false); // so does a plan that retires within the year (paid enough for a surplus)
});

it('fractional: none before the window, and none in the partly worked last year', async () => {
  const hh = { ...EARLY_CA, rrspPctA: 15, retireAgeA: 60.5, bondYears: 4 };
  const cycles = await cyclesOf(hh);
  noBondsFirst(cycles, 22, 'retiring at 60.5');
  // At 60, partly worked, the bonds only earn their year's return at most; at 61, the first whole year of retirement, some starting
  // year refills.
  c.expect([cycles[0].rows[26].age, cycles[0].rows[27].age]).toStrictEqual([60, 61]);
  const { HIST } = await (await world()).load('shared/core/projection/historical-data.js');
  cycles.forEach((x, i) => c.expect(x.rows[26].bonds <= x.rows[25].bonds * (1 + HIST[i + 26][3] / 100) + 1, `age 60, start ${i}`).toBe(true));
  c.expect(cycles.some((x) => x.rows[27].bonds > x.rows[26].bonds)).toBe(true);
});

it('retired already: the same numbers to the bit, whichever way the reserve starts', async () => {
  for (const bondStart of ['build', 'held']) {
    const now = await cyclesOf({ ...RETIRED, bondStart });
    c.expect(now, bondStart).toStrictEqual(await cyclesOf({ ...RETIRED, bondStart }, true));
    // not vacuous: the refill does buy in retirement
    c.expect(now.some((x) => x.rows.some((r, i) => i > 0 && r.bonds > x.rows[i - 1].bonds)), bondStart).toBe(true);
  }
});

it('held and still working: a used reserve is not topped up before retirement, and no fewer starting years survive', async () => {
  const hh = { ...EARLY_CA, rrspPctA: 0, bondStart: 'held' };
  const now = await cyclesOf(hh), before = await cyclesOf(hh, true);
  c.expect(survivors(now) >= survivors(before)).toBe(true);
  c.expect(now.map((x) => x.rows.at(-1).total)).not.toStrictEqual(before.map((x) => x.rows.at(-1).total));
});

it('held and still working: the reserve grows by no more than the bond return, from a surplus or by the refill', async () => {
  const { HIST } = await (await world()).load('shared/core/projection/historical-data.js');
  // The single person has a surplus every working year (34-59), the couple draws on savings in years 0-11: one case for each path.
  for (const [label, hh, years] of [['surplus', { ...EARLY_CA, rrspPctA: 0, bondStart: 'held' }, 26], ['refill', { ...COUPLE, bondStart: 'held' }, 12]]) {
    const bought = (x, i) => x.rows.slice(1, years).filter((r, y) => r.bonds > x.rows[y].bonds * (1 + HIST[i + y + 1][3] / 100) + 1).map((r) => r.age);
    (await cyclesOf(hh)).forEach((x, i) => c.expect(bought(x, i), `${label}, start ${i}`).toStrictEqual([]));
    // not vacuous: under the rule before, some working year buys
    c.expect((await cyclesOf(hh, true)).some((x, i) => bought(x, i).length > 0), label).toBe(true);
  }
});

it('a market scenario in the bonds-first order: no reserve bonds before the window, where the rule before buys them', async () => {
  // The projection's own run (runSourceFor), with a crash at 45, long before the window, and one at 65.
  const run = async (old) => {
    const w = await world();
    const row = { drop: 40, fallYears: 1, recoverPct: 100, recoverYears: 4, inflation: 3, bondReturn: 0 };
    const s = await w.setState({ ...EARLY_CA, marketScenario: { kind: 'crash', order: 'bucket', crashes: [{ age: 45, ...row }, { age: 65, ...row }] } });
    c.expect(s.marketScenario.order).toBe('bucket');
    const { newRunContext } = await w.load('shared/core/projection/run-context.js');
    const { simulateWith } = await w.load('shared/core/projection/runs.js');
    const ctx = await w.ctx();
    return simulateWith(newRunContext({ ...ctx, test: { ...ctx.test, workingYearBonds: old } })).rows;
  };
  const now = await run(false), before = await run(true);
  c.expect(now[21].age).toBe(55); // the window's first year
  c.expect(now.slice(0, 21).map((r) => r.bonds)).toStrictEqual(Array(21).fill(0)); // ages 34-54
  c.expect(now[25].bonds > 0).toBe(true); // the window still buys
  c.expect(before.slice(0, 21).some((r) => r.bonds > 0)).toBe(true);
});

it('an applied draw plan made for history goes stale while somebody works; every other keeps its fingerprint', async () => {
  const w = await world();
  const D = await w.load('canada/core/withdrawals/draw-plan.js');
  const { fnv1a32 } = await w.load('shared/core/format/hash.js');
  const planOf = (goal, madeFor) => ({ v: 1, goal, madeFor, years: { 70: { line: 'oas' } } });
  // With no goal the fingerprint is the one every plan was made with before the rule; with the withdrawal rate put back it is the form before V158.
  for (const [label, patch, stale] of [
    ['working', {}, true],
    ['one of a couple works', COUPLE, true],
    ['held, the buy start left at now', { bondStart: 'held', bondBuyStart: 'now' }, true],
    ['retires within the year, the buy start left at now', { retireAgeA: 34.5, bondBuyStart: 'now' }, true],
    ['buys from now', { bondBuyStart: 'now' }, false],
    ['no reserve', { bondYears: 0 }, false],
    ['retired', RETIRED, false],
  ]) {
    const s = await w.setState({ ...EARLY_CA, ...patch });
    const before = D.drawPlanFingerprint(s), old = beforeV158(fnv1a32, s);
    c.expect(before === old, label).toBe(false);
    for (const goal of ['histSurvive', 'histWorst']) {
      c.expect(D.drawPlanIsFor(planOf(goal, before), s), `${goal}, ${label}`).toBe(!stale);
      c.expect(D.drawPlanIsFor(planOf(goal, old), s), `${goal} before V158, ${label}`).toBe(!stale);
      // applied now, it is current
      c.expect(D.drawPlanIsFor(planOf(goal, D.drawPlanFingerprint(s, goal)), s), `${goal} applied now, ${label}`).toBe(true);
    }
    c.expect(D.drawPlanFingerprint(s, 'endValue'), label).toBe(before);
    c.expect(D.drawPlanIsFor(planOf('endValue', before), s), label).toBe(true);
    c.expect(D.drawPlanIsFor(planOf('endValue', old), s), label).toBe(true);
  }
});
