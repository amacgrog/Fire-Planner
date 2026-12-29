// The cost basis of the brokerage account after a market fall (both planners): it stays what was paid (US: 26 U.S.C. 1012, 26 CFR 1.165-4;
// Canada: the adjusted cost base, CRA guide T4037), so a recovery up to the cost is not a gain. Until 2026-12-28 the engine lowered it to
// the market value for good. Hand-computed; rates of 1/2, 1/4, 1/8 and 1/16 keep the products exact.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 50;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const bal = (o = {}) => ({
  taxable: 0, taxableBasis: 0, bondTaxable: 0, bondTaxableBasis: 0, bridgeBonds: 0, traditional: 0, bondTraditional: 0,
  roth: 0, bondRoth: 0, cash: 0, fhsa: 0, home: 0, ...o,
});
const wdOf = (b, o = {}) => ({
  bal: b, accts: { trad: [1, 0, 0, 0], roth: [1, 0, 0, 0] }, traditionalWithdrawn: 0, taxableWithdrawn: 0, rothWithdrawn: 0, cashWithdrawn: 0,
  cashKept: 0, inheritedRothWithdrawn: 0, bondTraditionalWithdrawn: 0, bondTaxableWithdrawn: 0, bondRothWithdrawn: 0, timingUnplaced: 0, ...o,
});
const stocks = (b) => [b.taxable, b.taxableBasis];
const bonds = (b) => [b.bondTaxable, b.bondTaxableBasis];
// The year's withdrawal timing of either country, f of a year.
const timing = async (w) => {
  const m = await w.load(`${w.country}/core/projection/balances.js`);
  return (wd, { f = 0.5, r = 0.125, br = 0.0625, bondsIn = 0, taxableIn = 0 } = {}) =>
    w.country === 'us'
      ? m.applyWithdrawalTiming(wd, f, r, br, 0, 0, 0, 0, bondsIn, taxableIn, { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0] }, 0, 0)
      : m.applyWithdrawalTimingCA(wd, f, r, br, 0, 0, 0, 0, 0, bondsIn, taxableIn, 0, 0, 0);
};

it('a fall and a recovery leave the basis at cost; reinvested dividends and interest still add to it', async () => {
  const w = await world();
  const { growBalances } = await w.load(`${w.country}/core/projection/balances.js`);
  await w.setState({ singlePerson: true });
  const ctx = await w.ctx();
  const b = bal({ taxable: 1000, taxableBasis: 800, bondTaxable: 400, bondTaxableBasis: 400 });
  const grow = (stockReturn, bondReturn, divTotal, bondInterest) => growBalances(ctx, b, { stockReturn, bondReturn, hysa: 0, homeGrowth: 0, inv: { divTotal, bondInterest } });
  grow(-0.5, -0.25, 16, 8);
  c.expect(stocks(b)).toStrictEqual([500, 816]);
  c.expect(bonds(b)).toStrictEqual([300, 408]);
  grow(1, 0.5, 0, 0);
  c.expect(stocks(b)).toStrictEqual([1000, 816]);
  c.expect(bonds(b)).toStrictEqual([450, 408]);
});

it('an empty account has no basis', async () => {
  const w = await world();
  const { growBalances } = await w.load(`${w.country}/core/projection/balances.js`);
  await w.setState({ singlePerson: true });
  const ctx = await w.ctx();
  const b = bal({ taxable: 0, taxableBasis: 50, bondTaxable: 0, bondTaxableBasis: 7 });
  growBalances(ctx, b, { stockReturn: 0.5, bondReturn: 0.5, hysa: 0, homeGrowth: 0, inv: { divTotal: 0, bondInterest: 0 } });
  c.expect(stocks(b)).toStrictEqual([0, 0]);
  c.expect(bonds(b)).toStrictEqual([0, 0]);
});

