// Canada PR 2: RRSP and TFSA balances per partner, contribution room, self-employment income and the alternative minimum tax.
//
// Expected amounts are worked out by hand from the published figures (2026 CPP and bracket amounts, form T691, Schedule 8) and written
// as literals; the engine checks compare two runs or a balance identity.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const near = (got, want, label, tol = 0.01) => c.expect(Math.abs(got - want) <= tol, `${label}: ${got} vs ${want}`).toBe(true);

const FLAT = {
  returnRate: 0, bondReturn: 0, inflation: 0, incomeGrowth: 0, medicalInflation: 0, homeGrowth: 0, rentGrowth: 0, hysaRate: 0, dividendYield: 0,
  bondYears: 0, cashReserve: 0, province: 'on', tenure: 'rent', rent: 0, healthPremiumA: 0, healthPremiumB: 0, healthcare: 0, ltcEnabled: false,
  incomeA: 0, incomeB: 0, matchA: 0, matchB: 0, rrspPctA: 0, rrspPctB: 0, tfsaPctA: 0, tfsaPctB: 0, fhsa: 0, meltdownEnabled: false,
  cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 0, oasMonthlyB: 0, pensionYearlyA: 0, pensionYearlyB: 0, taxable: 0, cash: 3000000, basisRatio: 100,
  rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0,
};
const COUPLE = { ...FLAT, singlePerson: false, ageA: 60, ageB: 60, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90 };
async function rowsOf(patch) {
  const w = await world();
  await w.setState(patch);
  return (await engine(w)).simulateRaw().rows;
}

it('an old save: the pooled balances become two halves, or all of a single person\'s', async () => {
  const w = await world();
  const { normalizeState } = await w.load('canada/core/inputs/normalize-state.js');
  const pick = (s) => [s.rrspA, s.rrspB, s.tfsaA, s.tfsaB, 'traditional' in s, 'roth' in s];
  c.expect(pick(normalizeState({ traditional: 300000, roth: 90000 }, { save: true }))).toStrictEqual([150000, 150000, 45000, 45000, false, false]);
  c.expect(pick(normalizeState({ singlePerson: true, traditional: 300000, roth: 90000 }, { save: true }))).toStrictEqual([300000, 0, 90000, 0, false, false]);
  c.expect(pick(normalizeState({ traditional: 'junk', roth: -5 }, { save: true }))).toStrictEqual([100000, 100000, 0, 0, false, false]);
  // Odd stored values are repaired as before the split: null is 0, typed text is read, a huge amount is held to the limit and reported.
  c.expect(pick(normalizeState({ traditional: null, roth: '$45,000' }, { save: true }))).toStrictEqual([0, 0, 22500, 22500, false, false]);
  c.expect(pick(normalizeState({ singlePerson: 1, traditional: '300,000', roth: 0 }, { save: true }))).toStrictEqual([300000, 0, 0, 0, false, false]);
  const problems = [];
  c.expect(normalizeState({ traditional: 5e12 }, { save: true, problems }).rrspB).toBe(500000000);
  // Told for each partner, at the half each one holds.
  c.expect(problems.map((p) => [p.key, p.now])).toStrictEqual([['rrspA', 500000000], ['rrspB', 500000000]]);
  c.expect(pick(normalizeState({ rrspA: 1, rrspB: 2, tfsaA: 3, tfsaB: 4 }, { save: true }))).toStrictEqual([1, 2, 3, 4, false, false]);
});

