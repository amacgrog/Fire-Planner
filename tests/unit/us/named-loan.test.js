// PR 7: a loan named by an other asset (US; loanStartYearOf, loanSchedule, loanYearPayment, loanPaymentForYear in
// src/shared/core/income/spending-and-loans.js; withoutInertListKeys in src/shared/core/inputs/lists.js). The asset sets the
// loan's start (its own start age is ignored): a bought asset's loan always borrows in the buy year, year 0 included; an owned
// asset's runs from its balance. A sold asset ends its loan in the sale year: endYear, payoff, and zeroed tails.
// Expected figures are hand-computed, or same-process comparisons (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LOANS = 'shared/core/income/spending-and-loans.js';
// $20,000 at 6% for 5 years: $386.66 a month, $4,640 a year to the dollar (loan-schedule.test.js). balance 99999 must never be
// read for a loan a bought asset names.
const CAR = { name: '', principal: 20000, balance: 99999, rate: 6, term: 5, extra: 0 };
const BASE = { ageA: 50, ageB: 50, inflation: 0 };
// A bought vehicle at 53 (year 3), kept, naming loan row 0.
const ASSET = { type: 'vehicle', owned: false, buyAge: 53, price: 25000, sell: 'keep', loan: 0 };

async function setup(loans, otherAssets = [], patch = {}) {
  const w = await world();
  await w.setState({ ...BASE, ...patch, loans, otherAssets });
  const m = await w.load(LOANS);
  const ctx = await w.ctx();
  return { w, m, ctx, s: m.loanSchedules(ctx) };
}
const dollars = (a) => a.map((p) => Math.round(p));

it('a plan without assets: every schedule gets endYear Infinity and payoff 0, nothing else changes', async () => {
  const { s } = await setup([{ ...CAR, balance: 20000 }, { ...CAR, startAge: 53 }]);
  for (const l of s) {
    expect(Object.keys(l)).toStrictEqual(['payments', 'balances', 'startYear', 'borrowed', 'endYear', 'payoff', 'fullYear0', 'lastPayYear', 'lastPayMonth']);
    expect([l.endYear, l.payoff]).toStrictEqual([Infinity, 0]);
  }
  expect(dollars(s[0].payments.slice(0, 6))).toStrictEqual([4640, 4640, 4640, 4640, 4640, 0]);
  expect(dollars(s[1].payments.slice(0, 9))).toStrictEqual([0, 0, 0, 4640, 4640, 4640, 4640, 4640, 0]);
});

it('loanStartYearOf: a bought asset gives its buy year, an owned one 0, no asset the row\'s own start age', async () => {
  const { m, w } = await setup([{ ...CAR, startAge: 58 }, { ...CAR, startAge: 58 }, { ...CAR, startAge: 58 }], [
    { ...ASSET, loan: 0 },
    { ...ASSET, owned: true, loan: 1 },
  ]);
  const st = (await w.load('shared/core/store.js')).state;
  expect([0, 1, 2].map((i) => m.loanStartYearOf(st, i))).toStrictEqual([3, 0, 8]);
});

it('a named loan starts with its asset\'s buy age and ignores its own start age', async () => {
  const named = await setup([{ ...CAR, startAge: 58 }], [ASSET]);
  const plain = await setup([{ ...CAR, startAge: 53 }]);
  const [l] = named.s;
  expect(l.startYear).toBe(3);
  expect(l.borrowed).toBe(20000);
  expect(dollars(l.payments.slice(0, 9))).toStrictEqual([0, 0, 0, 4640, 4640, 4640, 4640, 4640, 0]);
  // A kept asset never ends the loan: the schedule is the unnamed row's at the same start age.
  expect(l).toStrictEqual(plain.s[0]);
  expect([l.endYear, l.payoff]).toStrictEqual([Infinity, 0]);
});

it('a past buy age buys this year: the loan borrows its principal in year 0, its balance unread', async () => {
  const { m, ctx, s } = await setup([{ ...CAR }], [{ ...ASSET, buyAge: 45 }]);
  const [l] = s;
  expect([l.startYear, l.borrowed]).toStrictEqual([0, 20000]);
  expect(dollars(l.payments.slice(0, 6))).toStrictEqual([4640, 4640, 4640, 4640, 4640, 0]);
  expect(l.balances[0] > 15000 && l.balances[0] < 20000).toBe(true);
  expect(l.balances[4] < 0.01).toBe(true);
  const at = (year, deathYear = Infinity) => m.loanPaymentForYear(ctx, { year, deathYear, isSurvivorPeriod: year >= deathYear, loans: s });
  expect([0, 1].map((y) => at(y).loanCash)).toStrictEqual([20000, 0]);
  expect(Math.round(at(0).loanPayment)).toBe(4640);
  // A death in year 0: the loan never starts (the year-0 death branch must not read the row's balance, 99999).
  for (let y = 0; y < 7; y++) expect([at(y, 0).loanPayment, at(y, 0).loanCash]).toStrictEqual([0, 0]);
});

it('an owned asset\'s loan runs from its balance now, as a row with no start age', async () => {
  const named = await setup([{ ...CAR, balance: 15000, startAge: 58 }], [{ ...ASSET, owned: true }]);
  const plain = await setup([{ ...CAR, balance: 15000 }]);
  expect(named.s[0]).toStrictEqual(plain.s[0]);
  expect([named.s[0].startYear, named.s[0].borrowed]).toStrictEqual([0, 0]);
});

