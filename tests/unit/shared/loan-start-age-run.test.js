// PR 6: a loan with a start age in both year loops. The rows' loanCash (the borrowed cash, in the year's flow), loanPayment and
// loanBalance follow the run's schedule; a death before the start means the loan never starts; the cash offsets a purchase before
// any draw; a market scenario re-prices the loan at its start (row.loanRatios). Same-process comparisons only (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LOANS = 'shared/core/income/spending-and-loans.js';
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
const PLAN = { ...LISTS0, singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, inflation: 2, spending: 30000 };
// Starts at 63 (year 3): $20,000 in today's dollars at 6% over 5 years.
const LOAN = { name: 'Boat', principal: 20000, balance: 0, rate: 6, term: 5, extra: 0, startAge: 63 };
const BOAT = { name: 'Boat', amount: 20000, age: 63, repeatEvery: 0, untilAge: 85, flat: false, followGrowth: true, growth: 2 };
const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 61, years: 2, inflation: 10, bondReturn: 3, stockReturn: null } };

async function run(patch) {
  const w = await world();
  await w.setState({ ...PLAN, ...patch });
  const e = await engine(w);
  const rows = e.simulateRaw().rows;
  const m = await w.load(LOANS);
  const ctx = await w.ctx();
  return { w, rows, m, ctx };
}

it('the rows follow the schedule: cash in the start year only, payments and balance from it on', async () => {
  const { rows, m, ctx } = await run({ loans: [LOAN] });
  const [l] = m.loanSchedules(ctx);
  expect(l.startYear).toBe(3);
  expect(rows.map((r) => r.loanCash).slice(0, 6)).toStrictEqual([0, 0, 0, l.borrowed, 0, 0]);
  expect(l.borrowed > 20000).toBe(true);
  for (let y = 0; y < 12; y++) {
    expect(rows[y].loanPayment).toBe(l.payments[y] || 0);
    expect(rows[y].loanBalance).toBe(l.balances[y] || 0);
  }
  expect(rows.slice(0, 3).every((r) => r.loanPayment === 0 && r.loanBalance === 0)).toBe(true);
  expect(rows.every((r) => r.loanRatios === null)).toBe(true);
});

it('a death before the start year: the loan never starts', async () => {
  const { rows } = await run({ singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 90, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 62, loans: [LOAN] });
  expect(rows.every((r) => r.loanCash === 0 && r.loanPayment === 0 && r.loanBalance === 0)).toBe(true);
});

it('the borrowed cash pays for the purchase (a working year): the start year ends with more invested than the same plan without the loan', async () => {
  const withLoan = (await run({ retireAgeA: 70, loans: [LOAN], lumpExpenses: [BOAT] })).rows;
  const without = (await run({ retireAgeA: 70, lumpExpenses: [BOAT] })).rows;
  // The cash (about $21,224) less the year's payment (about $4,800) stays invested instead of being drawn for the boat.
  expect(withLoan[3].investable - without[3].investable > 10000).toBe(true);
  expect(withLoan[3].loanCash > 20000).toBe(true);
});

it('a market scenario re-prices the loan to its start-year price level', async () => {
  const { rows, m, ctx } = await run({ loans: [LOAN], marketScenario: SPELL });
  const r = rows[3].loanRatios;
  expect(Array.isArray(r) && r[0] > 1).toBe(true);
  expect(rows.slice(0, 3).every((x) => x.loanRatios === null)).toBe(true);
  expect(rows.slice(3).every((x) => x.loanRatios === r)).toBe(true);
  const l = m.loanSchedule(ctx, 0, m.loanHorizon(ctx), r[0]);
  expect(rows[3].loanCash).toBe(l.borrowed);
  expect(rows[3].loanCash > m.loanSchedules(ctx)[0].borrowed).toBe(true);
  for (let y = 3; y < 9; y++) expect(rows[y].loanPayment).toBe(l.payments[y]);
});
