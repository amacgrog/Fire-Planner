// The nest egg (core/analysis/nest-egg.js): the ongoing cost over the withdrawal rate plus the debt owed once, today's dollars.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 25;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// A single person of 50 retiring at 52: $40,000 of spending, $10,000 of health costs once retired, a rented home at $0 and no
// long-term care. Every price is flat unless a case sets inflation.
const BASE = {
  singlePerson: true, ageA: 50, retireAgeA: 52, lifeExpectancyA: 90, spending: 40000, healthcare: 10000, medicalInflation: 0,
  inflation: 0, tenure: 'rent', rent: 0, rentGrowth: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0, ltcEnabled: false,
  bondYears: 0, fiWithdrawalRate: 4, loans: [], spendingTiers: [], extraExpenses: [], planStartMonth: 0,
};
// A 0% mortgage of $120,000 over 10 years: $12,000 a year, $96,000 owed after two years.
const HOME = { tenure: 'own', mortgagePrincipal: 120000, mortgage: 120000, mortgageRate: 0, mortgageYears: 10, extraPrincipal: 0 };

async function eggs(patch, loanPatch = null) {
  const w = await world();
  const { DYN } = await w.load(`${w.country}/core/inputs/dyn.js`);
  await w.setState({ ...BASE, ...patch, loans: loanPatch ? [{ ...DYN.loans.fresh(), ...loanPatch }] : [] });
  const { nestEggs, fundedPercent } = await w.load('shared/core/analysis/nest-egg.js');
  const { state } = await w.load('shared/core/store.js');
  const sim = (await engine(w)).simulateRaw(state.retireAgeA, state.retireAgeB);
  return { ...nestEggs(await w.ctx(), sim), fundedPercent };
}
const near = (a, b) => c.expect(Math.abs(a - b) <= 0.01, `${a} vs ${b}`).toBe(true);

it('no debt: spending over the rate; health costs only once retired', async () => {
  const e = await eggs({});
  near(e.now.total, 1000000);
  near(e.retirement.total, 1250000);
  c.expect(e.retirement.year).toBe(2);
  c.expect(e.retirement.debt).toBe(0);
  c.expect(e.fundedPercent(625000, e.retirement)).toBe('50');
});
it('a mortgage counts its balance once, not its payment times the multiple', async () => {
  const e = await eggs(HOME);
  near(e.now.total, 1120000);
  near(e.retirement.ongoing, 50000);
  near(e.retirement.total, 1346000);
  c.expect(e.retirement.debtKind).toBe('mortgage');
});
it('a mortgage paid off before retirement adds nothing', async () => {
  const e = await eggs({ ...HOME, retireAgeA: 62 });
  c.expect(e.retirement.debt).toBe(0);
  near(e.retirement.total, 1250000);
});
it('the figures are in today\'s dollars', async () => {
  const e = await eggs({ ...HOME, inflation: 10 });
  near(e.retirement.ongoing, 50000);
  near(e.retirement.debt, 96000 / 1.21);
});
it('a loan in the list counts the same way, and with a mortgage the sum is "debt"', async () => {
  const loan = { type: 'fixed', principal: 50000, balance: 50000, rate: 0, term: 5, extra: 0 };
  let e = await eggs({}, loan);
  near(e.retirement.total, 1250000 + 30000);
  c.expect(e.retirement.debtKind).toBe('loans');
  e = await eggs(HOME, loan);
  near(e.now.total, 1000000 + 170000);
  near(e.retirement.debt, 126000);
  c.expect(e.retirement.debtKind).toBe('debt');
});
it('retired now: today\'s balance; a home bought in the retirement year counts what it borrows, a later one nothing', async () => {
  let e = await eggs({ ...HOME, retireAgeA: 50 });
  near(e.retirement.total, 1250000 + 120000);
  const buy = { tenure: 'rentThenBuy', homeValue: 200000, homeGrowth: 0, buyCash: false, buyDownPct: 20, buyClosingPct: 0, buyTerm: 20, buyExtraPrincipal: 0, mortgageRate: 0 };
  e = await eggs({ ...buy, buyAge: 52 });
  near(e.retirement.debt, 160000);
  e = await eggs({ ...buy, buyAge: 51 });
  near(e.retirement.debt, 152000);
  e = await eggs({ ...buy, buyAge: 60 });
  c.expect(e.retirement.debt).toBe(0);
});
it('a couple reads the first year both are retired', async () => {
  const e = await eggs({ singlePerson: false, ageB: 50, retireAgeB: 55, lifeExpectancyB: 90, ...HOME });
  c.expect(e.retirement.year).toBe(5);
  near(e.retirement.debt, 60000);
});
it('a partner who dies before retiring: the first year everyone has stopped working', async () => {
  // B, 50, would retire at 60 (year 10) but dies at 53 (year 3); A retired in year 2
  const e = await eggs({ singlePerson: false, ageB: 50, retireAgeB: 60, lifeExpectancyB: 90, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 53 });
  c.expect(e.retirement.year).toBe(3);
});
