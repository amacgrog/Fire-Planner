// Other assets in the US year loop (PR 7): the year-top values and basis (newAssetRun / assetYearTop in
// src/shared/core/income/other-assets.js), the sale, purchase and carrying cost in listAmountsForYear
// (src/shared/core/income/streams-and-lumps.js), the named loan's payoff from the sale, the row keys, net worth, the end value
// (afterTaxEndValueUS) and the plan-time expense (makeProjectedExpense). Hand figures at inflation 0, growth 0 where exactness
// needs it, or same-process comparisons; values with growth come from assetValue in the same process, never a Math.pow literal
// (rule 6).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 111;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const LOANS = 'shared/core/income/spending-and-loans.js';
const ASSETS = 'shared/core/income/other-assets.js';
const SOLVER = 'us/core/cliff-plan/solver.js';
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [] };
// A retired single person of 60 to 80, inflation 0, Texas, no Social Security.
const SINGLE = {
  ...LISTS0, singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 80, inflation: 0, medicalInflation: 0, spending: 40000,
  taxable: 500000, cash: 20000, stateTax: 'tx', ssMonthlyA: 0, ssMonthlyB: 0, acaEnabled: false, healthcare: 0, tenure: 'rent', rent: 0,
};
const COUPLE = { ...SINGLE, singlePerson: false, filingStatus: 'mfj', ageB: 60, retireAgeB: 60, lifeExpectancyB: 80, tradIraA: 300000, tradIraB: 300000 };
const KEYS = ['otherAssets', 'assetBuy', 'assetCarry', 'assetSale', 'assetGain', 'loanPayoff', 'assetSales'];
const asset = (o) => ({ name: '', type: 'property', owned: false, buyAge: 60, price: 0, paid: 0, growth: 0, depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market', ...o });

async function run(state) {
  const w = await world();
  const st = await w.setState(state);
  const sim = (await engine(w)).simulateRaw();
  return { w, st, sim, rows: sim.rows };
}
const withdrawn = (r) => r.taxableWithdrawn + r.traditionalWithdrawn + r.rothWithdrawn + r.cashWithdrawn;

it('a plan without assets: no row carries an asset key, the estate holds 0', async () => {
  const { sim, rows } = await run({ ...COUPLE, loans: [{ principal: 20000, balance: 20000, rate: 6, term: 5, extra: 0 }] });
  c.expect(rows.every((r) => KEYS.every((k) => !(k in r)))).toBe(true);
  c.expect(sim.estate.otherAssets).toBe(0);
});

it('an owned property sold by A gives the same tax and MAGI as a one-time gain row of the same size (R6)', async () => {
  const A = asset({ owned: true, price: 500000, paid: 200000, owner: 'A', sell: 65 });
  const GAIN = { name: '', kind: 'gain', amount: 500000, age: 65, flat: true, gainPct: 60, owner: 'A' };
  const withAsset = (await run({ ...COUPLE, otherAssets: [A] })).rows;
  const withGain = (await run({ ...COUPLE, oneTimeIncome: [GAIN] })).rows;
  c.expect(withAsset.length).toBe(withGain.length);
  c.expect(withAsset.map((r) => r.tax)).toStrictEqual(withGain.map((r) => r.tax));
  c.expect(withAsset.map((r) => r.magiProxy)).toStrictEqual(withGain.map((r) => r.magiProxy));
  c.expect(withAsset.map((r) => r.investable)).toStrictEqual(withGain.map((r) => r.investable));
  c.expect(withAsset.map((r) => r.oneTimeCash)).toStrictEqual(withGain.map((r) => r.oneTimeCash));
  c.expect(withAsset[5].tax > withAsset[4].tax).toBe(true);
  const r = withAsset[5];
  c.expect([r.assetSale, r.assetGain, r.oneTimeCash, r.otherAssets]).toStrictEqual([500000, 300000, 200000, 0]);
  c.expect(r.assetSales).toStrictEqual([{ i: 0, value: 500000, gain: 300000, paid: 0, rest: 0 }]);
  c.expect(withAsset.slice(0, 5).every((x) => x.otherAssets === 500000 && !('assetSales' in x))).toBe(true);
  c.expect(withAsset.slice(6).every((x) => x.otherAssets === 0 && x.assetSale === 0)).toBe(true);
});

it('a vehicle sale adds nothing to tax and all of its value to oneTimeCash', async () => {
  const V = asset({ type: 'vehicle', owned: true, price: 30000, paid: 40000, depreciation: 0, sell: 63 });
  const withV = (await run({ ...SINGLE, otherAssets: [V] })).rows;
  const without = (await run(SINGLE)).rows;
  c.expect(withV.slice(0, 4).map((r) => r.tax)).toStrictEqual(without.slice(0, 4).map((r) => r.tax));
  c.expect([withV[3].assetSale, withV[3].assetGain, withV[3].oneTimeCash]).toStrictEqual([30000, 0, 30000]);
  c.expect(without[3].oneTimeCash).toBe(0);
});

it('kept: net worth and the estate carry the value; the end value adds it untaxed', async () => {
  const K = asset({ owned: true, price: 250000, paid: 100000, growth: 3, sell: 'keep' });
  const st = { ...SINGLE, inflation: 2 };
  const base = await run(st);
  const { afterTaxEndValueUS: atBase } = await base.w.load(SOLVER);
  const baseEnd = atBase(await base.w.ctx(), base.sim),
    baseInvestable = base.rows.map((r) => r.investable);
  const { w, st: s1, sim, rows } = await run({ ...st, otherAssets: [K] });
  const { assetValue } = await w.load(ASSETS);
  const { runSourceFor } = await w.load('shared/core/projection/run-source.js');
  const src = runSourceFor(await w.ctx()).source;
  const last = rows.length - 1;
  c.expect(rows.every((r) => r.total === r.investable + r.homeEquity - r.loanBalance + r.otherAssets)).toBe(true);
  c.expect(rows[last].otherAssets).toBe(assetValue(s1.otherAssets[0], 60, last, src.yearInputs(last).factor));
  c.expect(sim.estate.otherAssets).toBe(rows[last].otherAssets);
  c.expect(rows.map((r) => r.investable)).toStrictEqual(baseInvestable);
  const { afterTaxEndValueUS } = await w.load(SOLVER);
  c.expect(afterTaxEndValueUS(await w.ctx(), sim)).toBe(baseEnd + sim.estate.otherAssets);
  c.expect(rows.every((r) => r.assetBuy === 0 && r.assetCarry === 0 && r.assetSale === 0)).toBe(true);
});

it('a purchase is a lump expense in its buy year; the carrying cost an extra expense from then until the sale', async () => {
  const EXTRA = { name: '', amount: 1000, startAge: 60, endAge: 80, flat: false, followGrowth: true, growth: 0 };
  const B = asset({ buyAge: 63, price: 100000, carry: 3000, sell: 67 });
  const withB = (await run({ ...SINGLE, extraExpenses: [EXTRA], otherAssets: [B] })).rows;
  const without = (await run({ ...SINGLE, extraExpenses: [EXTRA] })).rows;
  c.expect(withB[3].lumpExpense).toBe(without[3].lumpExpense + 100000);
  c.expect(withB[3].assetBuy).toBe(100000);
  c.expect(withB.filter((r, y) => y !== 3).every((r) => r.assetBuy === 0)).toBe(true);
  for (let y = 0; y < withB.length; y++) {
    const carry = y >= 3 && y < 7 ? 3000 : 0;
    c.expect(withB[y].extraExpense).toBe(carry > 0 ? without[y].extraExpense + carry : without[y].extraExpense);
    c.expect(withB[y].assetCarry).toBe(carry);
  }
  c.expect(withB.map((r) => r.otherAssets).slice(0, 8)).toStrictEqual([0, 0, 0, 100000, 100000, 100000, 100000, 0]);
  c.expect([withB[7].assetSale, withB[7].assetGain, withB[7].oneTimeCash]).toStrictEqual([100000, 0, 100000]);
});

// A property bought at 62 (year 2) for 200,000 with a named loan of 100,000 at 6% over 10 years, sold at 66 (year 6); a pension
// of 80,000 covers the spending and the payments, so the sale year draws nothing unless the payoff were an expense.
const PAYOFF_PLAN = { ...SINGLE, pensionYearlyA: 80000, pensionStartAgeA: 60, loans: [{ principal: 100000, balance: 0, rate: 6, term: 10, extra: 0 }] };
const HOUSE = asset({ buyAge: 62, price: 200000, sell: 66, loan: 0 });

it('a named loan: its cash in the buy year, its payoff taken from the sale, nothing owed after', async () => {
  const { w, rows } = await run({ ...PAYOFF_PLAN, otherAssets: [HOUSE] });
  const m = await w.load(LOANS);
  const [l] = m.loanSchedules(await w.ctx());
  c.expect([l.startYear, l.borrowed, l.endYear]).toStrictEqual([2, 100000, 6]);
  c.expect(l.payoff > 50000).toBe(true);
  c.expect(rows.map((r) => r.loanCash).slice(0, 4)).toStrictEqual([0, 0, 100000, 0]);
  c.expect(rows[2].assetBuy).toBe(200000);
  c.expect(rows[6].loanPayoff).toBe(l.payoff);
  c.expect(rows.filter((r) => 'loanPayoff' in r).length).toBe(1);
  c.expect(rows[6].oneTimeCash).toBe(200000 - 0 - l.payoff);
  c.expect(rows[6].assetSales).toStrictEqual([{ i: 0, value: 200000, gain: 0, paid: l.payoff, rest: 0 }]);
  c.expect([rows[6].lumpExpense, rows[6].loanPayment, rows[6].loanBalance]).toStrictEqual([0, 0, 0]);
  c.expect(rows.slice(6).every((r) => r.loanPayment === 0 && r.loanBalance === 0)).toBe(true);
  // The payoff is more than the year's surplus, so had it been an expense the sale year would have drawn on savings.
  c.expect(l.payoff > 80000 - rows[6].expenses).toBe(true);
  c.expect(withdrawn(rows[6])).toBe(0);
});

it('a payoff rest (an underwater sale or a low basis): the sale pays what it can, only the rest its tax-free part cannot cover is a lump expense', async () => {
  const CAR = asset({ type: 'vehicle', buyAge: 62, price: 30000, depreciation: 50, sell: 66, loan: 0 });
  const plan = { ...PAYOFF_PLAN, loans: [{ principal: 30000, balance: 0, rate: 6, term: 10, extra: 0 }] };
  const { w, st, rows } = await run({ ...plan, otherAssets: [CAR] });
  const m = await w.load(LOANS);
  const { assetValue } = await w.load(ASSETS);
  const [l] = m.loanSchedules(await w.ctx());
  const value = assetValue(st.otherAssets[0], 60, 6, 1);
  c.expect(value < l.payoff).toBe(true);
  c.expect(rows[6].assetSale).toBe(value);
  c.expect(rows[6].loanPayoff).toBe(l.payoff);
  c.expect(rows[6].assetSales).toStrictEqual([{ i: 0, value, gain: 0, paid: value, rest: l.payoff - value }]);
  c.expect(rows[6].lumpExpense).toBe(0 + (l.payoff - value));
  c.expect(rows[6].oneTimeCash).toBe(value - 0 - value);
});

it('a past buy age with a named loan: the purchase and the loan cash in year 0, the balance never read (R1)', async () => {
  const P = asset({ type: 'vehicle', buyAge: 55, price: 25000, sell: 63, loan: 0 });
  const { rows } = await run({ ...SINGLE, loans: [{ principal: 20000, balance: 99999, rate: 6, term: 5, extra: 0 }], otherAssets: [P] });
  c.expect([rows[0].loanCash, rows[0].assetBuy, rows[0].lumpExpense]).toStrictEqual([20000, 25000, 25000]);
  c.expect(rows[0].loanBalance < 20000).toBe(true);
  c.expect(rows[3].loanPayoff > 0 && rows[3].loanBalance === 0).toBe(true);
});

// A couple of 60 with a named loan on a property bought at 62, sold at 66; one partner dies.
const DEATH = { ...COUPLE, survivorEnabled: true, survivorPartner: 'A', survivorSpendingPct: 70, loans: PAYOFF_PLAN.loans };

it('a death before the sale year pays the balance in the death year and nothing at the sale; a death in it, once at the sale', async () => {
  const before = await run({ ...DEATH, survivorDeathAge: 65, otherAssets: [HOUSE] });
  const m = await before.w.load(LOANS);
  const [l] = m.loanSchedules(await before.w.ctx());
  c.expect(before.rows.map((r) => r.loanPayment).slice(0, 8)).toStrictEqual([0, 0, l.payments[2], l.payments[3], l.payments[4], l.balances[4], 0, 0]);
  c.expect(before.rows.every((r) => !('loanPayoff' in r))).toBe(true);
  c.expect(before.rows[6].assetSales).toStrictEqual([{ i: 0, value: 200000, gain: 0, paid: 0, rest: 0 }]);
  c.expect(before.rows[6].oneTimeCash).toBe(200000);
  const inSale = (await run({ ...DEATH, survivorDeathAge: 66, otherAssets: [HOUSE] })).rows;
  c.expect(inSale.map((r) => r.loanPayment).slice(0, 8)).toStrictEqual([0, 0, l.payments[2], l.payments[3], l.payments[4], l.payments[5], 0, 0]);
  c.expect(inSale.map((r) => r.loanPayoff ?? 0).slice(0, 8)).toStrictEqual([0, 0, 0, 0, 0, 0, l.payoff, 0]);
  c.expect(inSale[6].oneTimeCash).toBe(200000 - 0 - l.payoff);
});

it('a purchase after the death: the full price from savings, the named loan never starts (R8)', async () => {
  const LATE = asset({ buyAge: 64, price: 150000, sell: 68, loan: 0 });
  const { rows } = await run({ ...DEATH, survivorDeathAge: 62, otherAssets: [LATE] });
  c.expect([rows[4].assetBuy, rows[4].lumpExpense, rows[4].loanCash]).toStrictEqual([150000, 150000, 0]);
  c.expect(rows.every((r) => r.loanCash === 0 && r.loanPayment === 0 && r.loanBalance === 0 && !('loanPayoff' in r))).toBe(true);
  c.expect(rows[8].oneTimeCash).toBe(150000);
});

it('the survivor: the dead partner\'s share of the basis steps up to its value in the death year', async () => {
  const OWN = asset({ owned: true, price: 300000, paid: 100000, growth: 3, owner: 'A', sell: 68 });
  const own = await run({ ...DEATH, loans: [], survivorDeathAge: 63, otherAssets: [OWN] });
  const { assetValue } = await own.w.load(ASSETS);
  const v3 = assetValue(own.st.otherAssets[0], 60, 3, 1),
    v8 = assetValue(own.st.otherAssets[0], 60, 8, 1);
  c.expect(own.rows[8].assetSale).toBe(v8);
  c.expect(own.rows[8].assetGain).toBe(v8 - v3);
  c.expect(own.rows[8].oneTimeCash).toBe(v8 - (v8 - v3) - 0);
  // A joint row: half the basis steps up.
  const joint = await run({ ...DEATH, loans: [], survivorDeathAge: 63, otherAssets: [{ ...OWN, owner: 'joint' }] });
  c.expect(joint.rows[8].assetGain).toBe(v8 - (0.5 * 100000 + 0.5 * v3));
  // Partner B's own row keeps its basis when A dies.
  const bRow = await run({ ...DEATH, loans: [], survivorDeathAge: 63, otherAssets: [{ ...OWN, owner: 'B' }] });
  c.expect(bRow.rows[8].assetGain).toBe(v8 - 100000);
  c.expect(bRow.rows[8].tax > bRow.rows[7].tax).toBe(true);
});

it('a market scenario prices the purchase at the scenario\'s price level', async () => {
  const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 61, years: 2, inflation: 10, bondReturn: 3, stockReturn: null } };
  const B = asset({ buyAge: 65, price: 100000, growth: 1, carry: 2000 });
  const st = { ...SINGLE, inflation: 2, otherAssets: [B] };
  const plain = (await run(st)).rows;
  const { w, st: s1, rows } = await run({ ...st, marketScenario: SPELL });
  const { assetValue, assetCarry } = await w.load(ASSETS);
  const { runSourceFor } = await w.load('shared/core/projection/run-source.js');
  // The scenario source compounds its price level year by year: read the years in order, as the year loop does.
  const src = runSourceFor(await w.ctx()).source;
  const f = [];
  for (let y = 0; y <= 6; y++) {
    f.push(src.yearInputs(y).factor);
    src.endOfYear();
  }
  const f5 = f[5];
  c.expect(f5 > Math.pow(1.02, 5)).toBe(true);
  c.expect(rows[5].assetBuy).toBe(assetValue(s1.otherAssets[0], 60, 5, f5));
  c.expect(rows[5].assetBuy > plain[5].assetBuy).toBe(true);
  c.expect(rows[6].assetCarry).toBe(assetCarry(s1.otherAssets[0], 60, 6, f[6]));
});

it('the plan-time expense counts the carrying cost and not the purchase', async () => {
  const B = asset({ buyAge: 60, price: 100000, carry: 3000 });
  const withB = (await run({ ...SINGLE, otherAssets: [B] })).sim;
  const without = (await run(SINGLE)).sim;
  c.expect(withB.currentExpense).toBe(without.currentExpense + 3000);
  const later = asset({ buyAge: 62, price: 100000, carry: 3000 });
  const withLater = (await run({ ...SINGLE, otherAssets: [later] })).sim;
  c.expect(withLater.currentExpense).toBe(without.currentExpense);
});
