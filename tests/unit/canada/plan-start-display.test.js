// Months PR 1, Task 7: a stub year's display parts balance to its row (Canada). With a plan start month, year 0's row carries
// `share` and, when tax was withheld before the start, `preStartTaxPaid`; row.benefits is already the cash share. The one-year
// diagram (sankeyColumns) rebuilds the recurring items from the inputs (pay, streams, CPP, OAS, pensions, extra expenses) and
// reads the benefit split from the row's whole-year figures, so it takes the same share; the cash-flow chart (cashFlowParts)
// nets the tax paid before the start. In every row: the diagram's money in equals its money out within $1, each group is the sum
// of its items, and no group needed an "Other" band (issues empty); the cash-flow parts' in equals their out within $1.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
const LOAN = { principal: 40000, balance: 30000, rate: 6, term: 10, extra: 500 };
const stream = (o) => ({ name: '', amount: 0, startAge: 0, endAge: 0, followGrowth: true, growth: 0, ...o });
const sum = (list) => list.reduce((s, x) => s + x.value, 0);

// Every row's diagram and cash-flow parts; returns the rows and the problems found.
async function check(patch) {
  const w = await world();
  await w.setState(patch);
  const e = await engine(w);
  const { sankeyColumns } = await w.load('canada/core/income/sankey-columns.js');
  const { cashFlowParts } = await w.load('shared/core/format/cash-flow-parts.js');
  const rows = e.simulate().rows;
  const ctx = await w.ctx();
  const bad = [];
  rows.forEach((row, i) => {
    const k = sankeyColumns(ctx, row),
      sIn = sum(k.in),
      sOut = sum(k.out);
    if (!(Math.abs(sIn - sOut) <= 1)) bad.push(`year ${row.year}: diagram in ${sIn}, out ${sOut}`);
    for (const g of [...k.in, ...k.out]) if (g.value !== sum(g.items)) bad.push(`year ${row.year}: ${g.key} is not the sum of its items`);
    if (k.issues.length) bad.push(`year ${row.year}: ${k.issues.join('; ')}`);
    const p = cashFlowParts(row, i ? rows[i - 1].investable : null);
    if (!(Math.abs(sum(p.in) - sum(p.out)) <= 1)) bad.push(`year ${row.year}: cash flow in ${sum(p.in)}, out ${sum(p.out)}`);
  });
  return { rows, bad };
}

it('working couple, November start: pay, streams, list rows, a loan and income before the start', async () => {
  const { rows, bad } = await check({
    ...LISTS0, ageA: 45, ageB: 43, lifeExpectancyA: 90, lifeExpectancyB: 90, retireAgeA: 55, retireAgeB: 57, incomeA: 110000, incomeB: 70000,
    matchA: 4, matchB: 3, healthPremiumA: 40, rrspPctA: 50, rrspPctB: 50, tfsaPctA: 5, tfsaPctB: 5,
    incomeSources: [stream({ name: 'Rent', amount: 12000, startAge: 40, endAge: 80 })],
    oneTimeIncome: [{ name: 'Gift', age: 45, amount: 20000, flat: false }],
    extraExpenses: [{ name: 'Tuition', amount: 10000, startAge: 44, endAge: 50, flat: false, followGrowth: true, growth: 0 }],
    lumpExpenses: [{ name: 'Roof', amount: 25000, age: 45, repeatEvery: 0, untilAge: 45, flat: false, followGrowth: true, growth: 0 }],
    loans: [{ name: 'Car', ...LOAN }],
    planStartMonth: 11, preStartIncomeA: 50000,
  });
  expect(rows[0].share).toBe(2 / 12);
  expect(rows[0].preStartTaxPaid > 0).toBe(true);
  expect(rows[0].oneTimeCash > 0 && rows[0].lumpExpense > 0 && rows[0].loanPayment > 0 && rows[0].extraExpense > 0).toBe(true);
  expect(bad).toStrictEqual([]);
});

it('retired couple, December start: CPP, OAS (with its recovery) and pensions collected before the start, tax withheld', async () => {
  const { rows, bad } = await check({
    ...LISTS0, ageA: 72, ageB: 70, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 95, lifeExpectancyB: 95, traditional: 900000,
    taxable: 400000, roth: 60000, cash: 30000, cashReserve: 10000, spending: 150000, cppMonthlyA: 1200, cppStartAgeA: 65, cppMonthlyB: 900,
    cppStartAgeB: 65, oasStartAgeA: 65, oasStartAgeB: 65, pensionCoverage: 'both', pensionYearlyA: 60000, pensionStartAgeA: 65,
    pensionYearlyB: 50000, pensionStartAgeB: 65, tenure: 'rent', planStartMonth: 12, cppOasWithheldA: true, cppOasWithheldB: true,
  });
  expect(rows[0].share).toBe(1 / 12);
  expect(rows[0].preStartTaxPaid > 0).toBe(true);
  expect(rows[0].ss > 0 && rows[0].pension > 0 && rows[0].oasClawback > 0).toBe(true);
  expect(bad).toStrictEqual([]);
});

it('low-income senior, July start: the GIS on the row is the cash share', async () => {
  const { rows, bad } = await check({
    ...LISTS0, singlePerson: true, ageA: 66, retireAgeA: 66, lifeExpectancyA: 90, taxable: 0, traditional: 20000, roth: 60000, cash: 5000,
    cashReserve: 5000, spending: 18000, tenure: 'rent', rent: 800, cppMonthlyA: 300, cppStartAgeA: 65, oasStartAgeA: 65, planStartMonth: 7,
  });
  expect(rows[0].share).toBe(6 / 12);
  expect(rows[0].benefits > 0 && rows[0].benefitGis > 0).toBe(true);
  expect(bad).toStrictEqual([]);
});
