// Canada's bond reserve settings (V153): net sizing, the cap, the move to stocks, the RRSP / TFSA split, when a Build plan buys, the bonds
// owned now and the down-market trigger, each against hand-computed balances. The US rules are in tests/unit/us/bond-*.test.js.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';
import { createRequire } from 'node:module';

const { OLD_BOND_CA } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');

const c = makeCounter();
// Every rate 0 and no income, tax or housing: a year spends 40,000 out of the non-registered account (basis 100%, so no gain), and the
// 3-year reserve is 120,000. The one benefit is the federal credit, 445 a year (Alberta adds none), so a year uses 39,555 of the savings.
// Ages 60 to 90; retirement at 65 (year 5) unless a case retires now.
const HH = {
  ...OLD_BOND_CA, // the reserve's rules, not what a new plan starts with
  singlePerson: true, ageA: 60, retireAgeA: 65, lifeExpectancyA: 90, incomeA: 0, incomeB: 0, incomeGrowth: 0, spending: 40000, spendingChanges: [], tenure: 'rent', rent: 0, rentGrowth: 0,
  rrspA: 1000000, tfsaA: 500000, taxable: 500000, basisRatio: 100, cash: 0, cashReserve: 0, fhsa: 0, bondYears: 3, province: 'ab',
  returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0, inflation: 0, medicalInflation: 0, healthcare: 0, healthPremiumA: 0, ltcEnabled: false,
  cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 0, oasMonthlyB: 0, pensionYearlyA: 0, pensionYearlyB: 0, meltdownEnabled: false, survivorEnabled: false,
  guardrailsEnabled: false, smoothWithdrawals: false, incomeSources: [], loans: [], children: [],
};
async function run(patch = {}, rowFn = null) {
  const w = await world();
  await w.setState({ ...HH, ...patch });
  const e = await engine(w);
  return rowFn === null ? e.simulateRaw() : e.simulateHistoricalRaw(rowFn);
}
const bonds = (r, from, to) => r.rows.slice(from, to + 1).map((x) => Math.round(x.bonds));

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(64);
});

it('the settings are read back whole and in range, and a save without them changes nothing', async () => {
  const w = await world();
  const { normalizeState } = await w.load('canada/core/inputs/normalize-state.js');
  const s = normalizeState({}, { save: true });
  for (const [k, v] of [['bondSizing', 'gross'], ['bondCapPct', 0], ['bondGlideYears', 0], ['bondDrawdownPct', 0], ['bondTradPct', 100], ['bondBuyStart', 'retire'], ['bondBuyYears', 0], ['bondNowTradPct', 0], ['bondNowRothPct', 0], ['bondNowTaxablePct', 0]])
    c.expect(s[k]).toBe(v);
  const odd = normalizeState({ bondSizing: 'x', bondCapPct: 80, bondGlideYears: 99, bondDrawdownPct: '12.4', bondTradPct: 'x', bondBuyStart: 1, bondNowRothPct: -3 });
  for (const [k, v] of [['bondSizing', 'gross'], ['bondCapPct', 50], ['bondGlideYears', 15], ['bondDrawdownPct', 12], ['bondTradPct', 100], ['bondBuyStart', 'retire'], ['bondNowRothPct', 0]])
    c.expect(odd[k]).toBe(v);
});

it('the settings leave the Monte Carlo paths alone', async () => {
  const w = await world();
  const s = await w.setState(HH);
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, bondSizing: 'net', bondCapPct: 9, bondGlideYears: 4, bondDrawdownPct: 9, bondTradPct: 1, bondBuyStart: 'now', bondBuyYears: 2, bondNowTradPct: 5 })).toBe(monteCarloSeed(2026, 500, s));
});

it('a reserve kept for life builds over the last three working years and hold the reserve', async () => {
  const r = await run();
  c.expect(r.ladderTarget).toBe(120000);
  c.expect(bonds(r, 0, 7)).toStrictEqual([0, 0, 40000, 80000, 120000, 120000, 120000, 120000]);
  c.expect(r.reserve.splitHeld).toBe(100);
  c.expect(r.reserve.ownedAbove).toBe(null);
});

