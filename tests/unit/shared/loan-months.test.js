// Months PR 3: a later loan's start month and the rent-then-buy purchase month in the schedules (loanSchedule,
// mortgageSchedule, buildDeferredMortgage through futureHomePurchase), the last payment each schedule records, and the payoff
// read from it (loanPayoffOf, loanPayoffFor, projectionLastYear, mortgageResultAges). 0% rates and no inflation: every
// figure is hand-computed and exact.
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const isUS = inject('country') === 'us';
const LOANS = 'shared/core/income/spending-and-loans.js';
const BASE = { inflation: 0, ageA: 50, ageB: 50, lifeExpectancyA: 95, lifeExpectancyB: 95 };
const LATER = { name: '', principal: 12000, rate: 0, term: 1, extra: 0, startAge: 52, startMonth: 7 };
// A 0% purchase: 150000 at 20% down borrows 120000 over 10 years, 1000 a month.
const BUY = {
  tenure: 'rentThenBuy', buyAge: 52, buyMonth: 7, homeValue: 150000, buyPriceBasis: 'budget', buyDownPct: 20,
  buyClosingPct: 0, buyTerm: 10, mortgageRate: 0, buyExtraPrincipal: 0, buyCash: false,
};
const OWN = { tenure: 'own', mortgage: 24000, mortgagePrincipal: 24000, mortgageRate: 0, mortgageYears: 2, extraPrincipal: 0 };

async function setup(patch) {
  const w = await world();
  await w.setState({ ...BASE, otherAssets: [], ...patch });
  const m = await w.load(LOANS);
  const ctx = await w.ctx();
  return { w, m, ctx };
}
const schedule = async (patch, i = 0) => {
  const { m, ctx } = await setup(patch);
  return m.loanSchedule(ctx, i, m.loanHorizon(ctx));
};
const lastPay = (s) => [s.lastPayYear, s.lastPayMonth];

it('later loan from July: half the payments in the start year, the rest the next, the last in June', async () => {
  const { m, ctx } = await setup({ loans: [LATER] });
  const s = m.loanSchedule(ctx, 0, m.loanHorizon(ctx));
  c.expect(s.payments.slice(0, 5)).toStrictEqual([0, 0, 6000, 6000, 0]);
  c.expect(s.balances.slice(0, 5)).toStrictEqual([0, 0, 6000, 0, 0]);
  c.expect(s.borrowed).toBe(12000);
  c.expect(lastPay(s)).toStrictEqual([3, 6]);
  c.expect(m.loanPayoffOf(s, m.projectionLastYear(ctx.inputs))).toStrictEqual({ sale: false, year: 3, month: 6 });
  c.expect(m.loanPayoffFor(ctx, 0)).toStrictEqual({ sale: false, year: 3, month: 6 });
});

it('extra moves the payoff', async () => {
  const s = await schedule({ loans: [{ ...LATER, extra: 1000 }] });
  c.expect(s.payments.slice(0, 4)).toStrictEqual([0, 0, 12000, 0]);
  c.expect(lastPay(s)).toStrictEqual([2, 12]);
});

it('month ignored where not read: a row running now', async () => {
  const row = { ...LATER, balance: 12000, startAge: 50 };
  const { startMonth, ...plain } = row;
  c.expect(await schedule({ loans: [row] })).toStrictEqual(await schedule({ loans: [plain] }));
});

it('month ignored where not read (US): a row an asset bought at 52 names', async () => {
  if (!isUS) return;
  const asset = { type: 'vehicle', owned: false, buyAge: 52, price: 15000, sell: 'keep', loan: 0 };
  const { startMonth, ...plain } = LATER;
  const a = await schedule({ loans: [LATER], otherAssets: [asset] });
  c.expect(a).toStrictEqual(await schedule({ loans: [plain], otherAssets: [asset] }));
  c.expect(a.payments.slice(0, 4)).toStrictEqual([0, 0, 12000, 0]);
});

it('runs now from the plan start month', async () => {
  const row = { name: '', principal: 24000, balance: 24000, rate: 0, term: 2, extra: 0 };
  const s = await schedule({ loans: [row], planStartMonth: 11 });
  c.expect(s.payments.slice(0, 4)).toStrictEqual([2000, 12000, 10000, 0]);
  c.expect(lastPay(s)).toStrictEqual([2, 10]);
  c.expect(lastPay(await schedule({ loans: [row] }))).toStrictEqual([1, 12]);
});

