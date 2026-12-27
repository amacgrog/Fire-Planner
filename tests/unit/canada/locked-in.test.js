// Locked-in accounts (LIRA, LIF; Canada): the federal maximum, the unlocking, the draws and what follows the balance, by hand.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(82);
});
const near = (a, b, tol = 0.01) => c.expect(Math.abs(a - b) <= tol, `${a} is not ${b}`).toBe(true);
// Nothing grows and prices stand still, so every figure can be followed by hand.
const FLAT = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 95, incomeA: 0, inflation: 0, medicalInflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0,
  tenure: 'rent', rent: 0, healthcare: 0, bondYears: 0, pensionCoverage: 'none', cppMonthlyA: 0, oasMonthlyA: 0, cppMonthlyB: 0, oasMonthlyB: 0,
  taxable: 0, basisRatio: 100, cash: 0, cashReserve: 0, rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0, spending: 20000,
};
async function sim(patch) {
  const w = await world();
  await w.setState({ ...FLAT, ...patch });
  return (await w.load('shared/core/projection/simulate.js')).simulateFresh();
}

it('the maximum is the regulation\'s C / F', async () => {
  const w = await world();
  const { lifMaxShare, lifMinShare } = await w.load('canada/core/accounts/locked-in.js');
  // With last year's rate (3.26%) the share at 50 is the 4.88% an insurer's 2025 table prints for federal money.
  c.expect((100 * lifMaxShare(50, 0.0326)).toFixed(2)).toBe('4.88');
  // Two payments left at 88: 1 + 1 / 1.0349. One at 89 (the year they turn 90): everything, and so from then on.
  near(lifMaxShare(88, 0.0349), 1 / (1 + 1 / 1.0349), 1e-15);
  c.expect([lifMaxShare(89, 0.0349), lifMaxShare(95, 0.0349)]).toStrictEqual([1, 1]);
  // 17 payments at 73: fifteen years at 3.49%, then a year at 6%.
  let f = 0;
  for (let k = 0; k <= 15; k++) f += 1.0349 ** -k;
  f += 1.0349 ** -15 / 1.06;
  near(lifMaxShare(73, 0.0349), 1 / f, 1e-15);
  c.expect(lifMinShare(60, 0)).toBe(1 / 30);
  c.expect(lifMinShare(75, 0.0582)).toBe(0.0582);
});

it('a LIRA pays nothing before its start, so the spending goes unpaid', async () => {
  const s = await sim({ lockedA: 600000, lockedStartAgeA: 65 });
  c.expect(s.depletedAge).toBe(60);
  near(s.rows[0].shortfall, 20000 - s.rows[0].benefits); // (the groceries credit is all there is)
  c.expect(s.rows[4].locked).toBe(600000);
  // At 65: at least 1/25 of it, and no more than C / F.
  c.expect(s.rows[5].rmd).toBe(24000);
  c.expect(s.rows[5].shortfall).toBe(0);
  const rich = (await sim({ lockedA: 600000, lockedStartAgeA: 60, spending: 100000 })).rows[0];
  const w = await world();
  const { lifMaxShare } = await w.load('canada/core/accounts/locked-in.js');
  near(rich.lifPaid, 600000 * lifMaxShare(60, 0.0349));
  near(rich.shortfall, 100000 - (rich.lifPaid - rich.tax + rich.benefits));
});

it('no start age is later than 71, and from the year of age 90 all of it can be drawn', async () => {
  const w = await world();
  c.expect((await w.setState({ ...FLAT, lockedA: 1, lockedStartAgeA: 90 })).lockedStartAgeA).toBe(71);
  const s = await sim({ ageA: 88, retireAgeA: 88, lockedA: 100000, spending: 60000 });
  c.expect(s.rows[0].shortfall > 0).toBe(true);
  c.expect(s.rows[1].locked < 1).toBe(true);
});