it('a sale at a loss has no gain and takes its full share of the basis', async () => {
  const w = await world();
  await w.setState({ singlePerson: true });
  const { drawTaxable, takeTaxable, takeRetirementBonds } = await w.load('shared/core/withdrawals/draws.js');
  const ctx = await w.ctx();
  const profile = { wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, otherA: 0, otherB: 0, ssA: 0, ssB: 0, invOrd: 0, invQual: 0, year: 0, ageA: 50, ageB: 50, singlePerson: true, filing: 'single' };
  // 1,000 paid for what is worth 400: each dollar sold takes 2.50 of what was paid, nothing is taxed (the sale is solved to a hair over the need)
  const near = (a, b) => Math.abs(a - b) < 0.001;
  const d = drawTaxable(ctx, 400, 1000, 100, profile);
  c.expect(near(d.taken, 100)).toBe(true);
  c.expect(near(d.net, 100)).toBe(true);
  c.expect(d.gain).toBe(0);
  c.expect(near(d.basisTaken, 250)).toBe(true);
  const nearly = (pair, x, y) => near(pair[0], x) && near(pair[1], y);
  const wd = { ctx, bal: bal({ taxable: 400, taxableBasis: 1000, bondTaxable: 800, bondTaxableBasis: 1000, bridgeBonds: 400 }), profile, taxableGainGross: 0, traditionalGross: 0, taxableWithdrawn: 0, bondTaxableWithdrawn: 0 };
  takeTaxable(wd, 'taxable', 100);
  c.expect(nearly(stocks(wd.bal), 300, 750)).toBe(true);
  takeRetirementBonds(wd, 200);
  c.expect(nearly(bonds(wd.bal), 600, 750)).toBe(true);
  c.expect(wd.taxableGainGross).toBe(0);
  // the whole account sold: no basis is left behind
  takeTaxable(wd, 'taxable', 1000);
  c.expect(stocks(wd.bal)).toStrictEqual([0, 0]);
});

it('bridge bonds sold at a loss take their full share of the basis', async () => {
  const w = await world();
  await w.setState({ singlePerson: true });
  const { takeBridgeOnly } = await w.load('shared/core/withdrawals/draws.js');
  const profile = { wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, otherA: 0, otherB: 0, ssA: 0, ssB: 0, invOrd: 0, invQual: 0, year: 0, ageA: 50, ageB: 50, singlePerson: true, filing: 'single' };
  const wd = { ctx: await w.ctx(), bal: bal({ bondTaxable: 800, bondTaxableBasis: 1000, bridgeBonds: 400 }), profile, taxableGainGross: 0, traditionalGross: 0, taxableWithdrawn: 0, bondTaxableWithdrawn: 0 };
  // half of the bonds, the whole bridge: 400 of 800, paid 500 of 1,000
  takeBridgeOnly(wd, 1000);
  c.expect(bonds(wd.bal)).toStrictEqual([400, 500]);
  c.expect(wd.bal.bridgeBonds).toBe(0);
  c.expect(wd.taxableGainGross).toBe(0);
});

it('a first part year at a steady return makes no loss; a return under the yield does', async () => {
  const w = await world();
  const { basisAfterPartYear } = await w.load('shared/core/withdrawals/taxable-basis.js');
  c.expect(basisAfterPartYear(1019, 1020, 0.04, 0.04)).toBe(1019);
  c.expect(basisAfterPartYear(1019, 900, 0.04, 0.04)).toBe(900);
  c.expect(basisAfterPartYear(980, 1020, -0.04, 0.04)).toBe(1020);
});

it('a whole plan with a start month: a steady return equal to the dividends makes no loss', async () => {
  const w = await world();
  // new money, half a year at 4%: the dividends are 2% of it, the growth 1.98%
  await w.setState({ ...PLAN, dividendYield: 4, returnRate: 4, planStartMonth: 7 });
  const { runProjection } = await w.load(`${w.country}/core/projection/run-projection.js`);
  const { runSourceFor } = await w.load('shared/core/projection/run-source.js');
  const src = runSourceFor(await w.ctx()), trace = [];
  const r = runProjection(src.ctx, { mode: src.mode, source: src.source, retireAgeA: 50, retireAgeB: 50, trace });
  // the end of the plan: the US trace, Canada's estate
  const end = w.country === 'us' ? trace.at(-1) : r.estate;
  c.expect(end.taxable > 7000000).toBe(true);
  // (a dollar for sales solved to a hair; interest above the growth would leave over $1,000)
  c.expect(Math.abs(end.taxableBasis - end.taxable) < 1, `basis over balance: ${end.taxableBasis - end.taxable}`).toBe(true);
});

