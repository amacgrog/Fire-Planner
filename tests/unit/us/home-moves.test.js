// Moving house (US, 2026-12-30): the sale, the purchase and what is left over, the tax on the gain and the state that takes it.
// Expected dollars are worked out by hand; everything else compares two runs in one process.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 135;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (got, want, what, tol = 0.01) => c.expect(Math.abs(got - want) <= tol, `${what}: ${got}, expected ${want}`).toBe(true);

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [], incomeChanges: [], medicalChanges: [], stateMoves: [] };
// A retired couple of 66 in a state without an income tax, with flat prices and returns, living on savings.
const FLAT = {
  ...LISTS0, singlePerson: false, filingStatus: 'mfj', ageA: 66, ageB: 66, retireAgeA: 66, retireAgeB: 66, lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, stateTax: 'fl',
  inflation: 0, incomeGrowth: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0, homeGrowth: 0, spending: 30000, healthcare: 0, cash: 50000, taxable: 1500000, basisRatio: 100,
  trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, ssMonthlyA: 0, ssMonthlyB: 0, tenure: 'own', homeValue: 1200000, mortgage: 0, mortgagePrincipal: 0, mortgageYears: 0, propertyTax: 0, homeInsurance: 0, maintenance: 0, propertyTaxGrowth: 0, homeInsuranceGrowth: 0, rentGrowth: 0, bondLadderEnabled: false,
};
const MOVE = { age: 66, sellPrice: null, sellCostPct: 0, then: 'buy', price: 1000000, priceBasis: 'market', cash: true, downPct: 20, rate: 5, term: 30, closingPct: 0, propertyTax: 0, insurance: 0, maintenance: 0, rent: null };
const RENT = { ...MOVE, then: 'rent', price: null, rent: 1000 };
async function setup() {
  const w = await world(),
    e = await engine(w);
  return { w, e, run: async (p) => (await w.setState(p), e.simulateRaw()), hist: async (p) => (await w.setState(p), e.simulateHistoricalRaw((y) => [1960 + y, 5, 3, 2, 2])) };
}

it('the $74,000 example: $304,000 of the gain is taxed and the money left goes to savings', async () => {
  const { run } = await setup();
  const { rows } = await run({ ...FLAT, homePaid: 300000, homeMoves: [{ ...MOVE, sellCostPct: 8, closingPct: 3 }] });
  const m = rows[0].homeMove;
  for (const [k, v] of Object.entries({ sold: 1200000, costs: 96000, owed: 0, drawn: 0, left: 1104000, price: 1000000, closing: 30000, net: 74000, gain: 804000, taxable: 304000 })) near(m[k], v, k);
  const same = await run({ ...FLAT });
  near(rows[0].investable - same.rows[0].investable, 74000 - (rows[0].tax - same.rows[0].tax) - (rows[0].healthcare - same.rows[0].healthcare), 'savings, less the tax and Medicare cost of the gain', 1);
  c.expect(rows[0].tax > same.rows[0].tax).toBe(true);
  near(rows[0].lumpExpense, 0, 'no made-up expense');
});

it('a like-for-like move without costs changes nothing; a row that is not finished is no move', async () => {
  const { run, hist } = await setup();
  for (const go of [run, hist]) {
    const base = { ...FLAT, homeGrowth: 3, inflation: 2.5, returnRate: 6 },
      stay = await go(base);
    const moved = await go({ ...base, homeMoves: [{ ...MOVE, age: 70, price: 1200000 }] });
    near(moved.rows.at(-1).total, stay.rows.at(-1).total, 'the same end', 1);
    for (const row of [{ ...MOVE, price: null }, { ...MOVE, maintenance: null }, { ...RENT, rent: null }, { ...MOVE, age: 91 }, { ...MOVE, age: 65 }])
      c.expect(await go({ ...base, homeMoves: [row] })).toStrictEqual(stay);
    c.expect(await go({ ...base, tenure: 'rent', rent: 1000, homeMoves: [MOVE] })).toStrictEqual(await go({ ...base, tenure: 'rent', rent: 1000 }));
  }
});

