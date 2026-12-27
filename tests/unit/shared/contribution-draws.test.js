// contributionDraws: the working years whose retirement contributions are paid for by withdrawals (first-time user fixes, W6).
// The rows are hand-made (both countries' row keys), the deaths and the forced payouts (RMDs, LIF minimums) too; the last cases read the
// engines' own rows for a home purchase and, in the US, an inherited IRA's payout. The painted line: test_contribution_types.js.
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const isUS = inject('country') === 'us';
const NEW_COUNT = isUS ? 47 : 45;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// An invented single person, 34 in the first row, retiring at 60, renting.
const ONE = { singlePerson: true, ageA: 34, retireAgeA: 60, ageB: 34, retireAgeB: 60, tenure: 'rent', buyAge: 40, inflation: 0, survivorEnabled: false };
const TWO = { ...ONE, singlePerson: false, ageB: 30, retireAgeB: 60 };
// A year that pays 9,000 in and draws nothing; `more` overrides its keys.
const row = (age, more = {}) => ({
  age, ageB: age - 4, year: age - 34, contributions: 9000, traditionalWithdrawn: 0, rothWithdrawn: 0, rmd: 0, lumpExpense: 0, ...more,
});
const DRAW = { traditionalWithdrawn: 5000 };

async function helper() {
  const w = await world();
  const { contributionDraws } = await w.load('shared/core/analysis/contribution-draws.js');
  return { w, contributionDraws };
}

it('the first and the last such year, and the penalties of those years', async () => {
  const { contributionDraws: f } = await helper();
  const rows = [row(35), row(36, { ...DRAW, earlyPenalty: 1000 }), row(37, { earlyPenalty: 400 }), row(38, { rothWithdrawn: 5000, earlyPenalty: 2000 }), row(39)];
  c.expect(f(rows, ONE)).toStrictEqual({ from: 36, to: 38, penalty: 3000 });
  c.expect(f([row(36, { ...DRAW, earlyPenalty: 700 })], ONE)).toStrictEqual({ from: 36, to: 36, penalty: 700 });
  // no withdrawal, no contribution, no rows
  c.expect(f([row(36), row(37, { earlyPenalty: 400 })], ONE)).toBe(null);
  c.expect(f([row(36, { ...DRAW, contributions: 0 })], ONE)).toBe(null);
  c.expect(f([], ONE)).toBe(null);
  // Canada: no earlyPenalty on the row
  c.expect(f([row(36, DRAW)], ONE)).toStrictEqual({ from: 36, to: 36, penalty: 0 });
});

it('a dollar or less does not count', async () => {
  const { contributionDraws: f } = await helper();
  c.expect(f([row(36, { traditionalWithdrawn: 1 })], ONE)).toBe(null);
  c.expect(f([row(36, { traditionalWithdrawn: 5000, contributions: 1 })], ONE)).toBe(null);
  c.expect(f([row(36, { traditionalWithdrawn: 1.5 })], ONE)).toStrictEqual({ from: 36, to: 36, penalty: 0 });
});

it("the penalty is in today's dollars, at the row's own prices when it carries them", async () => {
  const { contributionDraws: f } = await helper();
  // prices double each year: 4,000 at year 2 is 1,000 today
  c.expect(f([row(36, { ...DRAW, earlyPenalty: 4000 })], { ...ONE, inflation: 100 })).toStrictEqual({ from: 36, to: 36, penalty: 1000 });
  c.expect(f([row(36, { ...DRAW, earlyPenalty: 4000, cumFactor: 2 })], { ...ONE, inflation: 100 })).toStrictEqual({ from: 36, to: 36, penalty: 2000 });
});

