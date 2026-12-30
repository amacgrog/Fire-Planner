// The buying and selling costs of a property under Other assets (both planners): hand-worked figures, and rows without them unchanged.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 21;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (got, want, what) => c.expect(Math.abs(got - want) <= 0.01, `${what}: ${got}, expected ${want}`).toBe(true);
const FLAT = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 80, incomeA: 0, inflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0, spending: 0, tenure: 'rent', rent: 0,
  taxable: 2000000, basisRatio: 100, cash: 100000, loans: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], spendingTiers: [],
};
const CABIN = { name: 'Cabin', type: 'property', owned: false, buyAge: 62, price: 200000, paid: 0, growth: 0, depreciation: 0, carry: 0, sell: 65, loan: -1, owner: 'A', priceBasis: 'market' };
async function setup() {
  const w = await world(),
    { simulateFresh } = await w.load('shared/core/projection/simulate.js');
  return { w, run: async (p) => (await w.setState({ ...FLAT, ...p }), simulateFresh()) };
}

it('$200,000 with 3% and 7%: $206,000 to buy, $186,000 back, no gain; owned at a gain, the costs come off it', async () => {
  const { w, run } = await setup();
  const { rows } = await run({ otherAssets: [{ ...CABIN, buyCostPct: 3, sellCostPct: 7 }] });
  near(rows[2].assetBuy, 206000, 'the purchase');
  near(rows[2].assetCosts, 6000, 'its costs');
  near(rows[2].lumpExpense, 206000, 'paid that year');
  near(rows[5].assetSale, 200000, 'the sale');
  near(rows[5].assetCosts, 14000, 'its costs');
  near(rows[5].assetGain, 0, 'no gain');
  near(rows[5].oneTimeCash, 186000, 'what comes back');
  // 200,000 - 14,000 - 100,000 paid = 86,000.
  const own = await run({ otherAssets: [{ ...CABIN, owned: true, paid: 100000, sellCostPct: 7, buyCostPct: 3 }] });
  near(own.rows[5].assetGain, 86000, 'the gain');
  c.expect(own.rows[0].assetCosts).toBe(undefined);
  // The diagram's items add up to the run's figures, and the loan is paid out of what is left after the costs.
  const { sankeyColumns } = await w.load(`${w.country}/core/income/sankey-columns.js`);
  const lent = await run({ loans: [{ name: '', type: 'amortized', principal: 190000, balance: 0, rate: 0, term: 40, extra: 0 }], otherAssets: [{ ...CABIN, loan: 0, buyCostPct: 3, sellCostPct: 7 }] });
  near(lent.rows[5].loanPayoff, 175750, 'three years of 4,750 paid');
  near(lent.rows[5].oneTimeCash, 10250, '186,000 less the loan');
  for (const y of [2, 5]) c.expect(sankeyColumns(await w.ctx(), lent.rows[y]).issues).toStrictEqual([]);
});

it('a vehicle and a row without costs have none; a save keeps what counts', async () => {
  const { w, run } = await setup();
  const plain = await run({ otherAssets: [CABIN] });
  c.expect(await run({ otherAssets: [{ ...CABIN, buyCostPct: 0, sellCostPct: '' }] })).toStrictEqual(plain);
  const { normalizeOtherAssets } = await w.load('shared/core/inputs/life-event-lists.js'),
    { withoutInertListKeys } = await w.load('shared/core/inputs/lists.js');
  const clean = (row) => { const s = { loans: [] }; normalizeOtherAssets(s, { otherAssets: [row] }); return s.otherAssets[0]; };
  c.expect('buyCostPct' in clean(CABIN)).toBe(false);
  c.expect([clean({ ...CABIN, buyCostPct: '3', sellCostPct: 700 }).buyCostPct, clean({ ...CABIN, sellCostPct: 700 }).sellCostPct]).toStrictEqual([3, 100]);
  c.expect('sellCostPct' in clean({ ...CABIN, type: 'vehicle', sellCostPct: 7 })).toBe(false);
  const hashed = (row) => withoutInertListKeys({ ageA: 60, otherAssets: [row] }).otherAssets[0];
  c.expect('sellCostPct' in hashed({ ...CABIN, sell: 'keep', sellCostPct: 7 })).toBe(false);
  c.expect('buyCostPct' in hashed({ ...CABIN, owned: true, buyCostPct: 3 })).toBe(false);
  c.expect(hashed({ ...CABIN, sellCostPct: 0, buyCostPct: 0 })).toStrictEqual(hashed(CABIN));
  c.expect(hashed({ ...CABIN, sellCostPct: 7 }).sellCostPct).toBe(7);
});
