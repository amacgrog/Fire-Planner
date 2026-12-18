// Other assets, months PR 3 task 1: the buyMonth / sellMonth keys, assetBuyMonth / assetSellMonth, assetCarry's months and stub-year `from`,
// the normalizer's month keys and the fingerprint pruning (withoutInertListKeys). Hand figures only.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 58;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const ASSETS = 'shared/core/income/other-assets.js';
const LISTS = 'shared/core/inputs/lists.js';
const asset = (o) => ({ name: '', type: 'property', owned: false, buyAge: 60, price: 0, paid: 0, growth: 0, depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market', ...o });

it('helpers: the months a row reads', async () => {
  const w = await world();
  const { assetBuyMonth, assetSellMonth } = await w.load(ASSETS);
  c.expect(assetBuyMonth({ owned: false, buyMonth: 6 })).toBe(6);
  c.expect(assetBuyMonth({ owned: true, buyMonth: 6 })).toBe(1);
  c.expect(assetBuyMonth({ owned: false, buyMonth: 1 })).toBe(1);
  c.expect(assetBuyMonth({ owned: false, buyMonth: 13 })).toBe(1);
  c.expect(assetBuyMonth({ owned: false, buyMonth: 6.5 })).toBe(1);
  c.expect(assetBuyMonth({ owned: false })).toBe(1);
  c.expect(assetSellMonth({ sell: 65, sellMonth: 7 })).toBe(7);
  c.expect(assetSellMonth({ sell: 'keep', sellMonth: 7 })).toBe(1);
  c.expect(assetSellMonth({ sell: 65 })).toBe(1);
});

it('assetCarry: buy month 4 and sell month 7, carry 12000, factor 1', async () => {
  const w = await world();
  const { assetCarry } = await w.load(ASSETS);
  const a = asset({ buyAge: 61, sell: 64, carry: 12000, buyMonth: 4, sellMonth: 7 });
  c.expect(assetCarry(a, 60, 0, 1)).toBe(0);
  c.expect(assetCarry(a, 60, 1, 1)).toBe(9000);
  c.expect(assetCarry(a, 60, 2, 1)).toBe(12000);
  c.expect(assetCarry(a, 60, 3, 1)).toBe(12000);
  c.expect(assetCarry(a, 60, 4, 1)).toBe(6000);
  c.expect(assetCarry(a, 60, 5, 1)).toBe(0);
  const n = asset({ buyAge: 61, sell: 64, carry: 12000 });
  c.expect(assetCarry(n, 60, 1, 1)).toBe(12000);
  c.expect(assetCarry(n, 60, 4, 1)).toBe(0);
  c.expect(assetCarry(n, 60, 3, 2)).toBe(24000);
});

it('assetCarry in a stub year 0', async () => {
  const w = await world();
  const { assetCarry } = await w.load(ASSETS);
  const late = asset({ buyAge: 60, carry: 12000, buyMonth: 10 });
  c.expect(assetCarry(late, 60, 0, 1, 7)).toBe(6000);
  c.expect(assetCarry(late, 60, 0, 1, 1)).toBe(3000);
  const early = asset({ buyAge: 60, carry: 12000, buyMonth: 4 });
  c.expect(assetCarry(early, 60, 0, 1, 7)).toBe(12000);
  c.expect(assetCarry(early, 60, 0, 1, 1)).toBe(9000);
});

it('normalizer keeps a month only where it is read', async () => {
  const w = await world();
  const rows = (await w.setState({
    otherAssets: [
      { owned: false, buyMonth: 6, sell: 65, sellMonth: 7 },
      { owned: true, buyMonth: 6 },
      { sell: 'keep', sellMonth: 7 },
      { owned: false, buyMonth: 1 },
      { owned: false, buyMonth: 13 },
      { owned: false, buyMonth: 6.5 },
      { owned: false, buyMonth: '' },
      { owned: false },
      { owned: false, buyMonth: '6', sell: 70, sellMonth: '9' },
    ],
  })).otherAssets;
  c.expect(rows[0].buyMonth).toBe(6);
  c.expect(rows[0].sellMonth).toBe(7);
  c.expect('buyMonth' in rows[1]).toBe(false);
  c.expect('sellMonth' in rows[2]).toBe(false);
  for (const i of [3, 4, 5, 6, 7]) c.expect('buyMonth' in rows[i]).toBe(false);
  c.expect(rows[8].buyMonth).toBe(6);
  c.expect(rows[8].sellMonth).toBe(9);
  c.expect(Object.keys(rows[0]).slice(-3)).toStrictEqual(['priceBasis', 'buyMonth', 'sellMonth']);
});

it('fingerprint key order', async () => {
  const w = await world();
  const { withoutInertListKeys: strip } = await w.load(LISTS);
  const norm = (await w.setState({ otherAssets: [{ owned: false, buyAge: 62, buyMonth: 6, sell: 65, sellMonth: 7 }] })).otherAssets[0];
  const { buyMonth, sellMonth, ...rest } = norm;
  const edited = { ...rest, sellMonth, buyMonth };
  c.expect(JSON.stringify(strip({ otherAssets: [edited] }))).toBe(JSON.stringify(strip({ otherAssets: [norm] })));
  c.expect(Object.keys(strip({ otherAssets: [edited] }).otherAssets[0]).slice(-2)).toStrictEqual(['buyMonth', 'sellMonth']);
});

it('fingerprint ignores an inert month', async () => {
  const w = await world();
  const { withoutInertListKeys: strip } = await w.load(LISTS);
  const plain = [asset({ owned: true, sell: 70 }), asset({ owned: false, sell: 'keep' })];
  const inert = [{ ...plain[0], buyMonth: 6 }, { ...plain[1], sellMonth: 7 }];
  c.expect(strip({ otherAssets: inert })).toStrictEqual(strip({ otherAssets: plain }));
  c.expect(JSON.stringify(strip({ otherAssets: inert }))).toBe(JSON.stringify(strip({ otherAssets: plain })));
});

// Task 2: the carrying cost in the year loop, the plan-time expense and the Sankey.
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [] };
const SINGLE = {
  ...LISTS0, singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 80, inflation: 0, medicalInflation: 0, spending: 40000,
  taxable: 500000, cash: 20000, stateTax: 'tx', ssMonthlyA: 0, ssMonthlyB: 0, acaEnabled: false, healthcare: 0, tenure: 'rent', rent: 0,
};
async function run(state) {
  const w = await world();
  await w.setState(state);
  const sim = (await engine(w)).simulateRaw();
  return { w, rows: sim.rows };
}

it('carry follows the buy and sell months', async () => {
  const A = asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, carry: 12000, price: 100000 });
  const { rows } = await run({ ...SINGLE, otherAssets: [A] });
  const base = (await run(SINGLE)).rows;
  c.expect([0, 1, 2, 3, 4, 5].map((y) => rows[y].assetCarry)).toStrictEqual([0, 9000, 12000, 12000, 6000, 0]);
  c.expect(rows[1].assetBuy).toBe(100000);
  c.expect(rows[4].assetSale).toBe(100000);
  const carries = [0, 9000, 12000, 12000, 6000, 0];
  for (let y = 0; y <= 5; y++) c.expect(rows[y].extraExpense).toBe(base[y].extraExpense + carries[y]);
});

