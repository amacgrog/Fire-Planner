// Months PR 2, Task 6: the US Sankey's rebuilt amounts follow row months. A month-dated side-income stream's item is the row's
// cash (its months of a whole year, the months after the plan start in a stub), the wages and self-employment items are the
// month-weighted pay, and each year still balances to the row. Hand-computed figures (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], incomeChanges: [] };
// A single person retired at 50 with everything in cash (no withdrawal is taxed): no inflation, no growth, no yield, the old timing.
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, withdrawalTiming: 'end', dividendYield: 0, hysaRate: 0, returnRate: 0,
  bondReturn: 0, stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, bondYears: 0,
  bridgeBondYears: 0, guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 16384, healthcare: 0, medicareYearly: 0,
  taxable: 0, cash: 1048576, cashReserve: 0, trad401kA: 0, tradIraA: 0, rothIraA: 0, roth401kA: 0, tenure: 'rent', rent: 0,
  maintenance: 0, mortgage: 0, mortgagePrincipal: 0, homeValue: 0, propertyTax: 0, homeInsurance: 0, k401PctA: 0, iraPctA: 0,
  catchupPctA: 0, matchA: 0, ssMonthlyA: 0, pensionYearlyA: 0, ltcEnabled: false,
};
const STREAM = (kind, amount, startAge, endAge, months = {}) => ({
  name: 's', amount, startAge, endAge, kind, owner: 'A', followGrowth: false, growth: 0, healthPremium: 0, ...months,
});
const CHANGE = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 50, endAge: 120, ...o });

const sum = (items) => items.reduce((s, x) => s + x.value, 0);
// The planned run's rows with each row's columns, each checked to balance to the row.
async function columnsOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  const e = await engine(w);
  const { sankeyColumns } = await w.load('us/core/income/sankey-columns.js');
  const rows = e.simulate().rows,
    ctx = await w.ctx();
  return rows.map((row) => {
    const k = sankeyColumns(ctx, row),
      sIn = sum(k.in),
      sOut = sum(k.out),
      pair = sum(k.in.find((g) => g.key === 'earned').items) + sum(k.in.find((g) => g.key === 'other').items),
      pairRow = row.wages + row.oneTimeCash + row.loanCash + Math.max(0, row.seSettlementIn ?? 0) + row.payrollPremiums + row.employerContrib;
    expect(Math.abs(sIn - sOut) <= 1, `year ${row.year}: in ${sIn}, out ${sOut}`).toBe(true);
    expect(k.issues).toStrictEqual([]);
    expect(Math.abs(pair - pairRow) <= 1, `year ${row.year}: pair ${pair} vs ${pairRow}`).toBe(true);
    return k;
  });
}
const itemOf = (k, key) => [...k.in, ...k.out].flatMap((g) => g.items).find((x) => x.key === key);

it('stream months, whole years: the Sankey item is the row cash', async () => {
  const cols = await columnsOf({ incomeSources: [STREAM('other', 12288, 51, 53, { startMonth: 4, endMonth: 3 })] });
  expect(itemOf(cols[1], 'stream:0').value).toBe(9216);
  expect(itemOf(cols[2], 'stream:0').value).toBe(12288);
  expect(itemOf(cols[3], 'stream:0').value).toBe(3072);
  expect(itemOf(cols[4], 'stream:0')).toBe(undefined);
});

it('stream months in the stub: the Sankey item is the months after the plan start', async () => {
  const cols = await columnsOf({ planStartMonth: 7, incomeSources: [STREAM('wages', 12288, 50, 50, { startMonth: 3, endMonth: 10 })] });
  expect(itemOf(cols[0], 'stream:0').value).toBe(4096);
});

it('pay by month: the wages item blends the old and new pay, and so does self-employment', async () => {
  const WORK = { ageA: 40, retireAgeA: 50, incomeA: 120000 };
  const CHG = [{ name: '', owner: 'A', unemployed: false, amount: 60000, benefitWeekly: 0, weeks: 26, startAge: 41, endAge: 120, startMonth: 4 }];
  const wages = await columnsOf({ ...WORK, incomeChanges: CHG });
  expect(itemOf(wages[0], 'wagesA').value).toBe(120000);
  expect(itemOf(wages[1], 'wagesA').value).toBe(75000);
  expect(itemOf(wages[2], 'wagesA').value).toBe(60000);
  const se = await columnsOf({ ...WORK, incomeKindA: 'self', incomeChanges: CHG });
  expect(itemOf(se[1], 'seA').value).toBe(75000);
  const stub = await columnsOf({ ...WORK, planStartMonth: 7, incomeChanges: [{ ...CHG[0], startAge: 40 }] });
  expect(itemOf(stub[0], 'wagesA').value).toBe(30000);
});