it('net sizing takes CPP, OAS and pensions off each year of the reserve', async () => {
  // CPP 12,000 from 65, OAS 6,000 from 67 and 6,600 from 75. Ages 65, 66, 67: 28,000 + 28,000 + 22,000.
  const own = { bondSizing: 'net', cppMonthlyA: 1000, cppStartAgeA: 65, oasMonthlyA: 500, oasStartAgeA: 67 };
  const r = await run(own);
  c.expect(r.ladderTarget).toBe(78000);
  c.expect(bonds(r, 4, 8)).toStrictEqual([78000, 78000, 72000, 66000, 66000]);
  c.expect(bonds(r, 13, 15)).toStrictEqual([65400, 64800, 64200]); // ages 73, 74, 75: the 75-plus step enters the window
  // A 4,000 pension from 66 on comes off the years from 66.
  const p = await run({ ...own, pensionYearlyA: 4000, pensionStartAgeA: 66 });
  c.expect(p.ladderTarget).toBe(70000);
  // Income above the spending leaves no reserve; it never goes below 0.
  c.expect((await run({ ...own, cppMonthlyA: 4000 })).ladderTarget).toBe(0);
  // GIS and the other income-tested benefits do not count, and half a year counts half.
  c.expect((await run({ ...own, bondYears: 2.5 })).ladderTarget).toBe(28000 + 28000 + 11000);
  // A benefit that starts after the window leaves the gross reserve, to the bit.
  const late = { cppMonthlyA: 1000, cppStartAgeA: 70 };
  c.expect(bonds(await run({ ...late, bondSizing: 'net' }), 4, 6)).toStrictEqual(bonds(await run(late), 4, 6));
});

it("net sizing follows a death: the survivor's CPP, their own OAS and the cut in spending", async () => {
  // Year 7 is the death. Couple: CPP 12,000 and 6,000. Years 5 and 6: 40,000 - 18,000; from year 7 the survivor's own CPP and the
  // survivor's pension: A dies, 500 + 600 - 200 = 900 a month (24,000 - 10,800); B dies, 1,000 + 300 - 120 = 1,180 (24,000 - 14,160).
  const couple = { singlePerson: false, ageB: 60, retireAgeB: 65, lifeExpectancyB: 90, rrspB: 0, tfsaB: 0, bondSizing: 'net', cppMonthlyA: 1000, cppMonthlyB: 500, cppStartAgeA: 65, cppStartAgeB: 65, survivorEnabled: true, survivorSpendingPct: 60, survivorDeathAge: 67 };
  for (const [survivorPartner, net] of [['A', 13200], ['B', 9840]]) {
    const r = await run({ ...couple, survivorPartner });
    c.expect(r.ladderTarget).toBe(22000 + 22000 + net);
    c.expect(bonds(r, 5, 8)).toStrictEqual([44000 + net, 22000 + 2 * net, 3 * net, 3 * net]);
  }
});

it('the cap holds the reserve to a share of the savings from retirement on', async () => {
  const r = await run({ bondCapPct: 5 });
  // 2,000,000 less five years of 39,555 is 1,802,225 at the start of year 5; 5% of it, then of 1,762,670.
  c.expect(bonds(r, 4, 6)).toStrictEqual([120000, 90111, 88134]);
  c.expect(r.reserve.cappedAt).toBe(90111.25);
  c.expect(r.reserve.cappedToday).toBe(90111.25);
  c.expect((await run({ bondCapPct: 7 })).reserve.cappedAt).toBe(null);
});

it('the move to stocks shrinks the reserve evenly, in down years too', async () => {
  c.expect(bonds(await run({ bondGlideYears: 4 }), 4, 10)).toStrictEqual([120000, 120000, 90000, 60000, 30000, 0, 0]);
  // Held from the start, retired now, stocks down 5% every year: the bucket mode spends the bonds (39,555 a year), and year 1 first
  // moves what is above the glide's 60,000 to stocks.
  const down = await run({ retireAgeA: 60, bondStart: 'held', bondTradPct: 0, bondGlideYears: 2 }, (y) => [1970 + y, -5, 0, 0]);
  c.expect(bonds(down, 0, 4)).toStrictEqual([80445, 20445, 0, 0, 0]);
});

it('the split decides which account holds the reserve', async () => {
  for (const bondStart of ['build', 'held']) c.expect((await run({ bondStart, bondTradPct: 25 })).reserve.splitHeld).toBe(25);
  // The TFSA holds 30,000 of the 120,000: the rest stays in the RRSP.
  const short = await run({ tfsaA: 30000, bondTradPct: 0 });
  c.expect(short.reserve.splitHeld).toBe(75);
  c.expect(short.reserve.splitFromOwned).toBe(false);
  // Where the bonds sit moves no money between accounts or years.
  const a = await run({ bondTradPct: 0 }), b = await run({ bondTradPct: 100 });
  c.expect(a.rows.map((x) => Math.round(x.total))).toStrictEqual(b.rows.map((x) => Math.round(x.total)));
});