it('RRSP room: 18% of earned income to the limit, less the employer\'s part, plus what is unused', async () => {
  const w = await world();
  const { rrspForPartner, tfsaForPartner } = await w.load('canada/core/accounts/partner-accounts.js');
  const base = { wage: 100000, match: 0, moreEarned: 0, rate: 1, catchUp: 0, carried: 0, entered: 0, limit: 33810, age: 50, share: 1 };
  const r = (o) => ({ ...rrspForPartner({ ...base, ...o }) });
  c.expect(r({})).toStrictEqual({ contrib: 18000, left: 0 });
  c.expect(r({ wage: 300000 })).toStrictEqual({ contrib: 33810, left: 0 });
  c.expect(r({ rate: 0.5 })).toStrictEqual({ contrib: 9000, left: 9000 });
  c.expect(r({ match: 5000 })).toStrictEqual({ contrib: 13000, left: 0 });
  c.expect(r({ match: 40000 })).toStrictEqual({ contrib: 0, left: 0 });
  c.expect(r({ rate: 0.5, catchUp: 4000, carried: 10000 })).toStrictEqual({ contrib: 13000, left: 15000 });
  // The catch-up stops at the room: 18,000 new + 1,000 carried.
  c.expect(r({ catchUp: 4000, carried: 1000 })).toStrictEqual({ contrib: 19000, left: 0 });
  // The entered room is the whole of it, this year's included; the employer's 5,000 comes off.
  c.expect(r({ entered: 60000, match: 5000, catchUp: 20000 })).toStrictEqual({ contrib: 33000, left: 22000 });
  // Self-employment income of 20,000 opens 3,600 more; the slider is a share of this pay's own room.
  c.expect(r({ moreEarned: 20000 })).toStrictEqual({ contrib: 18000, left: 3600 });
  c.expect(r({ age: 71 }).contrib).toBe(18000);
  c.expect(r({ age: 72 })).toStrictEqual({ contrib: 0, left: 18000 });
  const t = (o) => ({ ...tfsaForPartner({ wage: 100000, rate: 0.05, catchUp: 0, carried: 0, entered: 0, limit: 7000, share: 1, ...o }) });
  c.expect(t({})).toStrictEqual({ contrib: 5000, left: 2000 });
  c.expect(t({ rate: 0.2, catchUp: 3000 })).toStrictEqual({ contrib: 7000, left: 0 });
  c.expect(t({ rate: 0.2, catchUp: 3000, carried: 2000 })).toStrictEqual({ contrib: 9000, left: 0 });
  c.expect(t({ rate: 0.2, catchUp: 3000, entered: 50000 })).toStrictEqual({ contrib: 10000, left: 40000 });
  c.expect(t({ wage: 0, carried: 2000 })).toStrictEqual({ contrib: 0, left: 9000 });
});

it('a RRIF minimum follows its owner\'s balance and age', async () => {
  // 71: 5.28%. Partner A's 100,000 pays 5,280; Partner B, 60, pays nothing on 400,000.
  const older = await rowsOf({ ...COUPLE, ageA: 71, retireAgeA: 71, lifeExpectancyA: 91, rrspA: 100000, rrspB: 400000 });
  near(older[0].rmd, 5280, 'A at 71');
  // 72: 5.40% of the 94,720 left in A's own RRSP, not of the 494,720 in the pool.
  near(older[1].rmd, 5114.88, 'A at 72');
  const other = await rowsOf({ ...COUPLE, ageA: 71, retireAgeA: 71, lifeExpectancyA: 91, rrspA: 400000, rrspB: 100000 });
  near(other[0].rmd, 21120, 'the larger account at 71');
});

it('swapping the partners changes nothing', async () => {
  const swap = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [/A$/.test(k) && k.slice(0, -1) + 'B' in p ? k.slice(0, -1) + 'B' : /B$/.test(k) && k.slice(0, -1) + 'A' in p ? k.slice(0, -1) + 'A' : k, v]));
  const base = {
    ...COUPLE, ageA: 58, ageB: 58, retireAgeA: 62, retireAgeB: 60, incomeA: 150000, incomeB: 60000, rrspPctA: 80, rrspPctB: 20, tfsaPctA: 5, tfsaPctB: 1,
    matchA: 4, matchB: 0, rrspRoomA: 60000, rrspRoomB: 0, rrspCatchUpA: 8000, rrspCatchUpB: 0, tfsaRoomA: 30000, tfsaRoomB: 0, tfsaCatchUpA: 4000, tfsaCatchUpB: 0,
    returnRate: 5, inflation: 2, spending: 90000, cash: 20000, taxable: 200000, rrspA: 700000, rrspB: 150000, tfsaA: 20000, tfsaB: 60000,
    cppMonthlyA: 1200, cppMonthlyB: 600, oasMonthlyA: 740, oasMonthlyB: 740, meltdownEnabled: true, meltdownStartAge: 62, meltdownEndAge: 70, meltdownBracket: 20.5,
  };
  const a = await rowsOf(base), b = await rowsOf(swap(base));
  c.expect(a.some((r) => r.meltdown > 0)).toBe(true);
  c.expect(a.length).toBe(b.length);
  c.expect(a.filter((r, i) => ['total', 'tax', 'traditional', 'roth', 'rmd', 'meltdown', 'taxable'].some((k) => Math.abs(r[k] - b[i][k]) > 0.01)).length).toBe(0);
});