it('still owed: a last payment after the projection', async () => {
  const { m, ctx } = await setup({ loans: [{ ...LATER, startAge: 80, startMonth: undefined, term: 50, principal: 60000 }] });
  c.expect(m.loanPayoffFor(ctx, 0)).toStrictEqual({ sale: false, year: null, month: null });
});

it('still owed: a loan that borrows but starts after the loan horizon makes no payment', async () => {
  // Ages 40 to 95: the horizon is year 70 (never fewer) and the projection's last year 55; a start at 120 is year 80.
  const { m, ctx } = await setup({ ageA: 40, ageB: 40, loans: [{ ...LATER, startAge: 120, startMonth: undefined, term: 10, principal: 60000 }] });
  const s = m.loanSchedule(ctx, 0, m.loanHorizon(ctx));
  c.expect([m.loanHorizon(ctx), s.startYear, s.borrowed, s.lastPayYear]).toStrictEqual([70, 80, 60000, null]);
  c.expect(m.loanPayoffFor(ctx, 0)).toStrictEqual({ sale: false, year: null, month: null });
});

it('sold first (US): the sale pays the loan off', async () => {
  if (!isUS) return;
  const asset = { type: 'vehicle', owned: false, buyAge: 51, price: 40000, sell: 53, loan: 0 };
  const { m, ctx } = await setup({ loans: [{ name: '', principal: 36000, rate: 0, term: 3, extra: 0 }], otherAssets: [asset] });
  const s = m.loanSchedule(ctx, 0, m.loanHorizon(ctx));
  c.expect(lastPay(s)).toStrictEqual([null, null]);
  c.expect(s.payoff).toBe(12000);
  c.expect(m.loanPayoffFor(ctx, 0)).toStrictEqual({ sale: true, year: 3 });
});

it('mortgage: the last payment, with extra principal and from the plan start month', async () => {
  const run = async (patch) => {
    const { m, ctx } = await setup({ ...OWN, ...patch });
    const s = m.mortgageSchedule(ctx);
    return { s, r: m.mortgageResultAges(ctx, null, s) };
  };
  const a = await run({});
  c.expect(lastPay(a.s)).toStrictEqual([1, 12]);
  c.expect([a.r.payoffYearIdx, a.r.payoffCalMonth, a.r.buyCalMonth, a.r.buyYearIdx]).toStrictEqual([1, 12, null, null]);
  const b = await run({ extraPrincipal: 1000 });
  c.expect(lastPay(b.s)).toStrictEqual([0, 12]);
  c.expect([b.r.payoffYearIdx, b.r.payoffCalMonth]).toStrictEqual([0, 12]);
  const d = await run({ planStartMonth: 11 });
  c.expect(lastPay(d.s)).toStrictEqual([2, 10]);
  c.expect([d.r.payoffYearIdx, d.r.payoffCalMonth]).toStrictEqual([2, 10]);
  // No balance: no payment.
  const e = await run({ mortgage: 0 });
  c.expect(lastPay(e.s)).toStrictEqual([null, null]);
  c.expect(e.r.payoffYearIdx).toBe(null);
});

it('purchase from July: the purchase mortgage pays from July of the buy year', async () => {
  const { m, ctx } = await setup(BUY);
  const fb = m.futureHomePurchase(ctx, 0);
  c.expect([fb.buyMonth, fb.buyMonthRaw]).toStrictEqual([7, 7]);
  const p = fb.buySchedule.payments;
  c.expect([p[1], p[2], p[3], p[11], p[12], p[13]]).toStrictEqual([0, 6000, 12000, 12000, 6000, 0]);
  c.expect(lastPay(fb.buySchedule)).toStrictEqual([12, 6]);
  const r = m.mortgageResultAges(ctx, fb, m.mortgageSchedule(ctx));
  c.expect([r.payoffYearIdx, r.payoffCalMonth, r.buyCalMonth, r.buyYearIdx]).toStrictEqual([12, 6, 7, 2]);
  const x = await setup({ ...BUY, buyExtraPrincipal: 1000 });
  c.expect(lastPay(x.m.futureHomePurchase(x.ctx, 0).buySchedule)).toStrictEqual([7, 6]);
});