it('money added to an account under water keeps its own cost', async () => {
  const w = await world();
  const { sweepExcessCash } = await w.load('shared/core/withdrawals/draws.js');
  const { trimBondReserve } = await w.load('shared/core/withdrawals/bond-ladder.js');
  const b = bal({ taxable: 400, taxableBasis: 1000, cash: 100, bondTaxable: 200, bondTaxableBasis: 300 });
  sweepExcessCash(b, 0);
  c.expect(stocks(b)).toStrictEqual([500, 1100]);
  // half the bonds move back to stocks with half of what was paid for them
  trimBondReserve(b, 100);
  c.expect(stocks(b)).toStrictEqual([600, 1250]);
  c.expect(bonds(b)).toStrictEqual([100, 150]);
});

it('withdrawal timing: in an up year the growth a draw missed takes its share of the basis', async () => {
  const w = await world();
  const run = await timing(w);
  // 160 drawn at 1/8 for half a year: 10 less, a hundredth of the account and of the 2,000 paid.
  const under = bal({ taxable: 1000, taxableBasis: 2000 });
  run(wdOf(under, { taxableWithdrawn: 160 }));
  c.expect(stocks(under)).toStrictEqual([990, 1980]);
  // a gain in the account: the basis stays (as before)
  const gain = bal({ taxable: 1000, taxableBasis: 600 });
  run(wdOf(gain, { taxableWithdrawn: 160 }));
  c.expect(stocks(gain)).toStrictEqual([990, 600]);
  // at cost: the missed growth was never paid in, so it makes no loss (as before; the bonds of every steady plan)
  const cost = bal({ bondTaxable: 1000, bondTaxableBasis: 1000 });
  run(wdOf(cost, { taxableWithdrawn: 320, bondTaxableWithdrawn: 320 }));
  c.expect(bonds(cost)).toStrictEqual([990, 990]);
  const bondsUnder = bal({ bondTaxable: 1000, bondTaxableBasis: 2000 });
  run(wdOf(bondsUnder, { taxableWithdrawn: 320, bondTaxableWithdrawn: 320 }));
  c.expect(bonds(bondsUnder)).toStrictEqual([990, 1980]);
});

it('withdrawal timing: in a down year a draw under water gets some of its basis back, and a deposit keeps its cost', async () => {
  const w = await world();
  const run = await timing(w);
  const drew = bal({ taxable: 1000, taxableBasis: 2000 });
  run(wdOf(drew, { taxableWithdrawn: 160 }), { r: -0.125 });
  // 10 of the fall avoided: a hundredth more of the account, so a hundredth more of the 2,000 paid
  c.expect(stocks(drew)).toStrictEqual([1010, 2020]);
  const drewBonds = bal({ bondTaxable: 1000, bondTaxableBasis: 2000 });
  run(wdOf(drewBonds, { taxableWithdrawn: 320, bondTaxableWithdrawn: 320 }), { br: -0.0625 });
  c.expect(bonds(drewBonds)).toStrictEqual([1010, 2020]);
  // with a gain in the account the basis stays, as in an up year
  const gain = bal({ taxable: 1000, taxableBasis: 600 });
  run(wdOf(gain, { taxableWithdrawn: 160 }), { r: -0.125 });
  c.expect(stocks(gain)).toStrictEqual([1010, 600]);
  // 160 paid into an empty account, down 1/8 for half a year
  const paid = bal({ taxable: 160, taxableBasis: 160, bondTaxable: 320, bondTaxableBasis: 320 });
  run(wdOf(paid), { r: -0.125, br: -0.0625, taxableIn: 160, bondsIn: 320 });
  c.expect(stocks(paid)).toStrictEqual([150, 160]);
  c.expect(bonds(paid)).toStrictEqual([310, 320]);
});