it('each partner melts down their own RRSP, into the TFSA only while there is room', async () => {
  const plan = { ...COUPLE, spending: 0, meltdownEnabled: true, meltdownStartAge: 60, meltdownEndAge: 60, meltdownBracket: 14 };
  // The first federal bracket ends at 58,523: both partners fill it.
  const both = (await rowsOf({ ...plan, rrspA: 500000, rrspB: 500000 }))[0];
  near(both.meltdown, 117046, 'two brackets');
  // Not entered: each TFSA has this year's 7,000.
  near(both.roth, 14000, 'TFSA room');
  near(both.meltdownToTaxable + both.meltdownSpent, 103046, 'the rest: the year\'s tax, then the non-registered account');
  near(both.traditional, 882954, 'RRSP left');
  // Partner B with 10,000 can move only that.
  near((await rowsOf({ ...plan, rrspA: 500000, rrspB: 10000 }))[0].meltdown, 68523, 'a small second RRSP');
  // Entered room.
  const roomy = (await rowsOf({ ...plan, rrspA: 500000, rrspB: 500000, tfsaRoomA: 100000, tfsaRoomB: 20000 }))[0];
  near(roomy.roth, 78523, 'entered room');
  // A bad year: the RRSP falls 40% before the money leaves, so no more than what is left is withdrawn.
  const crash = (await rowsOf({ ...plan, rrspA: 50000, rrspB: 0, returnRate: -20 }))[0];
  near(crash.meltdown, 40000, 'after a 20% loss');
  near(crash.traditional, 0, 'nothing below zero');
  near(crash.roth + crash.meltdownToTaxable + crash.meltdownSpent, 40000, 'and nothing made');
});

it('self-employment pays both halves of the CPP on what the wages leave (Schedule 8)', async () => {
  const w = await world();
  const { payrollItems } = await w.load('canada/core/tax/tax.js');
  await w.setState({ province: 'on', inflation: 0 });
  const ctx = await w.ctx();
  const items = (wages, self, age = 40) => ({ ...payrollItems(ctx, wages, 0, age, self) });
  const extra = (wages, self, age) => {
    const a = items(wages, self, age), b = items(wages, 0, age);
    return [a.cash - b.cash, a.deduction - b.deduction, a.fedCredit - b.fedCredit, a.provCredit - b.provCredit];
  };
  const check = (got, want, label) => want.forEach((v, i) => near(got[i], v, label + ' ' + i));
  // 50,000 - 3,500 = 46,500 at 11.9% = 5,533.50: 9.9% base (half a credit, half a deduction) and 2% enhanced (a deduction).
  check(extra(0, 50000), [5533.5, 3231.75, 2301.75, 2301.75], '50,000');
  // The 2026 maximums: 71,100 at 11.9% = 8,460.90, and 10,400 at 8% = 832.
  check(extra(0, 200000), [9292.9, 5773.45, 3519.45, 3519.45], '200,000');
  // Wages of 50,000 use the exemption and 46,500 of the band: 24,600 and the whole second band are left for 40,000 of profit.
  check(extra(50000, 40000), [3759.4, 2541.7, 1217.7, 1217.7], '50,000 pay and 40,000');
  // Wages of 80,000 use the first band and 5,400 of the second.
  check(extra(80000, 20000), [400, 400, 0, 0], '80,000 pay and 20,000');
  check(extra(0, 3500), [0, 0, 0, 0], 'the exemption');
  check(extra(0, 50000, 70), [0, 0, 0, 0], 'from 70');
});