it('only while nobody has retired; the year of a retirement part-way does not count', async () => {
  const { contributionDraws: f } = await helper();
  c.expect(f([row(59, DRAW), row(60, DRAW), row(61, DRAW)], ONE)).toStrictEqual({ from: 59, to: 59, penalty: 0 });
  c.expect(f([row(59, DRAW), row(60, DRAW)], { ...ONE, retireAgeA: 60.5 })).toStrictEqual({ from: 59, to: 59, penalty: 0 });
  // a couple: B, four years younger, retires at 40, so A's age 44 is out
  c.expect(f([row(43, DRAW), row(44, DRAW)], { ...TWO, retireAgeB: 40 })).toStrictEqual({ from: 43, to: 43, penalty: 0 });
  c.expect(f([row(43, DRAW), row(44, DRAW)], { ...TWO, retireAgeB: 40.5 })).toStrictEqual({ from: 43, to: 43, penalty: 0 });
  c.expect(f([row(43, DRAW), row(44, DRAW)], { ...TWO, retireAgeA: 44 })).toStrictEqual({ from: 43, to: 43, penalty: 0 });
  // a single person has no Partner B, whatever the kept inputs or the row say
  c.expect(f([row(43, DRAW), row(44, DRAW)], { ...ONE, retireAgeB: 40 })).toStrictEqual({ from: 43, to: 44, penalty: 0 });
  c.expect(f([row(44, { ...DRAW, ageB: null })], { ...ONE, retireAgeB: 40 })).toStrictEqual({ from: 44, to: 44, penalty: 0 });
});

it('a year with a one-off cost does not count: an expense, an asset, a home', async () => {
  const { contributionDraws: f } = await helper();
  c.expect(f([row(40, { ...DRAW, lumpExpense: 60000 })], ONE)).toBe(null);
  c.expect(f([row(40, { ...DRAW, assetBuy: 30000 })], ONE)).toBe(null);
  c.expect(f([row(40, { ...DRAW, assetBuy: 0 })], ONE)).toStrictEqual({ from: 40, to: 40, penalty: 0 });
  const buy = { ...ONE, tenure: 'rentThenBuy' };
  c.expect(f([row(40, DRAW)], buy)).toBe(null);
  c.expect(f([row(39, DRAW), row(40, DRAW), row(41, DRAW)], buy)).toStrictEqual({ from: 39, to: 41, penalty: 0 });
  // a buying age already passed buys in the first year
  c.expect(f([row(34, DRAW)], { ...buy, buyAge: 30 })).toBe(null);
  // the buying age left over on a renter's plan is nothing
  c.expect(f([row(40, DRAW)], ONE)).toStrictEqual({ from: 40, to: 40, penalty: 0 });
  // Canada: RESP contributions sit in lumpExpense every year they are made, and are no one-time cost
  c.expect(f([row(40, { ...DRAW, lumpExpense: 2500, respContrib: 2500 })], ONE)).toStrictEqual({ from: 40, to: 40, penalty: 0 });
  c.expect(f([row(40, { ...DRAW, lumpExpense: 12500, respContrib: 2500 })], ONE)).toBe(null);
});

it('forced payouts, moves between accounts and FHSA savings do not count', async () => {
  const { contributionDraws: f } = await helper();
  const old = { ...ONE, retireAgeA: 80 };
  // an RMD, a 72(t) payment, a RRIF or LIF minimum: all in rmd, and in traditionalWithdrawn
  c.expect(f([row(75, { traditionalWithdrawn: 8000, rmd: 8000 })], old)).toBe(null);
  c.expect(f([row(75, { traditionalWithdrawn: 8000, rmd: 6000 })], old)).toStrictEqual({ from: 75, to: 75, penalty: 0 });
  // an inherited account's payout is in traditionalWithdrawn, not in rmd
  c.expect(f([row(40, { traditionalWithdrawn: 8000, inheritedDraw: 8000 })], ONE)).toBe(null);
  c.expect(f([row(75, { traditionalWithdrawn: 14000, rmd: 6000, inheritedDraw: 8000 })], old)).toBe(null);
  // a LIF: the minimum is in rmd; what it pays beyond it is a draw
  c.expect(f([row(75, { traditionalWithdrawn: 6000, rmd: 6000, lifMinimum: 6000, lifPaid: 6000 })], old)).toBe(null);
  c.expect(f([row(75, { traditionalWithdrawn: 9000, rmd: 6000, lifMinimum: 6000, lifPaid: 9000 })], old)).toStrictEqual({ from: 75, to: 75, penalty: 0 });
  // a Roth conversion and an RRSP meltdown are on keys of their own
  c.expect(f([row(40, { conversionAmount: 20000 })], ONE)).toBe(null);
  c.expect(f([row(40, { meltdown: 20000 })], ONE)).toBe(null);
  // an FHSA is no retirement account
  c.expect(f([row(40, { ...DRAW, contributions: 8000, contribFhsa: 8000 })], ONE)).toBe(null);
  c.expect(f([row(40, { ...DRAW, contributions: 9000, contribFhsa: 8000 })], ONE)).toStrictEqual({ from: 40, to: 40, penalty: 0 });
});

