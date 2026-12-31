// Moving house (Canada, 2026-12-30): the sale, the purchase and what is left over, no tax on the gain, and the benefits that read the home.
// Expected dollars are worked out by hand; everything else compares two runs in one process.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 129;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (got, want, what, tol = 0.01) => c.expect(Math.abs(got - want) <= tol, `${what}: ${got}, expected ${want}`).toBe(true);

// A retired couple of 66 in Alberta (no credit for property tax), with flat prices and returns, living on savings.
const FLAT = {
  loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [], incomeChanges: [],
  singlePerson: false, ageA: 66, ageB: 66, retireAgeA: 66, retireAgeB: 66, lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, province: 'ab',
  inflation: 0, incomeGrowth: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0, homeGrowth: 0, spending: 30000, healthcare: 0, cash: 0, cashReserve: 0, taxable: 1500000, basisRatio: 100,
  rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0, fhsa: 0, cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 700, oasMonthlyB: 700, pensionYearlyA: 0, pensionYearlyB: 0, bondYears: 0, meltdownEnabled: false, withdrawalTiming: 'end',
  tenure: 'own', homeValue: 1200000, mortgage: 0, mortgagePrincipal: 0, mortgageYears: 0, propertyTax: 0, homeInsurance: 0, maintenance: 0, propertyTaxGrowth: 0, homeInsuranceGrowth: 0, rentGrowth: 0,
};
const MOVE = { age: 66, sellPrice: null, sellCostPct: 0, then: 'buy', price: 1000000, priceBasis: 'market', cash: true, downPct: 20, rate: 5, term: 25, closingPct: 0, propertyTax: 0, insurance: 0, maintenance: 0, rent: null };
const RENT = { ...MOVE, then: 'rent', price: null, rent: 1000 };
async function setup() {
  const w = await world(),
    e = await engine(w);
  return { w, e, run: async (p) => (await w.setState(p), e.simulateRaw()), hist: async (p) => (await w.setState(p), e.simulateHistoricalRaw((y) => [1960 + y, 5, 3, 2, 2])) };
}

it('a sale and a purchase: the money left goes to the non-registered account, untaxed', async () => {
  const { run } = await setup();
  const stay = (await run({ ...FLAT })).rows,
    { rows } = await run({ ...FLAT, homeMoves: [{ ...MOVE, sellCostPct: 7, price: 800000, closingPct: 3 }] });
  const m = rows[0].homeMove;
  // 1,200,000 less 84,000; the next takes 824,000.
  for (const [k, v] of Object.entries({ sold: 1200000, costs: 84000, owed: 0, left: 1116000, price: 800000, closing: 24000, net: 292000, gain: 0, taxable: 0 })) near(m[k], v, k);
  c.expect(rows.map((r) => r.tax)).toStrictEqual(stay.map((r) => r.tax));
  c.expect(rows.map((r) => r.benefitGis)).toStrictEqual(stay.map((r) => r.benefitGis));
  c.expect(stay[0].benefitGis > 0).toBe(true);
  rows.forEach((r, i) => near(r.investable - stay[i].investable, 292000, `savings, year ${i}`));
});

it('a like-for-like move without costs changes nothing; a row that is not finished is no move', async () => {
  const { run, hist } = await setup();
  for (const go of [run, hist])
    for (const planStartMonth of [1, 7]) {
      const base = { ...FLAT, planStartMonth, homeGrowth: 3, inflation: 2.5, returnRate: 6, propertyTax: 6000, homeInsurance: 1500, maintenance: 4000, propertyTaxGrowth: 3, homeInsuranceGrowth: 4 },
        stay = await go(base);
      const moved = await go({ ...base, homeMoves: [{ ...MOVE, age: 70, price: 1200000, propertyTax: 6000, insurance: 1500, maintenance: 4000 }] });
      near(moved.rows.at(-1).total, stay.rows.at(-1).total, 'the same end', 1);
      for (const row of [{ ...MOVE, price: null }, { ...RENT, rent: null }, { ...MOVE, age: 91 }, { ...MOVE, age: 65 }])
        c.expect(await go({ ...base, homeMoves: [row] })).toStrictEqual(stay);
    }
});