it('a Build plan buys over the years chosen, before retirement or from now', async () => {
  c.expect(bonds(await run({ bondBuyYears: 1 }), 2, 5)).toStrictEqual([0, 0, 120000, 120000]);
  c.expect(bonds(await run({ bondBuyStart: 'now', bondBuyYears: 2 }), 0, 5)).toStrictEqual([60000, 120000, 120000, 120000, 120000, 120000]);
  c.expect(bonds(await run({ bondBuyStart: 'now' }), 0, 3)).toStrictEqual([40000, 80000, 120000, 120000]); // 0: the reserve's length
  // With inflation the early purchase aims at the prices of its last year; the last working year tops up to the full reserve.
  const infl = await run({ bondBuyStart: 'now', bondBuyYears: 2, inflation: 10 });
  c.expect(Math.round(infl.rows[1].bonds)).toBe(Math.round(infl.ladderTarget / 1.331));
  c.expect(Math.round(infl.rows[3].bonds)).toBe(Math.round(infl.ladderTarget / 1.331));
  c.expect(Math.round(infl.rows[4].bonds)).toBe(Math.round(infl.ladderTarget));
  // Retiring now: neither setting applies, and the first retired years build it.
  c.expect(bonds(await run({ retireAgeA: 60, bondBuyStart: 'now', bondBuyYears: 1 }), 0, 3)).toStrictEqual([40000, 80000, 120000, 120000]);
});

it('the bonds owned now count from day one, up to the reserve', async () => {
  const some = await run({ bondNowTradPct: 5 });
  c.expect(bonds(some, 0, 4)).toStrictEqual([50000, 50000, 50000, 80000, 120000]);
  c.expect(some.reserve.ownedAbove).toStrictEqual({ trad: 0, roth: 0, taxable: 0 });
  c.expect(some.reserve.yearToday).toBe(40000);
  const more = await run({ bondNowTradPct: 20 });
  c.expect(bonds(more, 0, 1)).toStrictEqual([120000, 120000]);
  c.expect(more.reserve.ownedAbove.trad).toBe(80000);
  c.expect(more.rows[0].total).toBe(1960445); // nothing sold, nothing taxed
  const roth = await run({ bondNowRothPct: 10 });
  c.expect(roth.reserve.splitHeld).toBe(58); // 50,000 in the TFSA, 70,000 bought in the RRSP
  c.expect(roth.reserve.splitFromOwned).toBe(true);
  // Retiring now: the first years' build buys only what is missing. Held: the sliders do nothing.
  c.expect(bonds(await run({ retireAgeA: 60, bondNowTradPct: 5 }), 0, 2)).toStrictEqual([50000, 80000, 120000]);
  c.expect(bonds(await run({ bondStart: 'held', bondNowTradPct: 1 }), 0, 0)).toStrictEqual([120000]);
});

it('the down-market setting judges last close against the peak since the start', async () => {
  // Retired now, the reserve held in the TFSA. Stocks lose 20% in year 1 and stay there until year 4, which recovers them.
  const path = (y) => [1970 + y, y === 1 ? -20 : y === 4 ? 30 : 0, 0, 0];
  const base = { retireAgeA: 60, rrspA: 0, tfsaA: 1000000, taxable: 1000000, bondStart: 'held', bondTradPct: 0 };
  // Off: year 1 itself is down (39,555 of bonds spent), and every other year refills.
  c.expect(bonds(await run(base, path), 0, 5)).toStrictEqual([120000, 80445, 120000, 120000, 120000, 120000]);
  // At 10%: year 1 still sells stocks; years 2 to 4 follow a close 20% down and spend the bonds; year 5 (above the peak) refills a year's worth.
  c.expect(bonds(await run({ ...base, bondDrawdownPct: 10 }, path), 0, 6)).toStrictEqual([120000, 120000, 80445, 40890, 1335, 41335, 81335]);
  // At 25% the fall is not deep enough: no year is down.
  c.expect(bonds(await run({ ...base, bondDrawdownPct: 25 }, path), 0, 5)).toStrictEqual([120000, 120000, 120000, 120000, 120000, 120000]);
});
