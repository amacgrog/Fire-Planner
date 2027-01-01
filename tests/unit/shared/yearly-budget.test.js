// yearlyBudget: what the first full working year leaves over or lacks, and the sentences made of it and of a yearly spending. The amounts
// are compared with the engines' own rows: what goes into cash and the taxable account, or what comes out of the savings. The painted
// lines: test_fresh_budget.js.
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const isUS = inject('country') === 'us';
const NEW_COUNT = isUS ? 60 : 58;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// An invented single renter, 34, retiring at 60, who saves 10% of the pay.
const ONE = { singlePerson: true, ageA: 34, retireAgeA: 60, incomeA: 85000, spending: 30000, tenure: 'rent', rent: 1400, taxable: 60000, cash: 20000,
  ...(isUS ? { stateTax: 'tx', k401ModeA: 'pay', k401PayPctA: 10, iraPctA: 0, catchupPctA: 0 } : { province: 'on', rrspModeA: 'pay', rrspPayPctA: 10, tfsaPctA: 0, fhsaPctA: 0 }) };

async function budget(patch) {
  const w = await world();
  const { yearlyBudget } = await w.load('shared/core/analysis/yearly-budget.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const s = await w.setState({ ...ONE, ...patch });
  const { rows } = simulateWith(await w.ctx());
  return { b: yearlyBudget(rows, s), rows, s, yearlyBudget };
}
const saved = (r) => r.cashTopUp + r.reinvested;
const near = (a, b) => Math.abs(a - b) <= 1;

it('what is left over is what the plan invests', async () => {
  const { b, rows, s, yearlyBudget } = await budget({});
  c.expect([b.amount > 5000, near(b.amount, saved(rows[0]))]).toStrictEqual([true, true]);
  c.expect([b.otherIncome, b.unpaid, b.age]).toStrictEqual([false, false, 34]);
  // in today's dollars, at the year's own prices
  const later = { ...rows[0], year: 1, cumFactor: 2 };
  c.expect(near(yearlyBudget([later], s).amount * 2, b.amount)).toBe(true);
});

it('what is missing is what the savings pay', async () => {
  const { b, rows } = await budget({ spending: 60000 });
  const r = rows[0];
  c.expect([b.amount < -5000, b.unpaid]).toStrictEqual([true, false]);
  c.expect(near(-b.amount, r.taxableWithdrawn + r.taxableSaleForTax + r.cashWithdrawn + r.traditionalWithdrawn + r.rothWithdrawn - saved(r))).toBe(true);
});

it('says how much of it is saving', async () => {
  const { b, rows, s, yearlyBudget } = await budget({});
  // 10% of 85,000
  c.expect(near(b.saving, 8500)).toBe(true);
  c.expect(near(yearlyBudget([{ ...rows[0], year: 1, cumFactor: 2 }], s).saving * 2, 8500)).toBe(true);
  const { budgetText } = await (await world()).load('shared/core/format/budget-text.js');
  // half the pay saved: the saving is the larger cause; 10% beside spending far above the pay: it is not
  const kinds = isUS ? { taxable: 0, k401PayPctA: 28 } : { rrspPayPctA: 18 };
  const saves = await budget({ ...kinds, spending: 46000 }), spends = await budget({ spending: 90000 });
  c.expect(saves.b.amount < 0).toBe(true);
  c.expect(budgetText(saves.b)).toMatch(/check your yearly saving and the spending figure\.$/);
  c.expect(budgetText(spends.b)).toMatch(/check the spending figure\.$/);
});

it('says when no savings are there to pay it', async () => {
  const none = { taxable: 0, cash: 0, ...(isUS ? { trad401kA: 0, tradIraA: 0, roth401kA: 0, rothIraA: 0 } : { rrspA: 0, tfsaA: 0 }) };
  const { b } = await budget({ ...none, spending: 90000 });
  c.expect([b.amount < 0, b.unpaid]).toStrictEqual([true, true]);
});

it('nothing for a year without pay, and nothing when it comes out about even', async () => {
  const { rows, s, yearlyBudget } = await budget({});
  c.expect((await budget({ incomeA: 0, retireAgeA: 34 })).b).toBe(null);
  c.expect((await budget({ retireAgeA: 34 })).b).toBe(null);
  c.expect((await budget({ incomeA: 0 })).b).toBe(null);
  const left = saved(rows[0]);
  // 499 left over is nothing to say, 501 is
  c.expect(yearlyBudget([{ ...rows[0], expenses: rows[0].expenses + left - 499 }], s)).toBe(null);
  c.expect(Math.round(yearlyBudget([{ ...rows[0], expenses: rows[0].expenses + left - 501 }], s).amount)).toBe(501);
  c.expect(yearlyBudget([], s)).toBe(null);
});

it('a stub year, a one-off year and the year work stops are passed over; only the first years count', async () => {
  const { rows, s, yearlyBudget } = await budget({});
  const age = (list, inputs = s) => yearlyBudget(list, inputs)?.age ?? null;
  c.expect(age(rows)).toBe(34);
  c.expect(age([{ ...rows[0], share: 0.25 }, ...rows.slice(1)])).toBe(35);
  c.expect(age([{ ...rows[0], oneTimeCash: 50000 }, ...rows.slice(1)])).toBe(35);
  c.expect(age([{ ...rows[0], loanCash: 50000 }, ...rows.slice(1)])).toBe(35);
  c.expect(age([{ ...rows[0], lumpExpense: 9000 }, ...rows.slice(1)])).toBe(35);
  // retiring at 34 and a half: no full working year, and so for a couple whose other partner works on
  c.expect(age(rows, { ...s, retireAgeA: 34.5 })).toBe(null);
  // three years of one-offs: the fourth is not today's
  c.expect(age(rows.map((r, i) => (i < 3 ? { ...r, oneTimeCash: 50000 } : r)))).toBe(null);
  const couple = await budget({ singlePerson: false, ageB: 40, retireAgeB: 40.5, incomeB: 50000 });
  c.expect(couple.b.age).toBe(35);
});

it("a year taxed on more than the pay says nothing, rather than blaming the spending", async () => {
  const { rows, s, yearlyBudget } = await budget({});
  const all = (more) => yearlyBudget(rows.map((r) => ({ ...r, ...more })), s);
  c.expect([{ rmd: 9000 }, { inheritedDraw: 9000 }, { conversionGross: 9000 }, { taxableSaleForTax: 9000 }].map(all)).toStrictEqual([null, null, null, null]);
  c.expect(yearlyBudget(rows.map((r) => ({ ...r, conversionGross: undefined, conversionAmount: undefined, meltdown: 9000 })), s)).toBe(null);
  // the tax on what a short year sells is part of what is missing
  const short = await budget({ spending: 60000, taxable: 900000, cash: 0 });
  c.expect([short.rows[0].taxableWithdrawn > 1, short.b?.amount < 0]).toStrictEqual([true, true]);
  // the engines' own rows
  const moved = isUS ? { trad401kA: 1000000, rothConvEnabled: true, rothConvStartAge: 34, rothConvEndAge: 50 } : { rrspA: 900000, meltdownEnabled: true, meltdownStartAge: 34, meltdownEndAge: 50 };
  const m = await budget(moved);
  c.expect([(m.rows[0].conversionGross ?? m.rows[0].conversionAmount ?? m.rows[0].meltdown) > 1, m.b]).toStrictEqual([true, null]);
  if (isUS) {
    const heir = await budget({ oneTimeIncome: [{ name: 'Inherited IRA', amount: 600000, age: 33, owner: 'A', kind: 'inheritedTrad' }] });
    c.expect(heir.rows[0].inheritedDraw > 1).toBe(true);
    c.expect(heir.b).toBe(null);
  }
  const oneLeft = await budget({ taxable: 600000, retireAgeA: 35 });
  c.expect(oneLeft.rows[0].taxableSaleForTax > 1 && oneLeft.b !== null).toBe(false);
  const worker = await budget({ ageA: 74, retireAgeA: 76, ...(isUS ? { trad401kA: 3000000 } : { rrspA: 3000000 }) });
  c.expect([worker.rows[0].rmd > 1, worker.b]).toStrictEqual([true, null]);
});

it('a couple of whom one is paid, and income besides the pay', async () => {
  const one = await budget({ singlePerson: false, ageB: 33, retireAgeB: 33, incomeB: 0 });
  c.expect([one.b.age, one.b.otherIncome, near(one.b.amount, saved(one.rows[0]))]).toStrictEqual([34, false, true]);
  const spare = { singlePerson: true, incomeSources: [{ name: 'Room let', owner: 'A', amount: 6000, startAge: 30, endAge: 70, taxablePct: 100 }] };
  const { b, rows } = await budget(spare);
  c.expect([b.otherIncome, near(b.amount, saved(rows[0]))]).toStrictEqual([true, true]);
  const later = await budget({ incomeSources: [{ ...spare.incomeSources[0], startAge: 50 }] });
  c.expect(later.b.otherIncome).toBe(false);
});

it('the sentences', async () => {
  const w = await world();
  const { budgetText, monthlyText, spendingText } = await w.load('shared/core/format/budget-text.js');
  const b = { amount: 12355, saving: 0, otherIncome: false, unpaid: false, age: 34 };
  c.expect(budgetText(null)).toBe('');
  c.expect(budgetText(b)).toBe('While you work, about $12,000 a year is left over, and the plan invests it.');
  c.expect(budgetText({ ...b, amount: 9347 })).toMatch(/^While you work, about \$9,300 a year/);
  c.expect(budgetText({ ...b, amount: -26600 })).toBe('Your tax, costs and saving come to about $27,000 a year more than your pay, and the plan takes it from your savings. If that is not what you planned, check the spending figure.');
  c.expect(budgetText({ ...b, amount: -26600, otherIncome: true, unpaid: true })).toBe('Your tax, costs and saving come to about $27,000 a year more than your income, and your savings do not cover all of it. If that is not what you planned, check the spending figure.');
  const saver = 'Your tax, costs and saving come to about $10,000 a year more than your pay, and the plan takes it from your savings. If that is not what you planned, check your yearly saving and the spending figure.';
  c.expect(budgetText({ ...b, amount: -10000, saving: 5000 })).toBe(saver);
  c.expect(budgetText({ ...b, amount: -10000, saving: 4999 })).toBe(saver.replace('your yearly saving and ', ''));
  c.expect(monthlyText(0)).toStrictEqual({ text: '', warn: false });
  c.expect(monthlyText(11)).toStrictEqual({ text: '', warn: false });
  c.expect(monthlyText(200)).toStrictEqual({ text: 'About $17 a month.', warn: false });
  c.expect(spendingText(42000, 85000)).toStrictEqual({ text: 'About $3,500 a month.', warn: false });
  c.expect(spendingText(3500, 85000)).toStrictEqual({ text: 'About $292 a month. That is very little beside your pay. This box is for a whole year: if $3,500 is what you spend in a month, enter $42,000.', warn: true });
  // both lines: a tenth of the pay, and 15,000
  c.expect([[8499, 85000], [8500, 85000], [14999, 400000], [15000, 400000]].map(([y, pay]) => spendingText(y, pay).warn)).toStrictEqual([true, false, true, false]);
  // nobody is paid, or the pay is not known; a low earner who spends little
  c.expect([spendingText(3500, 0).warn, spendingText(0, 85000).warn, spendingText(9000, 20000).warn]).toStrictEqual([false, false, false]);
});

it('a one-person plan does not name Partner A', async () => {
  const w = await world();
  const { ownName, bareName } = await w.load('shared/core/format/partner-text.js');
  c.expect(ownName('Partner A Social Security / month', true)).toBe('Your Social Security / month');
  c.expect(ownName("Partner A's pension", true)).toBe('Your pension');
  c.expect(ownName('Starts at Partner A age', true)).toBe('Starts at your age');
  c.expect(ownName('Employer match, Partner A', true)).toBe('Employer match');
  c.expect(ownName('Partner A is already collecting this benefit', true)).toBe('You are already collecting this benefit');
  c.expect(ownName('Yearly spending', true)).toBe('Yearly spending');
  c.expect(ownName('Partner A Social Security / month', false)).toBe('Partner A Social Security / month');
  c.expect(ownName('Partner B age', true)).toBe('Partner B age');
  c.expect(bareName('Partner A age', true)).toBe('Age');
  c.expect(bareName('Partner A age', false)).toBe('Partner A age');
});