it('buy month clamp: a year-0 purchase month before the plan start pays from the plan start', async () => {
  const a = await setup({ ...BUY, buyAge: 50, buyMonth: 4, planStartMonth: 7 });
  const fa = a.m.futureHomePurchase(a.ctx, 0);
  c.expect([fa.buyMonth, fa.buyMonthRaw, fa.buySchedule.payments[0], fa.buySchedule.fullYear0]).toStrictEqual([7, 4, 6000, 9000]);
  c.expect(fa.buySchedule.fullInterest0).toBe(0);
  c.expect(a.m.mortgageResultAges(a.ctx, fa, a.m.mortgageSchedule(a.ctx)).buyCalMonth).toBe(7);
  const b = await setup({ ...BUY, buyAge: 50, buyMonth: 9, planStartMonth: 4 });
  const fb = b.m.futureHomePurchase(b.ctx, 0);
  c.expect([fb.buyMonth, fb.buyMonthRaw, fb.buySchedule.payments[0], fb.buySchedule.fullYear0]).toStrictEqual([9, 9, 4000, 4000]);
});

it('buy month clamp at 6%: the whole year 0 from the raw month is the schedule of a plan without a start month', async () => {
  // The recompute (off !== fullOff) must give the very doubles the main loop gives from the raw month April: a plan with no
  // plan start month pays from April in its loop (off === fullOff), so its year 0 is the comparison.
  const a = await setup({ ...BUY, buyAge: 50, buyMonth: 4, planStartMonth: 7, mortgageRate: 6 });
  const b = await setup({ ...BUY, buyAge: 50, buyMonth: 4, mortgageRate: 6 });
  const sa = a.m.futureHomePurchase(a.ctx, 0).buySchedule,
    sb = b.m.futureHomePurchase(b.ctx, 0).buySchedule;
  c.expect([sb.fullYear0, sb.fullInterest0]).toStrictEqual([sb.payments[0], sb.interest[0]]);
  c.expect([sa.fullYear0, sa.fullInterest0]).toStrictEqual([sb.payments[0], sb.interest[0]]);
  // The stub's own year pays July to December only: 6 payments, less interest than April's 9.
  c.expect(sb.interest[0] > sa.interest[0] && sa.interest[0] > 0).toBe(true);
});

it('buyCalMonth without a buy month: the plan start month for a year-0 purchase in a stub, else January; cash keeps it', async () => {
  const run = async (patch) => {
    const { m, ctx } = await setup({ ...BUY, buyMonth: undefined, ...patch });
    const fb = m.futureHomePurchase(ctx, 0);
    return { fb, r: m.mortgageResultAges(ctx, fb, m.mortgageSchedule(ctx)) };
  };
  const a = await run({ buyAge: 50, planStartMonth: 7 });
  c.expect([a.fb.buyMonth, a.fb.buyMonthRaw, a.r.buyCalMonth]).toStrictEqual([0, 0, 7]);
  c.expect((await run({ planStartMonth: 7 })).r.buyCalMonth).toBe(1);
  const cash = await run({ buyCash: true, buyMonth: 7 });
  c.expect([cash.r.buyCalMonth, cash.r.payoffYearIdx, cash.r.payoffCalMonth]).toStrictEqual([7, null, null]);
});

it('projection end: a last payment past the projection\'s last year is still owed', async () => {
  const { m, ctx } = await setup({ singlePerson: true, loans: [{ ...LATER, startAge: 90, startMonth: undefined, term: 10, principal: 60000 }] });
  c.expect(m.projectionLastYear(ctx.inputs)).toBe(45);
  const s = m.loanSchedule(ctx, 0, m.loanHorizon(ctx));
  c.expect(lastPay(s)).toStrictEqual([49, 12]);
  c.expect(m.loanPayoffFor(ctx, 0)).toStrictEqual({ sale: false, year: null, month: null });
  const two = await setup({ singlePerson: false, ageB: 40, lifeExpectancyB: 95 });
  c.expect(two.m.projectionLastYear(two.ctx.inputs)).toBe(55);
});