it('the loan owed is paid off, the new loan starts, and the new costs replace the old', async () => {
  const { run } = await setup();
  const { rows } = await run({ ...FLAT, homeValue: 600000, mortgage: 100000, mortgagePrincipal: 100000, mortgageYears: 10, mortgageRate: 0, homePaid: 600000,
    homeMoves: [{ ...MOVE, age: 68, sellCostPct: 7, price: 500000, cash: false, downPct: 20, rate: 0, term: 40, closingPct: 3, propertyTax: 5000, insurance: 1000, maintenance: 2000 }] });
  const m = rows[2].homeMove;
  for (const [k, v] of Object.entries({ sold: 600000, costs: 42000, owed: 80000, left: 478000, down: 100000, closing: 15000, loan: 400000, net: 363000, gain: 0 })) near(m[k], v, k);
  near(rows[1].expenses - rows[1].healthcare, 40000, 'before: 30,000 and 10,000 of loan');
  near(rows[2].expenses - rows[2].healthcare, 48000, 'after: 30,000, 10,000 of loan and 8,000 of costs');
  near(rows[2].homeEquity, 110000, 'equity: 500,000 less 390,000');
  near(rows[2].total - rows[1].total, -48000 - rows[2].healthcare - rows[2].tax - 42000 - 15000 + 10000, 'net worth falls by spending, selling and closing costs, less principal');
});

it('a home drawn on pays that back once: $358,000 of a $600,000 home with $200,000 drawn', async () => {
  const { w } = await setup();
  const { homeYearTop, newHomeRun, planHomes } = await w.load('shared/core/income/home-moves.js');
  await w.setState({ ...FLAT, homeValue: 600000, homeMoves: [{ ...RENT, sellCostPct: 7 }] });
  const ctx = await w.ctx(),
    r = newHomeRun(ctx, planHomes(ctx)),
    bal = { home: 400000, mortgage: 0, taxable: 1000, taxableBasis: 500 };
  homeYearTop(ctx, r, { year: 0, bal, factor: 1, growth: 0, futureBuy: null, death: false });
  near(r.move.net, 358000, 'left');
  c.expect(bal).toStrictEqual({ home: 0, mortgage: 0, taxable: 359000, taxableBasis: 358500 });
});

it('the exclusion: by filing, for a survivor, and none for a home sold the year after it was bought', async () => {
  const { w } = await setup();
  const { homeSaleTax } = await w.load('us/core/tax/home-sale.js');
  await w.setState({ ...FLAT });
  const ctx = await w.ctx();
  const at = (more, move = {}) => homeSaleTax(ctx, { gain: 600000, bought: -1, ...move }, { year: 5, filing: 'mfj', onePerson: false, joint: true, wasMarried: false, yearsSinceDeath: -Infinity, survivorIsB: false, ageA: 70, ageB: 70, ...more });
  const gains = (...a) => { const o = at(...a); return [o.gainA, o.gainB]; };
  c.expect(gains({})).toStrictEqual([50000, 50000]);
  c.expect(gains({ filing: 'single', joint: false })).toStrictEqual([50000, 50000]);
  c.expect(gains({ filing: 'single', joint: false, onePerson: true })).toStrictEqual([350000, 0]);
  const widowed = (n) => gains({ filing: 'single', joint: false, onePerson: true, wasMarried: true, yearsSinceDeath: n, survivorIsB: true });
  c.expect([0, 1, 2, 3].map(widowed)).toStrictEqual([[0, 100000], [0, 100000], [0, 100000], [0, 350000]]);
  c.expect(gains({}, { bought: 4 })).toStrictEqual([300000, 300000]);
  c.expect(gains({}, { bought: 3 })).toStrictEqual([50000, 50000]);
  // Bought in December of year 3 and sold at the start of year 5: 13 months.
  c.expect(gains({}, { bought: 3 + 11 / 12 })).toStrictEqual([300000, 300000]);
  // A death in year 4 of a couple that bought in year 3: they had not passed the test, so the survivor has only their own $250,000.
  c.expect(gains({ filing: 'single', joint: false, onePerson: true, wasMarried: true, yearsSinceDeath: 1 }, { bought: 3 })).toStrictEqual([350000, 0]);
});

it('the state where the home stands taxes it, wherever the sellers live that year', async () => {
  const { run } = await setup();
  const base = { ...FLAT, homeValue: 1500000, homePaid: 300000, homeMoves: [{ ...RENT, sellCostPct: 8 }] },
    tax = async (more) => (await run({ ...base, ...more })).rows[0].tax,
    toFl = (stateTax) => tax({ stateTax, stateMoves: [{ state: 'fl', age: 66 }] }),
    none = await tax({ stateTax: 'fl' });
  // $580,000 taxable in Massachusetts: 5% after the couple's $8,800 exemption and $700 each for being 65
  near((await toFl('ma')) - none, (580000 - 8800 - 1400) * 0.05, 'Massachusetts, sold in the year of the move', 1);
  near(await tax({ stateTax: 'fl', stateMoves: [{ state: 'ma', age: 66 }] }), none, 'a Florida home of new Massachusetts residents', 1);
  for (const s of ['pa', 'wa']) for (const go of [tax({ stateTax: s }), toFl(s)]) near(await go, none, s, 1);
  // A home bought at 67, a move to Florida listed at 68: the home sold at 78 is a Florida home, as with both at 68.
  const late = async (home, st) => (await run({ ...base, stateTax: 'ma', homeMoves: [{ ...MOVE, age: home, price: 1500000 }, { ...RENT, age: 78, sellPrice: 2800000 }], stateMoves: [{ state: 'fl', age: st }] })).rows[12];
  near((await late(67, 68)).tax, (await late(68, 68)).tax, 'a house move the year before the state move', 1);
  near((await late(67, 68)).homeMove.gain, 1300000, 'its gain');
  for (const s of ['ne', 'al', 'ca', 'ny']) c.expect((await toFl(s)) > none + 15000, s).toBe(true);
});

