// Other assets (US, PR 7): the normalizer, the hashes and the pure year / value / carry / share / gain helpers. Later tasks add the engine cases.
import { describe, it, vi, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 77;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const row = (o) => ({ name: '', type: 'property', owned: false, buyAge: 60, price: 0, paid: 0, growth: 0.5, depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market', ...o });
const cents = (x) => Math.round(x * 100);
const stubDoc = () => vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });

describe('normalizer', () => {
  it('defaults to an empty list; a non-array becomes []', async () => {
    const w = await world();
    c.expect((await w.setState({})).otherAssets).toStrictEqual([]);
    c.expect((await w.setState({ otherAssets: 'x' })).otherAssets).toStrictEqual([]);
    c.expect((await w.setState({ otherAssets: { a: 1 } })).otherAssets).toStrictEqual([]);
  });
  it('an empty row takes every default; junk entries are dropped', async () => {
    const w = await world();
    const s = await w.setState({ otherAssets: [{}, 'junk', null] });
    c.expect(s.otherAssets).toStrictEqual([row({})]);
  });
  it('type defaults: a vehicle grows 0 and depreciates 15, a property 0.5 and 0; a given value (even 0) is kept; a blank takes the default', async () => {
    const w = await world();
    const rows = (
      await w.setState({
        otherAssets: [{ type: 'vehicle' }, { type: 'vehicle', growth: 0, depreciation: 0 }, { type: 'vehicle', growth: '', depreciation: null }, { type: 'boat' }, { growth: 3, depreciation: 7 }],
      })
    ).otherAssets;
    c.expect(rows.map((r) => r.type)).toStrictEqual(['vehicle', 'vehicle', 'vehicle', 'property', 'property']);
    c.expect(rows.map((r) => r.growth)).toStrictEqual([0, 0, 0, 0.5, 3]);
    c.expect(rows.map((r) => r.depreciation)).toStrictEqual([15, 0, 15, 0, 7]);
  });
  it('numbers clamp: growth -20..20, depreciation 0..50, buyAge a whole 0-120, price / paid / carry at least 0; junk text takes the default', async () => {
    const w = await world();
    const rows = (
      await w.setState({
        otherAssets: [
          { growth: 99, depreciation: 99, buyAge: 300, price: -5, paid: -1, carry: -9 },
          { growth: -99, depreciation: -4, buyAge: -3 },
          { growth: 'abc', depreciation: 'abc', buyAge: 'abc', price: 'abc', carry: 'abc' },
          { buyAge: 54.6, price: 250000, paid: 100000, carry: 1200 },
        ],
      })
    ).otherAssets;
    c.expect(rows.map((r) => r.growth)).toStrictEqual([20, -20, 0.5, 0.5]);
    c.expect(rows.map((r) => r.depreciation)).toStrictEqual([50, 0, 0, 0]);
    c.expect(rows.map((r) => r.buyAge)).toStrictEqual([120, 0, 60, 55]);
    c.expect(rows.map((r) => r.price)).toStrictEqual([0, 0, 0, 250000]);
    c.expect(rows.map((r) => r.paid)).toStrictEqual([0, 0, 0, 100000]);
    c.expect(rows.map((r) => r.carry)).toStrictEqual([0, 0, 0, 1200]);
  });
  it('owned is true only for true; owner and priceBasis fall back to joint and market', async () => {
    const w = await world();
    const rows = (
      await w.setState({
        otherAssets: [{ owned: 'true' }, { owned: 1 }, { owned: true }, { owner: 'A' }, { owner: 'B' }, { owner: 'Z' }, { priceBasis: 'budget' }, { priceBasis: 'x' }],
      })
    ).otherAssets;
    c.expect(rows.map((r) => r.owned)).toStrictEqual([false, false, true, false, false, false, false, false]);
    c.expect(rows.map((r) => r.owner)).toStrictEqual(['joint', 'joint', 'joint', 'A', 'B', 'joint', 'joint', 'joint']);
    c.expect(rows.map((r) => r.priceBasis)).toStrictEqual(['market', 'market', 'market', 'market', 'market', 'market', 'budget', 'market']);
  });
  it('the name is trimmed and capped', async () => {
    const w = await world();
    const { LIST_NAME_MAX } = await w.load('shared/core/inputs/list-titles.js');
    const rows = (await w.setState({ otherAssets: [{ name: '  Cabin  ' }, { name: 'x'.repeat(LIST_NAME_MAX + 20) }, { name: 5 }] })).otherAssets;
    c.expect(rows[0].name).toBe('Cabin');
    c.expect(rows[1].name.length).toBe(LIST_NAME_MAX);
    c.expect(rows[2].name).toBe('');
  });
  it('sell: keep, blank and junk are keep; a number is rounded and clamped 0-120; at or below buyAge on a bought row it becomes buyAge + 1', async () => {
    const w = await world();
    const rows = (
      await w.setState({
        otherAssets: [
          { sell: 'keep' },
          { sell: '' },
          { sell: 'soon' },
          { sell: 70.4, buyAge: 60 },
          { sell: 999, buyAge: 60 },
          { sell: 60, buyAge: 60 },
          { sell: 30, buyAge: 60 },
          { sell: 30, buyAge: 60, owned: true },
          { sell: 0, buyAge: 60, owned: true },
          { sell: 120, buyAge: 120 },
        ],
      })
    ).otherAssets;
    c.expect(rows.map((r) => r.sell)).toStrictEqual(['keep', 'keep', 'keep', 70, 120, 61, 61, 30, 0, 121]);
  });
  it('loan: kept for an existing fixed-term row; revolving, out of range, non-integer, blank and a repeat become -1', async () => {
    const w = await world();
    const loans = [
      { name: 'a', balance: 1000, rate: 5, term: 10 },
      { name: 'b', type: 'revolving', balance: 1000, rate: 20 },
      { name: 'c', balance: 2000, rate: 5, term: 10 },
    ];
    const rows = (
      await w.setState({
        loans,
        otherAssets: [{ loan: 0 }, { loan: 0 }, { loan: 1 }, { loan: 2 }, { loan: 3 }, { loan: -1 }, { loan: 1.5 }, { loan: '' }, { loan: null }, { loan: 'x' }],
      })
    ).otherAssets;
    c.expect(rows.map((r) => r.loan)).toStrictEqual([0, -1, -1, 2, -1, -1, -1, -1, -1, -1]);
  });
  it('a boolean or an array in sell or loan falls back (keep, -1)', async () => {
    const w = await world();
    const loans = [
      { name: 'a', balance: 1000, rate: 5, term: 10 },
      { name: 'b', balance: 1000, rate: 5, term: 10 },
    ];
    const rows = (await w.setState({ loans, otherAssets: [{ sell: true }, { sell: [70] }, { loan: true }, { loan: [0] }] })).otherAssets;
    c.expect(rows.map((r) => r.sell)).toStrictEqual(['keep', 'keep', 'keep', 'keep']);
    c.expect(rows.map((r) => r.loan)).toStrictEqual([-1, -1, -1, -1]);
  });
  it('a loan index with no loans is -1', async () => {
    const w = await world();
    c.expect((await w.setState({ loans: [], otherAssets: [{ loan: 0 }] })).otherAssets[0].loan).toBe(-1);
  });
  it('keeps at most LIST_MAX rows', async () => {
    const w = await world();
    const { LIST_MAX } = await w.load('shared/core/inputs/lists.js');
    const s = await w.setState({ otherAssets: Array.from({ length: LIST_MAX + 5 }, () => ({})) });
    c.expect(s.otherAssets.length).toBe(LIST_MAX);
  });
  it('the row title', async () => {
    const w = await world();
    const { LIST_ROW_TITLES } = await w.load('shared/core/inputs/list-titles.js');
    c.expect(LIST_ROW_TITLES.otherAssets(0)).toBe('Asset 1');
  });
});

describe('hashes', () => {
  it('an empty list moves neither the Monte Carlo seed nor a stored plan fingerprint; a non-empty list moves both', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    const { otherAssets, ...without } = s;
    c.expect(Array.isArray(otherAssets)).toBe(true);
    c.expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, without));
    const one = [row({ price: 300000, buyAge: 55 })];
    c.expect(monteCarloSeed(2026, 500, { ...s, otherAssets: one }) === monteCarloSeed(2026, 500, s)).toBe(false);
    stubDoc();
    try {
      const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
      const f = storedPlanFingerprint(s);
      // The empty-list exemption is really guarded by the pinned fingerprint in tests/legacy_state.js (an old save's madeFor);
      // this line is vacuous, since storedPlanFingerprint normalizes and puts otherAssets: [] back.
      c.expect(storedPlanFingerprint(without)).toBe(f);
      c.expect(storedPlanFingerprint({ ...s, otherAssets: one }) === f).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('a row name moves neither hash', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    const one = [row({ price: 300000, buyAge: 55 })];
    c.expect(monteCarloSeed(2026, 500, { ...s, otherAssets: [{ ...one[0], name: 'x' }] })).toBe(monteCarloSeed(2026, 500, { ...s, otherAssets: one }));
    stubDoc();
    try {
      const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
      c.expect(storedPlanFingerprint({ ...s, otherAssets: [{ ...one[0], name: 'x' }] })).toBe(storedPlanFingerprint({ ...s, otherAssets: one }));
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('a changed row field moves both hashes', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({});
    c.expect(monteCarloSeed(2026, 500, { ...s, otherAssets: [row({ price: 1 })] }) === monteCarloSeed(2026, 500, { ...s, otherAssets: [row({ price: 2 })] })).toBe(false);
  });
});

describe('helpers', () => {
  it('assetBuyYear: owned is 0; bought is buyAge - ageA rounded; a past age buys this year', async () => {
    const w = await world();
    const { assetBuyYear } = await w.load('shared/core/income/other-assets.js');
    c.expect(assetBuyYear(row({ owned: true, buyAge: 70 }), 40)).toBe(0);
    c.expect(assetBuyYear(row({ buyAge: 50 }), 40)).toBe(10);
    c.expect(assetBuyYear(row({ buyAge: 50 }), 40.4)).toBe(10);
    c.expect(assetBuyYear(row({ buyAge: 30 }), 40)).toBe(0);
  });
  it('assetSaleYear: keep is Infinity; a sale is after the buy year; an owned asset is never sold in year 0', async () => {
    const w = await world();
    const { assetSaleYear } = await w.load('shared/core/income/other-assets.js');
    c.expect(assetSaleYear(row({ sell: 'keep' }), 40)).toBe(Infinity);
    c.expect(assetSaleYear(row({ buyAge: 50, sell: 60 }), 40)).toBe(20);
    c.expect(assetSaleYear(row({ buyAge: 50, sell: 45 }), 40)).toBe(11);
    c.expect(assetSaleYear(row({ owned: true, sell: 40 }), 40)).toBe(1);
    c.expect(assetSaleYear(row({ owned: true, sell: 30 }), 40)).toBe(1);
    c.expect(assetSaleYear(row({ owned: true, sell: 55 }), 40)).toBe(15);
  });
  it('assetValue: an owned property at 3% growth', async () => {
    const w = await world();
    const { assetValue } = await w.load('shared/core/income/other-assets.js');
    const a = row({ owned: true, price: 500000, growth: 3 });
    c.expect(cents(assetValue(a, 40, 0, 1))).toBe(50000000);
    c.expect(cents(assetValue(a, 40, 10, 1))).toBe(67195819);
  });
  it('assetValue: a market purchase grows to the buy year, then at R; 0 before the buy year', async () => {
    const w = await world();
    const { assetValue } = await w.load('shared/core/income/other-assets.js');
    const a = row({ buyAge: 50, price: 300000, growth: 2 });
    c.expect(assetValue(a, 40, 9, 1)).toBe(0);
    c.expect(cents(assetValue(a, 40, 10, 1))).toBe(36569833);
    c.expect(cents(assetValue(a, 40, 14, 1))).toBe(39584363);
  });
  it('assetValue: a budget purchase starts at the price in today\'s dollars at the buy year', async () => {
    const w = await world();
    const { assetValue } = await w.load('shared/core/income/other-assets.js');
    const a = row({ buyAge: 50, price: 300000, growth: 2, priceBasis: 'budget' });
    c.expect(cents(assetValue(a, 40, 10, 1))).toBe(30000000);
    c.expect(cents(assetValue(a, 40, 14, 1))).toBe(32472965);
  });
  it('assetValue: a vehicle at 15% depreciation, the sale year returns the value, the year after is 0', async () => {
    const w = await world();
    const { assetValue } = await w.load('shared/core/income/other-assets.js');
    const a = row({ type: 'vehicle', growth: 0, depreciation: 15, buyAge: 45, price: 40000, sell: 50 });
    c.expect(cents(assetValue(a, 40, 4, 1))).toBe(0);
    c.expect(cents(assetValue(a, 40, 5, 1))).toBe(4000000);
    c.expect(cents(assetValue(a, 40, 7, 1))).toBe(2890000);
    c.expect(cents(assetValue(a, 40, 10, 1))).toBe(1774821);
    c.expect(assetValue(a, 40, 11, 1)).toBe(0);
  });
  it('assetValue: keep never ends; growth and depreciation combine; the factor scales', async () => {
    const w = await world();
    const { assetValue } = await w.load('shared/core/income/other-assets.js');
    const kept = row({ owned: true, type: 'vehicle', growth: 0, depreciation: 15, price: 20000 });
    c.expect(cents(assetValue(kept, 40, 2, 1.5))).toBe(2167500);
    c.expect(assetValue(kept, 40, 200, 1) > 0).toBe(true);
    const gd = row({ buyAge: 45, price: 100000, growth: 4, depreciation: 10 });
    c.expect(cents(assetValue(gd, 40, 8, 1))).toBe(9976868);
    c.expect(cents(assetValue(row({ owned: true, price: 1000, growth: 0 }), 40, 3, 2))).toBe(200000);
  });
  it('assetCarry: carry times the factor from the buy year through the year before the sale', async () => {
    const w = await world();
    const { assetCarry } = await w.load('shared/core/income/other-assets.js');
    const a = row({ buyAge: 45, sell: 50, carry: 1200 });
    c.expect(assetCarry(a, 40, 4, 1.1)).toBe(0);
    c.expect(assetCarry(a, 40, 5, 2)).toBe(2400);
    c.expect(assetCarry(a, 40, 9, 2)).toBe(2400);
    c.expect(assetCarry(a, 40, 10, 2)).toBe(0);
    c.expect(assetCarry(row({ owned: true, carry: 500 }), 40, 0, 1)).toBe(500);
    c.expect(assetCarry(row({ owned: true, carry: 500 }), 40, 99, 1)).toBe(500);
  });
  it('assetDeadShare: the dead partner\'s own row is 1, joint is a half, the other\'s is 0, nobody dead is 0', async () => {
    const w = await world();
    const { assetDeadShare } = await w.load('shared/core/income/other-assets.js');
    c.expect(assetDeadShare(row({ owner: 'A' }), true, false)).toBe(1);
    c.expect(assetDeadShare(row({ owner: 'A' }), false, true)).toBe(0);
    c.expect(assetDeadShare(row({ owner: 'B' }), false, true)).toBe(1);
    c.expect(assetDeadShare(row({ owner: 'B' }), true, false)).toBe(0);
    c.expect(assetDeadShare(row({ owner: 'joint' }), true, false)).toBe(0.5);
    c.expect(assetDeadShare(row({ owner: 'joint' }), false, true)).toBe(0.5);
    c.expect(assetDeadShare(row({ owner: 'joint' }), false, false)).toBe(0);
    c.expect(assetDeadShare(row({ owner: 'A' }), false, false)).toBe(0);
  });
  it('assetGain: a property gains over its basis, floored at 0; a vehicle never', async () => {
    const w = await world();
    const { assetGain } = await w.load('shared/core/income/other-assets.js');
    c.expect(assetGain(row({}), 500000, 300000)).toBe(200000);
    c.expect(assetGain(row({}), 200000, 300000)).toBe(0);
    c.expect(assetGain(row({ type: 'vehicle' }), 30000, 10000)).toBe(0);
  });
});