it('revolving shape: a revolving and a fixed schedule have the same keys in the same order', async () => {
  const card = { name: '', type: 'revolving', balance: 3000, rate: 0, payment: 1000, minPct: 2, minFloor: 25 };
  const { m, ctx } = await setup({ loans: [card, LATER] });
  const [r, f] = [m.loanSchedule(ctx, 0, 70), m.loanSchedule(ctx, 1, 70)];
  c.expect(Object.keys(r)).toStrictEqual(Object.keys(f));
  c.expect(lastPay(r)).toStrictEqual([0, 3]);
  const s = await setup({ loans: [card], planStartMonth: 11 });
  c.expect(lastPay(s.m.loanSchedule(s.ctx, 0, 70))).toStrictEqual([1, 1]);
});

it('no month: buyMonth 1, 13 or absent and a loan startMonth 1 or absent give the same schedules', async () => {
  const { startMonth, ...plain } = LATER;
  const base = await schedule({ loans: [plain] });
  c.expect(await schedule({ loans: [{ ...plain, startMonth: 1 }] })).toStrictEqual(base);
  const { buyMonth, ...buy } = BUY;
  const fbOf = async (patch) => {
    const { m, ctx } = await setup({ ...buy, ...patch });
    return m.futureHomePurchase(ctx, 0);
  };
  const ref = await fbOf({});
  c.expect([ref.buyMonth, ref.buyMonthRaw]).toStrictEqual([0, 0]);
  for (const bm of [1, 13]) c.expect(await fbOf({ buyMonth: bm })).toStrictEqual(ref);
  c.expect(lastPay(ref.buySchedule)).toStrictEqual([11, 12]);
});

it('monthYear: the short month and the calendar year', async () => {
  const w = await world();
  const { monthYear } = await w.load('shared/core/format/stub-label.js');
  c.expect(monthYear(2049, 10)).toBe('Oct 2049');
  c.expect(monthYear(2026, 1)).toBe('Jan 2026');
  c.expect(monthYear(2031, 12)).toBe('Dec 2031');
});

// The loan row's payoff line (dyn-fields.js loanPayoffNote): Partner A's age and the calendar year CURRENT_YEAR + year index.
const noteOf = async (patch, row = (s) => s.loans[0]) => {
  const { w } = await setup(patch);
  const { loanPayoffNote } = await w.load('shared/core/inputs/dyn-fields.js');
  const { state } = await w.load('shared/core/store.js');
  return loanPayoffNote(row(state));
};

it('payoff note: the last payment month, still owed, nothing to pay, a row not in the list', async () => {
  const w = await world();
  const { CURRENT_YEAR: Y } = await w.load('shared/core/inputs/current-year.js');
  c.expect(await noteOf({ loans: [LATER] })).toStrictEqual({ text: `Paid off Jun ${Y + 3} (age 53)`, warn: false });
  c.expect(await noteOf({ loans: [{ ...LATER, extra: 1000 }] })).toStrictEqual({ text: `Paid off Dec ${Y + 2} (age 52)`, warn: false });
  c.expect(await noteOf({ loans: [{ ...LATER, startAge: 80, startMonth: undefined, term: 50, principal: 60000 }] })).toStrictEqual({
    text: 'Still owed at the end of the projection',
    warn: false,
  });
  c.expect(await noteOf({ loans: [{ name: '', principal: 0, balance: 0, rate: 0, term: 0, extra: 0 }] })).toStrictEqual({ text: '', warn: false });
  c.expect(await noteOf({ loans: [LATER] }, () => ({ ...LATER }))).toStrictEqual({ text: '', warn: false });
});

it('payoff note (US): sold first, paid off at the sale', async () => {
  if (!isUS) return;
  const w = await world();
  const { CURRENT_YEAR: Y } = await w.load('shared/core/inputs/current-year.js');
  const asset = { type: 'vehicle', owned: false, buyAge: 51, price: 40000, sell: 53, loan: 0 };
  c.expect(await noteOf({ loans: [{ name: '', principal: 36000, rate: 0, term: 3, extra: 0 }], otherAssets: [asset] })).toStrictEqual({
    text: `Paid off at the asset's sale in ${Y + 3} (age 53)`,
    warn: false,
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(isUS ? 64 : 58);
});
