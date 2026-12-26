// A pension that pays a survivor (both planners): the share that goes on after a modeled death, 0 by default, by hand.
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const isUS = inject('country') === 'us';
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(isUS ? 32 : 31);
});
const COUPLE = {
  singlePerson: false, ageA: 66, ageB: 64, retireAgeA: 66, retireAgeB: 64, lifeExpectancyA: 75, lifeExpectancyB: 75, inflation: 0, spending: 40000, taxable: 900000,
  pensionCoverage: 'both', pensionYearlyA: 30000, pensionStartAgeA: 66, pensionYearlyB: 10000, pensionStartAgeB: 66, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 70,
};
async function pensions(patch) {
  const w = await world();
  await w.setState({ ...COUPLE, ...patch });
  return (await engine(w)).simulateRaw().rows.map((r) => r.pension);
}

it('nothing goes on by default; 60% does when the plan pays it', async () => {
  // Partner A is 70 in year 4, Partner B 68. B's own pension starts in year 2.
  const stops = await pensions({}),
    goesOn = await pensions({ pensionSurvivorPctA: 60 });
  c.expect(stops.slice(0, 6)).toStrictEqual([30000, 30000, 40000, 40000, 10000, 10000]);
  c.expect(goesOn.slice(0, 6)).toStrictEqual([30000, 30000, 40000, 40000, 28000, 28000]);
  // Only the late partner's share counts, and only with a modeled death.
  c.expect(await pensions({ pensionSurvivorPctB: 60 })).toStrictEqual(stops);
  c.expect(await pensions({ pensionSurvivorPctA: 60, survivorEnabled: false })).toStrictEqual(await pensions({ survivorEnabled: false }));
  // A pension the coverage leaves out is not paid on either.
  c.expect((await pensions({ pensionSurvivorPctA: 60, pensionCoverage: 'b' })).slice(3, 6)).toStrictEqual([10000, 10000, 10000]);
});

it('the other partner first, and a pension that had not started', async () => {
  const b = { survivorPartner: 'B', survivorDeathAge: 67 }; // year 3
  c.expect((await pensions({ ...b, pensionSurvivorPctB: 50 })).slice(1, 6)).toStrictEqual([30000, 40000, 35000, 35000, 35000]);
  // Partner A's starts at 72 and A dies at 70: it goes on from the year A would be 72.
  c.expect((await pensions({ pensionStartAgeA: 72, pensionSurvivorPctA: 50 })).slice(3, 8)).toStrictEqual([10000, 10000, 10000, 25000, 25000]);
});

it('it is taxed as the survivor: the same plan mirrored gives the same rows', async () => {
  const run = async (patch) => {
    const w = await world();
    await w.setState({ ...COUPLE, ageB: 66, retireAgeB: 66, pensionYearlyB: 30000, ...patch });
    return (await engine(w)).simulateRaw().rows;
  };
  const a = await run({ survivorPartner: 'A', pensionSurvivorPctA: 60 }),
    b = await run({ survivorPartner: 'B', pensionSurvivorPctB: 60 }),
    none = await run({ survivorPartner: 'A' });
  for (const y of [4, 5, 6, 7, 8]) {
    c.expect(a[y].pension).toBe(48000);
    c.expect(Math.abs(a[y].tax - b[y].tax) < 1e-6).toBe(true);
    c.expect(a[y].tax > none[y].tax).toBe(true);
  }
});

it('a plan start month: the return goes by the late partner\'s own start age, not the survivor\'s', async () => {
  // July, Partner A (70) dies in the first year; 60% of A's 60,000 goes on to B, who has no pension.
  const row = async (patch) => {
    const w = await world();
    await w.setState({ ...COUPLE, ageA: 70, retireAgeA: 70, ageB: 62, retireAgeB: 62, taxable: 0, cash: 0, pensionCoverage: 'a', pensionYearlyA: 60000, pensionStartAgeA: 65, pensionSurvivorPctA: 60, survivorDeathAge: 70, planStartMonth: 7, ...patch });
    return (await engine(w)).simulateRaw().rows[0];
  };
  const late = await row({ pensionStartAgeB: 67 }),
    early = await row({ pensionStartAgeB: 60 });
  c.expect(late.pension).toBe(18000);
  c.expect(late.grossIncome).toBe(early.grossIncome);
  c.expect(late.tax).toBe(early.tax);
  // A pension of A's that starts with the plan was not paid from January.
  c.expect((await row({ pensionStartAgeB: 60, pensionStartAgeA: 70 })).tax < late.tax).toBe(true);
});

it('the report names it only when there is a pension to go on', async () => {
  const w = await world();
  const { continuedPensionRows } = await w.load('shared/core/income/pension-income.js');
  const on = await w.setState({ ...COUPLE, pensionSurvivorPctA: 60 });
  c.expect(continuedPensionRows(on)).toStrictEqual([["Partner A's pension after their death", '60% goes on to Partner B']]);
  c.expect(continuedPensionRows({ ...on, pensionCoverage: 'none' })).toStrictEqual([]);
});

it('the reserve sees it, the Monte Carlo paths do not, and a stored plan keeps its fingerprint at 0', async () => {
  const w = await world();
  const s = await w.setState({ ...COUPLE });
  const { pensionTotal } = await w.load('shared/core/income/pension-income.js');
  const on = await w.setState({ ...COUPLE, pensionSurvivorPctA: 60 });
  const ctx = await w.ctx();
  c.expect(pensionTotal(ctx, 71, 69, false, 1, true, true)).toBe(28000);
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, on)).toBe(monteCarloSeed(2026, 500, s));
  const { pensionSurvivorPctA, pensionSurvivorPctB, ...before } = s;
  const fp = isUS ? (await w.load('us/core/cliff-plan/plan-fingerprint.js')).planFingerprintJson : (await w.load('canada/core/withdrawals/draw-plan.js')).drawPlanFingerprint;
  c.expect(fp(before) === fp(s) && fp(s) !== fp(on) && fp({ ...s, pensionSurvivorPctB: 60 }) === fp(s)).toBe(true);
  if (isUS) c.expect((await w.load('us/core/cliff-plan/plan-fingerprint.js')).historyPlanFingerprint(on) === (await w.load('us/core/cliff-plan/plan-fingerprint.js')).historyPlanFingerprint(s)).toBe(false);
});