it('a purchase the savings cannot cover is short; a move to renting ends the home', async () => {
  const { run } = await setup();
  const poor = { ...FLAT, homeValue: 300000, taxable: 100000, cash: 0, lifeExpectancyA: 67, lifeExpectancyB: 67 };
  c.expect((await run({ ...poor, homeMoves: [{ ...MOVE, price: 500000 }] })).depletedAge).toBe(66);
  c.expect((await run({ ...poor, homeMoves: [{ ...MOVE, price: 250000 }] })).depletedAge).toBe(null);
  const { rows } = await run({ ...FLAT, homeMoves: [{ ...RENT, age: 67 }, { ...MOVE, age: 70, price: 400000 }] });
  c.expect(rows.slice(0, 5).map((r) => r.homeEquity)).toStrictEqual([1200000, 0, 0, 0, 400000]);
  near(rows[1].expenses - rows[1].healthcare, 42000, 'rent');
  c.expect(rows[4].homeMove.owned).toBe(false);
});

it('partners are alike: the move in the death year and the year after', async () => {
  const { run } = await setup();
  for (const age of [70, 71]) {
    const ends = [];
    for (const survivorPartner of ['A', 'B']) ends.push(await run({ ...FLAT, stateTax: 'ma', homePaid: 100000, survivorEnabled: true, survivorPartner, survivorDeathAge: 70, homeMoves: [{ ...RENT, age }] }));
    near(ends[0].rows[age - 66].tax, ends[1].rows[age - 66].tax, `tax at ${age}`, 1);
    near(ends[0].rows.at(-1).total, ends[1].rows.at(-1).total, `end, sold at ${age}`, 1);
  }
});

it('a stored plan goes out of date only with a move that happens, and no move changes the market paths', async () => {
  const { w } = await setup();
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const s = await w.setState({ ...FLAT }),
    { homeMoves, homePaid, ...old } = s;
  c.expect([homeMoves, homePaid]).toStrictEqual([[], null]);
  for (const hash of [planFingerprintJson, historyPlanFingerprint]) {
    const was = hash(old),
      moved = hash({ ...s, homeMoves: [MOVE] });
    c.expect(hash(s)).toBe(was);
    c.expect(moved).not.toBe(was);
    c.expect(hash({ ...s, homePaid: 5, homeMoves: [{ ...MOVE, price: null }] })).toBe(was);
    c.expect(hash({ ...s, homePaid: 5, homeMoves: [MOVE] })).not.toBe(moved);
  }
  c.expect(monteCarloSeed(2026, 1000, { ...s, homePaid: 5, homeMoves: [MOVE] })).toBe(monteCarloSeed(2026, 1000, old));
});

it('stored moves are cleaned on load', async () => {
  const { w } = await setup();
  const rows = (await w.setState({ mortgageRate: 6, homePaid: '', homeMoves: [null, 4, { age: '64.6', then: 'x', price: -5, rate: '', term: 99, downPct: 150, sellPrice: 'a', cash: 1 }] })).homeMoves;
  c.expect(rows).toStrictEqual([{ age: 65, sellPrice: null, sellCostPct: 7, then: 'buy', price: 0, priceBasis: 'market', cash: false, downPct: 100, rate: 6, term: 40, closingPct: 3, propertyTax: null, insurance: null, maintenance: null, rent: null }]);
  c.expect((await w.setState({ homeMoves: 'x', homePaid: -3 }))).toMatchObject({ homeMoves: [], homePaid: 0 });
});