it('a sold asset ends its loan in the sale year: endYear, payoff the balance going in, zeroed tails', async () => {
  // Bought at 53 (year 3), sold at 56 (year 6): 3 of the 5 years paid.
  const sold = await setup([{ ...CAR }], [{ ...ASSET, sell: 56 }]);
  const kept = await setup([{ ...CAR }], [ASSET]);
  const [l] = sold.s,
    [k] = kept.s;
  expect(l.endYear).toBe(6);
  expect(l.payoff).toBe(k.balances[5]);
  // 24 payments of $386.656 left at 0.5% a month: 386.656 × (1 − 1.005^−24) / 0.005 = $8,724.
  expect(Math.round(l.payoff)).toBe(8724);
  expect(l.payments.slice(0, 6)).toStrictEqual(k.payments.slice(0, 6));
  expect(l.balances.slice(0, 6)).toStrictEqual(k.balances.slice(0, 6));
  expect(l.payments.slice(6).every((p) => p === 0)).toBe(true);
  expect(l.balances.slice(6).every((b) => b === 0)).toBe(true);
  expect(l.payments.length).toBe(k.payments.length);
  expect(l.balances.length).toBe(k.balances.length);
  expect([l.startYear, l.borrowed]).toStrictEqual([k.startYear, k.borrowed]);
});

it('an unnamed row beside a named one keeps its old schedule', async () => {
  const OTHER = { ...CAR, balance: 12000, startAge: 55 };
  const withAsset = await setup([{ ...CAR }, OTHER], [{ ...ASSET, sell: 56 }]);
  const without = await setup([OTHER]);
  expect(withAsset.s[1]).toStrictEqual(without.s[0]);
  expect([withAsset.s[1].endYear, withAsset.s[1].payoff]).toStrictEqual([Infinity, 0]);
});

it('loanYearPayment: 0 from endYear on; a death before, in and after the sale year pays the balance once at most', async () => {
  const { m, ctx, s } = await setup([{ ...CAR }], [{ ...ASSET, sell: 56 }]);
  const [l] = s;
  const pay = (year, deathYear) => m.loanYearPayment(ctx, l, 0, year, deathYear, year >= deathYear);
  const paid = (d) => [...Array(12).keys()].map((y) => pay(y, d));
  for (let y = 6; y < 20; y++) expect(pay(y, Infinity)).toBe(0);
  expect(paid(Infinity)).toStrictEqual([0, 0, 0, l.payments[3], l.payments[4], l.payments[5], 0, 0, 0, 0, 0, 0]);
  // Death in year 5 (before the sale): the balance going into year 5 is paid then, nothing in the sale year or after.
  expect(paid(5)).toStrictEqual([0, 0, 0, l.payments[3], l.payments[4], l.balances[4], 0, 0, 0, 0, 0, 0]);
  // Death in year 6 (the sale year): the loan pays 0 that year (the sale pays the payoff: other-assets-run.test.js).
  expect(paid(6)).toStrictEqual([0, 0, 0, l.payments[3], l.payments[4], l.payments[5], 0, 0, 0, 0, 0, 0]);
  // Death in year 7 (after the sale): nothing is left to pay.
  expect(paid(7)).toStrictEqual(paid(Infinity));
  // loanPaymentForYear keeps its shape (Months PR 1 added loanPaymentFull, the whole-year payment: loanPayment with no stub).
  expect(Object.keys(m.loanPaymentForYear(ctx, { year: 6, deathYear: Infinity, isSurvivorPeriod: false, loans: s }))).toStrictEqual(['loanPayment', 'loanCash', 'loanPaymentFull']);
});

it('withoutInertListKeys drops the start age of a loan an asset names, and keeps an unnamed row\'s', async () => {
  const w = await world();
  const { withoutInertListKeys } = await w.load('shared/core/inputs/lists.js');
  const OLD = { name: 'Car', principal: 20000, balance: 15000, rate: 6, term: 5, extra: 100 };
  const st = await w.setState({ ageA: 50, loans: [{ ...OLD, startAge: 58 }, { ...OLD, startAge: 58 }], otherAssets: [{ ...ASSET, loan: 0 }] });
  const h = withoutInertListKeys(st).loans.map((r) => JSON.stringify(r));
  expect(h[0]).toBe('{"principal":20000,"balance":15000,"rate":6,"term":5,"extra":100}');
  expect(h[1]).toBe('{"principal":20000,"balance":15000,"rate":6,"term":5,"extra":100,"startAge":58}');
});

it('the year loop: a past buy age\'s loan brings its cash in year 0 and the rows follow the schedule to the sale year', async () => {
  const w = await world();
  const PLAN = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
  await w.setState({ ...PLAN, singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, inflation: 2, spending: 30000, loans: [{ ...CAR }], otherAssets: [{ ...ASSET, buyAge: 55, sell: 63 }] });
  const rows = (await engine(w)).simulateRaw().rows;
  const m = await w.load(LOANS);
  const [l] = m.loanSchedules(await w.ctx());
  expect([l.startYear, l.borrowed, l.endYear]).toStrictEqual([0, 20000, 3]);
  expect(rows.map((r) => r.loanCash).slice(0, 4)).toStrictEqual([20000, 0, 0, 0]);
  for (let y = 0; y < 10; y++) {
    expect(rows[y].loanPayment).toBe(l.payments[y] || 0);
    expect(rows[y].loanBalance).toBe(l.balances[y] || 0);
  }
  expect([rows[3].loanPayment, rows[3].loanBalance]).toStrictEqual([0, 0]);
  // The sale year pays the payoff from the sale (row loanPayoff, only in that year).
  expect(l.payoff > 0).toBe(true);
  expect(rows.map((r) => r.loanPayoff).slice(0, 5)).toStrictEqual([undefined, undefined, undefined, l.payoff, undefined]);
  expect(rows.every((r) => r.loanRatios === null)).toBe(true);
});