it('half is unlocked once, from the year they turn 55, untaxed; a small balance whole', async () => {
  const half = (await sim({ lockedA: 400000, lockedStartAgeA: 60, lockedUnlockPctA: 50 })).rows;
  c.expect([half[0].unlocked, half[1].unlocked]).toStrictEqual([200000, undefined]);
  near(half[0].lifMinimum, 200000 / 30);
  // The RRSP pays what the LIF cannot: nothing is short.
  c.expect((await sim({ lockedA: 400000, lockedStartAgeA: 60, lockedUnlockPctA: 50, spending: 60000 })).rows[0].shortfall).toBe(0);
  // Ages are those on January 1: nothing at 53, half at 54, the year they turn 55.
  const early = (await sim({ ageA: 53, retireAgeA: 53, lockedA: 400000, lockedStartAgeA: 53, lockedUnlockPctA: 50 })).rows;
  c.expect([early[0].unlocked, early[1].unlocked > 175000, early[2].unlocked]).toStrictEqual([undefined, true, undefined]);
  // Half the 2026 earnings ceiling is 37,300.
  const small = (await sim({ lockedA: 37300, lockedStartAgeA: 60 })).rows[0],
    over = (await sim({ lockedA: 37301, lockedStartAgeA: 60 })).rows[0];
  c.expect([small.unlocked, over.unlocked]).toStrictEqual([37300, undefined]);
  // It leaves a LIRA too, years before it would have become a LIF.
  c.expect((await sim({ ageA: 58, retireAgeA: 58, lockedA: 30000, lockedStartAgeA: 65 })).rows[0].unlocked).toBe(30000);
});

it('no dollar appears or disappears', async () => {
  const base = { singlePerson: false, ageB: 57, retireAgeB: 57, lifeExpectancyB: 92, incomeB: 0, rrspA: 150000, rrspB: 60000, tfsaA: 30000, taxable: 40000, cash: 10000, lockedA: 300000, lockedB: 500000, lockedStartAgeA: 60, lockedStartAgeB: 59, spending: 45000 };
  for (const patch of [
    {}, { lockedUnlockPctA: 50, lockedUnlockPctB: 25 }, { smoothWithdrawals: true }, { drawOrder: 'rrsp', drawLine: 'basic' }, { drawLine: 'zero' }, { meltdownEnabled: true, meltdownStartAge: 60, meltdownEndAge: 70 },
    { bondYears: 3 }, { bondYears: 3, bondStart: 'held', bondGlideYears: 8 }, { survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 66 }, { survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 70 },
    { spending: 90000 }, { withdrawalTiming: 'mid' },
  ]) {
    const { rows } = await sim({ ...base, ...patch });
    let before = 1090000,
      worst = 0;
    for (const r of rows) {
      const paid = r.expenses - r.shortfall;
      worst = Math.max(worst, Math.abs(before + r.ss + r.benefits + r.pension - (r.tax - 0) - paid - r.investable));
      before = r.investable;
    }
    c.expect(worst < 0.05, `${JSON.stringify(patch)}: ${worst}`).toBe(true);
    c.expect(rows.every((r) => r.locked >= 0 && r.locked <= r.traditional + 1e-6)).toBe(true);
  }
});

it('each partner\'s cap is their own: mirrored partners give the same plan', async () => {
  const A = { rrspA: 200000, rrspB: 50000, lockedA: 400000, lockedB: 0, lockedStartAgeA: 62, lockedUnlockPctA: 30 },
    B = { rrspA: 50000, rrspB: 200000, lockedA: 0, lockedB: 400000, lockedStartAgeB: 62, lockedUnlockPctB: 30 },
    both = { singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 95, incomeB: 0, returnRate: 5, inflation: 2, spending: 40000, pensionSplitEnabled: false };
  for (const [a, b] of [[{}, {}], [{ survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 72 }, { survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 72 }], [{ meltdownEnabled: true }, { meltdownEnabled: true }]]) {
    const x = (await sim({ ...both, ...A, ...a })).rows,
      y = (await sim({ ...both, ...B, ...b })).rows;
    const gap = Math.max(...x.map((r, i) => Math.max(Math.abs(r.locked - y[i].locked), Math.abs(r.tax - y[i].tax), Math.abs(r.total - y[i].total))));
    c.expect(gap < 0.5, String(gap)).toBe(true);
  }
});