it('the loan owed is paid off, the new loan starts, and the new costs replace the old', async () => {
  const { run } = await setup();
  const { rows } = await run({ ...FLAT, homeValue: 600000, mortgage: 100000, mortgagePrincipal: 100000, mortgageYears: 10, mortgageRate: 0,
    homeMoves: [{ ...MOVE, age: 68, sellCostPct: 7, price: 500000, cash: false, downPct: 20, rate: 0, term: 40, closingPct: 3, propertyTax: 5000, insurance: 1000, maintenance: 2000 }] });
  const m = rows[2].homeMove;
  for (const [k, v] of Object.entries({ sold: 600000, costs: 42000, owed: 80000, left: 478000, down: 100000, closing: 15000, loan: 400000, net: 363000 })) near(m[k], v, k);
  near(rows[1].expenses, 40000, 'before: 30,000 and 10,000 of loan');
  near(rows[2].expenses, 48000, 'after: 30,000, 10,000 of loan and 8,000 of costs');
  near(rows[2].homeEquity, 110000, 'equity: 500,000 less 390,000');
});

it('a purchase the savings cannot cover is short; a move to renting ends the home', async () => {
  const { run } = await setup();
  const poor = { ...FLAT, homeValue: 300000, taxable: 100000, lifeExpectancyA: 67, lifeExpectancyB: 67 };
  const short = await run({ ...poor, homeMoves: [{ ...MOVE, price: 500000 }] });
  c.expect(short.depletedAge).toBe(66);
  c.expect((await run({ ...poor, homeMoves: [{ ...MOVE, price: 250000 }] })).depletedAge).toBe(null);
  const { rows } = await run({ ...FLAT, homeMoves: [{ ...RENT, age: 67 }, { ...MOVE, age: 70, price: 400000 }] });
  c.expect(rows.slice(0, 5).map((r) => r.homeEquity)).toStrictEqual([1200000, 0, 0, 0, 400000]);
  near(rows[1].expenses, 42000, 'rent');
  c.expect(rows[4].homeMove.owned).toBe(false);
  // The purchase is a one-time cost: no reserve is sized on it.
  const reserve = { ...FLAT, bondYears: 3, bondCapPct: 0 },
    a = (await run(reserve)).rows, b = (await run({ ...reserve, homeMoves: [{ ...MOVE, age: 70, price: 1500000 }] })).rows;
  near(b[4].bonds, a[4].bonds, 'the reserve in the purchase year', 1);
});

it('the credits read the home lived in: Manitoba, from 2027', async () => {
  const { w } = await setup();
  const { newRunContext } = await w.load('shared/core/projection/run-context.js'),
    { simulateWith } = await w.load('shared/core/projection/runs.js');
  const run = async (p) => { await w.setState(p); return simulateWith(newRunContext({ ...(await w.ctx()), taxYear: 2027 })); };
  const base = { ...FLAT, province: 'mb', oasMonthlyA: 0, oasMonthlyB: 0, homeValue: 1200000, propertyTax: 6000, ageA: 60, ageB: 60, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 80, lifeExpectancyB: 80 },
    credit = (rows) => rows.map((r) => r.benefitProvCredit);
  const stay = credit((await run(base)).rows);
  // 1,700 less 0.34% of 200,000 = 1,020 for a 1,200,000 home; 1,700 for one under a million.
  const down = credit((await run({ ...base, homeMoves: [{ ...MOVE, age: 63, price: 500000, propertyTax: 3000 }] })).rows);
  c.expect(down.slice(0, 3)).toStrictEqual(stay.slice(0, 3));
  near(down[3] - stay[3], 680, 'a smaller home: the whole credit');
  const rent = credit((await run({ ...base, homeMoves: [{ ...RENT, age: 63, rent: 2000 }] })).rows);
  near(rent[3] - stay[3], 675 - 1020, 'the renters credit in its place');
  // Rent -> Buy, then a move: nothing before the move differs, the purchase year included.
  const buyer = { ...base, tenure: 'rentThenBuy', rent: 1000, buyAge: 62, buyCash: true };
  const plain = (await run(buyer)).rows, later = (await run({ ...buyer, homeMoves: [{ ...RENT, age: 70 }] })).rows;
  c.expect(later.slice(0, 10)).toStrictEqual(plain.slice(0, 10));
});

it('the home buyers amount and the FHSA stay with the first purchase', async () => {
  const { run } = await setup();
  const buyer = { ...FLAT, tenure: 'rentThenBuy', rent: 1000, buyAge: 68, buyCash: true, homeValue: 400000, fhsa: 30000, rrspA: 900000, taxable: 200000, oasMonthlyA: 0, oasMonthlyB: 0 };
  const plain = (await run(buyer)).rows,
    { rows } = await run({ ...buyer, homeMoves: [{ ...MOVE, age: 67 }, { ...MOVE, age: 70, price: 400000 }] });
  c.expect(rows.filter((r) => r.homeMove !== undefined).map((r) => r.age)).toStrictEqual([70]);
  near(rows[4].homeMove.sold, 400000, 'the bought home');
  rows.forEach((r, i) => near(r.total, plain[i].total, `like for like, year ${i}`, 0.01));
});

