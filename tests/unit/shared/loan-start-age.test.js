// PR 6: a fixed-term loan with a start age (loanStartYear, loanSchedule, loanPaymentForYear in
// src/shared/core/income/spending-and-loans.js; the start age's guard in normalizeLists and its hash rule in withoutInertListKeys).
// A future row owes nothing before its start year and borrows its principal (today's dollars, grown by inflation) at its start.
// Expected figures are hand-computed.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const LOANS = 'shared/core/income/spending-and-loans.js';
// $20,000 at 6% for 5 years: $386.66 a month, $4,640 a year to the dollar (loan-schedule.test.js).
const CAR = { name: '', principal: 20000, balance: 99999, rate: 6, term: 5, extra: 0 };
const BASE = { ageA: 50, ageB: 50, inflation: 0 };

async function setup(loans, patch = {}) {
  const w = await world();
  await w.setState({ ...BASE, ...patch, loans });
  const m = await w.load(LOANS);
  const ctx = await w.ctx();
  return { w, m, ctx, s: m.loanSchedules(ctx) };
}

it('a start age at or below today\'s age runs now, exactly as a row without one', async () => {
  const now = { ...CAR, balance: 15000 };
  const a = await setup([now]);
  const b = await setup([{ ...now, startAge: 50 }, { ...now, startAge: 40 }]);
  expect(b.s[0]).toStrictEqual(a.s[0]);
  expect(b.s[1]).toStrictEqual(a.s[0]);
  expect([a.s[0].startYear, a.s[0].borrowed]).toStrictEqual([0, 0]);
});

it('a loan starting 3 years out owes nothing before, then borrows its principal and pays it over its term', async () => {
  const { s } = await setup([{ ...CAR, startAge: 53 }]);
  const [l] = s;
  expect(l.startYear).toBe(3);
  expect(l.borrowed).toBe(20000);
  expect(l.payments.slice(0, 9).map((p) => Math.round(p))).toStrictEqual([0, 0, 0, 4640, 4640, 4640, 4640, 4640, 0]);
  expect(l.balances.slice(0, 3)).toStrictEqual([0, 0, 0]);
  expect(l.balances[3] > 15000 && l.balances[3] < 20000).toBe(true);
  expect(l.balances[7] < 0.01).toBe(true);
});

it('a future loan with principal 0 or term 0 borrows and owes nothing', async () => {
  const { s } = await setup([{ ...CAR, startAge: 53, principal: 0 }, { ...CAR, startAge: 53, term: 0 }]);
  for (const l of s) {
    expect(l.borrowed).toBe(0);
    expect(l.payments.every((p) => p === 0)).toBe(true);
    expect(l.balances.every((b) => b === 0)).toBe(true);
  }
});

it('the principal is in today\'s dollars: grown by inflation to the start year, times the run\'s price ratio', async () => {
  const { m, ctx, s } = await setup([{ ...CAR, startAge: 52 }], { inflation: 2 });
  // 20000 × 1.02² = 20,808.00; at a price level 10% above the plan's, 22,888.80.
  expect(Math.round(s[0].borrowed * 100)).toBe(2080800);
  expect(Math.round(m.loanSchedule(ctx, 0, m.loanHorizon(ctx), 1.1).borrowed * 100)).toBe(2288880);
});

it('a revolving row has no start age', async () => {
  const card = { name: '', type: 'revolving', balance: 1200, rate: 0, minPct: 0, minFloor: 25, payment: 0, principal: 0, term: 0, extra: 0 };
  const a = await setup([card]);
  const b = await setup([{ ...card, startAge: 60 }]);
  expect(b.s[0]).toStrictEqual(a.s[0]);
  expect(b.m.loanStartYear({ ...card, startAge: 60 }, 50)).toBe(0);
});

it('loanPaymentForYear: the borrowed cash arrives in the start year only', async () => {
  const { m, ctx, s } = await setup([{ ...CAR, startAge: 53 }]);
  const at = (year) => m.loanPaymentForYear(ctx, { year, deathYear: Infinity, isSurvivorPeriod: false, loans: s });
  expect([0, 1, 2, 3, 4].map((y) => at(y).loanCash)).toStrictEqual([0, 0, 0, 20000, 0]);
  expect([0, 2, 3, 8].map((y) => Math.round(at(y).loanPayment))).toStrictEqual([0, 0, 4640, 0]);
});

it('loanPaymentForYear: a death before or in the start year means the loan never starts; after it, it is paid off', async () => {
  const { m, ctx, s } = await setup([{ ...CAR, startAge: 53 }]);
  const run = (deathYear, year) => m.loanPaymentForYear(ctx, { year, deathYear, isSurvivorPeriod: year >= deathYear, loans: s });
  // Death in year 0 (the year-0 branch must not read the row's remaining balance), year 2 and year 3 (the start year).
  for (const d of [0, 2, 3])
    for (let y = d; y < d + 7; y++) expect([run(d, y).loanPayment, run(d, y).loanCash]).toStrictEqual([0, 0]);
  // Death in year 5: the balance left after year 4 is paid in year 5, nothing after.
  expect(run(5, 5).loanPayment).toBe(s[0].balances[4]);
  expect(run(5, 5).loanCash).toBe(0);
  expect(run(5, 6).loanPayment).toBe(0);
});

it('normalizeLists: the start age is kept only as a number, rounded and clamped, after the old keys', async () => {
  const w = await world();
  const st = await w.setState({ loans: [{ ...CAR }, { ...CAR, startAge: 'abc' }, { ...CAR, startAge: 64.6 }, { ...CAR, startAge: -3 }, { ...CAR, startAge: 200 }, { ...CAR, startAge: null }] });
  expect(st.loans.map((l) => ('startAge' in l ? l.startAge : 'absent'))).toStrictEqual(['absent', 'absent', 65, 0, 120, 'absent']);
  expect(Object.keys(st.loans[2])).toStrictEqual(['name', 'principal', 'balance', 'rate', 'term', 'extra', 'type', 'minPct', 'minFloor', 'payment', 'startAge']);
});

it('the hashes: an old row, a past start age and a card\'s start age hash as before; a future start age is in the hash', async () => {
  const w = await world();
  const { withoutInertListKeys } = await w.load('shared/core/inputs/lists.js');
  const OLD = { name: 'Car', principal: 20000, balance: 15000, rate: 6, term: 5, extra: 100 };
  const card = { type: 'revolving', balance: 1000, rate: 20, minPct: 2, minFloor: 25, payment: 0 };
  const st = await w.setState({ ageA: 50, loans: [OLD, { ...OLD, startAge: 50 }, { ...OLD, startAge: 30 }, { ...card, startAge: 60 }, { ...OLD, startAge: 55 }] });
  const h = withoutInertListKeys(st).loans.map((r) => JSON.stringify(r));
  const old = '{"principal":20000,"balance":15000,"rate":6,"term":5,"extra":100}';
  expect(h.slice(0, 3)).toStrictEqual([old, old, old]);
  expect(h[3]).toBe('{"principal":0,"balance":1000,"rate":20,"term":0,"extra":0,"type":"revolving","minPct":2,"minFloor":25,"payment":0}');
  expect(h[4]).toBe('{"principal":20000,"balance":15000,"rate":6,"term":5,"extra":100,"startAge":55}');
});