it('a timing loss charged to another account takes its share of that account\'s basis', async () => {
  const w = await world();
  const { chargeTimingLoss } = await w.load('shared/core/withdrawals/timing-loss.js');
  const run = await timing(w);
  const wd = wdOf(bal({ taxable: 400, taxableBasis: 800, bondTaxable: 100, bondTaxableBasis: 90 }));
  c.expect(chargeTimingLoss(wd, 100, 0, 0)).toBe(0);
  c.expect(stocks(wd.bal)).toStrictEqual([300, 600]);
  c.expect(bonds(wd.bal)).toStrictEqual([100, 90]);
  // the whole of the stocks and 20 of the bonds: the empty account keeps nothing
  c.expect(chargeTimingLoss(wd, 320, 0, 0)).toBe(0);
  c.expect(stocks(wd.bal)).toStrictEqual([0, 0]);
  c.expect(bonds(wd.bal)).toStrictEqual([80, 80]);
  // emptied inside the year's timing itself: 10 missed, 4 held, 6 from the bonds, a tenth of them and of their basis
  const both = wdOf(bal({ taxable: 4, taxableBasis: 8, bondTaxable: 60, bondTaxableBasis: 120 }), { taxableWithdrawn: 160 });
  run(both);
  c.expect(stocks(both.bal)).toStrictEqual([0, 0]);
  c.expect(bonds(both.bal)).toStrictEqual([54, 108]);
});

// A renter who lives off $10,000,000 of new money, no other income, no dividends, end-of-year draws, no inflation. Down by half, then doubled.
const PLAN = {
  loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [],
  singlePerson: true, filingStatus: 'single', ageA: 50, retireAgeA: 50, lifeExpectancyA: 54, tenure: 'rent', rent: 0, homeValue: 0, spending: 500000,
  taxable: 10000000, basisRatio: 100, dividendYield: 0, cash: 0, cashReserve: 0, inflation: 0, pensionCoverage: 'none', pensionYearlyA: 0,
  withdrawalTiming: 'end', bondYears: 0, bridgeYears: 0, bondStart: 'build', stateTax: 'tx', province: 'ab', healthcare: 0, acaEnabled: false, medicareYearly: 0,
  healthPremiumA: 0, healthPremiumB: 0, cliffGuardEnabled: false, rothConvEnabled: false, meltdownEnabled: false, rothIraBasisA: 0, rothIraBasisB: 0,
  tradIraA: 0, tradIraB: 0, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, k401PctA: 0, iraPctA: 0,
  rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0, fhsa: 0, traditional: 0, roth: 0,
};
it('a whole plan: a fall by half and a full recovery are not a gain', async () => {
  const w = await world();
  await w.setState(PLAN);
  const { simulateHistoricalWith } = await w.load('shared/core/projection/runs.js');
  const market = [-50, 100, 0, 0, 0];
  const { rows } = simulateHistoricalWith(await w.ctx({ taxFactors: [] }), (y) => [2000 + y, market[y] ?? 0, 0, 0]);
  // 10,000,000 / 2 - 500,000 = 4,500,000, paid 9,000,000; doubled, 9,000,000 - 500,000 = 8,500,000, paid 8,500,000; then 500,000 a year, never a gain.
  // (In Canada a person without income also gets a few hundred dollars of credits a year, which stay in the account.)
  const left = [4500000, 8500000, 8000000, 7500000];
  for (let y = 0; y < 4; y++) {
    c.expect(rows[y].tax, `tax in year ${y}`).toBe(0);
    c.expect(rows[y].taxable - left[y] >= 0 && rows[y].taxable - left[y] < (w.country === 'us' ? 1 : 2500), `balance in year ${y}: ${rows[y].taxable}`).toBe(true);
  }
});