it('after a death only the survivor is judged, and the year of the death does not count', async () => {
  const { contributionDraws: f } = await helper();
  const aDies = { ...TWO, retireAgeA: 45, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 43 };
  const years = [42, 43, 44, 45, 46, 64].map((a) => row(a, DRAW));
  // A's 45 no longer matters; B is 60, retired, at A's 64
  c.expect(f(years, aDies)).toStrictEqual({ from: 42, to: 46, penalty: 0 });
  c.expect(f([row(43, DRAW)], aDies)).toBe(null);
  // B dies at 39 (A's 43): B's retirement at 40 no longer matters
  c.expect(f(years, { ...TWO, retireAgeB: 40, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 39 })).toStrictEqual({ from: 42, to: 46, penalty: 0 });
  // the death switched off, or a single person's kept setting
  c.expect(f(years, { ...aDies, survivorEnabled: false })).toStrictEqual({ from: 42, to: 44, penalty: 0 });
  c.expect(f(years, { ...aDies, singlePerson: true })).toStrictEqual({ from: 42, to: 44, penalty: 0 });
});

// The engines' own rows. An invented saver whose pay covers everything until a home is bought at 40.
it('the engine: the purchase year of a rent-then-buy plan is the year the helper skips', async () => {
  const { w, contributionDraws: f } = await helper();
  const s = await w.setState({ singlePerson: true, ageA: 34, retireAgeA: 60, incomeA: 90000, spending: 26000, tenure: 'rentThenBuy', rent: 1300, buyAge: 40, homeValue: 900000, taxable: 0, cash: 5000,
    ...(isUS ? { stateTax: 'tx', trad401kA: 90000, rothIraA: 0, k401PctA: 20, iraPctA: 0, catchupPctA: 0 } : { province: 'on', rrspA: 90000, tfsaA: 0, rrspPctA: 40, tfsaPctA: 0, fhsaPctA: 0 }) });
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { rows } = simulateWith(await w.ctx());
  const at40 = rows[6];
  c.expect([at40.age, rows[5].homeEquity, at40.homeEquity > 0, at40.contributions > 1, at40.traditionalWithdrawn > 1]).toStrictEqual([40, 0, true, true, true]);
  c.expect(f([at40], s)).toBe(null);
  c.expect(f([at40], { ...s, tenure: 'rent' }).from).toBe(40);
});

if (isUS) it("the engine: an inherited IRA's payout alone, in a working year, is no draw", async () => {
  const { w, contributionDraws: f } = await helper();
  const s = await w.setState({ singlePerson: true, ageA: 40, retireAgeA: 60, stateTax: 'tx', incomeA: 90000, spending: 26000, tenure: 'rent', rent: 1300, k401PctA: 20, iraPctA: 0, catchupPctA: 0,
    oneTimeIncome: [{ name: 'Inherited IRA', amount: 100000, age: 42, owner: 'A', kind: 'inheritedTrad' }] });
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { rows } = simulateWith(await w.ctx());
  const paid = rows.filter((r) => r.age < 60 && r.inheritedDraw > 1);
  c.expect([paid.length > 0, paid.every((r) => r.contributions > 1 && r.traditionalWithdrawn === r.inheritedDraw)]).toStrictEqual([true, true]);
  c.expect(f(paid, s)).toBe(null);
});
