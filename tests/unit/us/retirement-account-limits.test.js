// Three account rules worked out by hand: a Roth conversion never moves or taxes more than a falling balance holds, the required
// withdrawal's divisors past 100 (26 CFR 1.401(a)(9)-9(c)), and the IRA limit of the pay left after pre-tax deferrals (26 U.S.C. 219(b)).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const CONV = {
  singlePerson: true, ageA: 62, retireAgeA: 62, lifeExpectancyA: 70, stateTax: 'tx', inflation: 0, medicalInflation: 0, dividendYield: 0, hysaRate: 0,
  tradIraA: 40000, trad401kA: 0, rothIraA: 0, roth401kA: 0, taxable: 300000, cash: 50000, cashReserve: 0, spending: 20000, tenure: 'rent', rent: 0,
  healthcare: 0, acaEnabled: false, ssMonthlyA: 0, pensionYearlyA: 0, children: [], bondYears: 0, cliffGuardEnabled: false,
  rothConvEnabled: true, rothConvStartAge: 62, rothConvEndAge: 69, rothConvBracket: 22,
};
const year0 = async (patch) => {
  const w = await world();
  await w.setState({ ...CONV, ...patch });
  return (await engine(w)).simulateRaw().rows[0];
};

it('a conversion in a down year stops at what the fall left', async () => {
  // 40,000 falls 20% to 32,000: all of it is converted and taxed, and the Roth holds 32,000, not 40,000.
  const r = await year0({ returnRate: -20 });
  expect(r.conversionAmount).toBe(32000);
  expect(r.roth + (r.bondRoth || 0)).toBe(32000);
  expect(r.traditional + (r.bondTraditional || 0)).toBe(0);
});

it('a flat or rising year converts the start balance, as before', async () => {
  expect((await year0({ returnRate: 0 })).conversionAmount).toBe(40000);
  expect((await year0({ returnRate: 10 })).conversionAmount).toBe(40000);
});

it('the Uniform Lifetime Table past 100', async () => {
  const w = await world();
  const { rmdDivisor } = await w.load('us/core/income/distributions.js');
  const table = [6.4, 6.0, 5.6, 5.2, 4.9, 4.6, 4.3, 4.1, 3.9, 3.7, 3.5, 3.4, 3.3, 3.1, 3.0, 2.9, 2.8, 2.7, 2.5, 2.3, 2.0, 2.0];
  expect(table.map((_, i) => rmdDivisor(100 + i))).toStrictEqual(table);
});

it('the IRA limit is the pay left after pre-tax deferrals', async () => {
  const w = await world();
  const { retirementContributions } = await w.load('us/core/income/contributions.js');
  const got = async (patch) => {
    await w.setState({ singlePerson: true, ageA: 30, k401PctA: 100, k401TypeA: 'traditional', catchupPctA: 0, iraPctA: 100, iraTypeA: 'roth', matchA: 0, profitSharingPctA: 0, megaBackdoor: false, ...patch });
    return structuredClone(retirementContributions(await w.ctx(), { wageA: 30000, wageB: 0, age: 30, ageB: null, singlePerson: true, limitFactor: 1 }).acct);
  };
  // 30,000 of pay less the 24,500 deferral leaves 5,500, under the 7,500 limit.
  expect((await got({})).roth[0]).toBe(5500);
  // Roth deferrals stay in income: the whole limit.
  expect((await got({ k401TypeA: 'roth' })).roth[0]).toBe(7500);
});

it('the IRA limit counts the deferrals of every job', async () => {
  const w = await world();
  const { retirementContributions } = await w.load('us/core/income/contributions.js');
  const mk = (pay, o) => ({ owner: 0, pay, stream: { kind: 'wages', contribute: true, deferralPct: 0, deferralType: 'traditional', matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, ...o } });
  const got = async (wageA, items, extra = {}) => {
    await w.setState({ singlePerson: true, ageA: 30, k401PctA: 100, k401TypeA: 'traditional', catchupPctA: 0, iraPctA: 0, iraTypeA: 'roth', matchA: 0, profitSharingPctA: 0, megaBackdoor: false });
    return structuredClone(retirementContributions(await w.ctx(), { wageA, wageB: 0, age: 30, ageB: null, singlePerson: true, limitFactor: 1,
      streamList: { n: items.length, items }, streamWagesA: items.reduce((t, x) => t + (x.stream.kind === 'wages' ? x.pay : 0), 0), streamWagesB: 0, ...extra }).acct);
  };
  // Salary 20,000, all deferred; a second job of 6,000 with an IRA: 26,000 - 20,000 - its own 4,500 deferral (24,500 in all) = 1,500.
  expect((await got(20000, [mk(6000, { deferralPct: 100, personalPct: 100 })])).roth[0]).toBe(1500);
  // The IRA of a first job sees the deferral of the second: 3,000 + 5,000 - 5,000 = 3,000.
  expect((await got(0, [mk(3000, { personalPct: 100 }), mk(5000, { deferralPct: 100 })])).roth[0]).toBe(3000);
  // Self-employment of 4,000 with an IRA beside a salary of 20,000, all deferred: 4,000 of pay is left.
  expect((await got(20000, [mk(4000, { kind: 'self', personalPct: 100 })], { seA: 4000, seB: 0, halfA: 0, halfB: 0, seMainA: 0, seMainB: 0 })).roth[0]).toBe(4000);
});
