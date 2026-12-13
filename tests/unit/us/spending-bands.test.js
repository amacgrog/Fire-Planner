// The cash-flow chart's spending bands (US, PR 3 task 1): spendingBands (src/shared/core/format/cash-flow-parts.js) splits the
// year's spending (row.expenses) into Housing, Healthcare, Loans, Everyday and Other, and sankeyColumns' spendItems carries the
// unfolded loan and extra items the tooltips read. In every row of each scenario's planned run the five bands sum to
// row.expenses within half a cent, none is negative, the Healthcare, Loans and Other bands are the row fields they are defined
// from, and sankeyColumns reconciles (issues is empty) with spendItems summing to the Loans and Other bands. Each scenario
// asserts that its feature is non-zero in at least one row, so none passes vacuously. The Canada counterpart is
// tests/unit/canada/spending-bands.test.js.
import { it, expect, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

// picked at the retire-now build (bond reserve Step 4)
// `on` false (bond reserve Step 4 Task 4a): the production path (the switch off), for the identities.
const pickedWorld = async (on = true) => { const w = await world(); if (on) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const require = createRequire(import.meta.url);
const { LOAN } = require('../../helpers/plan-households.js');

const NEW_COUNT = 2953; // 1484 before bond reserve Step 4 Task 4a ran each scenario's check() with the switch off too
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const KEYS = ['housing', 'healthcare', 'loans', 'everyday', 'other'];
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
// The feature each scenario exists for (not vacuous): a picked figure, so checked with the switch on only (`on`).
const feature = (on, name, ok) => {
  if (on) c.expect(ok, name).toBe(true);
};
// Each scenario twice: with the switch on (picked) and off (the production path: check()'s identities, Task 4a).
const itBoth = (name, fn) => {
  for (const on of [true, false]) it(name + (on ? '' : ' (switch off)'), () => fn(on));
};

async function setup(on, patch) {
  const w = await pickedWorld(on);
  await w.setState({ bondYears: 5, ...patch }); // pinned at the old default of 5 reserve years: these households were picked and recorded at it (bond reserve Step 0b)
  const e = await engine(w);
  const { cashFlowParts } = await w.load('shared/core/format/cash-flow-parts.js');
  const { sankeyColumns } = await w.load('us/core/income/sankey-columns.js');
  const { testHooks } = await w.load('us/core/test-hooks.js');
  return { w, e, cashFlowParts, sankeyColumns, testHooks };
}

// Every row of the run: the bands as the header says; returns the rows' bands and columns.
async function check(name, S, rows) {
  const ctx = await S.w.ctx();
  return rows.map((row, i) => {
    const at = `${name}: year ${row.year} (age ${row.age})`,
      bands = S.cashFlowParts(row, null).spendingBands,
      k = S.sankeyColumns(ctx, row),
      band = (key) => bands.find((b) => b.key === key).value,
      total = sum(bands.map((b) => b.value));
    if (i === 0) c.expect(bands.map((b) => b.key), name + ': band keys in order').toStrictEqual(KEYS);
    c.expect(Math.abs(total - row.expenses) < 0.005, `${at}: bands sum ${total} vs expenses ${row.expenses}`).toBe(true);
    for (const b of bands) c.expect(b.value >= 0, `${at}: ${b.key} is ${b.value}`).toBe(true);
    c.expect(band('healthcare'), `${at}: healthcare band`).toBe(row.healthcare + row.ltc);
    c.expect(band('loans'), `${at}: loans band`).toBe(row.loanPayment);
    c.expect(band('other'), `${at}: other band`).toBe(row.extraExpense + row.lumpExpense);
    c.expect(k.issues, `${at}: sankey issues`).toStrictEqual([]);
    c.expect(Math.abs(sum(k.spendItems.loans.map((it) => it.value)) - band('loans')) < 0.005, `${at}: loan items vs the Loans band`).toBe(true);
    c.expect(Math.abs(sum(k.spendItems.other.map((it) => it.value)) - band('other')) < 0.005, `${at}: other items vs the Other band`).toBe(true);
    return { bands, k };
  });
}

itBoth('lists: two loans, a named tier, an extra and a lump expense, LTC, a rent-then-buy home', async (on) => {
  const S = await setup(on, {
    ageA: 45, ageB: 43, lifeExpectancyA: 90, lifeExpectancyB: 90, retireAgeA: 55, retireAgeB: 57, tenure: 'rentThenBuy', buyAge: 52, buyCash: false,
    loans: [{ name: 'Car', ...LOAN }, { ...LOAN, balance: 10000, principal: 15000, term: 5 }],
    spendingTiers: [{ name: 'Travel years', amount: 90000, startAge: 56, endAge: 70, flat: false, followGrowth: true, growth: 0 }],
    extraExpenses: [{ name: 'Tuition', amount: 10000, startAge: 46, endAge: 50, flat: false, followGrowth: true, growth: 0 }],
    lumpExpenses: [{ name: 'Roof', amount: 25000, age: 52, repeatEvery: 0, untilAge: 52, flat: false, followGrowth: true, growth: 0 }],
    ltcEnabled: true, ltcYearlyA: 50000, ltcAgeA: 80, ltcYearlyB: 50000, ltcAgeB: 82,
  });
  const rows = S.e.simulate().rows;
  const res = await check('lists', S, rows);
  feature(on, 'lists: a loan payment', rows.some((r) => r.loanPayment > 0));
  feature(on, 'lists: a loan ends mid-run (two loan items, then one)', res.some((x, i) => x.k.spendItems.loans.length === 2 && res.slice(i + 1).some((y) => y.k.spendItems.loans.length === 1)));
  feature(on, 'lists: LTC', rows.some((r) => r.ltc > 0));
  feature(on, 'lists: healthcare', rows.some((r) => r.healthcare > 0));
  feature(on, 'lists: housing', rows.some((r) => r.housing > 0));
  const at = (age) => rows.find((r) => r.age === age);
  feature(on, 'lists: the purchase at 52 changes housing', at(52).housing !== at(51).housing);
  feature(on, 'lists: an extra expense', rows.some((r) => r.extraExpense > 0));
  feature(on, 'lists: a lump expense', rows.some((r) => r.lumpExpense > 0));
  feature(on, 'lists: the Loans tooltip items', res.some((x) => x.k.spendItems.loans.length === 2));
  feature(on, 'lists: the Other tooltip items', res.some((x) => x.k.spendItems.other.length > 0));
  feature(on, 'lists: everyday spending', rows.some((r) => r.baseSpend > 0));
});

itBoth('survivor mid-loan: the death year pays the loan off', async (on) => {
  // Partner A dies at 66 (death year 6); the loan balance is larger than a year's payment, so the payoff exceeds the scheduled payment.
  const S = await setup(on, {
    ageA: 60, ageB: 58, retireAgeA: 64, retireAgeB: 64, lifeExpectancyA: 90, lifeExpectancyB: 90, survivorEnabled: true, survivorPartner: 'A',
    survivorDeathAge: 66, ssStartAgeA: 62, ssStartAgeB: 62, ssMonthlyA: 3000, ssMonthlyB: 1500,
    loans: [{ name: 'Boat', ...LOAN, rate: 0, extra: 0 }],
  });
  const rows = S.e.simulate().rows;
  const res = await check('survivor', S, rows);
  const d = 6;
  feature(on, 'survivor: the death-year row', rows[d].year === d && rows[d].age === 66);
  feature(on, 'survivor: the payoff is larger than the scheduled payment the year before', rows[d].loanPayment > rows[d - 1].loanPayment && rows[d - 1].loanPayment > 0);
  c.expect(res[d].bands.find((b) => b.key === 'loans').value, 'survivor: the death year loans band is the payoff').toBe(rows[d].loanPayment);
  c.expect(rows[d + 1].loanPayment, 'survivor: no loan after the death').toBe(0);
});

itBoth('forced: a year that ends in the forced pass refunds to cash', async (on) => {
  // The `forced` household of tests/unit/us/cash-flow-balance.test.js (its patch and its trace setup), with its withdrawalTiming
  // pin: the subject is a household that ends in the forced pass, not the timing.
  const ZERO = { taxable: 0, cash: 0, tradIraA: 0, tradIraB: 0, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, hysaRate: 0 };
  const selfStream = (amount) => ({ amount, startAge: 60, endAge: 70, followGrowth: false, growth: 0, owner: 'A', kind: 'self', contribute: false, deferralType: 'traditional', deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0 });
  const IG = {
    ...ZERO, singlePerson: true, ageA: 60, retireAgeA: 60, incomeA: 0, incomeKindA: 'wages', acaEnabled: true, healthcare: 18000, stateTax: 'tx',
    inflation: 0, incomeGrowth: 0, medicalInflation: 0, ssMonthlyA: 0, tenure: 'rent', rent: 0, cliffGuardEnabled: false,
  };
  const FC = { ...IG, healthcare: 6000, taxable: 300000, basisRatio: 30, guardrailsEnabled: true, incomeSources: [selfStream(10000)] };
  const S = await setup(on, { ...FC, basisRatio: 90, spending: 19000, incomeSources: [selfStream(8000)], withdrawalTiming: 'end' });
  S.testHooks.testSeCarryAt = { year: 1, amount: 500 };
  const rows = S.e.simulate().rows,
    trace = S.e.accountTrace();
  S.testHooks.testSeCarryAt = null;
  await check('forced', S, rows);
  feature(on, 'forced: a year with a refund', trace.some((t) => t.forcedPass === true && t.forcedRefund > 0));
  feature(on, 'forced: healthcare', rows.some((r) => r.healthcare > 0));
});
