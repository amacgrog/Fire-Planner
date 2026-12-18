// Other assets, months PR 3 task 1: the buyMonth / sellMonth keys, assetBuyMonth / assetSellMonth, assetCarry's months and stub-year `from`,
// the normalizer's month keys and the fingerprint pruning (withoutInertListKeys). Hand figures only.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 38;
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
