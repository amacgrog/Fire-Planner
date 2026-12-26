// Other assets UI (US, PR 8): the loan-link repairs, a named loan's start and boxes, the type switch, the row status, the Paid with options and the notes.
import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 88;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const asset = (o) => ({ name: '', type: 'property', owned: false, buyAge: 55, price: 0, paid: 0, growth: 0.5, depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market', ...o });
const loan = (o) => ({ name: '', principal: 20000, balance: 0, rate: 5, term: 5, extra: 0, type: 'amortized', minPct: 2, minFloor: 25, payment: 0, ...o });
// Partner A 50, a single person to 95: the plan's last age is 95.
const BASE = { singlePerson: true, ageA: 50, lifeExpectancyA: 95 };

async function setup(patch) {
  const w = await world();
  const dyn = { ...(await w.load('us/core/inputs/dyn.js')), ...(await w.load('shared/core/inputs/asset-rows.js')) };
  const fields = await w.load('shared/core/inputs/dyn-fields.js');
  const rules = await w.load('shared/core/inputs/life-event-lists.js');
  const store = await w.load('shared/core/store.js');
  if (patch) await w.setState({ ...BASE, ...patch });
  return { w, dyn, fields, rules, store };
}
const field = (spec, key) => spec.fields.find((f) => f.key === key);

describe('link repairs', () => {
  it('remapAssetLoans: a link to the removed row becomes -1, a link above it moves down, a link below it stays', async () => {
    const { rules } = await setup();
    const links = (removed) => {
      const rows = [0, 1, 2, -1, 3].map((loan) => ({ loan }));
      rules.remapAssetLoans(rows, removed);
      return rows.map((r) => r.loan);
    };
    c.expect(links(1)).toStrictEqual([0, -1, 1, -1, 2]);
    c.expect(links(0)).toStrictEqual([-1, 0, 1, -1, 2]);
    c.expect(links(3)).toStrictEqual([0, 1, 2, -1, -1]);
    c.expect(links(4)).toStrictEqual([0, 1, 2, -1, 3]);
  });
  it('unlinkAssetLoan: only a link to that row becomes -1', async () => {
    const { rules } = await setup();
    const rows = [0, 1, 2, -1].map((loan) => ({ loan }));
    rules.unlinkAssetLoan(rows, 1);
    c.expect(rows.map((r) => r.loan)).toStrictEqual([0, -1, 2, -1]);
    rules.unlinkAssetLoan(rows, 5);
    c.expect(rows.map((r) => r.loan)).toStrictEqual([0, -1, 2, -1]);
  });
});

describe('a named loan follows its asset', () => {
  it('loanStartsLater: a bought asset at a future age, at a past age, an owned asset, an unnamed loan by its own start age', async () => {
    const { fields, w, store } = await setup({ loans: [loan({ startAge: 40 })], otherAssets: [asset({ buyAge: 60, loan: 0 })] });
    c.expect(fields.loanStartsLater(store.state.loans[0])).toBe(true);
    await w.setState({ ...BASE, loans: [loan({ startAge: 60 })], otherAssets: [asset({ buyAge: 45, loan: 0 })] });
    c.expect(fields.loanStartsLater(store.state.loans[0])).toBe(false);
    await w.setState({ ...BASE, loans: [loan({ startAge: 60 })], otherAssets: [asset({ owned: true, buyAge: 60, loan: 0 })] });
    c.expect(fields.loanStartsLater(store.state.loans[0])).toBe(false);
    await w.setState({ ...BASE, loans: [loan({ startAge: 60 })], otherAssets: [asset({ buyAge: 60, loan: -1 })] });
    c.expect(fields.loanStartsLater(store.state.loans[0])).toBe(true);
    await w.setState({ ...BASE, loans: [loan({ startAge: 45 })], otherAssets: [] });
    c.expect(fields.loanStartsLater(store.state.loans[0])).toBe(false);
    // A raw row not in the list: its own start age.
    c.expect(fields.loanStartsLater(loan({ startAge: 60 }))).toBe(true);
  });
  it('a named loan hides its start age and started note; the balance hides only for a bought asset with a principal and a term', async () => {
    const { dyn, w, store } = await setup({ loans: [loan({ startAge: 45 }), loan({ startAge: 45 })], otherAssets: [asset({ buyAge: 45, loan: 0 })] });
    const spec = dyn.DYN.loans,
      start = field(spec, 'startAge'),
      note = field(spec, 'startNote'),
      balance = field(spec, 'balance');
    const [named, free] = store.state.loans;
    c.expect([start.showIf(named), note.showIf(named), balance.showIf(named)]).toStrictEqual([false, false, false]);
    c.expect([start.showIf(free), note.showIf(free), balance.showIf(free)]).toStrictEqual([true, true, true]);
    named.term = 0;
    c.expect(balance.showIf(named)).toBe(true);
    await w.setState({ ...BASE, loans: [loan({})], otherAssets: [asset({ owned: true, loan: 0 })] });
    c.expect(balance.showIf(store.state.loans[0])).toBe(true);
    await w.setState({ ...BASE, loans: [loan({})], otherAssets: [asset({ buyAge: 60, loan: 0 })] });
    c.expect(balance.showIf(store.state.loans[0])).toBe(false);
  });
  it('retyping a named loan as a card unlinks it; a fixed-term retype keeps the link', async () => {
    const { dyn, store } = await setup({ loans: [loan({}), loan({})], otherAssets: [asset({ loan: 1 })] });
    const type = field(dyn.DYN.loans, 'type'),
      l = store.state.loans[1];
    l.type = 'amortized';
    c.expect(type.onSet(l, 'amortized', store.state)).toBe(false);
    c.expect(store.state.otherAssets[0].loan).toBe(1);
    l.type = 'revolving';
    c.expect(type.onSet(l, 'amortized', store.state)).toBe(false);
    c.expect(store.state.otherAssets[0].loan).toBe(-1);
  });
  it('removing a loan row remaps the links (the spec onRemove)', async () => {
    const { dyn, store } = await setup({ loans: [loan({}), loan({}), loan({})], otherAssets: [asset({ loan: 0 }), asset({ loan: 2 })] });
    store.state.loans.splice(1, 1);
    dyn.DYN.loans.onRemove(1, store.state);
    c.expect(store.state.otherAssets.map((a) => a.loan)).toStrictEqual([0, 1]);
  });
});

describe('the asset row', () => {
  it('type onSet: growth and depreciation move to the new defaults only while they hold the old ones', async () => {
    const { dyn } = await setup(BASE);
    const type = field(dyn.DYN.otherAssets, 'type');
    let r = asset({ type: 'vehicle' });
    c.expect(type.onSet(r, 'property')).toBe(true);
    c.expect([r.growth, r.depreciation]).toStrictEqual([0, 15]);
    r = asset({ type: 'vehicle', growth: 3 });
    c.expect(type.onSet(r, 'property')).toBe(true);
    c.expect([r.growth, r.depreciation]).toStrictEqual([3, 15]);
    r = asset({ type: 'vehicle', growth: 3, depreciation: 7 });
    c.expect(type.onSet(r, 'property')).toBe(false);
    c.expect([r.growth, r.depreciation]).toStrictEqual([3, 7]);
    r = asset({ type: 'property', growth: 0, depreciation: 15 });
    c.expect(type.onSet(r, 'vehicle')).toBe(true);
    c.expect([r.growth, r.depreciation]).toStrictEqual([0.5, 0]);
    c.expect(r.owner).toBe('joint');
  });
  it('fresh: the normalizer defaults with a buy age of next year', async () => {
    const { w, dyn, store } = await setup(BASE);
    const fresh = dyn.DYN.otherAssets.fresh();
    c.expect(fresh).toStrictEqual(asset({ buyAge: 51 }));
    await w.setState({ otherAssets: [fresh] });
    c.expect(store.state.otherAssets[0]).toStrictEqual(fresh);
  });
  it('rowStatus: kept, a sale, a sale at the buy age, an owned row sold at today\'s age, a sale past the plan', async () => {
    const { dyn, fields, store } = await setup({ otherAssets: [asset({ name: 'Lake house', sell: 72 })] });
    const spec = dyn.DYN.otherAssets,
      a = store.state.otherAssets[0];
    c.expect(spec.rowStatus(a)).toBe('Sold at 72');
    c.expect(fields.listRowLabel(spec, a, 0)).toBe('Asset 1 · Lake house · Sold at 72');
    a.sell = 'keep';
    c.expect(dyn.assetRowStatus(a)).toBe('Kept');
    // Typed at the buy age (the normalizer would move it on a load): the run sells it the year after.
    a.sell = 55;
    c.expect(dyn.assetRowStatus(a)).toBe('Sold at 56');
    a.sell = 95;
    c.expect(dyn.assetRowStatus(a)).toBe('Sold at 95');
    a.sell = 96;
    c.expect(dyn.assetRowStatus(a)).toBe('Kept');
    a.owned = true;
    a.sell = 50;
    c.expect(dyn.assetRowStatus(a)).toBe('Sold at 51');
    a.sell = 30;
    c.expect(dyn.assetRowStatus(a)).toBe('Sold at 51');
  });
  it('assetLoanOptions: cards and rows another asset names are left out, the row\'s own link kept, values strings', async () => {
    const { dyn, store } = await setup({
      loans: [loan({ name: 'Boat loan' }), loan({ type: 'revolving', balance: 1000 }), loan({}), loan({})],
      otherAssets: [asset({ loan: 0 }), asset({}), asset({ loan: 3 })],
    });
    const s = store.state;
    c.expect(dyn.assetLoanOptions(s.otherAssets[1], 1)).toStrictEqual([['-1', 'Cash from savings'], ['2', 'Loan: Loan 3']]);
    c.expect(dyn.assetLoanOptions(s.otherAssets[0], 0)).toStrictEqual([['-1', 'Cash from savings'], ['0', 'Loan: Boat loan'], ['2', 'Loan: Loan 3']]);
    c.expect(field(dyn.DYN.otherAssets, 'loan').options(s.otherAssets[2], 2)).toStrictEqual([['-1', 'Cash from savings'], ['2', 'Loan: Loan 3'], ['3', 'Loan: Loan 4']]);
    // A link the list would leave out (here a row the first asset names too) is still listed for its own row.
    s.otherAssets[1].loan = 0;
    c.expect(dyn.assetLoanOptions(s.otherAssets[1], 1)).toStrictEqual([['-1', 'Cash from savings'], ['0', 'Loan: Boat loan'], ['2', 'Loan: Loan 3']]);
    c.expect(field(dyn.DYN.otherAssets, 'loan').numeric).toBe(true);
  });
});

describe('asset months', () => {
  const LOAN_TXT = "borrows its original principal (today's dollars, rising with inflation).";
  it('the month selects: Buy month after the buy age (bought rows), Sell month after sell (a sale age), January the blank option', async () => {
    const { dyn, store } = await setup({ otherAssets: [asset({ sell: 70 })] });
    const keys = dyn.DYN.otherAssets.fields.map((f) => f.key),
      a = store.state.otherAssets[0],
      bm = field(dyn.DYN.otherAssets, 'buyMonth'),
      sm = field(dyn.DYN.otherAssets, 'sellMonth');
    c.expect(keys.indexOf('buyMonth')).toBe(keys.indexOf('buyAge') + 1);
    c.expect(keys.indexOf('sellMonth')).toBe(keys.indexOf('sell') + 1);
    c.expect([bm.label, bm.short, bm.kind, bm.numeric, bm.blank]).toStrictEqual(['Buy month', "In the buy age's year", 'select', true, true]);
    c.expect([sm.label, sm.short]).toStrictEqual(['Sell month', "In the sell age's year"]);
    c.expect(bm.options[0]).toStrictEqual(['', 'January']);
    c.expect(sm.options[11]).toStrictEqual(['12', 'December']);
    c.expect([bm.showIf(a), sm.showIf(a)]).toStrictEqual([true, true]);
    a.owned = true;
    a.sell = 'keep';
    c.expect([bm.showIf(a), sm.showIf(a)]).toStrictEqual([false, false]);
    c.expect(typeof bm.tip).toBe('string');
    c.expect(typeof sm.tip).toBe('string');
  });
  it('rowStatus names the sell month; the notes name the buy and sell months', async () => {
    const { dyn, store } = await setup({ loans: [loan({})], otherAssets: [asset({ buyAge: 61, sell: 64, loan: 0, price: 300000, name: 'Lake house' })] });
    const a = store.state.otherAssets[0],
      [l] = store.state.loans;
    c.expect(dyn.assetRowStatus(a)).toBe('Sold at 64');
    a.sellMonth = 7;
    c.expect(dyn.assetRowStatus(a)).toBe('Sold at 64 (July)');
    a.sell = 'keep';
    c.expect(dyn.assetRowStatus(a)).toBe('Kept');
    a.sell = 64;
    a.sellMonth = undefined;
    c.expect(dyn.assetNote(a).text).toBe(`The loan starts when it is bought (at age 61) and ${LOAN_TXT} What is still owed at the sale is paid from the sale.`);
    a.buyMonth = 4;
    c.expect(dyn.assetNote(a).text).toBe(`The loan starts when it is bought (in April, at age 61) and ${LOAN_TXT} What is still owed at the sale is paid from the sale.`);
    c.expect(dyn.assetLoanNote(l).text).toBe('Pays for Lake house: it starts when the asset is bought (in April, at age 61) and ends when it is sold.');
    a.sellMonth = 7;
    c.expect(dyn.assetNote(a).text).toBe(`The loan starts when it is bought (in April, at age 61) and ${LOAN_TXT} What is still owed at the sale in July is paid from the sale.`);
    c.expect(dyn.assetLoanNote(l).text).toBe('Pays for Lake house: it starts when the asset is bought (in April, at age 61) and ends when it is sold in July.');
    a.buyAge = 50;
    c.expect(dyn.assetLoanNote(l).text).toBe('Pays for Lake house: it starts when the asset is bought (this April) and ends when it is sold in July.');
  });
});

describe('notes', () => {
  const LOAN_TXT = "borrows its original principal (today's dollars, rising with inflation).";
  it('assetNote: a sale the year after the purchase, a bought or owned row\'s loan, sold or kept', async () => {
    const { dyn, store } = await setup({ loans: [loan({})], otherAssets: [asset({ buyAge: 60, sell: 70, loan: 0, price: 300000 })] });
    const a = store.state.otherAssets[0];
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: `The loan starts when it is bought (at age 60) and ${LOAN_TXT} What is still owed at the sale is paid from the sale.`, warn: false });
    a.sell = 'keep';
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: `The loan starts when it is bought (at age 60) and ${LOAN_TXT} It runs its term.`, warn: false });
    a.buyAge = 45;
    c.expect(dyn.assetNote(a).text).toBe(`The loan starts when it is bought (this year) and ${LOAN_TXT} It runs its term.`);
    a.buyAge = 60;
    a.sell = 60;
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: 'Sold the year after it is bought (age 61).', warn: true });
    a.sell = 59;
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: 'Sold the year after it is bought (age 61).', warn: true });
    a.owned = true;
    a.sell = 50;
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: 'Sold next year (age 51).', warn: true });
    a.sell = 70;
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: "The loan's balance is paid from the sale.", warn: false });
    a.sell = 'keep';
    c.expect(dyn.assetNote(a)).toStrictEqual({ text: 'The loan runs its term.', warn: false });
    // A sale past the plan is a keep: no warning, the kept wording.
    a.owned = false;
    a.buyAge = 99;
    a.sell = 99;
    c.expect(dyn.assetNote(a).text).toBe(`The loan starts when it is bought (at age 99) and ${LOAN_TXT} It runs its term.`);
  });
  it('assetNote: cash with no loan to pick asks for one only for a price above 0', async () => {
    const { dyn, w, store } = await setup({ loans: [], otherAssets: [asset({ price: 30000 })] });
    const ASK = { text: 'To borrow for it, add a fixed-term loan under Other loans first.', warn: false },
      NONE = { text: '', warn: false };
    c.expect(dyn.assetNote(store.state.otherAssets[0])).toStrictEqual(ASK);
    store.state.otherAssets[0].price = 0;
    c.expect(dyn.assetNote(store.state.otherAssets[0])).toStrictEqual(NONE);
    // Only a card, or a fixed-term row another asset names: nothing to pick.
    await w.setState({ ...BASE, loans: [loan({ type: 'revolving', balance: 500 }), loan({})], otherAssets: [asset({ price: 30000 }), asset({ loan: 1 })] });
    c.expect(dyn.assetNote(store.state.otherAssets[0])).toStrictEqual(ASK);
    // A loan it could pick: no note.
    await w.setState({ ...BASE, loans: [loan({})], otherAssets: [asset({ price: 30000 })] });
    c.expect(dyn.assetNote(store.state.otherAssets[0])).toStrictEqual(NONE);
    c.expect(field(dyn.DYN.otherAssets, 'assetNote').text(store.state.otherAssets[0])).toStrictEqual(NONE);
  });
  it('assetLoanNote: unnamed, a bought asset sold or kept, a missing amount or term, an owned asset', async () => {
    const { dyn, store } = await setup({ loans: [loan({}), loan({})], otherAssets: [asset({ name: 'Lake house', buyAge: 60, sell: 70, loan: 0 })] });
    const [named, free] = store.state.loans,
      a = store.state.otherAssets[0];
    c.expect(dyn.assetLoanNote(free)).toStrictEqual({ text: '', warn: false });
    c.expect(dyn.assetLoanNote(named)).toStrictEqual({ text: 'Pays for Lake house: it starts when the asset is bought (at age 60) and ends when it is sold.', warn: false });
    a.sell = 'keep';
    c.expect(dyn.assetLoanNote(named)).toStrictEqual({ text: 'Pays for Lake house: it starts when the asset is bought (at age 60) and runs its term.', warn: false });
    a.buyAge = 50;
    a.name = '';
    c.expect(dyn.assetLoanNote(named).text).toBe('Pays for Asset 1: it starts when the asset is bought (this year) and runs its term.');
    named.term = 0;
    c.expect(dyn.assetLoanNote(named)).toStrictEqual({ text: 'Enter the amount to borrow and the term: it starts when Asset 1 is bought.', warn: true });
    named.term = 5;
    named.principal = 0;
    c.expect(dyn.assetLoanNote(named).warn).toBe(true);
    a.owned = true;
    a.name = 'Lake house';
    c.expect(dyn.assetLoanNote(named)).toStrictEqual({ text: 'Enter its remaining balance: the loan runs from it.', warn: true });
    named.balance = 15000;
    c.expect(dyn.assetLoanNote(named)).toStrictEqual({ text: 'Tied to Lake house, owned now: it runs its term.', warn: false });
    a.sell = 70;
    c.expect(field(dyn.DYN.loans, 'assetLoanNote').text(named)).toStrictEqual({ text: 'Tied to Lake house, owned now: it ends when it is sold.', warn: false });
  });
});
