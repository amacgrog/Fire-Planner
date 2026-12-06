// Months PR 1, Task 7: a stub year's display parts balance to its row (US). With a plan start month, year 0's row carries
// `share` and, when tax was withheld before the start, `preStartTaxPaid`. The one-year diagram (sankeyColumns) rebuilds the
// recurring list items from the inputs, so it takes the same share; the cash-flow chart (cashFlowParts) nets the tax paid before
// the start. In every row: the diagram's money in equals its money out within $1, each group is the sum of its items, and no
// group needed an "Other" band (issues empty); the cash-flow parts' in equals their out within $1.
import { it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const require = createRequire(import.meta.url);
const { ACCOUNTS0, LOAN } = require('../../helpers/plan-households.js');

const sum = (list) => list.reduce((s, x) => s + x.value, 0);
const stream = (o) => ({
  name: '', amount: 0, startAge: 0, endAge: 0, followGrowth: true, growth: 0, owner: 'A', kind: 'other', contribute: false, deferralType: 'traditional',
  deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0, ...o,
});

// Every row's diagram and cash-flow parts; returns the rows and the problems found.
async function check(patch) {
  const w = await world();
  await w.setState(patch);
  const e = await engine(w);
  const { sankeyColumns } = await w.load('us/core/income/sankey-columns.js');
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

it('working couple, November start: wages, streams, list rows, a loan and income before the start', async () => {
  const { rows, bad } = await check({
    ageA: 45, ageB: 43, lifeExpectancyA: 90, lifeExpectancyB: 90, retireAgeA: 55, retireAgeB: 57, incomeKindB: 'wages', healthPremiumA: 150,
    incomeSources: [
      stream({ name: 'Night shift', amount: 30000, startAge: 44, endAge: 52, owner: 'A', kind: 'wages', contribute: true, deferralPct: 5, matchPct: 4, healthPremium: 2400 }),
      stream({ amount: 15000, startAge: 40, endAge: 60, owner: 'B', kind: 'self' }),
      stream({ name: 'Rent', amount: 12000, startAge: 45, endAge: 80, owner: 'A', kind: 'other' }),
    ],
    oneTimeIncome: [{ name: 'Gift', age: 45, amount: 20000, kind: 'gift', owner: 'A' }],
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

it('retired couple, December start: Social Security and pensions collected before the start, tax withheld', async () => {
  const { rows, bad } = await check({
    ...ACCOUNTS0, ageA: 72, ageB: 70, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 95, lifeExpectancyB: 95, children: [],
    trad401kA: 150000, tradIraB: 60000, rothIraA: 60000, taxable: 40000, cash: 30000, cashReserve: 10000,
    ssMonthlyA: 1500, ssStartAgeA: 68, ssCollectingA: true, ssMonthlyB: 1200, ssStartAgeB: 67, ssCollectingB: true,
    pensionCoverage: 'both', pensionYearlyA: 8000, pensionStartAgeA: 65, pensionYearlyB: 6000, pensionStartAgeB: 65, spending: 90000,
    tenure: 'own', homeValue: 500000, mortgage: 0, mortgagePrincipal: 0, planStartMonth: 12, ssWithheldA: true, ssWithheldB: true,
  });
  expect(rows[0].share).toBe(1 / 12);
  expect(rows[0].preStartTaxPaid > 0).toBe(true);
  expect(rows[0].ss > 0 && rows[0].pension > 0).toBe(true);
  expect(bad).toStrictEqual([]);
});