it('the housing comparison leaves the moves out of the other side', async () => {
  const { w } = await setup();
  const { houseVariants } = await w.load('shared/core/inputs/house-comparison.js');
  const s = await w.setState({ ...FLAT, rent: 1234, homeMoves: [MOVE] }),
    rows = (x) => houseVariants(x).variants.map((v) => v.patch.homeMoves);
  c.expect(rows(s)).toStrictEqual([[]]);
  c.expect(rows({ ...s, homeMoves: [] })).toStrictEqual([undefined]);
  c.expect(rows({ ...s, tenure: 'rent', buyAge: 71, propertyTax: 1, homeInsurance: 1, maintenance: 1 })).toStrictEqual([[]]);
});

it('the cash-flow diagram shows the sale and all it paid for, and still balances', async () => {
  const { w, run } = await setup();
  const { sankeyColumns } = await w.load('us/core/income/sankey-columns.js');
  const at = (cols, side, key) => cols[side].flatMap((g) => g.items).find((it) => it.key === key)?.value ?? 0;
  const loan = { homeValue: 600000, mortgage: 100000, mortgagePrincipal: 100000, mortgageYears: 10, mortgageRate: 0, homePaid: 600000 };
  // 600,000 - 42,000 - 100,000 owed = 458,000. The down payment and closing costs are 103,000 (355,000 left) or 618,000 (160,000 more).
  for (const [price, brokerage, gap] of [[500000, 355000, 0], [3000000, 0, 160000]]) {
    const { rows } = await run({ ...FLAT, ...loan, homeMoves: [{ ...MOVE, sellCostPct: 7, price, cash: false, rate: 0, closingPct: 0.6 }] });
    const cols = sankeyColumns(await w.ctx(), rows[0]);
    c.expect(cols.issues).toStrictEqual([]);
    near(at(cols, 'in', 'homeSale'), 600000, 'the sale');
    near(at(cols, 'out', 'homeLoan'), 100000, 'the loan');
    near(at(cols, 'out', 'homeCosts'), 42000, 'the costs');
    near(at(cols, 'out', 'intoBrokerage'), brokerage, 'left over');
    near(cols.spendItems.other.find((it) => it.key === 'homeMove')?.value ?? 0, gap, 'the spending band');
    near(cols.in.reduce((t, g) => t + g.value, 0), cols.out.reduce((t, g) => t + g.value, 0), 'in equals out', 1);
  }
});

it('a home bought later, or in a part first year, is sold and paid off like any other', async () => {
  const { w, run } = await setup();
  const buyer = { ...FLAT, tenure: 'rentThenBuy', rent: 1000, buyAge: 68, homeValue: 400000, buyCash: true, buyClosingPct: 0, homePaid: 1 };
  const plain = (await run(buyer)).rows,
    { rows } = await run({ ...buyer, homeMoves: [{ ...RENT, age: 67 }, { ...RENT, age: 68 }, { ...RENT, age: 70 }] });
  c.expect(rows.filter((r) => r.homeMove !== undefined).map((r) => r.age)).toStrictEqual([70]);
  near(rows[4].homeMove.sold, 400000, 'the bought home');
  near(rows[4].homeMove.gain, 0, 'its cost is what was paid in the plan, not homePaid');
  near(rows[4].total, plain[4].total - 12000, 'only the rent is different');
  // July start: the sale is today's, and the new loan pays six months this year.
  await w.setTaxYear(2026);
  const part = (await run({ ...FLAT, planStartMonth: 7, homeMoves: [{ ...MOVE, cash: false, rate: 0, term: 20, price: 480000, downPct: 50 }] })).rows;
  near(part[0].homeMove.net, 960000, 'net');
  near(part[0].housing, 6000, 'six payments of 1,000');
  near(part[1].housing, 12000, 'then twelve');
  // Bought this July without a buy month and sold two Januaries later: a year and a half, so no exclusion.
  const soon = { ...buyer, planStartMonth: 7, buyAge: 66, homeGrowth: 10, homeMoves: [{ ...RENT, age: 68 }] };
  const [blank, july] = [(await run({ ...soon, buyMonth: null })).rows[2], (await run({ ...soon, buyMonth: 7 })).rows[2]];
  c.expect(blank.homeMove.taxable > 50000).toBe(true);
  near(blank.homeMove.taxable, blank.homeMove.gain, 'all of the gain');
  near(blank.tax, july.tax, 'as with July entered');
  // The plan's last year.
  const last = (await run({ ...FLAT, homeMoves: [{ ...RENT, age: 90 }] })).rows.at(-1);
  near(last.homeEquity, 0, 'sold in the last year');
  near(last.homeMove.net, 1200000, 'into savings');
});