it('each draw is taxed to the partners it came from', async () => {
  const w = await world();
  const { newLockedRun, openLockedDraws, lockedStep, takeLocked, settleLocked } = await w.load('canada/core/accounts/locked-in.js'),
    { extraDrawA } = await w.load('canada/core/accounts/partner-accounts.js');
  // $20,000 of RRSP stocks and $20,000 of its bonds, half each; Partner A's LIF can pay $10,000 more.
  const run = newLockedRun({ singlePerson: false, lockedA: 50000, lockedB: 0 }),
    bal = { traditional: 20000, bondTraditional: 20000 },
    profile = { tradShareA: 0.5, meltA: 0, meltB: 0, drawnA: 0, drawnAll: 0 };
  run.roomA = 10000;
  openLockedDraws(run, profile, true, 0.5, bal);
  // The stocks: A can draw 10,000 + 10,000 of the 30,000, so two thirds of 15,000, all from the LIF. B's 5,000 leaves the RRSP.
  takeLocked(run, profile, bal, 'traditional', 15000);
  near(run.lifA, 10000);
  near(bal.traditional, 15000);
  near(run.shareA, 20000 / 35000);
  // The bonds hold no LIF money: 7,000 of them is 4 / 7 A's.
  lockedStep(run, profile, 'bondTraditional');
  takeLocked(run, profile, bal, 'bondTraditional', 7000);
  near(extraDrawA(profile, 22000), 14000);
  near(run.shareA * 28000, 16000);
  settleLocked(run);
  near(run.a, 40000);
});

it('growth missed by an emptied account is carried by a LIF that can still pay', async () => {
  const base = { ageA: 89, retireAgeA: 89, lifeExpectancyA: 99, tfsaA: 30000, spending: 60000, returnRate: 7, inflation: 2, drawLine: 'zero', withdrawalTiming: 'start' },
    lif = await sim({ ...base, lockedA: 600000, lockedStartAgeA: 65 }),
    rrsp = await sim({ ...base, rrspA: 600000 });
  c.expect(lif.depletedAge).toBe(rrsp.depletedAge);
  c.expect(lif.rows.every((r, i) => Math.abs(r.total - rrsp.rows[i].total) < 0.05)).toBe(true);
  // The room is used up once: $1,000 left, charged twice.
  const { newLockedRun, chargeLocked } = await (await world()).load('canada/core/accounts/locked-in.js');
  const run = newLockedRun({ singlePerson: true, lockedA: 50000 });
  run.roomA = 3000;
  run.lifA = 2000;
  c.expect([chargeLocked(run, 800), chargeLocked(run, 800), run.a, run.charged]).toStrictEqual([800, 200, 49000, 1000]);
});

it('a part-year start creates no money when a LIF is all there is', async () => {
  const r = (await sim({ ageA: 58, retireAgeA: 58, lockedA: 500000, lockedStartAgeA: 56, spending: 100000, planStartMonth: 6 })).rows[0];
  near(r.investable, 500000 + r.benefits - r.tax - (r.expenses - r.shortfall), 0.05);
});

it('after a death a closed account is the survivor\'s on their own start age, and a LIF that was paying goes on', async () => {
  const s = await sim({ singlePerson: false, ageB: 55, retireAgeB: 55, lifeExpectancyB: 90, incomeB: 0, taxable: 900000, lockedA: 300000, lockedStartAgeA: 65, lockedStartAgeB: 65, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 63 });
  c.expect(s.rows[2].rmd).toBe(0);
  // Partner B is 58 in the year of the death: the money waits until 65.
  c.expect(s.rows.slice(3, 10).map((r) => r.rmd)).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
  c.expect(s.rows[9].locked).toBe(s.rows[2].locked);
  c.expect(s.rows[10].rmd > 0).toBe(true);
  c.expect([s.rows[2].lockedWait, s.rows[3].lockedWait, s.rows[10].lockedWait]).toStrictEqual(['A', 'B', undefined]);
  // Open from 60 and paying when A dies at 63: it pays B every year from the death on.
  const open = await sim({ singlePerson: false, ageB: 55, retireAgeB: 55, lifeExpectancyB: 90, incomeB: 0, taxable: 900000, lockedA: 300000, lockedStartAgeA: 60, lockedStartAgeB: 65, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 63 });
  c.expect(open.rows.slice(0, 10).every((r) => r.rmd > 0 && r.lockedWait === undefined)).toBe(true);
});

