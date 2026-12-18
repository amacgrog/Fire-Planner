// Other assets, months PR 3 task 1: the buyMonth / sellMonth keys, assetBuyMonth / assetSellMonth, assetCarry's months and stub-year `from`,
// the normalizer's month keys and the fingerprint pruning (withoutInertListKeys). Hand figures only.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 89;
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

// Task 3: the linked loan. 120,000 at rate 0 over 10 years: 1,000 a month, exact at inflation 0.
const LOAN = { principal: 120000, balance: 0, rate: 0, term: 10, extra: 0 };
const LOANS = 'shared/core/income/spending-and-loans.js';
const lastPay = (s) => [s.lastPayYear, s.lastPayMonth];
async function schedule(state) {
  const w = await world();
  await w.setState(state);
  const m = await w.load(LOANS);
  const ctx = await w.ctx();
  return { w, m, ctx, s: m.loanSchedules(ctx)[0] };
}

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
  const b = await cols({ loans: [LOAN], otherAssets: [asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, carry: 12000, price: 100000, loan: 0 })] });
  c.expect(itemOf(b[4], 'assetCarry:0').value).toBe(6000);
  c.expect(itemOf(b[4], 'loan:0').value).toBe(6000);
  c.expect(b.every((k) => k.issues.length === 0)).toBe(true);
});

it('loan from the buy month to the month before the sale', async () => {
  const A = asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, price: 200000, loan: 0 });
  const { s } = await schedule({ ...SINGLE, loans: [LOAN], otherAssets: [A] });
  c.expect(s.payments.slice(0, 6)).toStrictEqual([0, 9000, 12000, 12000, 6000, 0]);
  c.expect(s.payoff).toBe(81000);
  c.expect(s.balances[4]).toBe(0);
  c.expect(lastPay(s)).toStrictEqual([null, null]);
  const { rows } = await run({ ...SINGLE, loans: [LOAN], otherAssets: [A] });
  c.expect(rows[4].loanPayment).toBe(6000);
  c.expect(rows[4].loanPayoff).toBe(81000);
});

it('no months: the schedule of today', async () => {
  const { s } = await schedule({ ...SINGLE, loans: [LOAN], otherAssets: [asset({ buyAge: 61, sell: 64, price: 200000, loan: 0 })] });
  c.expect(s.payments[4]).toBe(0);
  c.expect(s.payoff).toBe(120000 - 36000);
  c.expect(s.endYear).toBe(4);
});

it('year-0 purchase before the plan start', async () => {
  const early = (await schedule({ ...SINGLE, planStartMonth: 7, loans: [LOAN], otherAssets: [asset({ buyAge: 60, buyMonth: 4, price: 200000, loan: 0 })] })).s;
  c.expect(early.payments[0]).toBe(6000);
  c.expect(early.fullYear0).toBe(9000);
  const late = (await schedule({ ...SINGLE, planStartMonth: 7, loans: [LOAN], otherAssets: [asset({ buyAge: 60, buyMonth: 10, price: 200000, loan: 0 })] })).s;
  c.expect(late.payments[0]).toBe(3000);
  c.expect(late.fullYear0).toBe(3000);
});

const COUPLE = { ...SINGLE, singlePerson: false, filingStatus: 'mfj', ageB: 60, retireAgeB: 60, lifeExpectancyB: 80, tradIraA: 300000, tradIraB: 300000 };
const DEATH = { ...COUPLE, survivorEnabled: true, survivorPartner: 'A', survivorSpendingPct: 70, loans: [LOAN] };
const SOLD = asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, price: 200000, loan: 0, owner: 'A' });

it('death in the sale year', async () => {
  const { rows } = await run({ ...DEATH, survivorDeathAge: 64, otherAssets: [SOLD] });
  c.expect(rows.map((r) => r.loanPayment).slice(0, 6)).toStrictEqual([0, 9000, 12000, 12000, 6000, 0]);
  c.expect(rows[4].loanPayoff).toBe(81000);
  c.expect(rows.map((r, y) => ('loanPayoff' in r ? y : -1)).filter((y) => y >= 0)).toStrictEqual([4]);
});

it('death before the sale year', async () => {
  const { rows } = await run({ ...DEATH, survivorDeathAge: 63, otherAssets: [SOLD] });
  c.expect(rows[3].loanPayment).toBe(120000 - 9000 - 12000);
  c.expect(rows[4].loanPayment).toBe(0);
  c.expect(rows.every((r) => !('loanPayoff' in r))).toBe(true);
});

it('sale past the horizon', async () => {
  const A = asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, price: 200000, loan: 0 });
  const { m, ctx } = await schedule({ ...SINGLE, loans: [LOAN], otherAssets: [A] });
  const n = await schedule({ ...SINGLE, loans: [LOAN], otherAssets: [{ ...A, sellMonth: undefined }] });
  const keys = (payments, balances, payoff, last) => ({
    payments, balances, startYear: 1, borrowed: 120000, endYear: 4, payoff, fullYear0: 0, lastPayYear: last, lastPayMonth: 12,
  });
  c.expect(m.loanSchedule(ctx, 0, 3)).toStrictEqual(keys([0, 9000, 12000, 12000], [0, 111000, 99000, 87000], 87000, 3));
  c.expect(m.loanSchedule(ctx, 0, 3)).toStrictEqual(n.m.loanSchedule(n.ctx, 0, 3));
  c.expect(m.loanSchedule(ctx, 0, 2)).toStrictEqual(keys([0, 9000, 12000], [0, 111000, 99000], 0, 2));
  c.expect(m.loanSchedule(ctx, 0, 2)).toStrictEqual(n.m.loanSchedule(n.ctx, 0, 2));
});

it('paid off in the sale year before the sell month', async () => {
  const SHORT = { principal: 15000, balance: 0, rate: 0, term: 1.25, extra: 0 };
  const A = asset({ type: 'vehicle', buyAge: 61, sell: 62, sellMonth: 7, price: 20000, loan: 0 });
  const a = await schedule({ ...SINGLE, loans: [SHORT], otherAssets: [A] });
  c.expect(a.s.payoff).toBe(0);
  c.expect(lastPay(a.s)).toStrictEqual([2, 3]);
  c.expect(a.m.loanPayoffFor(a.ctx, 0)).toStrictEqual({ sale: false, year: 2, month: 3 });
  const b = await schedule({ ...SINGLE, loans: [SHORT], otherAssets: [{ ...A, sellMonth: undefined }] });
  c.expect(lastPay(b.s)).toStrictEqual([null, null]);
  c.expect(b.m.loanPayoffFor(b.ctx, 0)).toStrictEqual({ sale: true, year: 2 });
});

it('payoff note shows the sale month', async () => {
  const note = async (A) => {
    const { w } = await schedule({ ...SINGLE, loans: [LOAN], otherAssets: [A] });
    const { loanPayoffNote } = await w.load('shared/core/inputs/dyn-fields.js');
    const { state } = await w.load('shared/core/store.js');
    const { CURRENT_YEAR } = await w.load('shared/core/inputs/current-year.js');
    return { note: loanPayoffNote(state.loans[0]), Y: CURRENT_YEAR + 4 };
  };
  const A = asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, price: 200000, loan: 0 });
  const a = await note(A);
  c.expect(a.note).toStrictEqual({ text: `Paid off at the asset's sale in Jul ${a.Y} (age 64)`, warn: false });
  const b = await note({ ...A, sellMonth: undefined });
  c.expect(b.note).toStrictEqual({ text: `Paid off at the asset's sale in ${b.Y} (age 64)`, warn: false });
});