it('partners are alike when one dies before the move', async () => {
  const { run } = await setup();
  const ends = [];
  for (const survivorPartner of ['A', 'B']) ends.push(await run({ ...FLAT, province: 'on', propertyTax: 4000, survivorEnabled: true, survivorPartner, survivorDeathAge: 69, homeMoves: [{ ...RENT, age: 71 }] }));
  near(ends[0].rows[5].tax, ends[1].rows[5].tax, 'tax');
  near(ends[0].rows.at(-1).total, ends[1].rows.at(-1).total, 'end');
});

it('an applied draw plan goes out of date only with a move that happens, and no move changes the market paths', async () => {
  const { w } = await setup();
  const { drawPlanFingerprint } = await w.load('canada/core/withdrawals/draw-plan.js');
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const s = await w.setState({ ...FLAT }),
    { homeMoves, ...old } = s,
    was = drawPlanFingerprint(old, 'endValue');
  c.expect(homeMoves).toStrictEqual([]);
  c.expect('homePaid' in s).toBe(false);
  c.expect(drawPlanFingerprint(s, 'endValue')).toBe(was);
  c.expect(drawPlanFingerprint({ ...s, homeMoves: [{ ...MOVE, price: null }] }, 'endValue')).toBe(was);
  c.expect(drawPlanFingerprint({ ...s, homeMoves: [MOVE] }, 'endValue')).not.toBe(was);
  c.expect(monteCarloSeed(2026, 1000, { ...s, homeMoves: [MOVE] })).toBe(monteCarloSeed(2026, 1000, old));
  c.expect((await w.setState({ mortgageRate: 6, homeMoves: [{ age: 64 }] })).homeMoves[0]).toMatchObject({ rate: 6, term: 25 });
});

it('the cash-flow diagram shows the sale and all it paid for, and still balances', async () => {
  const { w, run } = await setup();
  const { sankeyColumns } = await w.load('canada/core/income/sankey-columns.js');
  const at = (cols, side, key) => cols[side].flatMap((g) => g.items).find((it) => it.key === key)?.value ?? 0;
  const loan = { homeValue: 600000, mortgage: 100000, mortgagePrincipal: 100000, mortgageYears: 10, mortgageRate: 0 };
  for (const [price, left, gap] of [[500000, 355000, 0], [3000000, 0, 160000]]) {
    const { rows } = await run({ ...FLAT, ...loan, homeMoves: [{ ...MOVE, sellCostPct: 7, price, cash: false, rate: 0, closingPct: 0.6 }] });
    const cols = sankeyColumns(await w.ctx(), rows[0]);
    c.expect(cols.issues).toStrictEqual([]);
    near(at(cols, 'in', 'homeSale'), 600000, 'the sale');
    near(at(cols, 'out', 'homeLoan'), 100000, 'the loan');
    near(at(cols, 'out', 'intoNonRegistered'), left, 'left over');
    near(cols.spendItems.other.find((it) => it.key === 'homeMove')?.value ?? 0, gap, 'the spending band');
    near(cols.in.reduce((t, g) => t + g.value, 0), cols.out.reduce((t, g) => t + g.value, 0), 'in equals out', 1);
  }
});

it('a home sold less than a year after buying it is named; one sold a full year later is not', async () => {
  const { w, run } = await setup();
  const f = await w.load('shared/core/inputs/home-move-fields.js'),
    store = await w.load('shared/core/store.js');
  const warning = async (buyMonth, buyAge = 68, planStartMonth = 1) => {
    const { rows } = await run({ ...FLAT, planStartMonth, tenure: 'rentThenBuy', rent: 1000, buyAge, buyMonth, buyCash: true, homeValue: 400000, homeMoves: [{ ...RENT, age: buyAge + 1 }] });
    f.assignHomeMoveRows(rows);
    return f.homeMoveWarning(store.state.homeMoves[0]).text;
  };
  c.expect(/less than a year after buying it/.test(await warning(7))).toBe(true);
  c.expect(await warning(null)).toBe('');
  // A plan that starts in July buys in July, with or without a month entered.
  c.expect(/less than a year after buying it/.test(await warning(null, 66, 7))).toBe(true);
});