it('no month: the same rows as today', async () => {
  const plain = asset({ buyAge: 61, sell: 64, carry: 12000, price: 100000 });
  const a = (await run({ ...SINGLE, otherAssets: [plain] })).rows;
  const b = (await run({ ...SINGLE, otherAssets: [{ ...plain, buyMonth: 1, sellMonth: 13 }] })).rows;
  c.expect(b).toStrictEqual(a);
  c.expect([0, 1, 2, 3, 4, 5].map((y) => a[y].assetCarry)).toStrictEqual([0, 12000, 12000, 12000, 0, 0]);
});

it('stub year 0, bought this year', async () => {
  const late = (await run({ ...SINGLE, planStartMonth: 7, otherAssets: [asset({ buyAge: 60, buyMonth: 10, carry: 12000 })] })).rows;
  c.expect(late[0].assetCarry).toBe(3000);
  const early = (await run({ ...SINGLE, planStartMonth: 7, otherAssets: [asset({ buyAge: 60, buyMonth: 4, carry: 12000 })] })).rows;
  c.expect(early[0].assetCarry).toBe(6000);
  const noMonth = (await run({ ...SINGLE, planStartMonth: 7, otherAssets: [asset({ buyAge: 60, carry: 12000 })] })).rows;
  c.expect(noMonth[0].assetCarry).toBe(6000);
});

it('plan-time expense counts the whole year from the raw month', async () => {
  const cur = async (buyMonth) => {
    const w = await world();
    await w.setState({ ...SINGLE, planStartMonth: 7, otherAssets: [asset({ buyAge: 60, buyMonth, carry: 12000 })] });
    return (await engine(w)).simulateRaw().currentExpense;
  };
  const w0 = await world();
  await w0.setState({ ...SINGLE, planStartMonth: 7 });
  const base = (await engine(w0)).simulateRaw().currentExpense;
  c.expect((await cur(10)) - base).toBe(3000);
  c.expect((await cur(4)) - base).toBe(9000);
});

it('Sankey reconciles', async () => {
  const cols = async (patch) => {
    const w = await world();
    await w.setState({ ...SINGLE, cash: 1048576, taxable: 0, ...patch });
    const e = await engine(w);
    const { sankeyColumns } = await w.load('us/core/income/sankey-columns.js');
    const ctx = await w.ctx();
    return e.simulate().rows.map((row) => sankeyColumns(ctx, row));
  };
  const itemOf = (k, key) => [...k.in, ...k.out].flatMap((g) => g.items).find((x) => x.key === key);
  const a = await cols({ planStartMonth: 7, otherAssets: [asset({ buyAge: 60, buyMonth: 10, carry: 12000 })] });
  c.expect(itemOf(a[0], 'assetCarry:0').value).toBe(3000);
  c.expect(a.every((k) => k.issues.length === 0)).toBe(true);
  const b = await cols({ otherAssets: [asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, carry: 12000, price: 100000 })] });
  c.expect(itemOf(b[4], 'assetCarry:0').value).toBe(6000);
  c.expect(b.every((k) => k.issues.length === 0)).toBe(true);
});