it('a row says what it needs, why it does nothing, and what the run did', async () => {
  const { w, run } = await setup();
  const f = await w.load('shared/core/inputs/home-move-fields.js'),
    store = await w.load('shared/core/store.js');
  const say = async (patch) => {
    const { rows } = await run({ ...FLAT, ...patch });
    f.assignHomeMoveRows(rows);
    return store.state.homeMoves.map((m) => [f.homeMoveProblem(m).text, f.homeMoveResult(m).text, f.homeMoveWarning(m).text]);
  };
  c.expect(await say({ homeMoves: [{ ...MOVE, price: null, insurance: null }] })).toStrictEqual([["Enter the new home's price and insurance: until then this move isn't in the plan.", '', '']]);
  c.expect((await say({ homeMoves: [{ ...MOVE, age: 65 }, { ...MOVE, age: 95 }, MOVE, MOVE] })).map((x) => x[0].slice(0, 20))).toStrictEqual(['This age has passed.', 'This is after the en', '', 'Another move above h']);
  c.expect(await say({ homePaid: 300000, homeMoves: [{ ...MOVE, sellCostPct: 8, closingPct: 3 }] })).toStrictEqual([['', 'Sells for about $1,200,000. After $96,000 selling costs, $1,104,000 is left. $304,000 of the gain is taxed that year. The new home takes $1,030,000 (its price and closing costs). $74,000 goes into savings.', '']]);
  c.expect((await say({ homeMoves: [{ ...MOVE, cash: false }] }))[0][2]).toBe('No tax on a gain is counted: enter what you paid for your home above.');
  // A July start: ten years of payments end in the eleventh calendar year.
  c.expect(/paid off at 76\.$/.test((await say({ planStartMonth: 7, homeMoves: [{ ...MOVE, cash: false, term: 10 }] }))[0][1])).toBe(true);
  await say({ homeMoves: [MOVE] });
  c.expect(f.homeMovesText(store.state)).toBe('sell and buy at 66');
  // 1,200,000 and 1,550,000 of savings against 2,900,000, with the year's spending and any tax first.
  c.expect(/^Your savings fall \$\d{2,3},\d{3} short of this home\.$/.test((await say({ homePaid: 1200000, homeMoves: [{ ...MOVE, price: 2900000 }] }))[0][2])).toBe(true);
});

it("a gain in the plan's first year is charged IRMAA once, two years later, not also as the two returns before the plan", async () => {
  const { run } = await setup();
  const irmaa = async (patch) => {
    const got = (await run({ ...FLAT, ...patch })).rows, none = (await run({ ...FLAT })).rows;
    return [0, 1, 2, 3].map((y) => got[y].healthcare - none[y].healthcare);
  };
  const land = { name: 'Land', age: 66, amount: 1200000, flat: true, kind: 'gain', gainPct: 90, owner: 'A' };
  const cases = { move: { homePaid: 300000, homeMoves: [RENT] }, 'one-time gain': { oneTimeIncome: [land] }, 'two single filers': { filingStatus: 'single', homePaid: 200000, homeMoves: [RENT] } };
  for (const [k, patch] of Object.entries(cases)) {
    const own = patch.filingStatus ? { ...patch, homePaid: null, homeMoves: [] } : {};
    const got = await irmaa(patch), base = patch.filingStatus ? await irmaa(own) : [0, 0, 0, 0];
    near(got[0] - base[0], 0, `${k}, today`);
    near(got[1] - base[1], 0, `${k}, next year`);
    c.expect(got[2] - base[2] > 1000, `${k}, two years later`).toBe(true);
    near(got[3] - base[3], 0, `${k}, after that`);
  }
});

it('a nudged age keeps the home moves in the plan', async () => {
  const { w } = await setup();
  const { nudgedInputs } = await w.load('shared/core/analysis/field-impact.js'),
    { activeHomeMoves } = await w.load('shared/core/income/home-moves.js'),
    store = await w.load('shared/core/store.js');
  const ages = async (patch, id, dir) => { await w.setState({ ...FLAT, ...patch }); return activeHomeMoves(nudgedInputs(store.state, id, 'age', dir)).map((m) => m.row.age); };
  c.expect(await ages({ homeMoves: [{ ...RENT, age: 67 }] }, 'ageA', 1)).toStrictEqual([68]);
  c.expect(await ages({ homeMoves: [{ ...RENT, age: 70 }] }, 'ageA', 1)).toStrictEqual([70]);
  c.expect(await ages({ tenure: 'rentThenBuy', buyAge: 68, homeMoves: [{ ...RENT, age: 69 }] }, 'buyAge', 1)).toStrictEqual([71]);
  c.expect(await ages({ tenure: 'rentThenBuy', buyAge: 68, homeMoves: [{ ...RENT, age: 69 }] }, 'buyAge', -1)).toStrictEqual([69]);
});