it('self-employment income in a plan: taxed, no EI, stops when its owner dies', async () => {
  const self = [{ amount: 50000, startAge: 60, endAge: 64, owner: 'A', kind: 'self', followGrowth: false, growth: 0 }];
  const plan = { ...COUPLE, singlePerson: true, spending: 20000 };
  const [r] = await rowsOf({ ...plan, incomeSources: self });
  const [o] = await rowsOf({ ...plan, incomeSources: [{ ...self[0], kind: 'other' }] });
  near(r.grossIncome, 46768.25, '50,000 less the 3,231.75 CPP deduction');
  c.expect(r.tax > o.tax).toBe(true);
  const dead = await rowsOf({ ...COUPLE, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 62, incomeSources: self });
  c.expect(dead.map((x) => (x.grossIncome > 40000 ? x.age : 0)).filter(Boolean)).toStrictEqual([60, 61]); // the owner is dead from the start of the year they reach 62
});

it('the minimum tax on a large gain (form T691), its provincial share and the carryover', async () => {
  const w = await world();
  const { personTaxCA } = await w.load('canada/core/tax/tax.js');
  const { AMT_OUT, amtCarryAt, amtSettle } = await w.load('canada/core/tax/amt.js');
  await w.setState({ province: 'on', inflation: 0 });
  const ctx = await w.ctx();
  const tax = (income, gain, carry = 0) => personTaxCA(ctx, income, gain, 0, 0, 40, 0, null, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, carry);
  // A gain of 600,000, half taxed. Regular: 8,193.22 + 11,997.01 + 16,742.70 + 22,342.18 + 13,700.94 = 72,976.05 on 300,000, less 14% of the
  // 14,829 basic amount. Minimum: 20.5% of (600,000 - 181,440) = 85,804.80, less half of that credit.
  const off = tax(0, 600000, -1), on = tax(0, 600000);
  near(AMT_OUT.add, 13866.78, 'the federal addition', 0.02);
  // Ontario's 24.63% of it, 3,415.39, and the surtax on that: Ontario's tax is far over both thresholds already, so 56%, 1,912.62.
  near(on - off, 13866.78 * 1.2463 + 1912.62, 'with Ontario\'s share and surtax', 0.02);
  // No gain, or one under the exemption: nothing.
  c.expect(tax(300000, 0)).toBe(tax(300000, 0, -1));
  c.expect(tax(0, 180000)).toBe(tax(0, 180000, -1));
  // The same gain entered as one-time income: half of it is in the income, the other half comes with it.
  near(personTaxCA(ctx, 300000, 0, 0, 0, 40, 0, null, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, 0, 300000), on, 'a one-time gain');
  // A carryover comes off a later year's regular tax, down to that year's minimum.
  near(tax(100000, 0, -1) - tax(100000, 0, 5000), 5000 * 1.2463 + 93.3049, 'carryover used');
  // (Ontario's tax before the surtax is 6,284.52: its 1,231.50 of carryover takes it under 5,818 and saves the 20% surtax of 93.30 too.)
  c.expect(AMT_OUT.used).toBe(5000);
  tax(100000, 0, 1e6);
  // 100,000: regular 8,193.22 + 41,477 x 20.5% - 14% x 16,452 = 14,392.72; nothing over the exemption, so all of it can go.
  near(AMT_OUT.used, 14392.72, 'never more than the regular tax', 0.02);
  const lots = [];
  amtSettle(lots, 0, 100, 0);
  amtSettle(lots, 3, 50, 0);
  c.expect(amtCarryAt(lots, 7)).toBe(150);
  c.expect(amtCarryAt(lots, 8)).toBe(50); // the first year's lapsed after seven
  amtSettle(lots, 5, 0, 120);
  c.expect(lots).toStrictEqual([[0, 0], [3, 30]]);
});

it('the minimum tax in a plan: the row, and the money back in later years', async () => {
  const plan = {
    ...COUPLE, singlePerson: true, ageA: 50, retireAgeA: 60, incomeA: 120000, spending: 40000,
    oneTimeIncome: [{ amount: 1500000, age: 51, owner: 'A', kind: 'gain', gainPct: 100, flat: true }],
  };
  const rows = await rowsOf(plan);
  c.expect(rows[1].amt > 0).toBe(true);
  c.expect(rows[0].amt).toBe(undefined);
  const back = rows.slice(2).reduce((s, r) => s + (r.amtCredit || 0), 0);
  c.expect(back > 0 && back <= rows[1].amt + 0.01).toBe(true);
  c.expect(rows.slice(9).every((r) => r.amtCredit === undefined)).toBe(true);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(81);
});
