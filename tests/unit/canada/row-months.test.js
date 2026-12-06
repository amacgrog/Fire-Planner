// Months PR 2, Task 5: the Canada engine reads side-income stream months. A stream with months pays its months of each year;
// in a stub year the cash is the months from the plan start and the return carries the year's months. Same-process comparisons
// or hand-computed figures (rule 6); the amounts are powers of two.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
// A single person retired at 40 with everything in cash: no inflation, no growth, no returns, no yield.
const BASE = {
  ...LISTS0, singlePerson: true, province: 'on', ageA: 40, retireAgeA: 40, lifeExpectancyA: 50,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, dividendYield: 0, hysaRate: 0, returnRate: 0, bondReturn: 0, bondYears: 0,
  guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 16384, healthcare: 0, taxable: 0, basisRatio: 100, cash: 1048576,
  cashReserve: 0, traditional: 0, roth: 0, fhsa: 0, tenure: 'rent', rent: 0, maintenance: 0, mortgage: 0, mortgagePrincipal: 0,
  homeValue: 0, propertyTax: 0, homeInsurance: 0, rrspPctA: 0, tfsaPctA: 0, fhsaPctA: 0, matchA: 0, cppMonthlyA: 0,
  oasMonthlyA: 0, pensionCoverage: 'none', pensionYearlyA: 0, ltcEnabled: false, meltdownEnabled: false, pensionSplitEnabled: false,
};
const STREAM = (amount, startAge, endAge, months = {}) => ({ name: 's', amount, startAge, endAge, followGrowth: false, growth: 0, ...months });
async function runOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  return (await engine(w)).simulateRaw();
}

it('stream months, whole years: the start and end years pay their months only', async () => {
  const r = await runOf({ incomeSources: [STREAM(12288, 41, 43, { startMonth: 4, endMonth: 3 })] });
  expect(r.rows[1].wages).toBe(9216);
  expect(r.rows[2].wages).toBe(12288);
  expect(r.rows[3].wages).toBe(3072);
  expect(r.rows[4].wages).toBe(0);
});

it('stream months in the stub: the cash pays the months after the start, the return all of them', async () => {
  // a common whole-year stream keeps the tax positive, so the months on the return move it
  const BASE_S = STREAM(65536, 40, 40);
  const months = await runOf({ planStartMonth: 7, incomeSources: [BASE_S, STREAM(12288, 40, 40, { startMonth: 3, endMonth: 10 })] });
  const whole = await runOf({ planStartMonth: 7, incomeSources: [BASE_S, STREAM(8192, 40, 40)] });
  const baseOnly = await runOf({ planStartMonth: 7, incomeSources: [BASE_S] });
  expect(months.rows[0].wages - baseOnly.rows[0].wages).toBe(4096);
  expect(whole.rows[0].tax > baseOnly.rows[0].tax).toBe(true);
  expect(months.rows[0].tax).toBe(whole.rows[0].tax);
});

it('stream months before the start: no cash, the months on the return', async () => {
  const BASE_S = STREAM(65536, 40, 40);
  const months = await runOf({ planStartMonth: 5, incomeSources: [BASE_S, STREAM(12288, 40, 40, { endMonth: 4 })] });
  const whole = await runOf({ planStartMonth: 5, incomeSources: [BASE_S, STREAM(4096, 40, 40)] });
  const baseOnly = await runOf({ planStartMonth: 5, incomeSources: [BASE_S] });
  expect(months.rows[0].wages).toBe(baseOnly.rows[0].wages);
  expect(whole.rows[0].tax > baseOnly.rows[0].tax).toBe(true);
  expect(months.rows[0].tax).toBe(whole.rows[0].tax);
  const alone = await runOf({ planStartMonth: 5, incomeSources: [STREAM(12288, 40, 40, { endMonth: 4 })] });
  expect(alone.rows[0].wages).toBe(0);
});
