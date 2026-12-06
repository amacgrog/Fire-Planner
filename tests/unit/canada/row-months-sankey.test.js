// Months PR 2, Task 6: the Canada Sankey's rebuilt amounts follow stream months. A month-dated stream's Other inflows item is
// the row's cash (its months of a whole year, the months after the plan start in a stub), and each year still balances to the
// row. Hand-computed figures (rule 6).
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

const sum = (items) => items.reduce((s, x) => s + x.value, 0);
// The planned run's rows with each row's columns, each checked to balance to the row.
async function columnsOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  const e = await engine(w);
  const { sankeyColumns } = await w.load('canada/core/income/sankey-columns.js');
  const rows = e.simulate().rows,
    ctx = await w.ctx();
  return rows.map((row) => {
    const k = sankeyColumns(ctx, row),
      sIn = sum(k.in),
      sOut = sum(k.out),
      pair = sum(k.in.find((g) => g.key === 'earned').items) + sum(k.in.find((g) => g.key === 'other').items),
      pairRow = row.wages + row.oneTimeCash + row.loanCash + row.payrollPremiums + row.employerContrib;
    expect(Math.abs(sIn - sOut) <= 1, `year ${row.year}: in ${sIn}, out ${sOut}`).toBe(true);
    expect(k.issues).toStrictEqual([]);
    expect(Math.abs(pair - pairRow) <= 1, `year ${row.year}: pair ${pair} vs ${pairRow}`).toBe(true);
    return k;
  });
}
const itemOf = (k, key) => [...k.in, ...k.out].flatMap((g) => g.items).find((x) => x.key === key);

it('stream months, whole years: the Sankey item is the row cash', async () => {
  const cols = await columnsOf({ incomeSources: [STREAM(12288, 41, 43, { startMonth: 4, endMonth: 3 })] });
  expect(itemOf(cols[1], 'stream:0').value).toBe(9216);
  expect(itemOf(cols[2], 'stream:0').value).toBe(12288);
  expect(itemOf(cols[3], 'stream:0').value).toBe(3072);
  expect(itemOf(cols[4], 'stream:0')).toBe(undefined);
});

it('stream months in the stub: the Sankey item is the months after the plan start', async () => {
  const cols = await columnsOf({ planStartMonth: 7, incomeSources: [STREAM(12288, 40, 40, { startMonth: 3, endMonth: 10 })] });
  expect(itemOf(cols[0], 'stream:0').value).toBe(4096);
});
