// Months PR 3, Task 3 (US): the rent-then-buy purchase year splits rent and owning by the buy month (housingForYear in
// src/us/core/income/year-stages.js), and a later loan's start month in the run rows. 0% rates, no inflation, round invented
// figures: every expected value is hand-computed and exact.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const LOANS = 'shared/core/income/spending-and-loans.js';
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [] };
// Rent 1000 a month; 3600 of yearly costs once owning (1200 property tax, 2400 maintenance); a 150000 purchase at 20% down
// borrows 120000 over 10 years at 0%: 1000 a month, 30000 of purchase cash.
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 60, inflation: 0, rentGrowth: 0, propertyTaxGrowth: 0,
  homeInsuranceGrowth: 0, homeGrowth: 0, tenure: 'rentThenBuy', rent: 1000, propertyTax: 1200, homeInsurance: 0, maintenance: 2400,
  buyAge: 52, buyMonth: 4, homeValue: 150000, buyPriceBasis: 'budget', buyDownPct: 20, buyClosingPct: 0, buyTerm: 10,
  mortgageRate: 0, buyExtraPrincipal: 0, buyCash: false, mortgage: 0, mortgagePrincipal: 0, cash: 2000000, taxable: 0,
  tradIraA: 0, rothIraA: 0, trad401kA: 0, roth401kA: 0, spending: 20000, hysaRate: 0, returnRate: 0, dividendYield: 0, bondReturn: 0,
  stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, incomeA: 0, healthcare: 0, medicareYearly: 0,
};
const LATER = { name: '', principal: 12000, rate: 0, term: 1, extra: 0, startAge: 52, startMonth: 7 };

async function setup(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  const m = await w.load(LOANS);
  const ys = await w.load('us/core/income/year-stages.js');
  const ctx = await w.ctx();
  const fb = m.futureHomePurchase(ctx, 0);
  const sched = m.mortgageSchedule(ctx);
  const housing = (year, o = {}, buy = fb) => ys.housingForYear(ctx, year, 1, sched, buy, o.share ?? 1, o.fullYear ?? false);
  return { w, m, ctx, fb, housing };
}
const pick = (h) => [h.housing, h.rent, h.propertyTax];

it('the buy year: rent before the month, owning from it, the purchase cash whole', async () => {
  const { housing } = await setup({});
  c.expect(pick(housing(2))).toStrictEqual([3000 + 9000 + 2700 + 30000, 3000, 900]);
  c.expect(pick(housing(1))).toStrictEqual([12000, 12000, 0]);
  c.expect(pick(housing(3))).toStrictEqual([12000 + 3600, 0, 1200]);
});

it('stub year 0: the cash from the plan start month, the return by the raw month', async () => {
  const a = await setup({ buyAge: 50, buyMonth: 4, planStartMonth: 7 });
  c.expect(a.fb.buyMonth).toBe(7);
  c.expect(pick(a.housing(0, { share: 0.5 }))).toStrictEqual([0 + 6000 + 1800 + 30000, 3000, 900]);
  const b = await setup({ buyAge: 50, buyMonth: 9, planStartMonth: 4 });
  c.expect(pick(b.housing(0, { share: 0.75 }))).toStrictEqual([5000 + 4000 + 1200 + 30000, 8000, 400]);
});

it('fullYear (projectedExpense) in buy year 0 with no plan start month', async () => {
  const { fb, housing } = await setup({ buyAge: 50, buyMonth: 9 });
  c.expect(housing(0, { fullYear: true }, { ...fb, purchaseCash: 0 }).housing).toBe(8000 + 4000 + 1200);
});

it('a later loan from July in the run: half the payments in the start year, the cash whole', async () => {
  const w = await world();
  await w.setState({ ...BASE, tenure: 'rent', loans: [LATER] });
  const { rows } = (await engine(w)).simulateRaw();
  c.expect([rows[2].loanPayment, rows[3].loanPayment, rows[4].loanPayment]).toStrictEqual([6000, 6000, 0]);
  c.expect([rows[1].loanCash, rows[2].loanCash, rows[3].loanCash]).toStrictEqual([0, 12000, 0]);
});

it('an inflation spell re-prices the later loan: the cash and the payments carry the price ratio', async () => {
  const w = await world();
  const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 50, years: 1, inflation: 25, bondReturn: 0, stockReturn: null } };
  await w.setState({ ...BASE, tenure: 'rent', loans: [LATER], marketScenario: SPELL });
  const { rows } = (await engine(w)).simulateRaw();
  c.expect([rows[2].loanCash, rows[2].loanPayment, rows[3].loanPayment]).toStrictEqual([15000, 7500, 7500]);
});

it('the buy year at 6%: the return deducts the interest of the months owned, from the raw month', async () => {
  // 120000 at 6% over 10 years from April of year 2: nine months of interest on the return, summed month by month from the
  // level payment (mortgagePayment), as the amortization does. Year 0 of a stub reads the whole year from the raw month.
  const interestFor = (pay, months) => {
    let b = 120000,
      total = 0;
    for (let k = 0; k < months; k++) {
      const i = b * (0.06 / 12);
      total += i;
      b -= Math.min(b, Math.max(0, pay - i) + 0);
    }
    return total;
  };
  const { m, housing } = await setup({ mortgageRate: 6 });
  const pay = m.mortgagePayment(120000, 0.06, 10);
  c.expect(housing(2).mortgageInterest).toBe(interestFor(pay, 9));
  const s = await setup({ buyAge: 50, buyMonth: 4, planStartMonth: 7, mortgageRate: 6 });
  c.expect(s.housing(0, { share: 0.5 }).mortgageInterest).toBe(interestFor(pay, 9));
  c.expect(s.fb.buySchedule.interest[0]).toBe(interestFor(pay, 6));
});

it('no month: buyMonth 1 gives the rows of a plan without one', async () => {
  const rowsOf = async (patch) => {
    const w = await world();
    await w.setState({ ...BASE, ...patch });
    return (await engine(w)).simulateRaw().rows;
  };
  c.expect(await rowsOf({ buyMonth: 1 })).toStrictEqual(await rowsOf({ buyMonth: undefined }));
  c.expect((await rowsOf({ buyMonth: 4 }))[2].housing).toBe(3000 + 9000 + 2700 + 30000);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(15);
});