it('the sentences say what is still locked when the other savings end', async () => {
  const w = await world(), { investmentsEnd, lockedThen } = await w.load('shared/core/format/answer-text.js');
  const inputs = await w.setState({ ...FLAT, ageA: 58, retireAgeA: 58, taxable: 50000, lockedA: 600000, lockedStartAgeA: 65 }),
    { simulateFresh } = await w.load('shared/core/projection/simulate.js'), s = simulateFresh();
  c.expect(s.depletedAge).toBe(60);
  c.expect(lockedThen(s, inputs, 60)).toStrictEqual({ amount: 600000, until: '65' });
  c.expect(investmentsEnd(s, inputs).label).toBe('Available money runs out at');
  c.expect(investmentsEnd(s, inputs).note).toBe('$600K more is locked in until 65');
  c.expect(investmentsEnd(s, inputs).mark).toBe('Available savings run out');
  c.expect(investmentsEnd({ ...s, rows: s.rows.map((r) => ({ ...r, locked: 0 })) }, inputs).mark).toBe('Savings run out');
  c.expect(lockedThen({ rows: [{ age: 60 }] }, inputs, 60)).toBe(null);
});

it('it counts as RRIF income and in the after-tax estate, and moves nothing at 0', async () => {
  const w = await world();
  const load = (p) => w.load(p);
  await w.setState({ ...FLAT, ageA: 70, retireAgeA: 70, lifeExpectancyA: 80, lockedA: 500000, spending: 10000 });
  const { simulateFresh, monteCarloSeed } = await load('shared/core/projection/simulate.js'),
    { afterTaxEstate } = await load('canada/core/analysis/estate.js');
  const lif = simulateFresh();
  const last = lif.rows.at(-1);
  c.expect(lif.estate.traditional).toBe(last.traditional);
  c.expect(afterTaxEstate(await w.ctx(), lif) < last.total - 50000).toBe(true);
  // At 0 no row carries a key of it, and an old plan keeps its paths and its applied plan.
  const off = await w.setState({ ...FLAT, lockedStartAgeA: 60, lockedUnlockPctA: 50 });
  c.expect(simulateFresh().rows.some((r) => 'locked' in r)).toBe(false);
  const { drawPlanFingerprint } = await load('canada/core/withdrawals/draw-plan.js');
  const old = Object.fromEntries(Object.entries(off).filter(([k]) => !k.startsWith('locked')));
  c.expect(drawPlanFingerprint(off)).toBe(drawPlanFingerprint(old));
  c.expect(drawPlanFingerprint({ ...off, lockedA: 5 }) === drawPlanFingerprint(old)).toBe(false);
  c.expect(monteCarloSeed(2026, 500, { ...off, lockedA: 5 })).toBe(monteCarloSeed(2026, 500, old));
  // A single person's plan ignores Partner B's.
  await w.setState({ ...FLAT, lockedB: 500000 });
  c.expect(simulateFresh().rows[0].investable).toBe(0);
});

it('from 71 on it pays what a RRIF pays', async () => {
  // The same money in the RRSP from 71 on pays the same minimum and the same tax.
  const a = (await sim({ ageA: 71, retireAgeA: 71, lockedA: 500000, spending: 10000 })).rows,
    b = (await sim({ ageA: 71, retireAgeA: 71, rrspA: 500000, spending: 10000 })).rows;
  c.expect(a.slice(0, 15).every((r, i) => r.rmd === b[i].rmd && r.tax === b[i].tax && Math.abs(r.total - b[i].total) < 1e-6)).toBe(true);
});

it('the history runs and the plan search follow it', async () => {
  const w = await world();
  const s = await w.setState({ ...FLAT, ageA: 58, retireAgeA: 58, returnRate: 6, inflation: 2.5, rrspA: 300000, taxable: 200000, tfsaA: 50000, lockedA: 500000, lockedStartAgeA: 60, spending: 45000 });
  const { runHistoricalCyclesRaw, runHistoricalCycles } = await w.load('shared/core/projection/simulate.js');
  const cycles = (runHistoricalCyclesRaw || runHistoricalCycles)();
  const list = cycles.cycles || cycles.sims || cycles;
  c.expect(JSON.stringify(list).includes('NaN')).toBe(false);
  const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
  const { searchPlanSteps } = await w.load('canada/core/optimizer/plan-search.js');
  const g = searchPlanSteps(s, stateContextFor());
  let x = g.next();
  while (!x.done) x = g.next();
  c.expect(!!x.value).toBe(true);
});
